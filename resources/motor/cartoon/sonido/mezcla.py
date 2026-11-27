# Sonido del estilo «Cartoon 3D» (skill claude-animated-shorts, paso 8): la tabla de eventos del corto → efectos
# sintetizados + una partitura original de banda (marcha cómica) bajada bajo la voz → mezcla.
# Es el sfx.py / music.py / mix.py de la skill generalizados: allí la tabla salía del puente (timeline.py); aquí la
# escribe el montaje (plan.json) con los eventos de la historia (flash, golpes, glides) y los de cartoon/sonido.json.
#
# Mezcla estándar de la skill: voz sin tocar; música +3 dB (cama a -10 LU de la voz en cada sección) con ducking de
# -3 dB mientras se habla (la llave son las palabras, no el audio); efectos -6 dB bajo su nivel «ingenuo»; los
# ambientes no se reducen. Máster a -15 LUFS integrados con limitador propio (4x sobremuestreo, <= -1 dBTP),
# duración exacta, 48 kHz, estéreo, 24 bits. Escribe mezcla.wav, pista_voz/musica/efectos.wav, cues.md e informe.json.
#
# Uso: python mezcla.py plan.json
#   plan.json: {"total": s, "voz": "voz.wav" | null, "palabras": [{w,s,e}], "salida": carpeta,
#               "eventos": [{"t": s, "tipo": "whoosh", "nivel"?: LU, "pan"?: -1..1, "dur"?: s}],
#               "musica": [{"desde": s, "hasta": s, "estilo": "tutti|marcha|tension|suave|vals|paseo|silencio", "nivel"?: LU}],
#               "ambiente": [{"desde": s, "hasta": s, "tipo": "dia|dorado|agua|grillos|brisa|ciudad", "nivel"?: LU}],
#               "tono"?: "Bb", "bpm"?: 120, "semilla"?: 1831}
import json
import math
import os
import subprocess
import sys
import time

import numpy as np
from scipy import ndimage, signal

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dsp import (SR, ns, tt, rng, dbg, lp, hp, bp, pan, st, place, fades, widen, make_ir, convolve_st, integrated,
                 momentary, momentary_max, short_term, lra, true_peak, read_wav, write_wav, colored, smooth_noise)
import instruments as I
import sfx_gen as G

TARGET_LUFS = -15.0
CEIL_DBTP = -1.2
DUCK_DB = -6.0
SFX_DB = -6.0
MAX_MUSIC_REL_LU = -12.0
MUSIC_TARGET = {"tutti": -13.5, "marcha": -14.0, "tension": -14.0, "suave": -16.0, "vals": -15.5, "paseo": -15.0}


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ================================================================ efectos (las piezas del sfx.py de la skill)
def _flash(r):
    dur = 0.75
    y = G.whoosh(dur, r, 0.33, 500, 4200, 0.9, 0.09, 0.4)
    t = tt(dur)
    boom = np.where(t > 0.33, np.exp(-(t - 0.33) / 0.12) * np.sin(2 * np.pi * 62 * (t - 0.33)), 0) * 0.8
    return widen(y + boom, r, 12, 0.9), 0.33


def _golpe(r):
    d = 0.6
    t = tt(d)
    boom = np.exp(-t / 0.09) * np.sin(2 * np.pi * 58 * t * (1 + 0.4 * np.exp(-t / 0.02))) * 1.2
    y = G.push_thump(r)
    out = np.zeros(ns(d))
    out[: len(y)] += y
    return out + boom, 0.0


def _murmur(dur, r, voices=8):
    n = ns(dur)
    out = np.zeros((2, n))
    for v in range(voices):
        kind = r.uniform()
        base, scale = ((r.uniform(95, 140), r.uniform(0.95, 1.05)) if kind < 0.45 else
                       (r.uniform(175, 235), r.uniform(1.12, 1.2)) if kind < 0.85 else (r.uniform(260, 330), r.uniform(1.25, 1.35)))
        y = G.babble(dur, r, base, scale, r.uniform(3.6, 4.8), r.uniform(0.55, 0.8), fmax=3400)
        out += pan(lp(y, r.uniform(2200, 3600), 1) * r.uniform(0.3, 1.0), r.uniform(-0.85, 0.85))
    return fades(out, 0.25, 0.8)


