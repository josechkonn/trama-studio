// El video entero: las escenas en fila, cada cambio con su transición orgánica (centrada en el corte de la voz), el
// elemento que pasa de una escena a la otra (morph) en su propia capa y el hilo de luz encima de todo.
import React from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Escena as EscenaT, Partitura, Transicion } from './tipos'
import { Escena, aPantalla, camaraEn } from './kit/Escena'
import { CapaHilo } from './kit/Hilo'
import { type Lienzo, Pieza } from './kit/Piezas'
import { estadoEn } from './kit/animar'
import { campana, entrada, limitar, mezclar, salida, suave, tramo } from './kit/movimiento'

type Rol = 'sale' | 'entra'

/** Dónde se ancla la transición (en pantalla, fracciones): el elemento `de` de la que sale o `a` de la que entra. */
function ancla(tr: Transicion, a: EscenaT, b: EscenaT, t: number, W: number, H: number) {
  const elA = tr.de ? a.elementos.find((e) => e.id === tr.de) : undefined
  if (elA) {
    const s = estadoEn(elA, t, W, H)
    return aPantalla(camaraEn(a, t), s.x, s.y)
  }
  const elB = tr.a ? b.elementos.find((e) => e.id === tr.a) : undefined
  if (elB) return aPantalla(camaraEn(b, t), elB.x, elB.y)
  return { x: 0.5, y: 0.5, escala: 1 }
}

const vector = (d?: string) => (d === 'derecha' ? [1, 0] : d === 'arriba' ? [0, -1] : d === 'abajo' ? [0, 1] : [-1, 0])

/** El círculo de la transición «forma»: dónde está y cuánto mide en este punto `p` de la ventana. */
function radioForma(tr: Transicion, p: number, W: number, H: number, an: { x: number; y: number }) {
  const diag = Math.hypot(Math.max(an.x, 1 - an.x) * W, Math.max(an.y, 1 - an.y) * H) * 1.05
  const cierra = tr.sentido === 'cierra'
  return { r: cierra ? diag * (1 - entrada(p)) : diag * salida(p), cx: an.x * W, cy: an.y * H, cierra }
}

/**
 * El borde de luz de la transición «forma»: sin él, el círculo que descubre la escena nueva se lee como una mancha
 * que tapa lo que había (sobre todo si las dos escenas tienen un fondo parecido). Con él, se lee como un portal.
 */
