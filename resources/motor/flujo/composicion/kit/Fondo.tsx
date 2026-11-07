// Fondos vivos: nunca un color quieto. Manchas de luz que derivan despacio, grano que cambia cada cuadro y viñeta,
// como los fondos de las referencias (gradiente púrpura que respira, verde que se mueve detrás del logo).
import React from 'react'
import { Img, OffthreadVideo, staticFile } from 'remotion'
import type { Fondo as FondoT } from '../tipos'
import { ruido } from './movimiento'

const fuente = (src: string) => (/^(https?:|data:)/.test(src) ? src : staticFile(src))

export function Grano({ cuadro, cantidad = 0.06 }: { cuadro: number; cantidad?: number }) {
  if (cantidad <= 0) return null
  const id = `grano-${cuadro % 7}`
  return (
    <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: cantidad, mixBlendMode: 'overlay', pointerEvents: 'none' }}>
      <filter id={id}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={cuadro % 97} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  )
}

export function Fondo({ fondo, t, cuadro, ancho, alto }: { fondo: FondoT; t: number; cuadro: number; ancho: number; alto: number }) {
  const [base, ...luces] = fondo.colores.length ? fondo.colores : ['#0b0b10']
  const vel = fondo.velocidad ?? 1
  const capas: React.ReactNode[] = []

  if (fondo.tipo === 'imagen' && fondo.src) {
    const k = 1.08 + 0.05 * Math.sin(t * 0.12 * vel)
    capas.push(
      <Img key="img" src={fuente(fondo.src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${k}) translate(${ruido(t, 1.7, 0.05) * 1.2}%, ${ruido(t, 2.3, 0.05) * 1.2}%)` }} />
    )
  } else if (fondo.tipo === 'video' && fondo.src) {
    capas.push(<OffthreadVideo key="vid" src={fuente(fondo.src)} muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />)
  } else if (fondo.tipo === 'degradado') {
    const ang = 160 + ruido(t, 4.2, 0.04 * vel) * 25
    capas.push(<div key="deg" style={{ position: 'absolute', inset: 0, background: `linear-gradient(${ang}deg, ${[base, ...luces].join(', ')})` }} />)
  } else {
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
  }

  // Manchas de luz: «vivo» las lleva lentas y grandes; «malla» más rápidas y llenas (el naranja-rosa de las refs).
  if (fondo.tipo === 'vivo' || fondo.tipo === 'malla' || fondo.tipo === 'rejilla' || fondo.tipo === 'plano') {
    const lista = luces.length ? luces : fondo.tipo === 'plano' ? [] : [base]
    const malla = fondo.tipo === 'malla'
    lista.forEach((c, i) => {
      const s = i * 1.37 + 0.4
      const cx = 50 + ruido(t, s, (malla ? 0.06 : 0.035) * vel) * (malla ? 38 : 30)
      const cy = 50 + ruido(t, s + 9.1, (malla ? 0.05 : 0.03) * vel) * (malla ? 40 : 34)
      const r = (malla ? 75 : 55) + ruido(t, s + 4.4, 0.05) * 12
      capas.push(
        <div key={`luz${i}`} style={{
          position: 'absolute', left: `${cx - r}%`, top: `${cy - r * (ancho / alto)}%`, width: `${r * 2}%`, height: `${r * 2 * (ancho / alto)}%`,
          borderRadius: '50%', background: `radial-gradient(circle, ${c} 0%, transparent 70%)`, opacity: malla ? 0.95 : 0.9, filter: `blur(${Math.round(Math.min(ancho, alto) * 0.04)}px)`
        }} />
      )
    })
  }
  if (fondo.tipo === 'rejilla') {
    const paso = Math.round(Math.min(ancho, alto) / 22)
    const dx = (t * 6 * vel) % paso
    capas.push(
      <div key="rej" style={{
        position: 'absolute', inset: -paso, transform: `translate(${-dx}px, ${-dx * 0.6}px)`,
        backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.13) 1.6px, transparent 1.8px)`, backgroundSize: `${paso}px ${paso}px`
      }} />
    )
  }
  if (fondo.oscurecer) capas.push(<div key="osc" style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${fondo.oscurecer})` }} />)
  // Viñeta: centra la mirada.
  capas.push(<div key="vin" style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.28) 100%)' }} />)
  capas.push(<Grano key="grano" cuadro={cuadro} cantidad={fondo.grano ?? 0.07} />)
  return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{capas}</div>
}
