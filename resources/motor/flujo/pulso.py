# La música con pulso de Flujo, alineada a la imagen (medido en las referencias: ~3,4 golpes de audio por segundo y
# 55–61 % de los golpes visuales a ≤ 2 cuadros de un golpe sonoro; ver video-flujo/MEDIDAS.md).
#
#   generar  python pulso.py generar eventos.json total salida.wav
#            Compone una cama electrónica original (bombo, palmas, hi-hats, bajo, acordes y un arpegio) eligiendo el
#            TEMPO (100–125 bpm) y la FASE que ponen el máximo de eventos visuales (entradas, transiciones, golpes de
#            la partitura, ya anclados a la voz) sobre corcheas del compás; los grandes caen en negras.
#   alinear  python pulso.py alinear eventos.json musica.(mp3|wav) [max_inicio_s]
#            Para una música elegida (Epidemic, del usuario): el segundo de la pista desde el que empezar para que sus
#            golpes caigan sobre los eventos visuales. Imprime {"inicio": s, "acierto": %}.
# eventos.json: [{"t": s, "peso": 1}]  (peso 2 = transición o golpe; 1 = entrada; 0,5 = detalle)
import json, os, subprocess, sys
import shutil
import numpy as np
from scipy import signal

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, "..", "cartoon", "sonido"))
from dsp import SR, ns, tt, rng, lp, hp, bp, pan, place, fades, dbg, integrated, write_wav, make_ir, convolve_st  # noqa: E402
import instruments as I  # noqa: E402

FF = os.environ.get("TRAMA_FFMPEG_BIN") or shutil.which("ffmpeg") or "ffmpeg"
FPS = 30.0


def acierto(ts, ps, rejilla_t):
    """cuánto de los eventos cae sobre la rejilla (gaussiana de 1,5 cuadros)"""
    if not len(ts): return 0.0
    d = np.min(np.abs(ts[:, None] - rejilla_t[None, :]), axis=1) * FPS
    return float(np.sum(ps * np.exp(-0.5 * (d / 1.5) ** 2)) / np.sum(ps))


def elegir_tempo(ts, ps, total):
    mejor = (0, 112.0, 0.0)
    for bpm in np.arange(100, 125.01, 0.25):
        corchea = 60 / bpm / 2
        for fase in np.arange(0, corchea, 1 / FPS / 2):
            rej = np.arange(fase, total + corchea, corchea)
            a = acierto(ts, ps, rej)
            if a > mejor[0]: mejor = (a, float(bpm), float(fase))
    return mejor


# ───────────────────────── instrumentos electrónicos ─────────────────────────
def bombo(r, vel=1.0):
    d = 0.45; t = tt(d)
    f = 48 + 90 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t / 0.16) + 0.4 * lp(r.standard_normal(len(t)), 3000, 1) * np.exp(-t / 0.004)
    return np.tanh(1.6 * y) * vel


def palma(r, vel=0.8):
    d = 0.3; t = tt(d); n = r.standard_normal(len(t))
    env = sum(np.where(t >= o, np.exp(-(t - o) / 0.006), 0) for o in (0, 0.009, 0.018)) + 0.6 * np.where(t >= 0.027, np.exp(-(t - 0.027) / 0.07), 0)
    return bp(n, 900, 3200, 2) * env * vel


def hat(r, vel=0.5, abierto=False):
    d = 0.25 if abierto else 0.06; t = tt(d)
    return hp(r.standard_normal(len(t)), 7000, 2) * np.exp(-t / (0.08 if abierto else 0.018)) * vel


def bajo(f, d, vel=0.7):
    t = tt(d)
    saw = 2 * ((f * t) % 1) - 1
    y = lp(saw, 420, 2) * np.minimum(1, t / 0.005) * np.exp(-t / (d * 0.9))
    return np.tanh(1.4 * y) * vel


def impacto(r, vel=1.0):
    d = 1.4; t = tt(d)
    sub = np.sin(2 * np.pi * (40 + 30 * np.exp(-t / 0.05)) * t) * np.exp(-t / 0.35)
    ruido = lp(r.standard_normal(len(t)), 2500, 1) * np.exp(-t / 0.12) * 0.5
    return (sub + ruido) * vel


M2F = lambda m: 440 * 2 ** ((m - 69) / 12)
PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G: optimista sin ser infantil
RAIZ = [45, 41, 36, 43]


