// Subtitles of a fused video: one look for every scene, chosen by the main style or the project.
import { normalizarSubtitulos } from '../cartoon/subtitulos.mjs'

const ass = (hex) => `&H00${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase()
const reloj = (s) => {
  const c = Math.max(0, Math.round(s * 100))
  return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`
}
const limpio = (t) => String(t).replace(/[{}\\\n]/g, '')

/** Groups words in short lines: at most 4 words or 24 characters, never across a pause or the end of a sentence. */
export function agruparPalabras(words) {
  const grupos = []
  for (const w of words) {
    const g = grupos.at(-1), previa = g?.at(-1)
    const cabe = g && g.length < 4 && g.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length <= 24
    if (cabe && w.start - previa.end < 0.45 && !/[.!?…]$/.test(previa.text)) g.push(w)
    else grupos.push([w])
  }
  return grupos
}

export function documentoAss(words, { ancho, alto, total, look, cortes = [] }) {
  const l = normalizarSubtitulos(look)
  const tam = Math.round(Math.min(ancho, alto) * { pequeno: 0.07, normal: 0.088, grande: 0.108 }[l.tamano])
  const alin = { abajo: 2, centro: 5, arriba: 8 }[l.posicion]
  const margen = Math.round(alto * (l.posicion === 'centro' ? 0 : alto > ancho ? 0.2 : 0.08))
  const lineas = []
  const grupos = agruparPalabras(words)
  grupos.forEach((g, i) => {
    // A line never survives the cut to the next scene.
    const siguiente = cortes.find((c) => c > g.at(-1).start + 0.05) ?? total
    const corte = Math.floor(siguiente * 100) / 100 // ASS counts hundredths: rounding up would show it one frame late
    const tope = Math.min(total, corte, grupos[i + 1]?.[0].start ?? total)
    g.forEach((w, k) => {
      const fin = k < g.length - 1 ? g[k + 1].start : Math.min(tope, w.end + 0.35)
      if (fin <= w.start) return
      const texto = g.map((x, j) => (j === k ? `{\\c${ass(l.destacado)}&}${limpio(x.text)}{\\c${ass(l.color)}&}` : limpio(x.text))).join(' ')
      lineas.push(`Dialogue: 0,${reloj(w.start)},${reloj(fin)},Voz,,0,0,0,,${texto}`)
    })
  })
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${ancho}
PlayResY: ${alto}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Voz,Poppins ExtraBold,${tam},${ass(l.color)},${ass(l.color)},&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(tam * 0.07))},0,${alin},${Math.round(ancho * 0.08)},${Math.round(ancho * 0.08)},${margen},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lineas.join('\n')}
`
}
