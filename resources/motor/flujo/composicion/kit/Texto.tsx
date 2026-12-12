// Texto cinético: entra letra a letra o palabra a palabra desde el desenfoque (como «Purity of Motion» o «bring in
// more customers»), se escribe con cursor (el buscador) y la palabra clave lleva el acento, con brillo si se pide.
import React from 'react'
import type { Elemento, Identidad, Paleta } from '../tipos'
import type { Estado } from './animar'
import { limitar } from './movimiento'

const vuelo = (p: number) => 1 - Math.pow(1 - p, 3)

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ%]/g, '')

export function Texto({ el, est, paleta, fuente, fuenteTitulos, identidad, t }: { el: Elemento; est: Estado; paleta: Paleta; fuente: string; fuenteTitulos?: string; identidad?: Identidad; t: number }) {
  const texto = el.texto ?? ''
  const tam = el.tam ?? 104
  // Los textos grandes son titulares: llevan la tipografía de títulos y el tratamiento de la identidad del video.
  const titular = tam >= 60 || (el.peso ?? 0) >= 750
  const familia = titular && fuenteTitulos ? fuenteTitulos : fuente
  const espaciado = identidad?.espaciado !== undefined ? `${identidad.espaciado}em` : tam > 70 ? '-0.02em' : '-0.01em'
  const alineacion = el.alinear ?? identidad?.alinear
  const color = est.color && est.mezclaColor > 0 ? est.color : el.color ?? paleta.texto
  // «destacar» puede llegar como texto o lista mixta desde la IA: se aplana a palabras sueltas antes de normalizar.
  const destacar = new Set(
    ([el.destacar] as unknown[]).flat(Infinity)
      .filter((x): x is string | number => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x)))
      .flatMap((x) => String(x).split(/[\s,;]+/))
      .filter(Boolean)
      .map(normal)
  )
  const como = el.entra.como
  const palabras = texto.split(/(\s+)/)
  const totalLetras = texto.replace(/\s/g, '').length || 1
  const totalPalabras = palabras.filter((p) => p.trim()).length || 1
  let letra = 0
  let palabra = 0
  const brillo = (c: string, fuerza: number) => (fuerza > 0 ? `0 0 ${tam * 0.25 * fuerza}px ${c}, 0 0 ${tam * 0.6 * fuerza}px ${c}88` : 'none')

  const piezas = palabras.map((p, i) => {
    if (!p.trim()) return <span key={i}>{p}</span>
    const clave = destacar.has(normal(p))
    const c = clave ? paleta.acento : color
    const fuerzaBrillo = (clave && el.brillo ? 1 : 0) + est.resalte * (clave ? 0.8 : 0)
    const iPalabra = palabra++
    if (como === 'letra') {
      const letras = [...p].map((ch, j) => {
        const k = letra++
        // Cada letra entra 0,7/(n) después de la anterior y tarda un tercio del total.
        // MEDIDAS.md: cada pieza vuela ~0,5–0,7 s con el pico de velocidad al principio (ease-out cúbica, no cuártica)
        const q = vuelo(limitar((est.revelado * 1.7 - (k / totalLetras)) / 0.7))
        return (
          <span key={j} style={{ display: 'inline-block', opacity: q, filter: `blur(${(1 - q) * tam * 0.12}px)`, transform: `translateY(${(1 - q) * tam * 0.9}px) scale(${1 + (1 - q) * 0.35})` }}>{ch}</span>
        )
      })
      return <span key={i} style={{ color: c, textShadow: brillo(c, fuerzaBrillo), whiteSpace: 'nowrap' }}>{letras}</span>
    }
    if (como === 'palabra') {
      const q = vuelo(limitar((est.revelado * 1.6 - iPalabra / totalPalabras) / 0.6))
      return (
        <span key={i} style={{ display: 'inline-block', color: c, opacity: q, filter: `blur(${(1 - q) * tam * 0.14}px)`, transform: `translateY(${(1 - q) * tam * 1.1}px) scale(${1 + (1 - q) * 0.15})`, textShadow: brillo(c, fuerzaBrillo) }}>{p}</span>
      )
    }
    return <span key={i} style={{ color: c, textShadow: brillo(c, fuerzaBrillo) }}>{p}</span>
  })

  let contenido: React.ReactNode = piezas
  if (como === 'escribe') {
    const n = Math.round(texto.length * est.revelado)
    const visible = texto.slice(0, n)
    const cursor = est.revelado < 1 || Math.floor(t * 2.2) % 2 === 0
    contenido = (
      <>
        {visible}
        <span style={{ opacity: cursor ? 1 : 0, color: paleta.acento, marginLeft: 2 }}>|</span>
      </>
    )
  }

  const subrayado = est.resalte > 0 && (el.acciones.some((a) => a.hace === 'subraya'))
  return (
    <div style={{
      fontFamily: familia, fontSize: tam, fontWeight: el.peso ?? identidad?.peso ?? 650, color, lineHeight: 1.08, letterSpacing: espaciado,
      textTransform: titular && identidad?.mayusculas ? 'uppercase' : undefined,
      textAlign: alineacion === 'izquierda' ? 'left' : alineacion === 'derecha' ? 'right' : 'center', position: 'relative', whiteSpace: 'pre-wrap'
    }}>
      {contenido}
      {subrayado ? (
        <div style={{
          position: 'absolute', left: 0, right: 0, bottom: -tam * 0.12, height: Math.max(4, tam * 0.07), borderRadius: 99,
          background: paleta.acento, transformOrigin: 'left center', transform: `scaleX(${est.resalte})`, boxShadow: `0 0 ${tam * 0.3}px ${paleta.acento}`
        }} />
      ) : null}
    </div>
  )
}
