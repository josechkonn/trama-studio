#!/usr/bin/env node
/**
 * Generador de croquis monocromáticos (blancos, grises y negros) y storyboard de rodaje
 * para el estilo audiovisual «video-propio».
 *
 * Uso CLI:
 *   node croquis.mjs <guiones/croquis.json> <croquis_dir> [--formato vertical|horizontal] [--json]
 */
import { existsSync } from 'node:fs'
import { candidatosNavegador } from '../plataforma.mjs'
import fs from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { ffmpegBin } from '../medicion.mjs'

const execFileAsync = promisify(execFile)

const CHROME_PATHS = candidatosNavegador()

const escaparXml = (t) =>
  String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

const truncar = (t, max = 72) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function resolverPosicionX(pos, W) {
  if (pos === 'izquierda') return W * 0.32
  if (pos === 'derecha') return W * 0.68
  return W * 0.5
}

function dibujarGesto(gesto, cx, hombroY, escala = 1) {
  const s = escala
  switch (gesto) {
    case 'senalar-arriba':
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} Q ${cx - 82 * s} ${hombroY + 65 * s} ${cx - 65 * s} ${hombroY + 125 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} L ${cx + 115 * s} ${hombroY - 45 * s} L ${cx + 115 * s} ${hombroY - 115 * s}" fill="none" stroke="#1A1A1A" stroke-width="${6 * s}" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${cx + 115 * s}" cy="${hombroY - 122 * s}" r="${11 * s}" fill="#EAEAEA" stroke="#1A1A1A" stroke-width="${4 * s}"/>
        <path d="M ${cx + 115 * s} ${hombroY - 133 * s} L ${cx + 115 * s} ${hombroY - 165 * s}" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <path d="M ${cx + 98 * s} ${hombroY - 150 * s} L ${cx + 115 * s} ${hombroY - 172 * s} L ${cx + 132 * s} ${hombroY - 150 * s}" fill="none" stroke="#555555" stroke-width="${3 * s}" stroke-dasharray="4 4"/>`
    case 'senalar-frente':
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} Q ${cx - 75 * s} ${hombroY + 75 * s} ${cx - 52 * s} ${hombroY + 125 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} Q ${cx + 95 * s} ${hombroY + 45 * s} ${cx + 35 * s} ${hombroY + 65 * s}" fill="none" stroke="#1A1A1A" stroke-width="${6 * s}" stroke-linecap="round"/>
        <circle cx="${cx + 28 * s}" cy="${hombroY + 66 * s}" r="${15 * s}" fill="#FFFFFF" stroke="#0A0A0A" stroke-width="${4.5 * s}"/>
        <circle cx="${cx + 28 * s}" cy="${hombroY + 66 * s}" r="${6 * s}" fill="#1A1A1A"/>`
    case 'manos-abiertas':
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} L ${cx - 108 * s} ${hombroY + 55 * s} L ${cx - 88 * s} ${hombroY + 85 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} L ${cx + 108 * s} ${hombroY + 55 * s} L ${cx + 88 * s} ${hombroY + 85 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>
        <ellipse cx="${cx - 88 * s}" cy="${hombroY + 88 * s}" rx="${14 * s}" ry="${10 * s}" fill="#F0F0F0" stroke="#1A1A1A" stroke-width="${3.5 * s}"/>
        <ellipse cx="${cx + 88 * s}" cy="${hombroY + 88 * s}" rx="${14 * s}" ry="${10 * s}" fill="#F0F0F0" stroke="#1A1A1A" stroke-width="${3.5 * s}"/>`
    case 'sostener-objeto':
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} L ${cx - 85 * s} ${hombroY + 75 * s} L ${cx - 25 * s} ${hombroY + 85 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} L ${cx + 85 * s} ${hombroY + 75 * s} L ${cx + 25 * s} ${hombroY + 85 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5.5 * s}" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="${cx - 32 * s}" y="${hombroY + 28 * s}" width="${64 * s}" height="${88 * s}" rx="${8 * s}" fill="#E0E0E0" stroke="#0A0A0A" stroke-width="${4 * s}"/>
        <rect x="${cx - 24 * s}" y="${hombroY + 38 * s}" width="${48 * s}" height="${62 * s}" fill="#FFFFFF" stroke="#666666" stroke-width="${2 * s}"/>`
    case 'escribir-pc':
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} L ${cx - 75 * s} ${hombroY + 75 * s} L ${cx - 25 * s} ${hombroY + 95 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} L ${cx + 75 * s} ${hombroY + 75 * s} L ${cx + 25 * s} ${hombroY + 95 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <polygon points="${cx - 95 * s},${hombroY + 110 * s} ${cx + 95 * s},${hombroY + 110 * s} ${cx + 75 * s},${hombroY + 82 * s} ${cx - 75 * s},${hombroY + 82 * s}" fill="#D8D8D8" stroke="#1A1A1A" stroke-width="${3.5 * s}"/>`
    default:
      return `
        <path d="M ${cx - 58 * s} ${hombroY + 12 * s} Q ${cx - 72 * s} ${hombroY + 75 * s} ${cx - 60 * s} ${hombroY + 140 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>
        <path d="M ${cx + 58 * s} ${hombroY + 12 * s} Q ${cx + 72 * s} ${hombroY + 75 * s} ${cx + 60 * s} ${hombroY + 140 * s}" fill="none" stroke="#1A1A1A" stroke-width="${5 * s}" stroke-linecap="round"/>`
  }
}

function dibujarPersona({ cx, headY, headR, torsoH, gesto = 'neutro', sorpresa = false, escala = 1 }) {
  const s = escala
  const hombroY = headY + headR + 18 * s
  const boca = sorpresa
    ? `<ellipse cx="${cx}" cy="${headY + headR * 0.42}" rx="${headR * 0.22}" ry="${headR * 0.28}" fill="#1A1A1A"/>`
    : `<path d="M ${cx - headR * 0.25} ${headY + headR * 0.4} Q ${cx} ${headY + headR * 0.54} ${cx + headR * 0.25} ${headY + headR * 0.4}" fill="none" stroke="#1A1A1A" stroke-width="${3.5 * s}" stroke-linecap="round"/>`

  const cejas = sorpresa
    ? `<path d="M ${cx - headR * 0.48} ${headY - headR * 0.26} Q ${cx - headR * 0.3} ${headY - headR * 0.42} ${cx - headR * 0.14} ${headY - headR * 0.28}" fill="none" stroke="#1A1A1A" stroke-width="${3 * s}" stroke-linecap="round"/>
       <path d="M ${cx + headR * 0.14} ${headY - headR * 0.28} Q ${cx + headR * 0.3} ${headY - headR * 0.42} ${cx + headR * 0.48} ${headY - headR * 0.26}" fill="none" stroke="#1A1A1A" stroke-width="${3 * s}" stroke-linecap="round"/>`
    : `<line x1="${cx - headR * 0.45}" y1="${headY - headR * 0.2}" x2="${cx - headR * 0.15}" y2="${headY - headR * 0.2}" stroke="#333333" stroke-width="${3 * s}" stroke-linecap="round"/>
       <line x1="${cx + headR * 0.15}" y1="${headY - headR * 0.2}" x2="${cx + headR * 0.45}" y2="${headY - headR * 0.2}" stroke="#333333" stroke-width="${3 * s}" stroke-linecap="round"/>`

  return `
    <!-- Silueta de persona (boceto blanco/gris/negro) -->
    <g>
      <!-- Torso / hombros -->
      <path d="M ${cx - 88 * s} ${hombroY + torsoH} L ${cx - 72 * s} ${hombroY + 26 * s} Q ${cx - 65 * s} ${hombroY} ${cx} ${hombroY} Q ${cx + 65 * s} ${hombroY} ${cx + 72 * s} ${hombroY + 26 * s} L ${cx + 88 * s} ${hombroY + torsoH} Z"
            fill="url(#hatch-light)" stroke="#1A1A1A" stroke-width="${4.5 * s}" stroke-linejoin="round"/>
      <!-- Cuello -->
      <rect x="${cx - 16 * s}" y="${headY + headR - 4 * s}" width="${32 * s}" height="${26 * s}" fill="#EAEAEA" stroke="#1A1A1A" stroke-width="${3.5 * s}"/>
      <!-- Cabeza -->
      <ellipse cx="${cx}" cy="${headY}" rx="${headR * 0.86}" ry="${headR}" fill="#FFFFFF" stroke="#0A0A0A" stroke-width="${4.5 * s}"/>
      <!-- Pelo bocetado -->
      <path d="M ${cx - headR * 0.84} ${headY - headR * 0.2} Q ${cx - headR * 0.75} ${headY - headR * 1.1} ${cx} ${headY - headR * 1.05} Q ${cx + headR * 0.82} ${headY - headR * 1.05} ${cx + headR * 0.84} ${headY - headR * 0.18} Q ${cx + headR * 0.4} ${headY - headR * 0.65} ${cx} ${headY - headR * 0.55} Q ${cx - headR * 0.45} ${headY - headR * 0.65} ${cx - headR * 0.84} ${headY - headR * 0.2} Z"
            fill="#333333" stroke="#0A0A0A" stroke-width="${3 * s}"/>
      <!-- Ojos y expresión -->
      ${cejas}
      <circle cx="${cx - headR * 0.3}" cy="${headY - headR * 0.04}" r="${headR * 0.09}" fill="#1A1A1A"/>
      <circle cx="${cx + headR * 0.3}" cy="${headY - headR * 0.04}" r="${headR * 0.09}" fill="#1A1A1A"/>
      ${boca}
      ${dibujarGesto(gesto, cx, hombroY, s)}
    </g>`
}

function dibujarEscenarioPlano(escena, W, HArea) {
  const plano = escena.plano || 'plano-medio'
  const pos = escena.sujeto?.posicion || 'centro'
  const gesto = escena.sujeto?.gesto || 'neutro'
  const sorpresa = gesto === 'sorpresa'
  const cx = resolverPosicionX(pos, W)
  const hayPersona = pos !== 'ninguno' && !['solo-pantalla', 'broll-lleno'].includes(plano)

  // Fondo de ambiente bocetado en gris muy claro
  const fondoAmbiente = `
    <line x1="0" y1="${HArea * 0.78}" x2="${W}" y2="${HArea * 0.78}" stroke="#CCCCCC" stroke-width="2"/>
    <rect x="${W * 0.08}" y="${HArea * 0.16}" width="${W * 0.22}" height="${HArea * 0.26}" fill="none" stroke="#D8D8D8" stroke-width="2" stroke-dasharray="6 4"/>`

  if (plano === 'solo-pantalla') {
    const padX = W * 0.08
    const padY = HArea * 0.12
    const bw = W * 0.84
    const bh = HArea * 0.72
    return `
      <rect x="${padX}" y="${padY}" width="${bw}" height="${bh}" rx="12" fill="#F2F2F2" stroke="#1A1A1A" stroke-width="4"/>
      <rect x="${padX}" y="${padY}" width="${bw}" height="34" rx="8" fill="#DCDCDC" stroke="#1A1A1A" stroke-width="3"/>
      <circle cx="${padX + 20}" cy="${padY + 17}" r="5" fill="#666666"/>
      <circle cx="${padX + 38}" cy="${padY + 17}" r="5" fill="#888888"/>
      <circle cx="${padX + 56}" cy="${padY + 17}" r="5" fill="#AAAAAA"/>
      <rect x="${padX + 82}" y="${padY + 8}" width="${bw - 104}" height="18" rx="9" fill="#FFFFFF" stroke="#999999" stroke-width="1.5"/>
      <rect x="${padX + 24}" y="${padY + 56}" width="${bw * 0.44}" height="${bh * 0.28}" rx="6" fill="url(#hatch-light)" stroke="#444444" stroke-width="2.5"/>
      <rect x="${padX + 24 + bw * 0.48}" y="${padY + 56}" width="${bw * 0.42}" height="${bh * 0.28}" rx="6" fill="#FFFFFF" stroke="#666666" stroke-width="2"/>
      <line x1="${padX + 24}" y1="${padY + 56 + bh * 0.38}" x2="${padX + bw - 24}" y2="${padY + 56 + bh * 0.38}" stroke="#999999" stroke-width="3"/>
      <line x1="${padX + 24}" y1="${padY + 56 + bh * 0.46}" x2="${padX + bw * 0.72}" y2="${padY + 56 + bh * 0.46}" stroke="#BBBBBB" stroke-width="3"/>
      <!-- Cursor bocetado -->
      <polygon points="${W * 0.56},${HArea * 0.56} ${W * 0.56},${HArea * 0.65} ${W * 0.59},${HArea * 0.62} ${W * 0.62},${HArea * 0.68} ${W * 0.64},${HArea * 0.67} ${W * 0.61},${HArea * 0.61} ${W * 0.65},${HArea * 0.60}" fill="#1A1A1A" stroke="#FFFFFF" stroke-width="2"/>
      <text x="${W * 0.5}" y="${padY + bh - 22}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="13" font-weight="700" fill="#333333">[ GRABACIÓN DE PANTALLA / INTERFAZ ]</text>`
  }

  if (plano === 'broll-lleno') {
    const padX = W * 0.08
    const padY = HArea * 0.14
    const bw = W * 0.84
    const bh = HArea * 0.68
    return `
      <rect x="${padX}" y="${padY}" width="${bw}" height="${bh}" rx="8" fill="url(#hatch-mid)" stroke="#1A1A1A" stroke-width="4"/>
      <rect x="${padX + 18}" y="${padY + 18}" width="${bw - 36}" height="${bh - 36}" fill="#F6F6F6" fill-opacity="0.82" stroke="#666666" stroke-width="2" stroke-dasharray="8 5"/>
      <polyline points="${padX + 36},${padY + bh - 56} ${padX + bw * 0.34},${padY + bh * 0.45} ${padX + bw * 0.55},${padY + bh * 0.64} ${padX + bw * 0.74},${padY + bh * 0.36} ${padX + bw - 36},${padY + bh - 56}" fill="none" stroke="#333333" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="${padX + bw * 0.25}" cy="${padY + bh * 0.28}" r="22" fill="#D4D4D4" stroke="#333333" stroke-width="3"/>
      <text x="${W * 0.5}" y="${padY + bh - 22}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="13" font-weight="700" fill="#1A1A1A">[ B-ROLL / RECURSO VISUAL EN EDICIÓN ]</text>`
  }

  if (plano === 'pantalla-dividida') {
    const esHoriz = W > HArea
    if (esHoriz) {
      return `
        <rect x="24" y="36" width="${W * 0.45}" height="${HArea - 60}" rx="8" fill="url(#hatch-light)" stroke="#1A1A1A" stroke-width="3.5"/>
        <text x="${24 + W * 0.225}" y="${HArea * 0.5}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="13" font-weight="700" fill="#222222">[ PANTALLA / RECURSO ]</text>
        <line x1="${W * 0.5}" y1="24" x2="${W * 0.5}" y2="${HArea - 16}" stroke="#0A0A0A" stroke-width="4" stroke-dasharray="10 6"/>
        ${dibujarPersona({ cx: W * 0.75, headY: HArea * 0.34, headR: 48, torsoH: HArea * 0.5, gesto, sorpresa, escala: 0.9 })}`
    }
    const splitY = HArea * 0.48
    return `
      <rect x="28" y="64" width="${W - 56}" height="${splitY - 76}" rx="10" fill="url(#hatch-light)" stroke="#1A1A1A" stroke-width="3.5"/>
      <rect x="44" y="80" width="${W - 88}" height="24" rx="6" fill="#DCDCDC" stroke="#444444" stroke-width="2"/>
      <text x="${W * 0.5}" y="${splitY * 0.58}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="14" font-weight="700" fill="#1A1A1A">[ MITAD SUPERIOR: PANTALLA / VIDEO ]</text>
      <line x1="20" y1="${splitY}" x2="${W - 20}" y2="${splitY}" stroke="#0A0A0A" stroke-width="4"/>
      <rect x="28" y="${splitY + 12}" width="${W - 56}" height="${HArea - splitY - 22}" rx="10" fill="#FFFFFF" stroke="#CCCCCC" stroke-width="2"/>
      ${dibujarPersona({ cx: W * 0.5, headY: splitY + 95, headR: 52, torsoH: 220, gesto, sorpresa, escala: 0.9 })}`
  }

  if (plano === 'cenital') {
    return `
      <rect x="${W * 0.08}" y="${HArea * 0.1}" width="${W * 0.84}" height="${HArea * 0.8}" rx="10" fill="#EFEFEF" stroke="#999999" stroke-width="3"/>
      <rect x="${W * 0.24}" y="${HArea * 0.2}" width="${W * 0.52}" height="${HArea * 0.36}" rx="8" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="3.5"/>
      <rect x="${W * 0.28}" y="${HArea * 0.24}" width="${W * 0.44}" height="${HArea * 0.22}" fill="url(#hatch-light)" stroke="#666666" stroke-width="2"/>
      <!-- Manos desde abajo -->
      <path d="M ${W * 0.28} ${HArea * 0.92} L ${W * 0.34} ${HArea * 0.62}" stroke="#1A1A1A" stroke-width="18" stroke-linecap="round"/>
      <path d="M ${W * 0.72} ${HArea * 0.92} L ${W * 0.66} ${HArea * 0.62}" stroke="#1A1A1A" stroke-width="18" stroke-linecap="round"/>
      <circle cx="${W * 0.35}" cy="${HArea * 0.60}" r="18" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <circle cx="${W * 0.65}" cy="${HArea * 0.60}" r="18" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <text x="${W * 0.5}" y="${HArea * 0.16}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="12" font-weight="700" fill="#333333">[ PLANO CENITAL / MANOS EN MESA ]</text>`
  }

  if (plano === 'sobre-hombro') {
    return `
      ${fondoAmbiente}
      <rect x="${W * 0.38}" y="${HArea * 0.16}" width="${W * 0.52}" height="${HArea * 0.48}" rx="8" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4"/>
      <rect x="${W * 0.42}" y="${HArea * 0.22}" width="${W * 0.44}" height="${HArea * 0.34}" fill="url(#hatch-light)" stroke="#666666" stroke-width="2"/>
      <!-- Silueta primer término sobre el hombro -->
      <ellipse cx="${W * 0.2}" cy="${HArea * 0.52}" rx="65" ry="76" fill="url(#hatch-dark)" stroke="#0A0A0A" stroke-width="4"/>
      <path d="M 0 ${HArea} L ${W * 0.04} ${HArea * 0.66} Q ${W * 0.22} ${HArea * 0.58} ${W * 0.42} ${HArea * 0.74} L ${W * 0.46} ${HArea} Z" fill="url(#hatch-dark)" stroke="#0A0A0A" stroke-width="4"/>`
  }

  if (!hayPersona) return fondoAmbiente

  if (plano === 'primer-plano') {
    return `${fondoAmbiente}${dibujarPersona({ cx, headY: HArea * 0.40, headR: 84, torsoH: HArea * 0.45, gesto, sorpresa, escala: 1.35 })}`
  }
  if (plano === 'plano-americano' || plano === 'plano-general') {
    const s = plano === 'plano-general' ? 0.66 : 0.82
    return `${fondoAmbiente}${dibujarPersona({ cx, headY: HArea * 0.28, headR: 46, torsoH: HArea * 0.44, gesto, sorpresa, escala: s })}`
  }
  // plano-medio (default)
  return `${fondoAmbiente}${dibujarPersona({ cx, headY: HArea * 0.34, headR: 62, torsoH: HArea * 0.48, gesto, sorpresa, escala: 1.05 })}`
}