def _cheer(dur, r):
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for v in range(26):
        kid = v % 6 == 5
        base = r.uniform(270, 340) if kid else (r.uniform(105, 160) if v % 2 else r.uniform(180, 250))
        scale = 1.3 if kid else (1.0 if v % 2 else 1.15)
        h = G.hurrah(r, base * r.uniform(0.97, 1.05), scale, kid)
        place(out, pan(lp(h, 4000, 1) * r.uniform(0.35, 1.0), r.uniform(-0.9, 0.9)), r.uniform(0.15, min(1.1, dur * 0.4)))
    env = np.interp(t, [0, 0.4, 1.0, 1.9, max(2.0, dur)], [0.0, 0.5, 1.0, 0.75, 0.0])
    out += G.applause(dur, r, 40, env) * 0.9
    return fades(out, 0.05, 0.5)


def _grupo(r, fn, n, spread=0.18, dur=0.9):
    out = np.zeros((2, ns(dur)))
    for v in range(n):
        place(out, pan(fn(r, v) * r.uniform(0.45, 1.0), r.uniform(-0.85, 0.85)), abs(r.normal(0.04, spread / 2)))
    return out


def _salpicones(r):
    out = np.zeros((2, ns(2.8)))
    for k, (p, g, dt) in enumerate([(0.0, 1.0, 0.0), (-0.55, 0.75, 0.025), (0.5, 0.7, 0.04), (-0.3, 0.55, 0.06)]):
        s = G.splash_big(r)
        place(out, pan((lp(s, 9000, 1) if k else s) * g, p), dt)
    return out


def _pasos(dur, r, rate=2.0):
    out = np.zeros((2, ns(dur + 0.4)))
    k = 0
    while k / rate < dur:
        place(out, pan(G.stroll_step(r, r.uniform(0.3, 0.7)) * r.uniform(0.7, 1.0), r.uniform(-0.2, 0.2)), k / rate + r.normal(0, 0.008))
        k += 1
    return out


def _marcha(dur, r, rate=2.0, fuerza=1.0):
    """una columna marcando el paso: una pisada de muchas botas a la vez en cada paso (column_stomp de la skill)"""
    out = np.zeros((2, ns(dur + 0.7)))
    for k in range(int(dur * rate) + 1):
        x, pre = G.column_stomp(r, fuerza, k % 2)
        place(out, x, k / rate - pre)
    return out


def _amb_dia(dur, r, rio=0.5):
    n = ns(dur)
    x = G.breeze(dur, r, 1.0, 0.15, 850)
    x += st(bp(colored(n, r, 0.8), 180, 1800, 1) * rio * (0.8 + 0.2 * smooth_noise(n, r, 0.3)))
    x += pan(G.bird_chirps(dur, r, 0.45, "sparrow") * 0.08, 0.5)
    x += pan(G.bird_chirps(dur, r, 0.3, "sparrow") * 0.05, -0.6)
    return fades(x, 0.4, 0.6)


def _amb_dorado(dur, r):
    n = ns(dur)
    x = G.breeze(dur, r, 0.7, 0.1, 650)
    x += st(lp(bp(colored(n, r, 0.8), 150, 1400, 1), 1200) * 0.35)
    x += pan(G.bird_chirps(dur, r, 0.35, "blackbird") * 0.06, -0.5)
    x += pan(G.bird_chirps(dur, r, 0.25, "blackbird") * 0.04, 0.6)
    x += widen(G.crickets(dur, r, 3) * 0.008, r, 9, 1.0)
    return fades(x, 0.5, 0.4)


