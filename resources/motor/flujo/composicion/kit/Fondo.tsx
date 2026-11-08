// Fondos vivos: nunca un color quieto. Manchas de luz que derivan despacio, grano que cambia cada cuadro y viñeta,
// como los fondos de las referencias (gradiente púrpura que respira, verde que se mueve detrás del logo). Cada escena
// lleva su `semilla` (de su id): dos escenas con el mismo tipo y colores no ponen las luces en el mismo sitio.
// Además de los tipos de luz y color, hay fondos con forma: `rayos` (haces que giran desde `centro`), `anillos`
// (ondas que se abren desde `centro`), `particulas` (polvo de luz que sube) y `lineas` (estelas de velocidad). Y
// fondos que no son de luz, para que el video no sea todo neón: `papel` (fibra y manchas de papel, claro), `blanco`
// (estudio claro y limpio), `negro` (negro puro, solo grano) y `textura` (una foto de textura bajada de internet:
// hormigón, papel, tela, metal), que como `imagen` acepta `trato` (duotono, byn, tinte…).
import React from 'react'
import { Img, OffthreadVideo, staticFile } from 'remotion'
import type { Fondo as FondoT, Paleta } from '../tipos'
import { ImagenTratada } from './Trato'
import { ruido, semilla as semillaDe } from './movimiento'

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

/** Un número pseudoaleatorio estable en [0, 1) para la partícula `i` del fondo `s`. */
const azar = (s: number, i: number) => { const v = Math.sin(s * 9301 + i * 49297) * 233280; return v - Math.floor(v) }

