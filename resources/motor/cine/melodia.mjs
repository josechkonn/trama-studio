// Music of a film that is not tense: a slow progression under the scene, played by a soft instrument over a warm pad.
// Synthesized like the rest of the score, so there is nothing to license. Which one plays is chosen by the story.
const SR = 48000
const hz = (n) => 440 * 2 ** ((n - 69) / 12)

/** bpm; acordes: MIDI notes, the last one is home; notas: which note of the chord on each eighth (null = silence). */
export const MELODIAS = {
  sereno: { bpm: 62, acordes: [[48, 55, 62, 64], [45, 52, 60, 67], [41, 53, 57, 64], [48, 55, 60, 64]], notas: [0, 2, 3, null, 1, null, 2, null], timbre: 'piano', colchon: 0.5, golpes: 0.5 },
  // An old music box on a tape that is not quite steady, very wet: how a memory sounds.
  nostalgico: { bpm: 58, acordes: [[41, 57, 60, 64], [40, 55, 59, 62], [38, 57, 60, 65], [36, 55, 59, 64]], notas: [3, null, 2, 1, null, 3, null, 2], timbre: 'caja', colchon: 0.85, golpes: 0.3, cinta: 0.13, sala: 0.6 },
  alegre: { bpm: 108, acordes: [[48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [48, 60, 64, 67]], notas: [1, 2, 3, 2, 1, 3, 2, 3], timbre: 'piano', colchon: 0.25, golpes: 0.6, pulso: 0.35, sala: 0.2 },
  misterio: { bpm: 66, acordes: [[45, 57, 60, 64], [44, 56, 60, 65], [41, 57, 60, 63], [45, 57, 60, 64]], notas: [3, null, null, 2, null, 1, null, null], timbre: 'caja', colchon: 0.8, golpes: 0.8, cinta: 0.05, sala: 0.55 },
  epico: { bpm: 84, acordes: [[45, 52, 57, 64], [41, 53, 57, 60], [43, 55, 59, 62], [45, 52, 57, 64]], notas: [0, 1, 2, 1, 3, 1, 2, 1], timbre: 'piano', colchon: 1, golpes: 1, pulso: 0.9, crece: true, sala: 0.35 }
}

const TIMBRES = {
  caja: { cae: 2.2, sube: 24, parciales: [[1, 1], [2.76, 0.22], [5.4, 0.06]] },
  piano: { cae: 1.9, sube: 12, parciales: [[1, 1], [2, 0.42], [3, 0.16], [4.01, 0.07]] }
}

/** Two channels of `total` seconds at an even level. */
export function tocar(animo, total) {
  const m = MELODIAS[animo], N = Math.round(total * SR), L = new Float64Array(N), R = new Float64Array(N)
  // Whole chords: the progression always ends at home, on the last one.
  const cuantos = Math.max(2, Math.round(total / ((60 / m.bpm) * 4))), dura = total / cuantos, paso = dura / 8, timbre = TIMBRES[m.timbre]
  const nota = (n, t0, g, p) => {
    const f = hz(n), i0 = Math.round(t0 * SR), i1 = Math.min(N, i0 + Math.round(3.2 * SR))
    for (const [k, [parcial, peso]] of timbre.parciales.entries()) {
      const w = (2 * Math.PI * f * parcial) / SR, c = timbre.cae * (1 + k * 0.9)
      for (let i = i0; i < i1; i++) {
        const t = (i - i0) / SR, v = Math.sin(w * (i - i0) + (m.cinta ? (m.cinta * 0.0578 * f * parcial * Math.sin(5 * (i / SR))) / 5 * 2 * Math.PI : 0)) * peso * Math.exp(-t * c) * Math.min(1, t * 200) * g
        L[i] += v * (1 - p); R[i] += v * (1 + p)
      }
    }
  }
  const colchon = (n, a, b, g) => {
    const f = hz(n), i0 = Math.max(0, Math.round((a - 0.5) * SR)), i1 = Math.min(N, Math.round((b + 0.7) * SR))
    for (const [canal, fino] of [[L, 0.9975], [R, 1.0025]]) for (let i = i0; i < i1; i++) {
      const t = i / SR, w = 2 * Math.PI * f * fino * t + (m.cinta || 0.03) * 3 * Math.sin(4.2 * t)
      canal[i] += (Math.sin(w) + 0.3 * Math.sin(2 * w) + 0.1 * Math.sin(3 * w)) * g * Math.min(1, (i - i0) / SR / 1, (i1 - i) / SR / 1)
    }
  }
  const bombo = (t0, g) => { let fase = 0; for (let i = Math.round(t0 * SR), k = 0; i < N && k < SR * 0.4; i++, k++) { fase += (45 + 70 * Math.exp((-k / SR) * 30)) / SR; const v = Math.sin(2 * Math.PI * fase) * Math.exp((-k / SR) * 9) * g; L[i] += v; R[i] += v } }

  for (let c = 0; c < cuantos; c++) {
    const ultimo = c === cuantos - 1, acorde = m.acordes[ultimo ? 3 : c % 4], a = c * dura, crece = m.crece ? 0.45 + (0.75 * c) / cuantos : 1
    acorde.forEach((n, i) => colchon(n + (i ? 0 : 0), a, a + dura, m.colchon * crece * [0.13, 0.07, 0.06, 0.045][i]))
    m.notas.forEach((k, i) => {
      if (k === null || (ultimo && i > 3)) return
      nota(acorde[k] + (k ? 12 : 0) + (m.timbre === 'caja' ? 12 : 0), a + i * paso, crece * (i ? 0.13 : 0.19), 0.35 * Math.sin(c * 3 + i * 1.7))
    })
    if (m.pulso && !ultimo) for (let i = 0; i < 4; i++) bombo(a + i * 2 * paso, m.pulso * crece * (i ? 0.22 : 0.4))
  }

  // A hall: four echoes that feed themselves, darker each time, different on each side.
  const sala = m.sala ?? 0.4
  for (const [canal, s] of [[L, 1], [R, 1.037]]) {
    const seco = Float64Array.from(canal)
    for (const seg of [0.0437, 0.0531, 0.0613, 0.0719]) {
      const n = Math.round(seg * s * SR), eco = new Float64Array(n)
      let j = 0, grave = 0
      for (let i = 0; i < N; i++) { const v = eco[j]; grave += (v - grave) * 0.35; eco[j] = seco[i] + grave * 0.86; j = (j + 1) % n; canal[i] += v * sala * 0.28 }
    }
  }
  let suma = 0
  for (let i = 0; i < N; i++) suma += L[i] ** 2 + R[i] ** 2
  const g = 0.1 / Math.sqrt(suma / (2 * N) || 1)
  for (let i = 0; i < N; i++) { const e = g * Math.min(1, i / SR / 0.6, (N - i) / SR / 1.6); L[i] *= e; R[i] *= e }
  return [L, R]
}