# tipo -> (generador(r, dur) -> (señal, ancla s), nivel ingenuo LU respecto de la voz, clase, descripción)
EFECTOS = {
    "whoosh": (lambda r, d: (G.whoosh(0.6, r, 0.3, 350, 2200, 0.8, 0.25, 0.15), 0.3), -14, "event", "barrido de cámara"),
    "whoosh-corto": (lambda r, d: (G.whoosh(0.35, r, 0.12, 500, 3000, 0.8, 0.12, 0.2), 0.12), -16, "event", "barrido rápido"),
    "flash": (lambda r, d: _flash(r), -8, "event", "flash blanco tras el gancho"),
    "golpe": (lambda r, d: _golpe(r), -8, "event", "impacto (KICKS)"),
    "martillo": (lambda r, d: (G.hammer_hit(r), 0.0), -9, "event", "martillazo"),
    "marcha": (lambda r, d: (_marcha(d or 2.0, r), 0.0), -12, "event", "columna marcando el paso (2 pasos/s)"),
    "paso": (lambda r, d: (G.stroll_step(r), 0.0), -18, "event", "un paso"),
    "pasos": (lambda r, d: (_pasos(d or 2.0, r), 0.0), -20, "event", "pasos al caminar"),
    "chapuzon": (lambda r, d: (_salpicones(r), 0.0), -4, "event", "caída al agua"),
    "crujido": (lambda r, d: (G.creak(d or 0.8, r), 0.0), -14, "event", "crujido de madera"),
    "madera-rompe": (lambda r, d: (G.wood_crack(r), 0.0), -4, "event", "madera que se parte"),
    "metal-rompe": (lambda r, d: (G.bolt_snap(r), 0.0), 0, "event", "pieza de metal que salta"),
    "cadena": (lambda r, d: (G.chain_groan(d or 1.2, r, 0.5, 1.0, 22, 34), 0.0), -6, "event", "cadena que gime"),
    "tintineo": (lambda r, d: (G.clink(r), 0.0), -14, "event", "tintineo metálico"),
    "traqueteo": (lambda r, d: (G.rattle(d or 0.5, r), 0.0), -14, "event", "traqueteo"),
    "oof": (lambda r, d: (G.oof(r, "oof"), 0.0), -6, "event", "quejido de golpe"),
    "oofs": (lambda r, d: (_grupo(r, lambda rr, v: G.oof(rr, ["oof", "ugh", "oh", "ow"][v % 4]), 10), 0.0), -6, "event", "quejidos de varios"),
    "whoa": (lambda r, d: (G.whoa(r), 0.0), -8, "event", "«¡uoh!» de sorpresa"),
    "whoas": (lambda r, d: (_grupo(r, lambda rr, v: G.whoa(rr, dur=rr.uniform(0.35, 0.5)), 9, dur=0.75), 0.0), -8, "event", "sorpresa de varios"),
    "hurra": (lambda r, d: (_cheer(d or 3.4, r), 0.0), -8, "event", "vítores y aplausos"),
    "aplausos": (lambda r, d: (G.applause(d or 2.5, r), 0.0), -12, "event", "aplausos"),
    "murmullo": (lambda r, d: (_murmur(d or 3.0, r), 0.0), -18, "event", "murmullo de gente"),
    "columpio": (lambda r, d: (G.swing_squeak(r), 0.12), -12, "event", "chirrido de columpio"),
    "empujon": (lambda r, d: (G.push_thump(r), 0.0), -10, "event", "empujón"),
    # ambientes (no se reducen -6 dB)
    "dia": (lambda r, d: (_amb_dia(d, r), 0.0), -30, "bed", "aire de día: brisa, río, gorriones"),
    "dorado": (lambda r, d: (_amb_dorado(d, r), 0.0), -29, "bed", "atardecer: brisa suave, mirlos, grillos"),
    "agua": (lambda r, d: (G.water_bed(d, r, 1.0, 0.9), 0.0), -19, "bed", "agua alrededor"),
    "grillos": (lambda r, d: (widen(G.crickets(d, r, 3), r, 9, 1.0), 0.0), -32, "bed", "noche con grillos"),
    "brisa": (lambda r, d: (G.breeze(d, r, 1.0, 0.18, 900), 0.0), -30, "bed", "brisa"),
    "ciudad": (lambda r, d: (_amb_dia(d, r, 0.2) + _murmur(d, r, 6) * 0.25, 0.0), -28, "bed", "pueblo: brisa, gorriones, gente lejos"),
}