def generar(eventos, total, salida):
    ts = np.array([e["t"] for e in eventos], float)
    ps = np.array([float(e.get("peso", 1)) for e in eventos])
    a, bpm, fase = elegir_tempo(ts, ps, total)
    negra = 60 / bpm
    corchea = negra / 2
    N = ns(total)
    pistas = {k: np.zeros((2, N)) for k in ("bombo", "palma", "hat", "bajo", "pad", "arpegio", "impacto")}
    r = rng(17)
    # el compás arranca en la fase elegida (las corcheas de la rejilla)
    t0 = fase - np.ceil(fase / negra) * negra
    compases = int(np.ceil((total - t0) / (4 * negra))) + 1
    entrada = min(total * 0.15, 1.2)  # los primeros golpes suaves
    for c in range(compases):
        tc = t0 + c * 4 * negra
        acorde = PROG[c % 4]
        for k in range(8):  # corcheas
            t = tc + k * corchea
            if t < -0.05 or t >= total: continue
            suave = 0.55 if t < entrada else 1.0
            if k % 2 == 0: place(pistas["bombo"], pan(bombo(r, 0.9 * suave), 0), max(0, t))
            if k in (2, 6): place(pistas["palma"], pan(palma(r, 0.7 * suave), 0.05), max(0, t))
            place(pistas["hat"], pan(hat(r, (0.42 if k % 2 else 0.25) * suave, abierto=(k == 7)), 0.25), max(0, t))
            if k % 2 == 0:
                place(pistas["bajo"], pan(bajo(M2F(RAIZ[c % 4] + (12 if k == 6 else 0)), corchea * 1.6, 0.6 * suave), -0.05), max(0, t))
            nota = acorde[(k * 2) % 3] + 12 + (12 if k in (3, 7) else 0)
            place(pistas["arpegio"], pan(I.pluck(M2F(nota), 0.35 * suave, r, dur=0.5, bright=0.7), 0.3 if k % 2 else -0.3), max(0, t))
        if tc + 4 * negra > 0:
            place(pistas["pad"], I.pad([M2F(m) for m in acorde], 4 * negra * 0.98, 0.35, r, att=0.4, rel=0.6), max(0, tc))
    # golpe en los eventos fuertes que cayeron en la rejilla (el «impacto» de las transiciones)
    for t, p in zip(ts, ps):
        if p >= 2 and t > 0.3:
            q = round((t - fase) / corchea) * corchea + fase
            if abs(q - t) * FPS <= 2: place(pistas["impacto"], pan(impacto(r, 0.6), 0), q)
    NIVEL = {"bombo": -8, "palma": -14, "hat": -20, "bajo": -11, "pad": -17, "arpegio": -18, "impacto": -12}
    mezcla = np.zeros((2, N))
    for k, x in pistas.items():
        if not np.any(x): continue
        L = integrated(x)
        if np.isfinite(L): mezcla += x * dbg(-20 + NIVEL[k] + 8 - L)
    sala = make_ir(0.9, 5, pre=0.01, hf=1.5)
    mezcla = mezcla + 0.18 * convolve_st(mezcla.mean(0), sala)[:, :N]
    mezcla = fades(hp(mezcla, 30, 2), 0.02, 1.2)
    L = integrated(mezcla)
    mezcla *= dbg(-18 - L) if np.isfinite(L) else 1
    write_wav(salida, mezcla)
    return {"bpm": round(bpm, 2), "fase": round(fase, 3), "acierto_corcheas": round(a * 100, 1), "archivo": salida}


def golpes_de(ruta):
    raw = subprocess.run([FF, "-v", "error", "-i", ruta, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32)
    f, t, Z = signal.stft(a, 22050, nperseg=1024, noverlap=768)
    M = np.log1p(np.abs(Z) * 100)
    fl = np.maximum(0, np.diff(M, axis=1)).sum(0)
    fl = np.clip(fl - np.convolve(fl, np.ones(40) / 40, "same"), 0, None)
    pk, _ = signal.find_peaks(fl, height=np.percentile(fl, 85), distance=6)
    return t[1:][pk], len(a) / 22050


def alinear(eventos, musica, max_inicio=12.0):
    ts = np.array([e["t"] for e in eventos], float)
    ps = np.array([float(e.get("peso", 1)) for e in eventos])
    golpes, dur = golpes_de(musica)
    mejor = (0.0, 0.0)
    for ini in np.arange(0, max(0.01, min(max_inicio, dur - (ts.max() if len(ts) else 0) - 0.5)), 1 / FPS / 2):
        a = acierto(ts, ps, golpes - ini)
        if a > mejor[0]: mejor = (a, float(ini))
    return {"inicio": round(mejor[1], 3), "acierto": round(mejor[0] * 100, 1)}


if __name__ == "__main__":
    modo = sys.argv[1]
    ev = json.load(open(sys.argv[2]))
    if modo == "generar": print(json.dumps(generar(ev, float(sys.argv[3]), sys.argv[4])))
    else: print(json.dumps(alinear(ev, sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 12.0)))