function BordeForma({ tr, p, W, H, an, color }: { tr: Transicion; p: number; W: number; H: number; an: { x: number; y: number }; color: string }) {
  if (tr.forma === 'pildora' || tr.forma === 'rect') return null
  const { r, cx, cy } = radioForma(tr, p, W, H, an)
  const fuerza = campana(limitar(p * 1.15))
  if (r < 2 || fuerza < 0.02) return null
  const g = Math.min(W, H) / 1080
  return (
    <svg width={W} height={H} style={{ position: 'absolute', inset: 0, zIndex: 45, pointerEvents: 'none', overflow: 'visible' }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={28 * g} opacity={0.35 * fuerza} style={{ filter: `blur(${14 * g}px)` }} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={7 * g} opacity={0.95 * fuerza} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#ffffff" strokeWidth={2.5 * g} opacity={0.8 * fuerza} />
    </svg>
  )
}

/** El estilo del contenedor de una escena mientras sale o entra. `p` va de 0 a 1 en toda la ventana. */
function estiloTransicion(tr: Transicion, rol: Rol, p: number, W: number, H: number, an: { x: number; y: number }): React.CSSProperties {
  const sale = rol === 'sale'
  const k = suave(p)
  switch (tr.tipo) {
    case 'corte':
      return { opacity: (sale ? p < 0.5 : p >= 0.5) ? 1 : 0 }
    case 'color': {
      if (sale) return { opacity: p < 0.5 ? 1 : 0 }
      const q = tramo(p, 0.5, 0.5)
      return { opacity: p >= 0.5 ? 1 : 0, transform: `scale(${1.035 - 0.035 * salida(q)})` }
    }
    case 'foco':
      return sale
        ? { filter: `blur(${30 * k}px)`, opacity: 1 - limitar((p - 0.35) / 0.65), transform: `scale(${1 + 0.06 * k})` }
        : { filter: `blur(${30 * (1 - k)}px)`, opacity: limitar(p / 0.65), transform: `scale(${1.06 - 0.06 * k})` }
    case 'barrido':
    case 'paneo': {
      const [dx, dy] = vector(tr.direccion ?? (tr.tipo === 'paneo' ? 'arriba' : 'izquierda'))
      const dist = tr.tipo === 'paneo' ? 1 : 1.08
      const blur = (tr.tipo === 'barrido' ? 36 : 5) * campana(p)
      // El contenido viaja hacia `direccion`: la que sale se va por ese lado y la que entra llega por el contrario.
      const off = sale ? k : -(1 - k)
      return { transform: `translate(${dx * off * W * dist}px, ${dy * off * H * dist}px)`, filter: blur > 0.3 ? `blur(${blur}px)` : undefined }
    }
    case 'giro': {
      if (sale) {
        const q = entrada(limitar(p * 2))
        return { transform: `perspective(1800px) rotateY(${-88 * q}deg) scale(${1 - 0.1 * q})`, opacity: p < 0.5 ? 1 : 0, filter: `blur(${8 * q}px)`, transformOrigin: `${an.x * 100}% 50%` }
      }
      const q = salida(limitar((p - 0.5) * 2))
      return { transform: `perspective(1800px) rotateY(${88 * (1 - q)}deg) scale(${0.9 + 0.1 * q})`, opacity: p >= 0.5 ? 1 : 0, filter: `blur(${8 * (1 - q)}px)`, transformOrigin: `${an.x * 100}% 50%` }
    }
    case 'zoom': {
      const origen = `${an.x * 100}% ${an.y * 100}%`
      if (sale) {
        const q = entrada(limitar(p / 0.75))
        return { transform: `scale(${1 + 7 * q})`, transformOrigin: origen, filter: `blur(${22 * q}px)`, opacity: 1 - limitar((p - 0.5) / 0.35) }
      }
      // La siguiente nace desde dentro del elemento: llega de más cerca (escala > 1), nunca se ve su borde.
      const q = salida(limitar((p - 0.35) / 0.65))
      return { transform: `scale(${1.35 - 0.35 * q})`, transformOrigin: origen, filter: `blur(${22 * (1 - q)}px)`, opacity: limitar((p - 0.35) / 0.25) }
    }
    case 'forma': {
      const { r, cx, cy, cierra } = radioForma(tr, p, W, H, an)
      const recorte = tr.forma === 'pildora' || tr.forma === 'rect'
        ? `inset(${Math.max(0, cy - r * 0.55)}px ${Math.max(0, W - cx - r)}px ${Math.max(0, H - cy - r * 0.55)}px ${Math.max(0, cx - r)}px round ${tr.forma === 'rect' ? 36 : 9999}px)`
        : `circle(${r.toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`
      if (cierra) return sale ? { clipPath: recorte, zIndex: 2, transform: `scale(${1 - 0.08 * k})`, transformOrigin: `${cx}px ${cy}px` } : { zIndex: 1, transform: `scale(${1.08 - 0.08 * k})` }
      return sale ? { zIndex: 1, transform: `scale(${1 + 0.06 * k})`, transformOrigin: `${cx}px ${cy}px` } : { clipPath: recorte, zIndex: 2 }
    }
    case 'hilo': {
      // La luz arrastra: la que sale se va con ella y la que entra llega detrás, sin hueco vacío entre las dos.
      const desliz = W * 0.25
      const ks = suave(limitar(p / 0.7))
      const ke = suave(limitar((p - 0.3) / 0.7))
      return sale
        ? { transform: `translateX(${-desliz * ks}px)`, opacity: 1 - ks, filter: `blur(${14 * ks}px)` }
        : { transform: `translateX(${desliz * (1 - ke)}px)`, opacity: limitar(ke * 1.4), filter: `blur(${14 * (1 - ke)}px)` }
    }
    case 'morph':
      return sale
        ? { opacity: 1 - limitar((p - 0.1) / 0.6), filter: `blur(${10 * k}px)` }
        : { opacity: limitar(p / 0.55), filter: `blur(${10 * (1 - k)}px)` }
    case 'fundido':
    default:
      return sale
        ? { opacity: 1 - k, filter: `blur(${12 * k}px)`, transform: `scale(${1 + 0.04 * k})` }
        : { opacity: k, transform: `scale(${1.05 - 0.05 * k})`, filter: `blur(${10 * (1 - k)}px)` }
  }
}

/** El elemento que viaja de una escena a la otra: interpola posición, tamaño y giro; cruza su contenido. */
function CapaMorph({ a, b, tr, t, p, lz }: { a: EscenaT; b: EscenaT; tr: Transicion; t: number; p: number; lz: Lienzo }) {
  const elA = a.elementos.find((e) => e.id === tr.de)
  const elB = b.elementos.find((e) => e.id === tr.a)
  if (!elA || !elB) return null
  const { ancho: W, alto: H } = lz
  const k = suave(p)
  const sA = estadoEn(elA, t, W, H)
  const sB = estadoEn({ ...elB, entra: { ...elB.entra, t: Math.min(elB.entra.t, t - 10) } }, t, W, H)
  const pA = aPantalla(camaraEn(a, t), sA.x, sA.y)
  const pB = aPantalla(camaraEn(b, t), sB.x, sB.y)
  const wA = (elA.ancho ?? 0.4) * sA.escala * pA.escala
  const wB = (elB.ancho ?? 0.4) * sB.escala * pB.escala
  const x = mezclar(pA.x, pB.x, k)
  const y = mezclar(pA.y, pB.y, k) - campana(p) * 0.03 // un arco, no una recta
  const w = mezclar(wA, wB, k)
  const rot = mezclar(sA.rotZ, sB.rotZ, k)
  const blur = campana(p) * 6
  const base = { tx: 0, ty: 0, rotX: 0, rotY: 0, rotZ: rot, recorte: 0, revelado: 1, resalte: 0, mezclaColor: 0, visible: true, x, y, blur }
  const cruce = limitar((p - 0.3) / 0.4)
  return (
    <AbsoluteFill style={{ zIndex: 40 }}>
      {cruce < 1 ? <Pieza el={elA} t={t} lz={lz} estado={{ ...base, escala: w / (elA.ancho ?? 0.4), opacidad: 1 - cruce }} /> : null}
      {cruce > 0 ? <Pieza el={elB} t={t} lz={lz} estado={{ ...base, escala: w / (elB.ancho ?? 0.4), opacidad: cruce }} /> : null}
    </AbsoluteFill>
  )
}

export function FlujoVideo({ partitura }: { partitura: Partitura }) {
  const cuadro = useCurrentFrame()
  const { fps, width: W, height: H } = useVideoConfig()
  const t = cuadro / fps
  const familia = (f?: string) => `${f ? `'${f.replace(/'/g, '')}', ` : ''}Inter, -apple-system, 'Helvetica Neue', Arial, sans-serif`
  const identidad = partitura.identidad
  const lz: Lienzo = {
    ancho: W, alto: H, paleta: partitura.paleta,
    fuente: familia(partitura.tipografia ?? 'Inter'),
    fuenteTitulos: identidad?.tipografiaTitulos ? familia(identidad.tipografiaTitulos) : undefined,
    amplitud: partitura.amplitud?.[cuadro] ?? 0,
    identidad
  }
  const esc = partitura.escenas
  const capas: React.ReactNode[] = []
  let morph: React.ReactNode = null
  let borde: React.ReactNode = null
  esc.forEach((e, i) => {
    const previa = esc[i - 1]
    const trIn = previa?.transicion
    const trOut = e.transicion
    const desde = e.inicio - (trIn ? trIn.dura / 2 : 0)
    const hasta = e.fin + (trOut && esc[i + 1] ? trOut.dura / 2 : 0)
    if (t < desde || t > hasta + 1e-6) return
    let estilo: React.CSSProperties = {}
    let ocultar: string | undefined
    if (trIn && previa && t < e.inicio + trIn.dura / 2) {
      const p = tramo(t, e.inicio - trIn.dura / 2, trIn.dura)
      estilo = estiloTransicion(trIn, 'entra', p, W, H, ancla(trIn, previa, e, t, W, H))
      if (trIn.tipo === 'morph') { ocultar = trIn.a; morph = <CapaMorph a={previa} b={e} tr={trIn} t={t} p={p} lz={lz} /> }
      if (trIn.tipo === 'forma') borde = <BordeForma tr={trIn} p={p} W={W} H={H} an={ancla(trIn, previa, e, t, W, H)} color={trIn.color ?? partitura.hilo?.color ?? partitura.paleta.acento} />
    } else if (trOut && esc[i + 1] && t > e.fin - trOut.dura / 2) {
      const p = tramo(t, e.fin - trOut.dura / 2, trOut.dura)
      estilo = estiloTransicion(trOut, 'sale', p, W, H, ancla(trOut, e, esc[i + 1], t, W, H))
      if (trOut.tipo === 'morph') ocultar = trOut.de
    }
    capas.push(
      <AbsoluteFill key={e.id} style={{ ...estilo, zIndex: (estilo.zIndex as number) ?? i }}>
        <Escena esc={e} t={t} cuadro={cuadro} lz={lz} ocultar={ocultar} />
      </AbsoluteFill>
    )
  })
  return (
    <AbsoluteFill style={{ background: partitura.paleta.fondo, overflow: 'hidden', fontFamily: lz.fuente }}>
      {capas}
      {morph}
      {borde}
      <CapaHilo partitura={partitura} t={t} />
      <Acabado tipo={identidad?.acabado} cuadro={cuadro} W={W} H={H} />
    </AbsoluteFill>
  )
}

