// Original score of a film in sequence, synthesized: tension that grows and holds its breath, a hit on every event, and
// chords that open at each cut until the last one resolves. No samples, so there is nothing to license.
import { MELODIAS, tocar } from './melodia.mjs'

const SR = 48000
const ACORDES = [[58.3, 116.5, 174.6, 233.1, 293.7, 466.2], [43.7, 87.3, 174.6, 261.6, 349.2, 523.3], [65.4, 130.8, 196, 261.6, 392, 523.3]]
const FINAL = [36.7, 73.4, 146.8, 220, 293.7, 370]
const AIRE = 0.12

/** Moments that get the breath: the sound sinks and stops just before the hit. Too close together it stops being a surprise. */
export function respiros(eventos) {
  const r = []
  for (const e of eventos) if (e.tipo === 'impacto' && e.t > 1.8 && e.t - (r.at(-1) ?? -9) > 4) r.push(e.t)
  return r
}

function wavVacio(N) {
  const b = Buffer.alloc(44 + N * 4)
  b.write('RIFF'); b.writeUInt32LE(36 + N * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 4, 40)
  return b
}

/** Effects made here, without samples: [seconds before the moment, seconds after, peak, (t, kit) => sample]. */
export const PROPIOS = {
  // A dry crack and a rumble that rolls away.
  relampago: [0, 3.2, 0.75, (t, k) => k.grave(k.azar(), 5000) * Math.exp(-t * 16) * 0.9 + k.grave2(k.azar(), 110) * 5 * Math.min(1, t / 0.08) * Math.exp(-t * 1.3) * (0.65 + 0.35 * Math.sin(t * 9 + Math.sin(t * 4)))],
  // The water piles up, breaks and drains.
  ola: [0.7, 2.4, 0.8, (t, k) => k.grave(k.azar(), t < 0 ? 300 + 2600 * (1 + t / 0.7) ** 3 : 300 + 2600 * Math.exp(-t * 1.6)) * (t < 0 ? (1 + t / 0.7) ** 2 : Math.exp(-t * 1.5)) + k.grave2(k.azar(), 90) * 3 * (t < 0 ? 0 : Math.exp(-t * 3))],
  // Steel under load: partials that do not match, slipping.
  metal: [0, 2.2, 0.4, (t, k) => [61, 97.3, 151.7, 236.1, 383].reduce((s, f, i) => s + Math.sin(2 * Math.PI * f * (t + 0.05 * t * t) + 2.5 * Math.sin(t * (5 + i))) / (i + 1), 0) * Math.min(1, t / 0.12) * Math.exp(-t * 1.5) * (0.6 + 0.4 * Math.sin(t * 23 + 5 * Math.sin(t * 3)))],
  latido: [0, 0.7, 0.8, (t) => [[0, 1], [0.27, 0.7]].reduce((s, [d, g]) => (t < d ? s : s + g * Math.sin(2 * Math.PI * (46 * (t - d) + 2.2 * (1 - Math.exp(-(t - d) * 30)))) * Math.exp(-(t - d) * 13)), 0)],
  // One beat of very large wings.
  alas: [0.18, 0.8, 0.8, (t, k) => { const e = Math.exp(-(((t - 0.03) / (t < 0.03 ? 0.09 : 0.24)) ** 2)); return k.grave(k.azar(), 200 + 700 * e) * 1.6 * e + Math.sin(2 * Math.PI * 43 * t) * 0.7 * e }],
  // The current dies.
  apagon: [0, 1.1, 0.45, (t, k) => { const f = 118 * t - 38 * t * t; return (Math.sin(2 * Math.PI * f) + 0.5 * Math.sin(4 * Math.PI * f) + 0.3 * Math.sin(6 * Math.PI * f)) * Math.exp(-t * 3) + k.azar() * Math.exp(-t * 120) }]
}