def efectos(plan, v_ref, N, total):
    out = np.zeros((2, N))
    send = np.zeros(N)
    R = rng(int(plan.get("semilla", 1831)))
    cues = []
    lista = [dict(e, clase="event") for e in plan.get("eventos", [])]
    lista += [{"t": a["desde"], "tipo": a["tipo"], "dur": a["hasta"] - a["desde"], "nivel": a.get("nivel")} for a in plan.get("ambiente", [])]
    for e in sorted(lista, key=lambda x: x["t"]):
        tipo = e["tipo"]
        if tipo not in EFECTOS:
            cues.append((e["t"], tipo, "✘ tipo desconocido, no suena"))
            continue
        gen, ingenuo, clase, desc = EFECTOS[tipo]
        r = rng(int(R.integers(1 << 30)))
        x, ancla = gen(r, e.get("dur"))
        x = np.asarray(x, float)
        x = pan(x, float(e.get("pan", 0.0))) if x.ndim == 1 else x
        nivel = (e["nivel"] if e.get("nivel") is not None else ingenuo) + (SFX_DB if clase == "event" else 0.0)
        cur = momentary_max(x) if clase == "event" else integrated(x)
        if np.isfinite(cur):
            x = x * dbg(v_ref + nivel - cur)
        t0 = e["t"] - ancla
        place(out, x, t0)
        if clase == "event":
            G._place_mono(send, 0.12 * x.mean(0), t0)
        cues.append((e["t"], tipo, f"{desc} · {nivel:+.1f} LU" + (f" · {e['dur']:.1f} s" if e.get("dur") else "")))
    valle = make_ir(1.1, 77, pre=0.01, hf=1.6, early=[(0.09, 0.45, -0.5), (0.14, 0.3, 0.6), (0.23, 0.2, -0.2)])
    out += 0.55 * convolve_st(send, valle)[:, :N] if np.any(send) else 0
    out = hp(out, 25, 2)
    end = ns(max(0.0, total - 0.12))
    out[:, end:] *= np.linspace(1, 0, N - end)[None, :] ** 2
    return out, cues


# ================================================================ banda (el music.py de la skill: tema original, Bb mayor)
THEME = [
    (1, 0, 1, 82), (1, 1, .75, 82), (1, 1.75, .25, 84), (1, 2, 1, 86), (1, 3, 1, 82),
    (2, 0, 1, 77), (2, 1, .5, 79), (2, 1.5, .5, 81), (2, 2, 1, 82), (2, 3.5, .5, 77),
    (3, 0, .75, 79), (3, .75, .25, 81), (3, 1, .5, 82), (3, 1.5, .5, 79), (3, 2, 1, 87), (3, 3, .5, 86), (3, 3.5, .5, 84),
    (4, 0, 2, 84), (4, 3.5, .5, 77),
    (5, 0, 1, 82), (5, 1, .75, 82), (5, 1.75, .25, 84), (5, 2, 1, 86), (5, 3, 1, 89),
    (6, 0, .5, 87), (6, .5, .5, 86), (6, 1, .5, 84), (6, 1.5, .5, 82), (6, 2, 1, 81), (6, 3, .5, 82), (6, 3.5, .5, 84),
    (7, 0, .75, 86), (7, .75, .25, 84), (7, 1, .5, 82), (7, 1.5, .5, 81), (7, 2, 1, 79), (7, 3, 1, 84),
    (8, 0, 1, 82), (8, 1, .5, 77), (8, 1.5, .5, 74), (8, 2, 1, 70),
]
CHB = {1: ["Bb"] * 4, 2: ["F", "F", "Bb", "Bb"], 3: ["Cm", "Cm", "Eb", "Eb"], 4: ["F7"] * 4, 5: ["Bb"] * 4,
       6: ["Eb", "Eb", "F", "F"], 7: ["Gm", "Gm", "Cm", "F7"], 8: ["Bb"] * 4}
CH = {
    "Bb": dict(oom=(34, 41), pah=[53, 58, 62], hi=[58, 62, 65]),
    "F": dict(oom=(41, 36), pah=[53, 57, 60], hi=[57, 60, 65]),
    "F7": dict(oom=(41, 36), pah=[51, 57, 60], hi=[57, 60, 63]),
    "Cm": dict(oom=(36, 43), pah=[55, 60, 63], hi=[60, 63, 67]),
    "Eb": dict(oom=(39, 46), pah=[55, 58, 63], hi=[58, 63, 67]),
    "Gm": dict(oom=(43, 38), pah=[55, 58, 62], hi=[58, 62, 67]),
}
SN = {"light": [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 1, 1],
      "march": [3, 0, 1, 1, 2, 0, 1, 0, 3, 0, 1, 1, 2, 0, 1, 0],
      "drive": [2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1]}
