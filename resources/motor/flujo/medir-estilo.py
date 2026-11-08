# Mide un motion graphics con NÚMEROS (el método de la skill claude-animated-shorts aplicado a Flujo): sirve para
# medir las referencias y para medir nuestros renders con la misma vara.
#
# Uso: python medir-estilo.py <video.mp4> <carpeta-salida> [--mascara mascara.png] [--sin-ocr]
#   --mascara: PNG del tamaño del video (blanco = ignorar; p. ej. rótulos superpuestos en una pantalla filmada)
# Escribe <carpeta>/medidas.json y <carpeta>/medidas.md.
#
# Temas (todas las longitudes en % del lado corto del cuadro, los tiempos en segundos):
#   movimiento    velocidad de lo que se mueve (flujo óptico), quietud, duración y curva de cada movimiento (dónde está
#                 el pico de velocidad: <40 % = sale rápido y frena = ease-out), resortes (rebote al llegar)
#   cortes        cambios de escena, cuánto dura cada escena y cada transición, cortes secos
#   tipografía    (Vision OCR) alto de letra, palabras en pantalla, grosor del trazo, posición, alineación, mayúsculas,
#                 cuánto tiempo vive un texto
#   color         luma, contraste, saturación, % de acento, paleta dominante, fondo oscuro/claro, gradiente, grano,
#                 viñeta, brillo alrededor del acento
#   composición   ocupación, márgenes del contenido, centro de masa, número de elementos
#   ritmo         golpes del audio (flujo espectral), tempo, y a cuántos cuadros cae cada golpe visual del golpe sonoro
import json, os, subprocess, sys, tempfile
import numpy as np
import cv2
from scipy import ndimage, signal

FF = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"
FP = "/opt/homebrew/bin/ffprobe" if os.path.exists("/opt/homebrew/bin/ffprobe") else "ffprobe"
AQUI = os.path.dirname(os.path.abspath(__file__))


def pct(v, q):
    v = np.asarray(v, float)
    return float(np.percentile(v, q)) if len(v) else None


def resumen(v, n=3):
    v = [x for x in v if x is not None and np.isfinite(x)]
    if not v: return None
    return {"p10": round(pct(v, 10), n), "p50": round(pct(v, 50), n), "p90": round(pct(v, 90), n), "n": len(v)}