/**
 * El acabado de la imagen que da la identidad: grano de película (cambia con el cuadro, determinista), líneas de
 * escaneo, fibra de papel o viñeta. Va encima de todo y es tenue: se nota como textura, no tapa nada.
 */
function Acabado({ tipo, cuadro, W, H }: { tipo?: string; cuadro: number; W: number; H: number }) {
  if (!tipo || tipo === 'ninguno') return null
  const capa: React.CSSProperties = { position: 'absolute', inset: 0, zIndex: 60, pointerEvents: 'none' }
  if (tipo === 'vineta') return <div style={{ ...capa, background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.38) 100%)' }} />
  if (tipo === 'escaneo') {
    return <div style={{ ...capa, background: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.10) 0px, rgba(0,0,0,0.10) 2px, transparent 2px, transparent 5px)', mixBlendMode: 'multiply' }} />
  }
  // Grano y papel: ruido fractal de SVG; el grano cambia de semilla cada 2 cuadros, el papel queda fijo.
  const papel = tipo === 'papel'
  const semilla = papel ? 7 : Math.floor(cuadro / 2) % 97
  return (
    <svg width={W} height={H} style={{ ...capa, opacity: papel ? 0.22 : 0.16, mixBlendMode: papel ? 'multiply' : 'overlay' }}>
      <filter id={`acabado-${semilla}`}>
        <feTurbulence type="fractalNoise" baseFrequency={papel ? 0.035 : 0.9} numOctaves={papel ? 4 : 2} seed={semilla} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#acabado-${semilla})`} />
    </svg>
  )
}
