#!/usr/bin/env python3
"""
Sincronización acústica de precisión sub-milisegundo (GCC-PHAT + envolvente + deriva de reloj)
para emparejar N clips de cámara móvil contra M audios grabados en PC (incluyendo 1 audio largo
continuo con múltiples clips cortos, o N clips con M audios separados sin ordenar).

Convención de tiempos:
    t_audio = offset_start_sec + speed_ratio * t_clip
donde `speed_ratio = 1.0 + drift` compensa cualquier deriva de reloj entre el cristal del PC y
el reloj/VFR del móvil.

Uso CLI:
    python3 sincronizar_audio.py --clips c1.mp4 c2.mp4 --audios a1.wav a2.wav [--sr 16000] [--json]
    python3 sincronizar_audio.py --spec spec.json [--json]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

import numpy as np
from scipy.signal import butter, fftconvolve, sosfiltfilt


def resolver_ffmpeg() -> str:
    for cand in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"):
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    found = shutil.which("ffmpeg")
    return found or "ffmpeg"


def resolver_ffprobe() -> str:
    ff = resolver_ffmpeg()
    if ff.endswith("ffmpeg"):
        cand = ff[:-6] + "ffprobe"
        if os.path.isfile(cand) and os.access(cand, os.X_OK):
            return cand
    found = shutil.which("ffprobe")
    return found or "ffprobe"


def probe_media(path: str) -> dict[str, Any]:
    cmd = [
        resolver_ffprobe(),
        "-v", "error",
        "-show_entries", "format=duration:stream=codec_type,sample_rate,channels,width,height",
        "-of", "json",
        path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if res.returncode != 0:
        raise RuntimeError(f"ffprobe falló en {path}: {res.stderr.strip()}")
    data = json.loads(res.stdout or "{}")
    streams = data.get("streams") or []
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    dur = float((data.get("format") or {}).get("duration") or 0.0)
    return {
        "path": path,
        "duration": round(dur, 4),
        "has_audio": a_stream is not None,
        "has_video": v_stream is not None,
        "sample_rate": int(a_stream.get("sample_rate") or 0) if a_stream else 0,
        "width": int(v_stream.get("width") or 0) if v_stream else 0,
        "height": int(v_stream.get("height") or 0) if v_stream else 0,
    }


def extraer_pcm_mono(path: str, sr: int = 16000) -> np.ndarray:
    cmd = [
        resolver_ffmpeg(),
        "-nostdin",
        "-v", "error",
        "-i", path,
        "-vn",
        "-ac", "1",
        "-ar", str(sr),
        "-f", "f32le",
        "pipe:1",
    ]
    res = subprocess.run(cmd, capture_output=True, timeout=180)
    if res.returncode != 0:
        err = res.stderr.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"ffmpeg no pudo extraer audio de {path}: {err}")
    if not res.stdout:
        return np.zeros(0, dtype=np.float32)
    arr = np.frombuffer(res.stdout, dtype=np.float32).copy()
    return arr


def filtrar_banda_voz(sig: np.ndarray, sr: int, low_hz: float = 120.0, high_hz: float = 4500.0) -> np.ndarray:
    if sig.size < 64:
        return sig.astype(np.float64)
    nyq = 0.5 * sr
    hi = min(high_hz, nyq * 0.92)
    lo = max(40.0, min(low_hz, hi * 0.5))
    sos = butter(4, [lo / nyq, hi / nyq], btype="bandpass", output="sos")
    x = sig.astype(np.float64)
    x = x - np.mean(x)
    filtered = sosfiltfilt(sos, x)
    return filtered


def envolvente_rms(sig: np.ndarray, sr: int, env_hz: int = 100) -> np.ndarray:
    step = max(1, int(round(sr / env_hz)))
    n_bins = sig.size // step
    if n_bins < 4:
        return np.zeros(0, dtype=np.float64)
    framed = sig[: n_bins * step].reshape(n_bins, step)
    rms = np.sqrt(np.mean(framed * framed, axis=1) + 1e-12)
    # Compresión logarítmica ligera para igualar micrófono cercano de PC vs lejano de móvil
    log_env = np.log1p(rms * 25.0)
    log_env -= np.mean(log_env)
    return log_env


def interpolacion_parabolica(corr: np.ndarray, idx: int) -> float:
    n = corr.size
    if idx <= 0 or idx >= n - 1:
        return float(idx)
    y0, y1, y2 = float(corr[idx - 1]), float(corr[idx]), float(corr[idx + 1])
    denom = (y0 - 2.0 * y1 + y2)
    if abs(denom) < 1e-18:
        return float(idx)
    delta = 0.5 * (y0 - y2) / denom
    delta = max(-0.5, min(0.5, delta))
    return float(idx) + delta


def gcc_phat_global(
    clip_sig: np.ndarray,
    audio_sig: np.ndarray,
    sr: int,
    low_hz: float = 150.0,
    high_hz: float = 4200.0,
    max_lag_samples: int | None = None,
) -> dict[str, Any]:
    """
    GCC-PHAT global por FFT: busca `lag` en muestras tal que `audio[n + lag] ~= clip[n]`.
    Devuelve lag sub-muestra, PSR (Peak-to-Sidelobe Ratio) y top candidatos.
    """
    n_c = clip_sig.size
    n_a = audio_sig.size
    if n_c < int(sr * 0.25) or n_a < int(sr * 0.25):
        return {"lag_samples": 0.0, "lag_sec": 0.0, "psr": 0.0, "peak": 0.0}

    n_fft = 1 << (n_c + n_a - 1).bit_length()
    X = np.fft.rfft(clip_sig, n=n_fft)
    Y = np.fft.rfft(audio_sig, n=n_fft)
    R = Y * np.conj(X)

    # Ponderación PHAT regularizada restringida a la banda vocal
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    mag = np.abs(R)
    eps = float(np.median(mag)) * 0.15 + 1e-12
    mask = (freqs >= low_hz) & (freqs <= high_hz)
    W = np.zeros_like(R)
    W[mask] = R[mask] / (mag[mask] + eps)

    cc = np.fft.irfft(W, n=n_fft)

    # Construir rango válido de lags:
    # lag positivo [0, n_a - min_ov] -> índices [0 ..]
    # lag negativo [-(n_c - min_ov), -1] -> índices [n_fft - ... .. n_fft - 1]
    min_ov = min(int(sr * 0.4), max(int(sr * 0.15), min(n_c, n_a) // 3))
    max_pos = max(0, n_a - min_ov)
    max_neg = max(0, n_c - min_ov)
    if max_lag_samples is not None:
        max_pos = min(max_pos, max_lag_samples)
        max_neg = min(max_neg, max_lag_samples)

    neg_part = cc[n_fft - max_neg :] if max_neg > 0 else np.zeros(0, dtype=np.float64)
    pos_part = cc[: max_pos + 1]
    ordered = np.concatenate([neg_part, pos_part])
    if ordered.size < 3:
        return {"lag_samples": 0.0, "lag_sec": 0.0, "psr": 0.0, "peak": 0.0}

    # Usamos abs() para ser robustos ante inversión de polaridad de micrófono/interfaz (180 deg phase flip)
    abs_cc = np.abs(ordered)
    peak_idx = int(np.argmax(abs_cc))
    peak_val = float(abs_cc[peak_idx])
    polarity = 1 if ordered[peak_idx] >= 0 else -1

    # Excluir ventana de ±40 ms alrededor del pico para estimar piso de ruido real (curva firmada)
    # y razón pico / segundo pico (en ruido puro es ~1.05; en match real es >= 1.5..30+)
    guard = int(sr * 0.04)
    lo_ex = max(0, peak_idx - guard)
    hi_ex = min(abs_cc.size, peak_idx + guard + 1)
    if lo_ex == 0 and hi_ex == abs_cc.size:
        psr = 0.0
        peak_ratio = 1.0
    else:
        bg_signed = np.concatenate([ordered[:lo_ex], ordered[hi_ex:]])
        bg_abs = np.concatenate([abs_cc[:lo_ex], abs_cc[hi_ex:]])
        std_bg = float(np.std(bg_signed)) + 1e-12
        psr = peak_val / std_bg
        second_peak = float(np.max(bg_abs)) if bg_abs.size else 1e-12
        peak_ratio = peak_val / (second_peak + 1e-12)

    # Refinamiento sub-muestra sobre la curva firmada en el pico
    signed_curve = ordered if polarity >= 0 else -ordered
    sub_idx = interpolacion_parabolica(signed_curve, peak_idx)
    lag_samples = sub_idx - max_neg
    return {
        "lag_samples": lag_samples,
        "lag_sec": lag_samples / sr,
        "psr": round(float(psr), 3),
        "peak_ratio": round(float(peak_ratio), 3),
        "peak": round(peak_val, 6),
        "polarity": polarity,
    }


def correlacion_envolvente_en_lag(
    clip_sig: np.ndarray, audio_sig: np.ndarray, sr: int, lag_sec: float, env_hz: int = 100
) -> float:
    lag_s = int(round(lag_sec * sr))
    start_c = max(0, -lag_s)
    start_a = max(0, lag_s)
    ov = min(clip_sig.size - start_c, audio_sig.size - start_a)
    if ov < int(sr * 0.4):
        return 0.0
    e_c = envolvente_rms(clip_sig[start_c : start_c + ov], sr, env_hz=env_hz)
    e_a = envolvente_rms(audio_sig[start_a : start_a + ov], sr, env_hz=env_hz)
    n = min(e_c.size, e_a.size)
    if n < 10:
        return 0.0
    e_c = e_c[:n] - np.mean(e_c[:n])
    e_a = e_a[:n] - np.mean(e_a[:n])
    denom = float(np.linalg.norm(e_c) * np.linalg.norm(e_a))
    if denom < 1e-12:
        return 0.0
    return float(np.dot(e_c, e_a) / denom)


def candidatos_por_envolvente(
    clip_sig: np.ndarray, audio_sig: np.ndarray, sr: int, env_hz: int = 100, top_k: int = 3
) -> list[float]:
    e_c = envolvente_rms(clip_sig, sr, env_hz=env_hz)
    e_a = envolvente_rms(audio_sig, sr, env_hz=env_hz)
    if e_c.size < 20 or e_a.size < 20:
        return []
    # fftconvolve(e_a, e_c[::-1], mode='full'): índice i corresponde a lag = i - (len(e_c) - 1)
    corr = fftconvolve(e_a, e_c[::-1], mode="full")
    n_c = e_c.size
    n_a = e_a.size
    min_ov = min(40, min(n_c, n_a) // 2)
    # Normalizar por energía local de e_a en cada ventana y energía total de e_c
    e_c_norm = float(np.linalg.norm(e_c)) + 1e-12
    e_a_sq = np.concatenate([[0.0], np.cumsum(e_a * e_a)])

    valid_lo = min_ov - 1
    valid_hi = (n_c + n_a - 1) - min_ov
    if valid_hi <= valid_lo:
        return []

    scores = np.full(corr.size, -1.0, dtype=np.float64)
    for idx in range(valid_lo, valid_hi + 1):
        lag = idx - (n_c - 1)
        a0 = max(0, lag)
        a1 = min(n_a, lag + n_c)
        c0 = max(0, -lag)
        c1 = c0 + (a1 - a0)
        if a1 - a0 < min_ov:
            continue
        norm_a = math.sqrt(max(1e-12, float(e_a_sq[a1] - e_a_sq[a0])))
        # Penalizar ligeramente si solo cubre una fracción muy pequeña del clip
        cov = (c1 - c0) / float(n_c)
        scores[idx] = (corr[idx] / (e_c_norm * norm_a)) * math.sqrt(cov)

    candidates: list[float] = []
    min_sep = int(env_hz * 0.5)
    work = scores.copy()
    for _ in range(top_k):
        best = int(np.argmax(work))
        if work[best] <= 0.15:
            break
        lag_bins = best - (n_c - 1)
        candidates.append(lag_bins / float(env_hz))
        work[max(0, best - min_sep) : min(work.size, best + min_sep + 1)] = -1.0
    return candidates


def refinar_en_ventana(
    clip_sig: np.ndarray, audio_sig: np.ndarray, sr: int, approx_lag_sec: float, search_radius_sec: float = 0.25
) -> dict[str, Any]:
    """Corre GCC-PHAT local alrededor de `approx_lag_sec ± search_radius_sec`."""
    approx_s = int(round(approx_lag_sec * sr))
    rad_s = int(round(search_radius_sec * sr))
    n_c = clip_sig.size
    n_a = audio_sig.size

    # Extraer subsegmento de audio que cubre [approx_s - rad_s, approx_s + n_c + rad_s]
    a0 = max(0, approx_s - rad_s)
    a1 = min(n_a, approx_s + n_c + rad_s)
    if a1 - a0 < int(sr * 0.3):
        return {"lag_samples": approx_lag_sec * sr, "lag_sec": approx_lag_sec, "psr": 0.0, "peak_ratio": 1.0, "peak": 0.0}

    sub_a = audio_sig[a0:a1]
    res = gcc_phat_global(clip_sig, sub_a, sr)
    total_lag_samples = res["lag_samples"] + a0
    return {
        "lag_samples": total_lag_samples,
        "lag_sec": total_lag_samples / sr,
        "psr": res["psr"],
        "peak_ratio": res.get("peak_ratio", 1.0),
        "peak": res["peak"],
        "polarity": res.get("polarity", 1),
    }


def estimar_deriva_multiventana(
    clip_sig: np.ndarray,
    audio_sig: np.ndarray,
    sr: int,
    coarse_lag_sec: float,
) -> dict[str, Any]:
    """
    Mide el desfase exacto en múltiples ventanas a lo largo del solapamiento (inicio, centro, fin)
    para detectar y compensar deriva de reloj (clock drift) entre PC y móvil.
    """
    n_c = clip_sig.size
    n_a = audio_sig.size
    lag_s = int(round(coarse_lag_sec * sr))
    ov_start_c = max(0, -lag_s)
    ov_end_c = min(n_c, n_a - lag_s)
    ov_dur = (ov_end_c - ov_start_c) / float(sr)

    if ov_dur < 5.0:
        return {
            "offset_start_sec": coarse_lag_sec,
            "speed_ratio": 1.0,
            "drift_ppm": 0.0,
            "drift_ms_total": 0.0,
            "anchors": [],
            "residual_ms_max": 0.0,
        }

    # Elegir entre 3 y 9 ventanas de 3–5 s repartidas a lo largo del solapamiento
    win_sec = min(5.0, max(2.5, ov_dur / 4.0))
    win_s = int(round(win_sec * sr))
    n_wins = min(9, max(3, int(round(ov_dur / (win_sec * 0.75)))))
    starts = np.linspace(ov_start_c, max(ov_start_c, ov_end_c - win_s), n_wins)

    # Energía global para saltar ventanas completamente silenciosas
    clip_rms_global = float(np.sqrt(np.mean(clip_sig[ov_start_c:ov_end_c] ** 2) + 1e-12))
    rad_sec = min(0.6, max(0.18, ov_dur * 0.006))
    rad_s = int(round(rad_sec * sr))

    anchors: list[dict[str, float]] = []
    for st_f in starts:
        c0 = int(round(st_f))
        c1 = min(ov_end_c, c0 + win_s)
        if c1 - c0 < int(sr * 1.5):
            continue
        seg_c = clip_sig[c0:c1]
        rms_seg = float(np.sqrt(np.mean(seg_c * seg_c) + 1e-12))
        if rms_seg < clip_rms_global * 0.15:
            continue

        # Posición esperada en audio: c0 + lag_s
        exp_a0 = c0 + lag_s
        a0 = max(0, exp_a0 - rad_s)
        a1 = min(n_a, (c1 + lag_s) + rad_s)
        if a1 - a0 < (c1 - c0):
            continue

        sub_a = audio_sig[a0:a1]
        res = gcc_phat_global(seg_c, sub_a, sr, max_lag_samples=(a1 - a0))
        if res["psr"] < 6.0 or res.get("peak_ratio", 1.0) < 1.25:
            continue

        # lag local: sub_a[n + lag_loc] ~= seg_c[n] => audio[a0 + n + lag_loc] ~= clip[c0 + n]
        # Por tanto t_audio - t_clip = (a0 - c0 + lag_loc) / sr
        exact_lag_sec = (a0 - c0 + res["lag_samples"]) / float(sr)
        t_center = ((c0 + c1) * 0.5) / float(sr)
        # Descartar si se alejó demasiado del lag grueso
        if abs(exact_lag_sec - coarse_lag_sec) > rad_sec:
            continue
        anchors.append({
            "t_clip_sec": round(t_center, 4),
            "lag_sec": round(exact_lag_sec, 6),
            "psr": res["psr"],
        })

    if len(anchors) < 2:
        return {
            "offset_start_sec": coarse_lag_sec,
            "speed_ratio": 1.0,
            "drift_ppm": 0.0,
            "drift_ms_total": 0.0,
            "anchors": anchors,
            "residual_ms_max": 0.0,
        }

    ts = np.array([a["t_clip_sec"] for a in anchors], dtype=np.float64)
    ls = np.array([a["lag_sec"] for a in anchors], dtype=np.float64)
    span_t = float(np.max(ts) - np.min(ts))
    if span_t < 2.5:
        med = float(np.median(ls))
        return {
            "offset_start_sec": med,
            "speed_ratio": 1.0,
            "drift_ppm": 0.0,
            "drift_ms_total": 0.0,
            "anchors": anchors,
            "residual_ms_max": round(float(np.max(np.abs(ls - med)) * 1000.0), 3),
        }

    # Estimador robusto Theil-Sen (mediana de pendientes entre pares separados >= 1.5 s)
    slopes: list[float] = []
    for i in range(len(anchors)):
        for j in range(i + 1, len(anchors)):
            dt = ts[j] - ts[i]
            if dt >= 1.5:
                slopes.append(float((ls[j] - ls[i]) / dt))

    slope = float(np.median(slopes)) if slopes else 0.0
    # Límite físico de reloj real (< 0.5% = 5000 ppm)
    if abs(slope) > 0.005:
        slope = 0.0
    intercept = float(np.median(ls - slope * ts))
    pred = intercept + slope * ts
    res_ms = float(np.max(np.abs(ls - pred)) * 1000.0)

    # Si los residuales son muy altos (> 8 ms), las anclas tienen ruido; mantener lag mediano sin deformar velocidad
    if res_ms > 8.0:
        med = float(np.median(ls))
        return {
            "offset_start_sec": med,
            "speed_ratio": 1.0,
            "drift_ppm": 0.0,
            "drift_ms_total": 0.0,
            "anchors": anchors,
            "residual_ms_max": round(res_ms, 3),
        }

    return {
        "offset_start_sec": intercept,
        "speed_ratio": 1.0 + slope,
        "drift_ppm": round(slope * 1e6, 2),
        "drift_ms_total": round(slope * ov_dur * 1000.0, 3),
        "anchors": anchors,
        "residual_ms_max": round(res_ms, 3),
    }


def elegir_ventana_activa(sig: np.ndarray, sr: int, max_sec: float = 20.0) -> tuple[int, np.ndarray]:
    """Si el clip es largo (> max_sec), elige la ventana de max_sec con mayor energía vocal para evitar emborronamiento por deriva."""
    max_s = int(round(max_sec * sr))
    if sig.size <= max_s:
        return 0, sig
    # Energía acumulada para encontrar la ventana de max_s con máxima energía en O(N)
    sq = np.concatenate([[0.0], np.cumsum(sig * sig)])
    energies = sq[max_s:] - sq[:-max_s]
    best_s0 = int(np.argmax(energies))
    return best_s0, sig[best_s0 : best_s0 + max_s]


def evaluar_par(clip_sig: np.ndarray, audio_sig: np.ndarray, sr: int) -> dict[str, Any]:
    # 1. GCC-PHAT global sobre la ventana vocal más activa (máx 20 s para inmunidad ante deriva en clips largos)
    s0, probe_c = elegir_ventana_activa(clip_sig, sr, max_sec=20.0)
    raw_best = gcc_phat_global(probe_c, audio_sig, sr)
    best_lag_sec = (raw_best["lag_samples"] - s0) / float(sr)
    best = {**raw_best, "lag_sec": best_lag_sec, "lag_samples": raw_best["lag_samples"] - s0}
    best_env = correlacion_envolvente_en_lag(clip_sig, audio_sig, sr, best["lag_sec"])

    # 2. Si el PSR global no es abrumador, explorar también candidatos por envolvente (útil con mucho eco/AGC)
    if best["psr"] < 15.0 or best_env < 0.45:
        cands = candidatos_por_envolvente(probe_c, audio_sig, sr, top_k=3)
        for cand_sub_lag in cands:
            ref = refinar_en_ventana(probe_c, audio_sig, sr, cand_sub_lag, search_radius_sec=0.35)
            cand_total_lag_sec = (ref["lag_samples"] - s0) / float(sr)
            env_c = correlacion_envolvente_en_lag(clip_sig, audio_sig, sr, cand_total_lag_sec)
            score_ref = ref["psr"] * (0.4 + max(0.0, env_c))
            score_best = best["psr"] * (0.4 + max(0.0, best_env))
            if score_ref > score_best:
                best = {**ref, "lag_sec": cand_total_lag_sec, "lag_samples": ref["lag_samples"] - s0}
                best_env = env_c

    psr = float(best["psr"])
    peak_ratio = float(best.get("peak_ratio", 1.0))
    env_corr = round(float(best_env), 4)
    matched = (
        (psr >= 8.0 and peak_ratio >= 1.4 and env_corr >= 0.20)
        or (psr >= 11.5 and peak_ratio >= 1.75)
        or (env_corr >= 0.85 and psr >= 8.0)
    )
    score = round(psr * min(4.0, max(1.0, peak_ratio)) * (0.5 + max(0.0, env_corr)), 3)
    return {
        "matched": bool(matched),
        "lag_sec": float(best["lag_sec"]),
        "psr": round(psr, 3),
        "peak_ratio": round(peak_ratio, 3),
        "env_corr": env_corr,
        "score": score,
    }


def sincronizar_todos(clips: list[str], audios: list[str], sr: int = 16000) -> dict[str, Any]:
    info_clips = [probe_media(c) for c in clips]
    info_audios = [probe_media(a) for a in audios]

    # Extraer y filtrar pistas de audio de PC
    sigs_audio: list[np.ndarray] = []
    for inf in info_audios:
        if not inf["has_audio"]:
            sigs_audio.append(np.zeros(0, dtype=np.float64))
        else:
            raw = extraer_pcm_mono(inf["path"], sr=sr)
            sigs_audio.append(filtrar_banda_voz(raw, sr))

    resultados: list[dict[str, Any]] = []
    for idx_c, inf_c in enumerate(info_clips):
        if not inf_c["has_audio"]:
            resultados.append({
                "clip_index": idx_c,
                "clip_path": inf_c["path"],
                "clip_duration": inf_c["duration"],
                "matched": False,
                "error": "El clip de video no tiene pista de audio guía para sincronizar.",
            })
            continue

        raw_c = extraer_pcm_mono(inf_c["path"], sr=sr)
        rms_c = float(np.sqrt(np.mean(raw_c * raw_c) + 1e-12)) if raw_c.size else 0.0
        if raw_c.size < int(sr * 0.25) or rms_c < 1e-5:
            resultados.append({
                "clip_index": idx_c,
                "clip_path": inf_c["path"],
                "clip_duration": inf_c["duration"],
                "matched": False,
                "error": "El audio guía del clip de video está completamente mudo o es demasiado corto.",
            })
            continue

        sig_c = filtrar_banda_voz(raw_c, sr)
        mejor: dict[str, Any] | None = None
        mejor_audio_idx = -1
        candidatos_debug: list[dict[str, Any]] = []

        for idx_a, sig_a in enumerate(sigs_audio):
            if sig_a.size < int(sr * 0.25):
                continue
            ev = evaluar_par(sig_c, sig_a, sr)
            candidatos_debug.append({
                "audio_index": idx_a,
                "audio_path": info_audios[idx_a]["path"],
                "psr": ev["psr"],
                "env_corr": ev["env_corr"],
                "score": ev["score"],
                "matched": ev["matched"],
            })
            if mejor is None or ev["score"] > mejor["score"]:
                mejor = ev
                mejor_audio_idx = idx_a

        if mejor is None or not mejor["matched"]:
            resultados.append({
                "clip_index": idx_c,
                "clip_path": inf_c["path"],
                "clip_duration": inf_c["duration"],
                "matched": False,
                "error": "Ningún audio de PC coincidió con suficiente confianza acústica con este clip.",
                "candidatos": candidatos_debug,
            })
            continue

        # Estimar deriva de reloj y precisión fina sobre el par ganador
        sig_a_win = sigs_audio[mejor_audio_idx]
        deriva = estimar_deriva_multiventana(sig_c, sig_a_win, sr, mejor["lag_sec"])
        offset_start = float(deriva["offset_start_sec"])
        speed_ratio = float(deriva["speed_ratio"])

        dur_clip = inf_c["duration"]
        dur_audio = info_audios[mejor_audio_idx]["duration"]

        # Rango exacto del clip que tiene cobertura real en el audio de PC (sin silencio por desborde)
        trim_clip_start = max(0.0, -offset_start / speed_ratio)
        trim_clip_end = min(dur_clip, (dur_audio - offset_start) / speed_ratio)
        overlap_dur = max(0.0, trim_clip_end - trim_clip_start)

        if overlap_dur < 0.35:
            resultados.append({
                "clip_index": idx_c,
                "clip_path": inf_c["path"],
                "clip_duration": dur_clip,
                "matched": False,
                "error": f"Cobertura insuficiente con el audio de PC ({overlap_dur:.2f} s).",
            })
            continue

        audio_start_sec = max(0.0, offset_start + trim_clip_start * speed_ratio)
        audio_end_sec = min(dur_audio, offset_start + trim_clip_end * speed_ratio)

        resultados.append({
            "clip_index": idx_c,
            "clip_path": inf_c["path"],
            "clip_duration": round(dur_clip, 4),
            "clip_width": inf_c["width"],
            "clip_height": inf_c["height"],
            "audio_index": mejor_audio_idx,
            "audio_path": info_audios[mejor_audio_idx]["path"],
            "audio_duration": round(dur_audio, 4),
            "matched": True,
            "offset_start_sec": round(offset_start, 6),
            "offset_ms": round(offset_start * 1000.0, 2),
            "speed_ratio": round(speed_ratio, 8),
            "drift_ppm": deriva["drift_ppm"],
            "drift_ms_total": deriva["drift_ms_total"],
            "residual_ms_max": deriva["residual_ms_max"],
            "anchors_count": len(deriva["anchors"]),
            "psr": mejor["psr"],
            "env_corr": mejor["env_corr"],
            "score": mejor["score"],
            "trim_clip_start_sec": round(trim_clip_start, 6),
            "trim_clip_end_sec": round(trim_clip_end, 6),
            "overlap_duration_sec": round(overlap_dur, 6),
            "audio_start_sec": round(audio_start_sec, 6),
            "audio_end_sec": round(audio_end_sec, 6),
        })

    todos_ok = bool(resultados) and all(r.get("matched") for r in resultados)
    return {
        "ok": todos_ok,
        "sr": sr,
        "clips_total": len(clips),
        "audios_total": len(audios),
        "clips_sincronizados": sum(1 for r in resultados if r.get("matched")),
        "resultados": resultados,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Sincronizador acústico sub-ms PC ↔ móvil (GCC-PHAT + deriva).")
    parser.add_argument("--clips", nargs="+", help="Rutas de los clips de video móvil")
    parser.add_argument("--audios", nargs="+", help="Rutas de los audios grabados en PC")
    parser.add_argument("--spec", help="Archivo JSON con {clips, audios, sr}")
    parser.add_argument("--sr", type=int, default=16000, help="Frecuencia interna de análisis (default 16000)")
    parser.add_argument("--json", action="store_true", help="Imprimir JSON compacto")
    args = parser.parse_args()

    if args.spec:
        spec = json.loads(Path(args.spec).read_text(encoding="utf-8"))
        clips = spec.get("clips") or []
        audios = spec.get("audios") or []
        sr = int(spec.get("sr") or args.sr)
    else:
        clips = args.clips or []
        audios = args.audios or []
        sr = args.sr

    if not clips or not audios:
        print(json.dumps({"ok": False, "error": "Se requieren --clips y --audios (o --spec)."}))
        return 2

    res = sincronizar_todos(clips, audios, sr=sr)
    print(json.dumps(res, ensure_ascii=False, indent=None if args.json else 2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)