/** The own effects of a film as a stereo WAV. `eventos`: [{ t, tipo, vol }]. */
export function efectosPropios(total, eventos) {
  const N = Math.round(total * SR), L = new Float64Array(N), R = new Float64Array(N)
  eventos.filter((e) => PROPIOS[e.tipo]).forEach((e, n) => {
    const [antes, despues, pico, voz] = PROPIOS[e.tipo], largo = Math.round((antes + despues) * SR)
    for (const [c, canal] of [L, R].entries()) {
      let semilla = 7919 * (n + 1) + 101 * c, a = 0, b = 0
      // Each side has its own noise: that is what makes it wide.
      const k = { azar: () => ((semilla = (semilla * 48271) % 2147483647) / 2147483647) * 2 - 1, grave: (x, f) => (a += (x - a) * (1 - Math.exp((-2 * Math.PI * f) / SR))), grave2: (x, f) => (b += (x - b) * (1 - Math.exp((-2 * Math.PI * f) / SR))) }
      const m = Float64Array.from({ length: largo }, (_, i) => voz(i / SR - antes, k) * Math.min(1, i / 96, (largo - i) / 4800))
      const g = (pico * (e.vol ?? 1)) / m.reduce((x, v) => Math.max(x, Math.abs(v)), 1e-9), i0 = Math.round((e.t - antes) * SR)
      for (let i = Math.max(0, -i0); i < largo && i0 + i < N; i++) canal[i0 + i] += m[i] * g
    }
  })
  const b = wavVacio(N)
  for (let i = 0; i < N; i++) { b.writeInt16LE(Math.round(Math.tanh(L[i]) * 32000), 44 + i * 4); b.writeInt16LE(Math.round(Math.tanh(R[i]) * 32000), 46 + i * 4) }
  return b
}