TONOS = {"Bb": 0, "B": 1, "C": 2, "Db": 3, "D": 4, "Eb": 5, "E": 6, "F": -5, "Gb": -4, "G": -3, "Ab": -2, "A": -1}
TARGET = {"whistle": 0.0, "fife": -3.0, "glock": -6.0, "tuba": -2.5, "pah": -7.5, "snare": -5.5, "cymbal": -11.0, "stab": -3.0,
          "timpani": -5.0, "pad": -3.5, "vibes": -2.0, "musicbox": -1.5, "pluck": -4.0, "brush": -13.0, "triangle": -15.0}
SENDS = {"whistle": 0.0, "fife": 0.16, "glock": 0.22, "tuba": 0.10, "pah": 0.18, "snare": 0.13, "cymbal": 0.16, "stab": 0.16,
         "timpani": 0.18, "pad": 0.25, "vibes": 0.26, "musicbox": 0.26, "pluck": 0.18, "brush": 0.12, "triangle": 0.25}
F = I.m2f


class Banda:
    def __init__(self, N, semilla, tr=0):
        self.N, self.tr, self.R = N, tr, rng(semilla)
        self.pistas = {k: np.zeros((2, N)) for k in TARGET}

    def r(self):
        return rng(int(self.R.integers(1 << 30)))

    def add(self, name, x, t, p=0.0, g=1.0):
        place(self.pistas[name], pan(x, p) if np.ndim(x) == 1 else x, t, g)

    def oompah(self, t_bar, chords, Q, vel=0.6, bounce=False, pah=True):
        for beat in range(4):
            c = CH[chords[beat]]
            t = t_bar + beat * Q
            if bounce:
                lo = c["oom"][0] if c["oom"][0] >= 36 else c["oom"][0] + 12
                self.add("tuba", I.brass(F(lo + self.tr), 0.2, vel, self.r(), "tuba", scoop=-30), t, -0.1)
                self.add("tuba", I.brass(F(lo + 12 + self.tr), 0.16, vel * 0.85, self.r(), "tuba", scoop=-45), t + Q / 2, -0.1)
            else:
                m = c["oom"][beat % 2]
                self.add("tuba", I.brass(F(m + self.tr), 0.3, vel * (1.0 if beat in (0, 2) else 0.88), self.r(), "tuba"), t, -0.1)
            if pah:
                for k, m in enumerate(c["pah"]):
                    self.add("pah", I.brass(F(m + self.tr), 0.15, vel * 0.7, self.r(), "horn", scoop=-12), t + Q / 2 + 0.004 * k, 0.32 - 0.12 * k)

    def caja(self, t_bar, pat, vel, Q, cres=0.0):
        for s in range(16):
            v = SN[pat][s]
            if not v:
                continue
            vv = vel * (1 + cres * s / 16) * {1: 0.5, 2: 0.9, 3: 0.95}[v] * self.R.uniform(0.93, 1.05)
            if v == 3:
                self.add("snare", I.snare(vv * 0.4, self.r()), t_bar + s * Q / 4 - 0.026, 0.05)
            self.add("snare", I.snare(vv, self.r()), t_bar + s * Q / 4 + self.R.normal(0, 0.002), 0.05)

    def redoble(self, t0, t1, v0, v1):
        for t, v in I.snare_roll(t0, t1, v0, v1, self.r()):
            self.add("snare", I.snare(v, self.r(), dur=0.14, buzz=True), t, 0.05)

    def melodia(self, name, t_bar, bar, Q, vel, fn, p=0.0, swing=False, late=0.0, transpose=0):
        for (b, beat, d, m) in THEME:
            if b != bar:
                continue
            bb = beat
            if swing:
                fl = math.floor(beat); fr_ = beat - fl
                bb = fl + (2 / 3 if fr_ in (0.5, 0.75) else (1 / 3 if fr_ == 0.25 else fr_))
            t, dd, mm = t_bar + bb * Q + late, d * Q, m + transpose + self.tr
            if fn == "glock": x = I.glock(F(mm), vel * self.R.uniform(0.92, 1.05), self.r())
            elif fn == "fife": x = I.fife(F(mm), dd * 0.9, vel * self.R.uniform(0.94, 1.04), self.r())
            elif fn == "vibes": x = I.vibes(F(mm), vel * self.R.uniform(0.92, 1.05), self.r(), dur=max(1.2, dd + 0.8), damp=dd + 0.35)
            else: x = I.musicbox(F(mm), vel * self.R.uniform(0.92, 1.05), self.r())
            self.add(name, x, t, p)

    def seccion(self, estilo, a, b, Q, compas0):
        """llena [a, b) con un estilo; los compases siguen el tema (8 compases) desde compas0"""
        bar_len = 4 * Q
        nb = max(1, int(math.ceil((b - a) / bar_len - 0.05)))
        notas = []
        for k in range(nb):
            tb = a + k * bar_len
            if tb >= b - 0.05:
                break
            bar = (compas0 + k) % 8 + 1
            ch = CHB[bar]
            if estilo == "tutti":
                self.melodia("fife", tb, bar, Q, 0.62, "fife", 0.1)
                self.melodia("glock", tb, bar, Q, 0.5, "glock", -0.35, transpose=12)
                self.oompah(tb, ch, Q, 0.68)
                self.caja(tb, "march", 0.62, Q)
                if k == 0: self.add("cymbal", I.cymbal(0.45, self.r()), tb, 0.0)
            elif estilo == "marcha":
                self.melodia("glock", tb, bar, Q, 0.45, "glock", -0.35, transpose=12)
                self.oompah(tb, ch, Q, 0.6)
                self.caja(tb, "light", 0.5, Q)
            elif estilo == "tension":
                tch = ["F7"] * 4 if k % 2 else ["Cm"] * 4
                self.oompah(tb, tch, Q, 0.55 + 0.05 * min(k, 4), bounce=True, pah=False)
                self.caja(tb, "drive", 0.45 + 0.05 * min(k, 5), Q, cres=0.3)
                self.add("timpani", I.timpani(F(41 + self.tr), 0.5 + 0.06 * min(k, 5), self.r()), tb, 0.0)
            elif estilo == "suave":
                if k % 2 == 0:
                    self.melodia("vibes", tb, bar, Q, 0.5, "vibes", -0.2)
                self.add("pad", I.pad([F(m + self.tr) for m in CH[ch[0]]["hi"]], bar_len * 0.95, 0.4, self.r()), tb, 0.0)
            elif estilo == "vals":
                self.melodia("musicbox", tb, bar, Q, 0.55, "musicbox", 0.15)
                for beat in range(4):
                    c = CH[ch[beat]]
                    self.add("pluck", I.pluck(F(c["oom"][0] + 12 + self.tr), 0.7 if beat == 0 else 0.45, self.r(), dur=0.6), tb + beat * Q, -0.05)
            elif estilo == "paseo":
                self.melodia("vibes", tb, bar, Q, 0.6, "vibes", -0.25, swing=True, late=0.025)
                for beat in range(4):
                    c = CH[ch[beat]]
                    self.add("pluck", I.pluck(F(c["oom"][beat % 2] + 12 + self.tr), 0.85, self.r(), dur=0.9), tb + beat * Q, -0.05)
                    self.add("brush", I.brush(0.55 if beat % 2 else 0.35, self.r(), dur=0.42, swish=True), tb + beat * Q - 0.05, 0.1)
        return nb

    def remate(self, t):
        for m in [46, 53, 58, 62, 65]:
            self.add("stab", I.brass(F(m + self.tr), 0.2, 0.8, self.r(), "stab", scoop=-15), t, (m - 56) / 20)
        self.add("tuba", I.brass(F(34 + self.tr), 0.25, 0.8, self.r(), "tuba"), t, -0.1)
        self.add("glock", I.glock(F(94 + self.tr), 0.6, self.r()), t, -0.35)

    def render(self, ref=-20.0):
        hall = make_ir(1.5, 7, pre=0.018, hf=1.4)
        dry, wet = np.zeros((2, self.N)), np.zeros((2, self.N))
        for k, x in self.pistas.items():
            if not np.any(x):
                continue
            x = x * dbg(ref + TARGET[k] - integrated(x))
            dry += x
            wet += SENDS[k] * x
        out = dry + 0.7 * convolve_st(wet.mean(0), hall)[:, :self.N]
        return hp(out, 30, 2)