def leer(vid, ancho):
    info = json.loads(subprocess.run([FP, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate:format=duration", "-of", "json", vid], capture_output=True, text=True).stdout)
    s = info["streams"][0]
    w, h = int(s["width"]), int(s["height"])
    a, b = s["r_frame_rate"].split("/")
    fps = float(a) / float(b)
    W = ancho if w <= h else int(round(ancho * w / h / 2) * 2)
    W, H = (ancho, int(round(ancho * h / w / 2) * 2)) if w <= h else (int(round(ancho * w / h / 2) * 2), ancho)
    raw = subprocess.run([FF, "-v", "error", "-i", vid, "-vf", f"scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    return F, fps, (w, h), float(info["format"]["duration"])


# ───────────────────────── movimiento ─────────────────────────
def movimiento(F, fps, mask):
    n, H, W, _ = F.shape
    lado = min(H, W)
    G = [cv2.cvtColor(f, cv2.COLOR_RGB2GRAY) for f in F]
    vel95, velmed, movil, vecx, vecy, cambio = [], [], [], [], [], []
    ok = ~mask if mask is not None else np.ones((H, W), bool)
    for i in range(1, n):
        fl = cv2.calcOpticalFlowFarneback(G[i - 1], G[i], None, 0.5, 3, 15, 3, 5, 1.2, 0)
        m = np.hypot(fl[..., 0], fl[..., 1])[ok] / lado * 100  # % del lado corto por cuadro
        mov = m > 0.15
        # lo que MÁS se mueve (en motion graphics lo que se mueve suele ser pequeño: una palabra, un ícono)
        vel95.append(float(np.percentile(m, 99.5)))
        # cualquier cambio visible de píxel (fundidos, golpes de color, texto que se escribe), 0–255
        cambio.append(float(np.percentile(np.abs(G[i].astype(np.int16) - G[i - 1].astype(np.int16))[ok], 99.5)))
        velmed.append(float(np.median(m[mov])) if mov.mean() > 0.002 else 0.0)
        movil.append(float(mov.mean()))
        sel = (np.hypot(fl[..., 0], fl[..., 1]) / lado * 100 > 0.15) & ok
        vecx.append(float(fl[..., 0][sel].mean()) if sel.any() else 0.0)
        vecy.append(float(fl[..., 1][sel].mean()) if sel.any() else 0.0)
    v = np.array(vel95)
    # quieto: nada se desplaza más de 0,2 % del lado y ningún píxel cambia más de 8/255 (el grano no cuenta)
    quieto = (v < 0.2) & (np.array(cambio) < 8)
    tramos, ini = [], None
    for i, q in enumerate(list(quieto) + [False]):
        if q and ini is None: ini = i
        if not q and ini is not None: tramos.append((ini, i)); ini = None
    finales = [t for t in tramos if t[1] >= len(v) - 1]
    medios = [t for t in tramos if t[1] < len(v) - 1]
    # movimientos: tramos con velocidad > 0,6 %/cuadro; curva = posición del pico
    activo = ndimage.binary_closing(v > 0.6, iterations=1)
    lab, k = ndimage.label(activo)
    movs = []
    for j in range(1, k + 1):
        idx = np.where(lab == j)[0]
        if len(idx) < 4: continue
        seg = v[idx]
        pico = int(np.argmax(seg))
        # resorte: la dirección media se invierte en el último tercio
        dx, dy = np.array(vecx)[idx], np.array(vecy)[idx]
        d0 = np.array([dx[:max(1, pico + 1)].mean(), dy[:max(1, pico + 1)].mean()])
        cola = slice(int(len(idx) * 0.66), len(idx))
        d1 = np.array([dx[cola].mean(), dy[cola].mean()])
        resorte = bool(np.linalg.norm(d0) > 0.2 and np.dot(d0, d1) < -0.15 * np.linalg.norm(d0) * max(np.linalg.norm(d1), 1e-6))
        movs.append({"dur": len(idx) / fps, "pico": pico / max(1, len(idx) - 1), "vmax": float(seg.max()), "resorte": resorte})
    return {
        "velocidad_de_lo_que_mas_se_mueve": resumen(vel95),
        "cambio_visible_p995": resumen(cambio, 1),
        "velocidad_media_de_lo_que_se_mueve": resumen([x for x in velmed if x > 0]),
        "parte_de_la_imagen_en_movimiento": resumen(movil),
        "cuadros_quietos_pct": round(float(quieto.mean() * 100), 1),
        "tramo_quieto_max_s": round(max([(b - a) / fps for a, b in medios], default=0), 2),
        "tramos_quietos_s": resumen([(b - a) / fps for a, b in medios if b - a >= 3]),
        "reposo_final_s": round(sum((b - a) / fps for a, b in finales), 2),
        "movimientos_por_s": round(len(movs) / (len(v) / fps), 2),
        "duracion_movimiento_s": resumen([m["dur"] for m in movs]),
        "pico_de_velocidad_en_el_movimiento": resumen([m["pico"] for m in movs]),
        "ease_out_pct": round(100 * np.mean([m["pico"] < 0.4 for m in movs]), 1) if movs else None,
        "ease_in_out_pct": round(100 * np.mean([0.4 <= m["pico"] <= 0.6 for m in movs]), 1) if movs else None,
        "resorte_pct": round(100 * np.mean([m["resorte"] for m in movs]), 1) if movs else None,
        "velocidad_pico_movimiento": resumen([m["vmax"] for m in movs]),
        "_v": v.tolist(),
    }


# ───────────────────────── cortes y transiciones ─────────────────────────
def cortes(F, fps, mask):
    n = len(F)
    hs = []
    for f in F:
        hsv = cv2.cvtColor(f, cv2.COLOR_RGB2HSV)
        h = cv2.calcHist([hsv], [0, 1, 2], None if mask is None else (~mask).astype(np.uint8), [12, 6, 6], [0, 180, 0, 256, 0, 256])
        hs.append(cv2.normalize(h, h).flatten())
    d1 = np.array([cv2.compareHist(hs[i - 1], hs[i], cv2.HISTCMP_BHATTACHARYYA) for i in range(1, n)])
    borde = int(fps * 0.4)  # el fundido de entrada y el de salida no cuentan
    secos = [i for i in range(borde, len(d1) - borde) if d1[i] > 0.35 and d1[i] > 4 * np.median(d1[max(0, i - 8):i + 9]) + 0.05]
    # cambio de escena: lo que se ve a 0,5 s de distancia es otra cosa
    paso = max(1, int(round(fps * 0.5)))
    dl = np.array([cv2.compareHist(hs[max(0, i - paso)], hs[min(n - 1, i + paso)], cv2.HISTCMP_BHATTACHARYYA) for i in range(n)])
    pk, _ = signal.find_peaks(dl, height=0.3, distance=int(fps * 0.6))
    # cuánto dura la transición: el cambio acumulado de esa escena se reparte en estos cuadros (ancho del pico de la
    # diferencia cuadro a cuadro alrededor del cambio, a media altura)
    trans = []
    d1s = ndimage.uniform_filter1d(d1, 3)
    for p in pk:
        a0, b0 = max(0, p - paso), min(len(d1s), p + paso)
        seg = d1s[a0:b0]
        if len(seg) < 3: continue
        j = int(np.argmax(seg))
        w = signal.peak_widths(seg, [j], rel_height=0.5)[0][0]
        trans.append(max(1.0, w) / fps)
    bordes = [0] + [int(p) for p in pk] + [n]
    escenas = [(bordes[i + 1] - bordes[i]) / fps for i in range(len(bordes) - 1)]
    return {
        "cambios_de_escena": len(pk), "escena_dura_s": resumen(escenas), "cambios_por_10s": round(len(pk) / (n / fps) * 10, 2),
        "transicion_dura_s": resumen(trans), "cortes_secos": len(secos), "cortes_secos_t": [round(i / fps, 2) for i in secos][:20],
        "_escenas_t": [round(p / fps, 2) for p in pk],
    }


# ───────────────────────── color ─────────────────────────
def lab_de(rgb):
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32) * [100 / 255, 1, 1] - [0, 128, 128]


def kmeans(X, k, it=12, seed=0):
    r = np.random.default_rng(seed)
    C = X[r.choice(len(X), k, replace=False)]
    for _ in range(it):
        d = ((X[:, None, :] - C[None]) ** 2).sum(-1)
        a = d.argmin(1)
        for j in range(k):
            if (a == j).any(): C[j] = X[a == j].mean(0)
    return C, np.bincount(a, minlength=k) / len(X)


def color(F, fps, mask):
    idx = range(0, len(F), max(1, int(fps / 3)))
    filas, paleta = [], []
    for i in idx:
        f = F[i]
        ok = ~mask if mask is not None else np.ones(f.shape[:2], bool)
        y = ((f @ [0.2126, 0.7152, 0.0722]) / 255).astype(np.float32)
        L = lab_de(f)
        C = np.hypot(L[..., 1], L[..., 2])
        H, W = y.shape
        b = max(2, int(min(H, W) * 0.06))
        borde = np.concatenate([y[:b].ravel(), y[-b:].ravel(), y[:, :b].ravel(), y[:, -b:].ravel()])
        bordeRGB = np.concatenate([f[:b].reshape(-1, 3), f[-b:].reshape(-1, 3), f[:, :b].reshape(-1, 3), f[:, -b:].reshape(-1, 3)]).astype(float)
        fondo = np.median(bordeRGB, 0)
        # gradiente: el fondo varía suave de un lado a otro (no plano, sin textura)
        lento = cv2.GaussianBlur(y, (0, 0), 25)
        grad = float(np.percentile(lento[ok], 95) - np.percentile(lento[ok], 5))
        # grano: ruido fino en zonas planas
        hp = y - cv2.GaussianBlur(y, (0, 0), 1.2)
        plano = (np.abs(cv2.Laplacian(cv2.GaussianBlur(y, (0, 0), 2), cv2.CV_32F)) < 0.004) & ok
        grano = float(hp[plano].std() * 255) if plano.mean() > 0.05 else None
        # viñeta: las esquinas frente a la mitad de los bordes (el centro no: ahí suele estar el contenido)
        bh, bw = max(2, H // 10), max(2, W // 10)
        esq = np.mean([y[:bh, :bw].mean(), y[:bh, -bw:].mean(), y[-bh:, :bw].mean(), y[-bh:, -bw:].mean()])
        c = np.mean([y[:bh, W // 2 - bw // 2:W // 2 + bw // 2].mean(), y[-bh:, W // 2 - bw // 2:W // 2 + bw // 2].mean(),
                     y[H // 2 - bh // 2:H // 2 + bh // 2, :bw].mean(), y[H // 2 - bh // 2:H // 2 + bh // 2, -bw:].mean()])
        acento = (C > 45) & ok
        # brillo: alrededor del acento claro, un halo de su color que se apaga despacio
        brillo = None
        if acento.mean() > 0.003:
            nuc = acento & (y > 0.45)
            if nuc.mean() > 0.001:
                anillo = cv2.dilate(nuc.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool) & ~cv2.dilate(nuc.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
                fondoC = np.hypot(*lab_de(fondo.reshape(1, 1, 3).astype(np.uint8))[0, 0, 1:])
                brillo = float(np.median(C[anillo]) - fondoC) if anillo.any() else None
        X = L[ok][:: max(1, int(ok.sum() / 4000))]
        cent, peso = kmeans(X.copy(), 6)
        paleta += [(cent[j], peso[j]) for j in range(6) if peso[j] > 0.03]
        filas.append({"luma": float(y[ok].mean()), "p2": float(np.percentile(y[ok], 2)), "p98": float(np.percentile(y[ok], 98)),
                      "contraste": float(np.percentile(y[ok], 98) - np.percentile(y[ok], 2)), "croma_p90": float(np.percentile(C[ok], 90)),
                      "acento_pct": float(acento.mean() * 100), "fondo_luma": float(np.median(borde)), "gradiente": grad,
                      "grano": grano, "vineta": float((esq + 0.02) / (c + 0.02)), "brillo": brillo})
    # paleta del video: agrupar los colores dominantes
    P = np.array([p[0] for p in paleta]); Wt = np.array([p[1] for p in paleta])
    grupos = []
    for col, w in sorted(zip(P, Wt), key=lambda x: -x[1]):
        for g in grupos:
            if np.linalg.norm(g["lab"] - col) < 14: g["peso"] += w; break
        else: grupos.append({"lab": col, "peso": w})
    tot = sum(g["peso"] for g in grupos)
    def hexde(lab):
        px = np.array([[[(lab[0]) * 255 / 100, lab[1] + 128, lab[2] + 128]]], np.float32).clip(0, 255).astype(np.uint8)
        r, g, b = cv2.cvtColor(px, cv2.COLOR_LAB2RGB)[0, 0]
        return f"#{r:02x}{g:02x}{b:02x}"
    pal = [{"hex": hexde(g["lab"]), "parte": round(g["peso"] / tot, 3), "croma": round(float(np.hypot(g["lab"][1], g["lab"][2])), 1)} for g in grupos if g["peso"] / tot > 0.02][:10]
    k = lambda c: [r[c] for r in filas if r[c] is not None]
    return {"luma": resumen(k("luma")), "contraste": resumen(k("contraste")), "croma_p90": resumen(k("croma_p90")), "acento_pct": resumen(k("acento_pct")),
            "fondo_luma": resumen(k("fondo_luma")), "fondo_oscuro_pct": round(100 * np.mean([r["fondo_luma"] < 0.3 for r in filas]), 1),
            "gradiente": resumen(k("gradiente")), "grano": resumen(k("grano")), "vineta": resumen(k("vineta")), "brillo_acento": resumen(k("brillo")),
            "paleta": pal, "colores_que_pesan": len([p for p in pal if p["parte"] > 0.05])}


# ───────────────────────── composición ─────────────────────────
def composicion(F, fps, mask):
    filas = []
    for i in range(0, len(F), max(1, int(fps / 3))):
        f = F[i].astype(float)
        H, W, _ = f.shape
        b = max(2, int(min(H, W) * 0.05))
        bordeRGB = np.concatenate([f[:b].reshape(-1, 3), f[-b:].reshape(-1, 3), f[:, :b].reshape(-1, 3), f[:, -b:].reshape(-1, 3)])
        fondo = np.median(bordeRGB, 0)
        fondo_lento = cv2.GaussianBlur(f, (0, 0), 30)
        dif = np.abs(f - fondo_lento).max(-1)
        fg = dif > 28
        if mask is not None: fg &= ~mask
        fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(bool)
        if fg.mean() < 0.002:
            filas.append({"ocupacion": 0.0}); continue
        ys, xs = np.where(fg)
        k, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(fg.astype(np.uint8), np.ones((7, 7), np.uint8)))
        elementos = int((st[1:, cv2.CC_STAT_AREA] > 0.002 * H * W).sum())
        filas.append({"ocupacion": float(fg.mean()), "margen_x": float(min(xs.min(), W - 1 - xs.max()) / W), "margen_y": float(min(ys.min(), H - 1 - ys.max()) / H),
                      "cx": float(xs.mean() / W), "cy": float(ys.mean() / H), "elementos": elementos})
    k = lambda c: [r[c] for r in filas if c in r]
    return {"ocupacion": resumen(k("ocupacion")), "margen_x": resumen(k("margen_x")), "margen_y": resumen(k("margen_y")),
            "centro_x": resumen(k("cx")), "centro_y": resumen(k("cy")), "elementos": resumen(k("elementos")),
            "pantallas_vacias_pct": round(100 * np.mean([r["ocupacion"] < 0.01 for r in filas]), 1)}


# ───────────────────────── tipografía ─────────────────────────
def ocr_bin():
    b = os.path.join(tempfile.gettempdir(), "trama-ocr-flujo")
    src = os.path.join(AQUI, "ocr.swift")
    if not os.path.exists(b) or os.path.getmtime(b) < os.path.getmtime(src):
        r = subprocess.run(["swiftc", "-O", src, "-o", b], capture_output=True)
        if r.returncode: return None
    return b


def tipografia(F, fps, mask, orig_wh):
    b = ocr_bin()
    if not b: return {"nota": "sin OCR (falta swiftc)"}
    tmp = tempfile.mkdtemp(prefix="tipo-")
    paso = max(1, int(round(fps / 5)))
    rutas = []
    for i in range(0, len(F), paso):
        p = os.path.join(tmp, f"{i:05d}.png"); cv2.imwrite(p, cv2.cvtColor(F[i], cv2.COLOR_RGB2BGR)); rutas.append((i, p))
    datos = []
    for k in range(0, len(rutas), 60):
        lote = rutas[k:k + 60]
        out = subprocess.run([b] + [p for _, p in lote], capture_output=True, text=True).stdout
        for (i, _), d in zip(lote, json.loads(out or "[]")): datos.append((i, d))
    H, W = F.shape[1:3]
    altos, palabras_pantalla, ys, xs, mayus, grosor, chars, con_texto = [], [], [], [], [], [], [], 0
    vida = {}
    for i, d in datos:
        lineas = [l for l in d["lineas"] if l["conf"] > 0.5 and len(l["texto"].strip()) > 1]
        if mask is not None:
            lineas = [l for l in lineas if not mask[min(H - 1, int((l["y"] + l["h"] / 2) * H)), min(W - 1, int((l["x"] + l["w"] / 2) * W))]]
        if lineas: con_texto += 1
        palabras_pantalla.append(sum(len(l["texto"].split()) for l in lineas))
        for l in lineas:
            alto = l["h"] * H / min(H, W) * 100  # % del lado corto
            altos.append(alto); ys.append(l["y"] + l["h"] / 2); xs.append(l["x"] + l["w"] / 2); chars.append(len(l["texto"]))
            letras = [c for c in l["texto"] if c.isalpha()]
            if letras: mayus.append(sum(c.isupper() for c in letras) / len(letras))
            # grosor: trazo medio / alto de la línea (Otsu + distancia)
            x0, y0 = int(l["x"] * W), int(l["y"] * H); x1, y1 = int((l["x"] + l["w"]) * W), int((l["y"] + l["h"]) * H)
            caja = cv2.cvtColor(F[i][max(0, y0):y1, max(0, x0):x1], cv2.COLOR_RGB2GRAY)
            if caja.size > 200 and caja.shape[0] >= 8:
                _, bw = cv2.threshold(caja, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
                if (bw > 0).mean() > 0.5: bw = 255 - bw
                dt = cv2.distanceTransform((bw > 0).astype(np.uint8), cv2.DIST_L2, 3)
                esq = dt[dt > 0]
                if len(esq) > 20: grosor.append(float(2 * np.percentile(esq, 90) / caja.shape[0]))
            clave = l["texto"].strip().lower()
            vida.setdefault(clave, []).append(i)
    vidas = [(max(v) - min(v) + paso) / fps for v in vida.values() if len(v) >= 1]
    import shutil; shutil.rmtree(tmp, ignore_errors=True)
    return {"cuadros_con_texto_pct": round(100 * con_texto / max(1, len(datos)), 1), "alto_letra_pct_lado_corto": resumen(altos, 2),
            "palabras_en_pantalla": resumen([p for p in palabras_pantalla if p > 0], 1), "caracteres_por_linea": resumen(chars, 1),
            "posicion_y": resumen(ys), "posicion_x": resumen(xs), "centrado_pct": round(100 * np.mean([abs(x - 0.5) < 0.08 for x in xs]), 1) if xs else None,
            "mayusculas_pct": round(100 * np.mean([m > 0.8 for m in mayus]), 1) if mayus else None,
            "grosor_trazo_rel": resumen(grosor), "vida_texto_s": resumen(vidas, 2),
            "textos": sorted(vida.keys(), key=lambda k: min(vida[k]))[:40]}


# ───────────────────────── ritmo ─────────────────────────
def ritmo(vid, fps, mov, cor, dur):
    raw = subprocess.run([FF, "-v", "error", "-i", vid, "-ac", "1", "-ar", "22050", "-f", "f32le", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32)
    if len(a) < 22050: return {"nota": "sin audio"}
    f, t, Z = signal.stft(a, 22050, nperseg=1024, noverlap=768)
    M = np.log1p(np.abs(Z) * 100)
    flujo = np.maximum(0, np.diff(M, axis=1)).sum(0)
    flujo = (flujo - ndimage.uniform_filter1d(flujo, 40)).clip(0)
    tt = t[1:]
    pk, _ = signal.find_peaks(flujo, height=np.percentile(flujo, 90), distance=max(1, int(0.12 / (tt[1] - tt[0]))))
    golpes = tt[pk]
    # tempo por autocorrelación del flujo (60–180 bpm)
    ac = np.correlate(flujo - flujo.mean(), flujo - flujo.mean(), "full")[len(flujo) - 1:]
    hop = tt[1] - tt[0]
    lo, hi = int(60 / 180 / hop), int(60 / 60 / hop)
    lag = lo + int(np.argmax(ac[lo:hi])) if hi > lo else None
    bpm = round(60 / (lag * hop), 1) if lag else None
    # golpes visuales: picos de velocidad y cambios de escena
    v = np.array(mov["_v"])
    vp, _ = signal.find_peaks(v, height=max(0.8, np.percentile(v, 75)), distance=int(fps * 0.25))
    vis = sorted(set([round(p / fps, 3) for p in vp] + cor["_escenas_t"]))
    off = []
    for tv in vis:
        if len(golpes): off.append((golpes[np.argmin(np.abs(golpes - tv))] - tv) * fps)
    off = np.array(off)
    lufs = None
    e = subprocess.run([FF, "-i", vid, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    for l in e[e.rfind("Summary:"):].splitlines():
        if l.strip().startswith("I:"): lufs = float(l.split()[1])
    return {"golpes_audio_por_s": round(len(golpes) / dur, 2), "tempo_bpm": bpm, "golpes_visuales_por_s": round(len(vis) / dur, 2),
            "desfase_cuadros": resumen(off.tolist(), 1) if len(off) else None,
            "visual_a_2_cuadros_de_un_golpe_pct": round(100 * np.mean(np.abs(off) <= 2), 1) if len(off) else None, "lufs": lufs}


def main():
    args = sys.argv[1:]
    if len(args) < 2: print(__doc__ or "uso: medir-estilo.py video salida [--mascara m.png] [--sin-ocr]"); sys.exit(2)
    vid, out = args[0], args[1]
    os.makedirs(out, exist_ok=True)
    F, fps, wh, dur = leer(vid, 360)
    mask = None
    if "--mascara" in args:
        m = cv2.imread(args[args.index("--mascara") + 1], cv2.IMREAD_GRAYSCALE)
        mask = cv2.resize(m, (F.shape[2], F.shape[1]), interpolation=cv2.INTER_NEAREST) > 127
    mov = movimiento(F, fps, mask)
    cor = cortes(F, fps, mask)
    col = color(F, fps, mask)
    com = composicion(F, fps, mask)
    tip = {"nota": "sin OCR"} if "--sin-ocr" in args else tipografia(F, fps, mask, wh)
    rit = ritmo(vid, fps, mov, cor, dur)
    r = {"video": os.path.basename(vid), "tamano": wh, "fps": round(fps, 2), "duracion_s": round(dur, 2),
         "movimiento": {k: v for k, v in mov.items() if not k.startswith("_")}, "cortes": {k: v for k, v in cor.items() if not k.startswith("_")},
         "tipografia": tip, "color": col, "composicion": com, "ritmo": rit}
    json.dump(r, open(os.path.join(out, "medidas.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps(r, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