function dibujarOverlays(overlays = [], W, HArea) {
  if (!Array.isArray(overlays) || !overlays.length) return ''
  return overlays.map((ov) => {
    const pos = String(ov.posicion || 'arriba').toLowerCase()
    const etq = truncar(ov.etiqueta || ov.tipo || 'OVERLAY', 34)
    let x = W * 0.14
    let y = HArea * 0.1
    let w = W * 0.72
    let h = 64

    if (pos.includes('abajo') || pos.includes('inferior')) {
      y = HArea * 0.72
      h = 68
    } else if (pos.includes('centro')) {
      y = HArea * 0.42
      h = 74
    } else if (pos.includes('izq')) {
      x = W * 0.06; y = HArea * 0.16; w = W * 0.42; h = 96
    } else if (pos.includes('der') || pos.includes('esquina')) {
      x = W * 0.52; y = HArea * 0.16; w = W * 0.42; h = 96
    }
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="url(#hatch-light)" fill-opacity="0.88" stroke="#1A1A1A" stroke-width="2.5" stroke-dasharray="6 4"/>
        <rect x="${x + 8}" y="${y + h / 2 - 12}" width="${w - 16}" height="24" rx="4" fill="#FFFFFF" fill-opacity="0.92"/>
        <text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="11.5" font-weight="800" fill="#0A0A0A">[${escaparXml(String(ov.tipo || 'EDICIÓN').toUpperCase())}: ${escaparXml(etq)}]</text>
      </g>`
  }).join('\n')
}

function dibujarMovimientoCamara(mov = 'fija', W, HArea) {
  const m = String(mov || 'fija').toLowerCase()
  const badge = (txt) => `
    <rect x="${W - 144}" y="14" width="130" height="24" rx="4" fill="#1A1A1A"/>
    <text x="${W - 79}" y="30" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="11" font-weight="700" fill="#FFFFFF">CAM: ${escaparXml(txt)}</text>`

  if (m === 'push-in' || m === 'zoom-rapido') {
    return `${badge(m === 'zoom-rapido' ? 'ZOOM RÁPIDO' : 'PUSH-IN')}
      <path d="M 36 52 L 72 82 M 72 82 L 54 80 M 72 82 L 68 64" fill="none" stroke="#333333" stroke-width="3" stroke-linecap="round"/>
      <path d="M ${W - 36} 52 L ${W - 72} 82 M ${W - 72} 82 L ${W - 54} 80 M ${W - 72} 82 L ${W - 68} 64" fill="none" stroke="#333333" stroke-width="3" stroke-linecap="round"/>`
  }
  if (m === 'paneo-izq' || m === 'paneo-der') {
    const dir = m === 'paneo-izq' ? '← PAN IZQ' : 'PAN DER →'
    const x1 = m === 'paneo-izq' ? W * 0.65 : W * 0.35
    const x2 = m === 'paneo-izq' ? W * 0.35 : W * 0.65
    return `${badge(dir)}
      <line x1="${x1}" y1="48" x2="${x2}" y2="48" stroke="#1A1A1A" stroke-width="3.5" stroke-linecap="round" marker-end="url(#arrow-black)"/>`
  }
  if (m === 'handheld') {
    return `${badge('EN MANO')}
      <path d="M 18 70 Q 24 90 18 110 Q 12 130 18 150" fill="none" stroke="#555555" stroke-width="2.5"/>
      <path d="M ${W - 18} 70 Q ${W - 12} 90 ${W - 18} 110 Q ${W - 24} 130 ${W - 18} 150" fill="none" stroke="#555555" stroke-width="2.5"/>`
  }
  return badge('FIJA')
}

export function generarSvgEscena(escena, { formato = 'vertical' } = {}) {
  const vertical = formato !== 'horizontal'
  const W = vertical ? 540 : 960
  const H = vertical ? 960 : 540
  const pieH = vertical ? 190 : 124
  const HArea = H - pieH
  const num = String(escena.numero || 1).padStart(2, '0')
  const dur = escena.duracionSeg ? `${Number(escena.duracionSeg).toFixed(1)}s` : ''
  const planoLabel = String(escena.plano || 'plano-medio').toUpperCase()

  const zonaSegura = vertical
    ? `<rect x="14" y="62" width="${W - 96}" height="${HArea - 220}" fill="none" stroke="#CCCCCC" stroke-width="1.5" stroke-dasharray="5 5"/>
       <text x="20" y="${HArea - 165}" font-family="ui-monospace, Menlo, monospace" font-size="9.5" fill="#888888">ZONA SEGURA TIKTOK/REELS</text>`
    : ''

  const tercios = `
    <line x1="${W / 3}" y1="0" x2="${W / 3}" y2="${HArea}" stroke="#E2E2E2" stroke-width="1" stroke-dasharray="4 6"/>
    <line x1="${(W * 2) / 3}" y1="0" x2="${(W * 2) / 3}" y2="${HArea}" stroke="#E2E2E2" stroke-width="1" stroke-dasharray="4 6"/>
    <line x1="0" y1="${HArea / 3}" x2="${W}" y2="${HArea / 3}" stroke="#E2E2E2" stroke-width="1" stroke-dasharray="4 6"/>
    <line x1="0" y1="${(HArea * 2) / 3}" x2="${W}" y2="${(HArea * 2) / 3}" stroke="#E2E2E2" stroke-width="1" stroke-dasharray="4 6"/>`

  const decir = truncar(escena.queDecir || escena.locucion || '', vertical ? 64 : 110)
  const hacer = truncar(escena.queHacer || escena.direccionVisual || '', vertical ? 64 : 110)
  const enEd = truncar(escena.enEdicion || '', vertical ? 64 : 110)

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="hatch-light" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill="#F4F4F4"/>
      <line x1="0" y1="0" x2="0" y2="8" stroke="#CCCCCC" stroke-width="1.5"/>
    </pattern>
    <pattern id="hatch-mid" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill="#DCDCDC"/>
      <line x1="0" y1="0" x2="0" y2="8" stroke="#888888" stroke-width="2"/>
    </pattern>
    <pattern id="hatch-dark" width="7" height="7" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="7" height="7" fill="#4A4A4A"/>
      <line x1="0" y1="0" x2="0" y2="7" stroke="#222222" stroke-width="2"/>
    </pattern>
    <marker id="arrow-black" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1A1A1A"/>
    </marker>
  </defs>

  <!-- Lienzo blanco/gris técnico -->
  <rect width="${W}" height="${H}" fill="#FAFAFA"/>
  ${tercios}
  ${zonaSegura}

  <!-- Escenario y sujeto -->
  ${dibujarEscenarioPlano(escena, W, HArea)}
  ${escena.svgExtra ? `<g stroke="#1A1A1A" fill="none">${escena.svgExtra}</g>` : ''}
  ${dibujarOverlays(escena.overlays, W, HArea)}
  ${dibujarMovimientoCamara(escena.movimientoCamara, W, HArea)}

  <!-- Etiqueta superior izquierda -->
  <rect x="14" y="14" width="210" height="24" rx="4" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="2"/>
  <text x="24" y="30" font-family="ui-monospace, Menlo, monospace" font-size="11.5" font-weight="800" fill="#0A0A0A">ESCENA ${num}${dur ? ` · ${escaparXml(dur)}` : ''} · ${escaparXml(planoLabel)}</text>

  <!-- Borde técnico del cuadro -->
  <rect x="2" y="2" width="${W - 4}" height="${HArea - 4}" fill="none" stroke="#1A1A1A" stroke-width="2.5"/>

  <!-- Banda inferior de guía de rodaje (estrictamente blanco/gris/negro) -->
  <rect x="0" y="${HArea}" width="${W}" height="${pieH}" fill="#EDEDED"/>
  <line x1="0" y1="${HArea}" x2="${W}" y2="${HArea}" stroke="#0A0A0A" stroke-width="3"/>

  <text x="16" y="${HArea + 24}" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="14" font-weight="800" fill="#0A0A0A">${escaparXml(truncar(escena.nombre || `Escena ${num}`, 48))}</text>
  <text x="16" y="${HArea + 48}" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="12" font-weight="700" fill="#1A1A1A">DECIR: <tspan font-weight="400" fill="#333333">«${escaparXml(decir)}»</tspan></text>
  <text x="16" y="${HArea + 72}" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="12" font-weight="700" fill="#1A1A1A">HACER: <tspan font-weight="400" fill="#333333">${escaparXml(hacer)}</tspan></text>
  ${enEd ? `<text x="16" y="${HArea + 96}" font-family="-apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif" font-size="11.5" font-weight="700" fill="#444444">EDICIÓN: <tspan font-weight="400" fill="#555555">${escaparXml(enEd)}</tspan></text>` : ''}
</svg>`
}

// Chrome headless a veces no logra capturar al primer intento (sobre todo en máquinas cargadas): se reintenta
// solo ese fallo de protocolo, hasta 3 veces; cualquier otro error sale tal cual.
const CAPTURA_TRANSITORIA = /Protocol error|Unable to capture screenshot/i

export async function svgAPngChrome(page, svgString, outPngPath, width, height) {
  await page.setViewportSize({ width, height })
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(svgString, 'utf8').toString('base64')}`
  await page.setContent(`<!doctype html><html><body style="margin:0;padding:0;background:#FAFAFA;overflow:hidden;"><img id="s" src="${dataUri}" width="${width}" height="${height}" style="display:block;"/></body></html>`, { waitUntil: 'load' })
  for (let intento = 1; ; intento++) {
    try {
      await page.screenshot({ path: outPngPath, type: 'png' })
      return
    } catch (err) {
      if (intento >= 3 || !CAPTURA_TRANSITORIA.test(String(err?.message || err))) throw err
      await new Promise((r) => setTimeout(r, 250 * intento))
    }
  }
}

async function forzarEscalaGrisesPng(pngPath) {
  const ffmpeg = ffmpegBin()
  const tmp = `${pngPath}.gray.png`
  try {
    await execFileAsync(ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-i', pngPath,
      '-vf', 'format=gray,format=rgb24',
      tmp
    ], { timeout: 15000 })
    await fs.rename(tmp, pngPath)
  } catch {
    await fs.rm(tmp, { force: true }).catch(() => {})
  }
}

export async function generarCroquisStoryboard(jsonPathOrObj, salidaDir, { formato = 'vertical' } = {}) {
  const data = typeof jsonPathOrObj === 'string'
    ? JSON.parse(await fs.readFile(resolve(jsonPathOrObj), 'utf8'))
    : jsonPathOrObj
  if (!data || !Array.isArray(data.escenas) || data.escenas.length === 0) {
    throw new Error('croquis.json debe contener un arreglo no vacío en "escenas".')
  }

  const fmt = data.formato || formato || 'vertical'
  const vertical = fmt !== 'horizontal'
  const W = vertical ? 540 : 960
  const H = vertical ? 960 : 540
  const dirSalida = resolve(salidaDir)
  await fs.mkdir(dirSalida, { recursive: true })

  const exeChrome = CHROME_PATHS.find((p) => existsSync(p))
  let browser
  try {
    browser = await chromium.launch({
      headless: true,
      ...(exeChrome ? { executablePath: exeChrome } : {}),
      args: ['--disable-lcd-text', '--force-color-profile=srgb']
    })
  } catch {
    browser = await chromium.launch({
      headless: true,
      channel: 'chrome',
      args: ['--disable-lcd-text', '--force-color-profile=srgb']
    }).catch(() => null)
  }

  const escenasOut = []
  try {
    const page = browser ? await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }) : null
    for (let i = 0; i < data.escenas.length; i++) {
      const esc = { ...data.escenas[i], numero: data.escenas[i].numero ?? (i + 1) }
      const numStr = String(esc.numero).padStart(2, '0')
      const svg = generarSvgEscena(esc, { formato: fmt })
      const svgPath = join(dirSalida, `escena-${numStr}.svg`)
      const pngPath = join(dirSalida, `escena-${numStr}.png`)
      await fs.writeFile(svgPath, svg, 'utf8')

      if (page) {
        await svgAPngChrome(page, svg, pngPath, W, H)
      } else {
        // Respaldo con FFmpeg solo si la build tiene rasterizador SVG (si falla, fallaremos abajo al validar PNGs)
        await execFileAsync(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-i', svgPath, pngPath], { timeout: 15000 }).catch(() => {})
      }
      if (!existsSync(pngPath)) {
        throw new Error(`No se pudo rasterizar el PNG del croquis Escena ${numStr} (se requiere Google Chrome o soporte SVG en FFmpeg).`)
      }
      await forzarEscalaGrisesPng(pngPath)

      escenasOut.push({
        numero: esc.numero,
        nombre: esc.nombre || `Escena ${esc.numero}`,
        plano: esc.plano || 'plano-medio',
        duracionSeg: Number(esc.duracionSeg) || 3,
        movimientoCamara: esc.movimientoCamara || 'fija',
        svgPath,
        pngPath,
        queDecir: esc.queDecir || esc.locucion || '',
        queHacer: esc.queHacer || esc.direccionVisual || '',
        enEdicion: esc.enEdicion || ''
      })
    }

    // Construir hoja storyboard.png combinada en blanco/negro/grises
    const storyboardPath = join(dirSalida, 'storyboard.png')
    const validPngs = escenasOut.filter((e) => e.pngPath && existsSync(e.pngPath))
    if (page && validPngs.length > 0) {
      const cols = vertical ? Math.min(4, validPngs.length) : Math.min(2, validPngs.length)
      const rows = Math.ceil(validPngs.length / cols)
      const cellW = vertical ? 320 : 520
      const cellH = Math.round((cellW * H) / W)
      const gap = 18
      const pad = 28
      const headerH = 84
      const boardW = pad * 2 + cols * cellW + (cols - 1) * gap
      const boardH = headerH + pad + rows * cellH + (rows - 1) * gap + pad

      const imgsHtml = await Promise.all(validPngs.map(async (e) => {
        const b64 = (await fs.readFile(e.pngPath)).toString('base64')
        return `<div style="width:${cellW}px;height:${cellH}px;border:2px solid #1A1A1A;background:#FFFFFF;overflow:hidden;"><img src="data:image/png;base64,${b64}" style="width:100%;height:100%;display:block;"/></div>`
      }))

      const htmlBoard = `<!doctype html><html><body style="margin:0;background:#F2F2F2;font-family:-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:#0A0A0A;">
        <div style="width:${boardW}px;padding:${pad}px;box-sizing:border-box;">
          <div style="height:${headerH - pad}px;border-bottom:3px solid #1A1A1A;margin-bottom:${pad}px;display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:10px;">
            <div>
              <div style="font-family:ui-monospace,Menlo,monospace;font-size:12px;font-weight:700;color:#555555;">GUÍA GRÁFICA DE RODAJE (BLANCO / GRIS / NEGRO)</div>
              <div style="font-size:22px;font-weight:900;color:#0A0A0A;">${escaparXml(data.titulo || 'Storyboard Video Propio')}</div>
            </div>
            <div style="font-family:ui-monospace,Menlo,monospace;font-size:12px;font-weight:700;color:#333333;">${validPngs.length} ESCENAS · ${vertical ? '9:16 VERTICAL' : '16:9 HORIZONTAL'}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(${cols}, ${cellW}px);gap:${gap}px;">
            ${imgsHtml.join('\n')}
          </div>
        </div>
      </body></html>`

      await page.setViewportSize({ width: boardW, height: boardH })
      await page.setContent(htmlBoard, { waitUntil: 'load' })
      await page.screenshot({ path: storyboardPath, type: 'png' })
      await forzarEscalaGrisesPng(storyboardPath)
    } else if (validPngs.length > 0) {
      // Respaldo de hoja combinada con FFmpeg tile si el fallback de PNG funcionó sin Chrome
      const cols = vertical ? Math.min(4, validPngs.length) : Math.min(2, validPngs.length)
      const rows = Math.ceil(validPngs.length / cols)
      const cellW = vertical ? 320 : 520
      const cellH = Math.round((cellW * H) / W)
      const inputs = validPngs.flatMap((e) => ['-i', e.pngPath])
      const filter = `${validPngs.map((_, i) => `[${i}:v]scale=${cellW}:${cellH},format=gray,format=rgb24[v${i}]`).join(';')};${validPngs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${validPngs.length}:layout=${validPngs.map((_, i) => `${(i % cols) * cellW}_${Math.floor(i / cols) * cellH}`).join('|')}:fill=white`
      await execFileAsync(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...inputs, '-filter_complex', filter, '-frames:v', '1', storyboardPath], { timeout: 30000 })
    }

    if (!existsSync(storyboardPath)) {
      throw new Error('No se pudo generar la hoja de storyboard (storyboard.png).')
    }

    return {
      ok: true,
      titulo: data.titulo || 'Storyboard Video Propio',
      formato: fmt,
      storyboardPath,
      escenas: escenasOut
    }
  } finally {
    await browser?.close().catch(() => {})
  }
}

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  const args = process.argv.slice(2)
  const pos = []
  let formato = 'vertical'
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--formato' && args[i + 1]) formato = args[++i]
    else if (!args[i].startsWith('--')) pos.push(args[i])
  }
  if (pos.length < 2) {
    console.error('Uso: node croquis.mjs <guiones/croquis.json> <croquis_dir> [--formato vertical|horizontal]')
    process.exit(1)
  }
  generarCroquisStoryboard(pos[0], pos[1], { formato })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error(JSON.stringify({ ok: false, error: err.message }))
      process.exit(1)
    })
}