def musica(plan, N, total):
    secs = [s for s in plan.get("musica", []) if s["hasta"] > s["desde"]]
    if not any(s["estilo"] != "silencio" for s in secs):
        return np.zeros((2, N)), [], []
    Q = 60.0 / float(plan.get("bpm", 120))
    banda = Banda(N, int(plan.get("semilla", 1831)), TONOS.get(plan.get("tono", "Bb"), 0))
    cues, compas = [], 0
    for s in secs:
        if s["estilo"] == "silencio":
            cues.append((s["desde"], "silencio", "la música se calla"))
            continue
        n = banda.seccion(s["estilo"], s["desde"], s["hasta"], Q, compas)
        compas += n
        cues.append((s["desde"], s["estilo"], f"{n} compases a {60 / Q:.0f} bpm"))
    ultima = [s for s in secs if s["estilo"] != "silencio"][-1]
    if ultima["hasta"] >= total - 1.5:
        banda.remate(max(0.0, total - 0.9))
        cues.append((total - 0.9, "remate", "acorde final sobre la última palabra"))
    out = banda.render()
    # cada sección suena solo en su tramo (corte limpio en los silencios), cola de 0,4 s al final
    mask = np.zeros(N)
    for s in secs:
        if s["estilo"] == "silencio":
            continue
        a, b = ns(s["desde"]), min(N, ns(s["hasta"] + 0.35))
        mask[a:b] = 1.0
    mask = ndimage.uniform_filter1d(mask, ns(0.05), mode="nearest")
    return out * mask[None, :], cues, secs


