// The soundtrack keeps its original clock, including during rests. The score only rides its gain.
export function dirigirMusica(planos) {
  return planos.map((p, i) => {
    const texto = [p.locucion, p.dialogoEscena, p.texto === '—' ? '' : p.texto].filter(Boolean).join(' ').toLowerCase()
    const tramo = { numero: p.numero, inicio: p.inicio, fin: p.inicio + p.duracion }
    if (p.audio === 'escena') {
      const cierre = i === planos.length - 1
      return { ...tramo, motivo: cierre ? 'cierre a cámara' : 'sonido directo', nivel: cierre ? 0.92 : 0.7 }
    }
    if (/[¿?]/.test(texto)) return { ...tramo, motivo: 'pregunta', nivel: 0.6 }
    if (/\b(pero|problema|error|fallo|fallos|roto|sin embargo|a ciegas|hasta que|no funcionaba)\b/.test(texto) && !/\b(de .+ a esto|ahora|por fin)\b/.test(texto))
      return { ...tramo, motivo: 'tensión', nivel: 0.65 }
    if (!i || !texto || /\b(ahora|resultado|por fin|al fin|de .+ a esto|soluci[oó]n|así sali[oó])\b/.test(texto))
      return { ...tramo, motivo: 'apertura o revelación', nivel: 1 }
    return { ...tramo, motivo: 'narración', nivel: 0.89 }
  })
}