/** @returns {Buffer} 16-bit stereo WAV of `total` seconds. `eventos`: [{ t, tipo }]; `cortes`: seconds; `musica: false`: only the hits. */
export function componer({ total, eventos: todos = [], cortes = [], animo = 'tenso', musica = true }) {
  const eventos = todos.filter((e) => e.tipo === 'impacto' || e.tipo === 'golpe')
  const N = Math.round(total * SR), L = new Float64Array(N), R = new Float64Array(N)
  let semilla = 1
  const azar = () => ((semilla = (semilla * 48271) % 2147483647) / 2147483647) * 2 - 1
  const pon = (i, v, p) => { L[i] += v * Math.cos((p + 1) * Math.PI / 4); R[i] += v * Math.sin((p + 1) * Math.PI / 4) }
  const tramo = (a, b) => [Math.max(0, Math.round(a * SR)), Math.min(N, Math.round(b * SR))]
  const pad = (f, a, b, g, entra = 0.4, sale = 0.6, armonicos = 6) => {
    const [i0, i1] = tramo(a, b)
    for (const [desafina, p] of [[-0.12, -0.7], [0.09, 0.6], [0, 0]]) {
      let fase = azar()
      for (let k = i0; k < i1; k++) {
        const t = k / SR
        fase += f * 2 ** ((desafina + 0.05 * Math.sin(t * 5 + p * 3)) / 12) / SR
        let v = 0
        for (let h = 1; h <= armonicos; h++) v += Math.sin(2 * Math.PI * fase * h) / h ** 1.5
        pon(k, v * g * 0.33 * Math.max(0, Math.min(1, (t - a) / entra, (b - t) / sale)), p)
      }
    }
  }
  const golpe = (t0, g, f0 = 95, dura = 1.8) => {
    const [i0, i1] = tramo(t0, t0 + dura)
    let fase = 0
    for (let k = i0; k < i1; k++) {
      const t = k / SR - t0
      fase += (32 + f0 * Math.exp(-t * 16)) / SR
      pon(k, (Math.sin(2 * Math.PI * fase) * Math.exp(-t * 2.4) + azar() * 0.35 * Math.exp(-t * 28)) * g, 0)
    }
  }

  if (musica && MELODIAS[animo]) {
    // A tender scene is not hit like an action one: the music carries it and the blows only lean on it.
    const suave = MELODIAS[animo].golpes
    for (const e of eventos) golpe(e.t, (e.tipo === 'impacto' ? 0.6 : 0.3) * suave, 60, 1.4)
    const [l, r] = tocar(animo, total), b = wavVacio(N)
    for (let k = 0; k < N; k++) { b.writeInt16LE(Math.round(Math.tanh(L[k] + l[k]) * 32000), 44 + k * 4); b.writeInt16LE(Math.round(Math.tanh(R[k] + r[k]) * 32000), 46 + k * 4) }
    return b
  }

  const impacto = eventos.find((e) => e.tipo === 'impacto' && e.t > 1)
  const abre = animo === 'tenso' ? impacto?.t ?? Math.min(total / 2, cortes[0] ?? total / 2) : 0
  if (musica && abre > 0) {
    const fin = abre - AIRE, corto = Math.min(1, fin / 3.6)
    pad(36.7, 0, fin, 0.34, 0.05, 0.05, 10); pad(73.4, 0, fin, 0.2, 0.3, 0.05, 9)
    pad(77.8, 0.8 * corto, fin, 0.13, 1.4 * corto, 0.05, 9); pad(311.1, 1.2 * corto, fin, 0.05, 1.3 * corto, 0.04, 4)
    for (let t = 0, i = 0; t < abre - 0.3; t += 0.375, i++) golpe(t, i % 4 ? 0.22 : 0.42, 50, 0.35)
    let filtro = 0
    const desde = 1.2 * corto, [i0, i1] = tramo(desde, fin)
    for (let k = i0; k < i1; k++) { const u = (k / SR - desde) / (fin - desde); filtro += (azar() - filtro) * (0.02 + 0.4 * u * u); pon(k, filtro * u * u * 0.5, Math.sin(u * 9) * 0.6) }
  }
  for (const e of eventos) golpe(e.t, e.tipo === 'impacto' ? 1.05 : 0.5, e.tipo === 'impacto' ? 95 : 70)
  // The low end punctuates, it does not mark every cut: at least 3 s between hits.
  const graves = eventos.map((e) => e.t)
  for (const t of cortes) if (graves.every((g) => Math.abs(g - t) >= 3)) { golpe(t, 0.4, 80, 1.4); graves.push(t) }

  // Chords change on the cuts and events after the opening; long stretches are split so the harmony keeps moving.
  const marcas = [abre]
  for (const t of [...cortes, ...eventos.map((e) => e.t)].sort((a, b) => a - b)) if (t - marcas.at(-1) >= 1.2 && total - t >= 1.2) marcas.push(t)
  const cambios = marcas.flatMap((a, i) => { const b = marcas[i + 1] ?? total, n = Math.max(1, Math.round((b - a) / 3)); return Array.from({ length: n }, (_, k) => a + ((b - a) * k) / n) })
  if (musica) cambios.forEach((a, i) => {
    const ultimo = i === cambios.length - 1, b = ultimo ? total : cambios[i + 1] + 0.1
    ;(ultimo ? FINAL : ACORDES[i % 3]).forEach((f, k) => pad(f, a, b, [0.3, 0.24, 0.17, 0.14, 0.11, 0.07][k] * (ultimo ? 0.75 : 1), i || !abre ? 0.25 : AIRE, ultimo ? Math.min(1.9, (b - a) / 2) : 0.25, k < 2 ? 8 : 5))
    if (!ultimo) pad([587.3, 698.5, 659.3][i % 3], a + 0.3, Math.min(total, a + 1.8), 0.055, 0.3, 0.7, 3)
  })

  // A small room.
  for (const [canal, otro] of [[L, Float64Array.from(R)], [R, Float64Array.from(L)]]) for (const [t, g] of [[0.031, 0.3], [0.047, 0.26], [0.073, 0.22], [0.111, 0.17], [0.173, 0.13], [0.257, 0.09]]) { const n = Math.round(t * SR); for (let k = N - 1; k >= n; k--) canal[k] += otro[k - n] * g }
  let pico = 1e-9
  for (let k = 0; k < N; k++) pico = Math.max(pico, Math.abs(L[k]), Math.abs(R[k]))
  const b = wavVacio(N)
  const corte = Math.round((abre - AIRE) * SR)
  for (let k = 0; k < N; k++) {
    const g = !musica ? 1 : k < corte ? 0.8 + (0.25 * k) / SR / abre : 1.5
    b.writeInt16LE(Math.round((Math.tanh((L[k] / pico) * g) / 0.906) * 30000), 44 + k * 4)
    b.writeInt16LE(Math.round((Math.tanh((R[k] / pico) * g) / 0.906) * 30000), 46 + k * 4)
  }
  return b
}