# ================================================================ mezcla (el mix.py de la skill)
def speech_spans(words, merge=0.3):
    sp = []
    for w in words:
        s, e = float(w["s"]), float(w["e"])
        if sp and s - sp[-1][1] < merge:
            sp[-1][1] = max(sp[-1][1], e)
        else:
            sp.append([s, e])
    return sp


def duck_db(spans, N, total, depth=DUCK_DB, pre=0.08, post=0.12, att=0.07, rel=0.45):
    ctrl = 1000
    nc = int(total * ctrl) + 2
    va = np.zeros(nc)
    for s, e in spans:
        va[max(0, int((s - pre) * ctrl)): int((e + post) * ctrl)] = 1.0
    ka, kr = 1 - np.exp(-1 / (att * ctrl)), 1 - np.exp(-1 / (rel * ctrl))
    env = np.zeros(nc)
    e = 0.0
    for i in range(nc):
        tgt = va[i]
        e += (tgt - e) * (ka if tgt > e else kr)
        env[i] = e
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, depth * env)


def limiter(x, ceil_db=CEIL_DBTP, look=0.003, rel=0.08):
    c = dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    La = max(1, ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest")
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        kr = 1 - np.exp(-1 / (rel * SR))
        gap = ns(rel * 8)
        brk = np.flatnonzero(np.diff(idx) > gap)
        starts = np.concatenate([[idx[0]], idx[brk + 1]])
        ends = np.concatenate([idx[brk], [idx[-1]]])
        for a, b_ in zip(starts, ends):
            e = min(n, b_ + gap)
            seg = g1[a:e]
            out = np.empty(len(seg))
            g = 1.0
            for k in range(len(seg)):
                g = min(seg[k], g + (1 - g) * kr)
                out[k] = g
            g2[a:e] = out
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return x * g3[None, :], g3


def lufs(x):
    v = integrated(x)
    return v if np.isfinite(v) else -99.0


def cargar_voz(path, N):
    ff = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"
    raw = subprocess.run([ff, "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    v = np.frombuffer(raw, np.float32).astype(np.float64)
    out = np.zeros(N)
    out[: min(N, len(v))] = v[:N]
    return st(out)


def main():
    plan = json.load(open(sys.argv[1], encoding="utf-8"))
    total = float(plan["total"])
    N = ns(total)
    salida = plan["salida"]
    os.makedirs(salida, exist_ok=True)
    words = plan.get("palabras", [])
    t0 = time.time()
    v = cargar_voz(plan["voz"], N) if plan.get("voz") else np.zeros((2, N))
    v_ref = lufs(v) if np.any(v) else -23.0
    log(f"voz: {v_ref:.2f} LUFS")

    m_raw, cues_m, secs = musica(plan, N, total)
    curva = np.zeros(N)
    niveles = {}
    for s in secs:
        if s["estilo"] == "silencio":
            continue
        seg = slice(ns(s["desde"]), min(N, ns(s["hasta"])))
        Lm, Lv = lufs(m_raw[:, seg]), lufs(v[:, seg])
        Lv = Lv if Lv > -70 else v_ref
        objetivo_raw = s.get("nivel") if s.get("nivel") is not None else MUSIC_TARGET.get(s["estilo"], -14.0)
        objetivo = min(float(objetivo_raw), MAX_MUSIC_REL_LU)
        g = (Lv + objetivo - Lm) if Lm > -70 else 0.0
        curva[seg.start:min(N, ns(s["hasta"] + 0.35))] = g
        niveles[f"{s['estilo']} {s['desde']:.2f}"] = round(g, 2)
    curva = ndimage.uniform_filter1d(curva, ns(0.4), mode="nearest")
    m = m_raw * dbg(curva)[None, :]
    if words and np.any(v):
        m = m * dbg(duck_db(speech_spans(words), N, total))[None, :]
    log("música", f"{lufs(m):.2f} LUFS")

    s_st, cues_e = efectos(plan, v_ref, N, total)
    log("efectos", f"{lufs(s_st):.2f} LUFS")

    mix0 = v + m + s_st
    G_ = TARGET_LUFS - lufs(mix0)
    for it in range(5):
        y, g3 = limiter(mix0 * dbg(G_))
        L = lufs(y)
        if abs(L - TARGET_LUFS) < 0.02:
            break
        G_ += TARGET_LUFS - L
    y = fades(y, 0.0, 0.03)
    v_out = v * dbg(G_)
    m_out = m * dbg(G_)
    s_out = s_st * dbg(G_)
    write_wav(os.path.join(salida, "mezcla.wav"), y)
    write_wav(os.path.join(salida, "pista_voz.wav"), v_out)
    write_wav(os.path.join(salida, "pista_musica.wav"), m_out)
    write_wav(os.path.join(salida, "pista_efectos.wav"), s_out)
    I_, TP, LRA = lufs(y), true_peak(y), lra(y)
    voz_final = lufs(v_out)
    musica_final = lufs(m_out)
    musica_bajo_voz = musica_final
    margen_voz_musica = None
    if np.any(v_out) and np.any(m_out):
        mask = np.zeros(N, dtype=bool)
        for s_t, e_t in speech_spans(words):
            mask[max(0, ns(s_t)):min(N, ns(e_t))] = True
        if mask.sum() >= ns(0.4):
            v_habla = lufs(v_out[:, mask])
            m_habla = lufs(m_out[:, mask])
        else:
            v_habla, m_habla = voz_final, musica_final
        if m_habla > -70:
            musica_bajo_voz = m_habla
            if v_habla > -70:
                margen_voz_musica = round(v_habla - m_habla, 2)
    informe = {"lufs": round(I_, 2), "picoReal": round(TP, 2), "lra": round(LRA, 2), "ganancia": round(G_, 2), "voz": round(v_ref, 2),
               "vozFinal": round(voz_final, 2), "musica": round(musica_final, 2), "musicaBajoVoz": round(musica_bajo_voz, 2),
               "margenVozMusica": margen_voz_musica, "efectos": round(lufs(s_out), 2), "niveles": niveles,
               "duracion": round(y.shape[1] / SR, 3), "eventos": len(cues_e), "segundos": round(time.time() - t0, 1)}
    json.dump(informe, open(os.path.join(salida, "informe.json"), "w"), indent=1)
    margen_txt = f" · margen voz/música {margen_voz_musica:+.1f} LU" if margen_voz_musica is not None else ""
    lineas = ["# Hoja de sonido", "", f"Máster {informe['lufs']} LUFS · pico real {informe['picoReal']} dBTP · LRA {informe['lra']} LU{margen_txt}", "",
              "## Música", ""] + [f"- {t:6.2f} s · {n} · {d}" for t, n, d in cues_m] + ["", "## Efectos y ambientes", ""] + \
             [f"- {t:6.2f} s · {n} · {d}" for t, n, d in cues_e]
    open(os.path.join(salida, "cues.md"), "w", encoding="utf-8").write("\n".join(lineas) + "\n")
    log(json.dumps(informe))


if __name__ == "__main__":
    main()