export function Fondo({ fondo, t, cuadro, ancho, alto, id = '', paleta }: { fondo: FondoT; t: number; cuadro: number; ancho: number; alto: number; id?: string; paleta?: Paleta }) {
  const pal: Paleta = paleta ?? { fondo: '#0b0b10', texto: '#ffffff', acento: '#ffffff' }
  const porDefecto = fondo.tipo === 'papel' ? ['#efe9dc'] : fondo.tipo === 'blanco' ? ['#f6f6f3'] : fondo.tipo === 'negro' ? ['#000000'] : ['#0b0b10']
  const [base, ...luces] = fondo.colores.length ? fondo.colores : porDefecto
  const vel = fondo.velocidad ?? 1
  const sem = semillaDe(id || base) * 10
  const [cx0, cy0] = fondo.centro ?? [0.5, 0.38]
  const tinta = luces.find((c) => !/^#?0/.test(c)) ?? luces[0] ?? pal.acento
  const solido = (c: string) => (c.length === 9 ? c.slice(0, 7) : c)
  const capas: React.ReactNode[] = []

  if ((fondo.tipo === 'imagen' || fondo.tipo === 'textura') && fondo.src) {
    // La foto deriva y se acerca despacio (Ken Burns); la textura apenas, para que no maree.
    const textura = fondo.tipo === 'textura'
    const k = (textura ? 1.04 : 1.08) + (textura ? 0.015 : 0.05) * Math.sin(t * 0.12 * vel + sem)
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
    capas.push(
      <ImagenTratada key="img" id={`f${id}`} src={fondo.src} trato={fondo.trato} tonos={fondo.tonos} paleta={pal} posicion={fondo.posicion}
        estilo={{ position: 'absolute', inset: 0, transform: `scale(${k}) translate(${ruido(t, 1.7 + sem, 0.05) * (textura ? 0.4 : 1.2)}%, ${ruido(t, 2.3 + sem, 0.05) * (textura ? 0.4 : 1.2)}%)` }} />
    )
  } else if (fondo.tipo === 'papel') {
    // Papel: color de base, fibra fina y manchas grandes (fijas: el papel no parpadea) y una luz que pasa despacio.
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
    capas.push(
      <svg key="fibra" width={ancho} height={alto} style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.55 }}>
        <filter id={`papel-${id}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="3" seed={Math.round(sem * 7)} result="manchas" />
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={Math.round(sem * 3)} result="fibra" />
          <feBlend in="manchas" in2="fibra" mode="multiply" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.55 0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#papel-${id})`} />
      </svg>
    )
    const lx = 30 + ruido(t, sem, 0.03) * 25
    capas.push(<div key="luz" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 55% at ${lx}% ${cy0 * 100}%, rgba(255,255,255,0.45), transparent 70%)` }} />)
  } else if (fondo.tipo === 'blanco') {
    // Estudio claro: casi plano, con una sombra suave que deriva para que no esté muerto.
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
    const sx = 50 + ruido(t, sem, 0.03) * 20
    capas.push(<div key="sombra" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 90% 60% at ${sx}% 105%, rgba(0,0,0,0.10), transparent 70%)` }} />)
    if (luces[0]) capas.push(<div key="tono" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 80% 50% at ${cx0 * 100}% ${cy0 * 100}%, ${luces[0]}, transparent 70%)` }} />)
  } else if (fondo.tipo === 'negro') {
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
  } else if (fondo.tipo === 'video' && fondo.src) {
    capas.push(<OffthreadVideo key="vid" src={fuente(fondo.src)} muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />)
  } else if (fondo.tipo === 'degradado') {
    const ang = 160 + ruido(t, 4.2, 0.04 * vel) * 25
    capas.push(<div key="deg" style={{ position: 'absolute', inset: 0, background: `linear-gradient(${ang}deg, ${[base, ...luces].join(', ')})` }} />)
  } else {
    capas.push(<div key="base" style={{ position: 'absolute', inset: 0, background: base }} />)
  }

  // Manchas de luz: «vivo» las lleva lentas y grandes; «malla» más rápidas y llenas (el naranja-rosa de las refs).
  // Los fondos con forma llevan una sola luz detrás, en su centro, para que la forma sea la protagonista.
  const conForma = ['rayos', 'anillos', 'particulas', 'lineas'].includes(fondo.tipo)
  if (conForma) {
    capas.push(<div key="halo" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse ${ancho > alto ? '55% 75%' : '85% 50%'} at ${cx0 * 100}% ${cy0 * 100}%, ${luces[0] ?? tinta} 0%, transparent 70%)` }} />)
  }
  if (fondo.tipo === 'vivo' || fondo.tipo === 'malla' || fondo.tipo === 'rejilla' || fondo.tipo === 'plano') {
    const lista = luces.length ? luces : fondo.tipo === 'plano' ? [] : [base]
    const malla = fondo.tipo === 'malla'
    lista.forEach((c, i) => {
      const s = i * 1.37 + 0.4 + sem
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
  if (fondo.tipo === 'rayos') {
    // Haces de luz que giran despacio desde el centro, como un reflector detrás de lo que se dice.
    const n = 14
    const giro = (t * 7 * vel + sem * 30) % 360
    const paradas = Array.from({ length: n }, (_, i) => {
      const a = (360 / n) * i
      return `${solido(tinta)}33 ${a}deg, transparent ${a + 360 / n * 0.42}deg, transparent ${a + 360 / n}deg`
    }).join(', ')
    capas.push(<div key="rayos" style={{ position: 'absolute', left: '-50%', top: '-50%', width: '200%', height: '200%', background: `conic-gradient(from ${giro}deg at ${25 + cx0 * 50}% ${25 + cy0 * 50}%, ${paradas})`, filter: `blur(${Math.round(Math.min(ancho, alto) * 0.012)}px)`, WebkitMaskImage: `radial-gradient(circle at ${25 + cx0 * 50}% ${25 + cy0 * 50}%, black 0%, transparent 38%)`, maskImage: `radial-gradient(circle at ${25 + cx0 * 50}% ${25 + cy0 * 50}%, black 0%, transparent 38%)` }} />)
  }
  if (fondo.tipo === 'anillos') {
    // Ondas que nacen del centro y se abren, como un pulso de energía.
    const lado = Math.hypot(ancho, alto)
    const n = 6
    const periodo = 3.2 / vel
    capas.push(
      <svg key="anillos" width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: n }, (_, i) => {
          const f = ((t / periodo + i / n + sem) % 1 + 1) % 1
          return <circle key={i} cx={cx0 * ancho} cy={cy0 * alto} r={f * lado * 0.6} fill="none" stroke={solido(tinta)} strokeWidth={2 + 6 * (1 - f)} opacity={0.32 * (1 - f) * Math.min(1, f * 6)} />
        })}
      </svg>
    )
  }
  if (fondo.tipo === 'particulas') {
    // Polvo de luz que sube y parpadea: profundidad sin distraer.
    const n = 70
    const u = Math.min(ancho, alto) / 1080
    capas.push(
      <svg key="part" width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: n }, (_, i) => {
          const prof = 0.3 + azar(sem, i * 3) * 0.7
          const y = (((azar(sem, i * 3 + 1) - t * 0.035 * vel * prof) % 1) + 1) % 1
          const x = azar(sem, i * 3 + 2) + ruido(t, i + sem, 0.05) * 0.02
          const r = (2 + prof * 5) * u
          const brillo = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (1.5 + prof * 2) + i))
          return <circle key={i} cx={x * ancho} cy={y * alto} r={r} fill={i % 4 === 0 ? '#ffffff' : solido(tinta)} opacity={brillo * prof * 0.8} />
        })}
      </svg>
    )
  }
  if (fondo.tipo === 'lineas') {
    // Estelas de velocidad en diagonal: energía, avance, urgencia.
    const n = 22
    const ang = -24 + ruido(sem, 1, 1) * 10
    capas.push(
      <div key="lin" style={{ position: 'absolute', left: '-40%', top: '-40%', width: '180%', height: '180%', transform: `rotate(${ang}deg)` }}>
        {Array.from({ length: n }, (_, i) => {
          const fila = (i + 0.5) / n
          const largo = 0.18 + azar(sem, i) * 0.3
          const x = (((azar(sem, i + 50) + t * (0.18 + azar(sem, i + 90) * 0.25) * vel) % 1.6) + 1.6) % 1.6 - 0.4
          return <div key={i} style={{ position: 'absolute', top: `${fila * 100}%`, left: `${x * 100}%`, width: `${largo * 100}%`, height: 3 + azar(sem, i + 7) * 5, borderRadius: 9, background: `linear-gradient(90deg, transparent, ${solido(tinta)})`, opacity: 0.18 + azar(sem, i + 3) * 0.35 }} />
        })}
      </div>
    )
  }
  if (fondo.oscurecer) capas.push(<div key="osc" style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${fondo.oscurecer})` }} />)
  if (fondo.aclarar) capas.push(<div key="acl" style={{ position: 'absolute', inset: 0, background: `rgba(255,255,255,${fondo.aclarar})` }} />)
  // Viñeta: centra la mirada (más suave en los fondos claros; ninguna en el negro puro).
  const claro = fondo.tipo === 'papel' || fondo.tipo === 'blanco'
  if (fondo.tipo !== 'negro') capas.push(<div key="vin" style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 70%, rgba(0,0,0,${claro ? 0.03 : 0.06}) 100%)` }} />) // MEDIDAS.md: las referencias casi no tienen viñeta (esquinas/bordes ≈ 1,0; Flujo daba 0,73)
  capas.push(<Grano key="grano" cuadro={cuadro} cantidad={fondo.grano ?? (claro ? 0.05 : fondo.tipo === 'negro' ? 0.045 : 0.07)} />)
  return <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>{capas}</div>
}
