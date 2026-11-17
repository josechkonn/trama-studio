// Kit de autor: piezas listas para las escenas de autor (lienzos) de la IA, una por técnica de motion graphics que
// cuesta hacer desde cero. Todo depende del tiempo (nada de relojes ni aleatorio sin semilla): el ensayo y el render
// final dan el mismo cuadro. Se importan desde un lienzo con:  import { Texto3D, Cursor, ... } from '../kit/autor'
import React, { useEffect, useMemo, useState } from 'react'
import { Img, continueRender, delayRender, random, staticFile, useCurrentFrame } from 'remotion'
import * as THREE from 'three'
import * as opentype from 'opentype.js'
import { useThree } from '@react-three/fiber'

// ───────────── Curvas y tiempo ─────────────
export const limitar = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** 0→1 entre `desde` y `desde + dura` (segundos). */
export const tramo = (t: number, desde: number, dura: number) => limitar((t - desde) / Math.max(1e-6, dura))
export const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
export const outCubic = (x: number) => 1 - Math.pow(1 - x, 3)
export const inCubic = (x: number) => x * x * x
export const inOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
export const outBack = (x: number, c = 1.7) => 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2)
export const outElastic = (x: number) => (x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)
export const mezclar = (a: number, b: number, p: number) => a + (b - a) * p
/** Stop motion / cel «a dos»: congela el tiempo en pasos de 1/fps (8–12 = stop motion, 12 = cel a dos). */
export const aPasos = (t: number, fps = 12) => Math.floor(t * fps) / fps
/** Un número aleatorio estable (misma semilla → mismo número en cada render). */
export const azar = (semilla: string | number) => random(String(semilla))

// ───────────── Proyección isométrica ─────────────
/** Punto 3D (x, y, z en unidades) → pantalla, en isométrica clásica (30°). `u` = px por unidad. */
export const iso = (x: number, y: number, z: number, u = 60) => ({ x: (x - y) * Math.cos(Math.PI / 6) * u, y: ((x + y) * Math.sin(Math.PI / 6) - z) * u })

/** Un bloque isométrico (caja) con sus tres caras sombreadas, en SVG. */
export function BloqueIso({ x = 0, y = 0, z = 0, an = 1, fo = 1, al = 1, u = 60, color = '#4f7cff', cx = 0, cy = 0 }: any) {
  const P = (a: number, b: number, c: number) => { const p = iso(a, b, c, u); return `${cx + p.x},${cy + p.y}` }
  const tono = (k: number) => { const c = new THREE.Color(color); c.offsetHSL(0, 0, k); return `#${c.getHexString()}` }
  return (
    <g>
      <polygon points={[P(x, y, z + al), P(x + an, y, z + al), P(x + an, y + fo, z + al), P(x, y + fo, z + al)].join(' ')} fill={tono(0.12)} />
      <polygon points={[P(x + an, y, z), P(x + an, y + fo, z), P(x + an, y + fo, z + al), P(x + an, y, z + al)].join(' ')} fill={tono(-0.08)} />
      <polygon points={[P(x, y + fo, z), P(x + an, y + fo, z), P(x + an, y + fo, z + al), P(x, y + fo, z + al)].join(' ')} fill={tono(-0.2)} />
    </g>
  )
}

// ───────────── Texturas y filtros ─────────────
/** Grano de película o papel. `vivo`: cambia cada cuadro (película); si no, fijo (papel). */
export function Grano({ ancho, alto, fuerza = 0.12, vivo = true, color = false }: any) {
  const cuadro = useCurrentFrame()
  const id = `grano-${vivo ? cuadro % 8 : 0}`
  return (
    <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'overlay', opacity: fuerza * 4 }}>
      <filter id={id}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={vivo ? cuadro % 8 : 3} />{!color && <feColorMatrix type="saturate" values="0" />}</filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  )
}

/** Defs del filtro «hervor»: el trazo tiembla como dibujado a mano, cambiando cada 2 cuadros (cel, whiteboard). */
export function DefsHervor({ id = 'hervor', fuerza = 3 }: { id?: string; fuerza?: number }) {
  const cuadro = useCurrentFrame()
  return (
    <defs>
      <filter id={id}>
        <feTurbulence type="turbulence" baseFrequency="0.035" numOctaves="2" seed={Math.floor(cuadro / 2) % 6} result="r" />
        <feDisplacementMap in="SourceGraphic" in2="r" scale={fuerza} />
      </filter>
    </defs>
  )
}

/** Defs del filtro «líquido» (gooey): formas que se tocan se funden como gotas (liquid motion, metaballs). */
export function DefsLiquido({ id = 'liquido', desenfoque = 18, corte = 22 }: { id?: string; desenfoque?: number; corte?: number }) {
  return (
    <defs>
      <filter id={id}>
        <feGaussianBlur in="SourceGraphic" stdDeviation={desenfoque} result="b" />
        <feColorMatrix in="b" mode="matrix" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${corte} -${corte / 2}`} result="g" />
        <feComposite in="SourceGraphic" in2="g" operator="atop" />
      </filter>
    </defs>
  )
}

// ───────────── Objetos de interfaz ─────────────
/**
 * Un cursor que viaja por `puntos` ([[x, y, t], …] en px y segundos absolutos) con curva suave y hace clic en los que
 * llevan `true` como cuarto valor: se hunde y suelta una onda.
 */
export function Cursor({ t, puntos = [] as [number, number, number, boolean?][], tam = 56, color = '#111', borde = '#fff' }: any) {
  if (!puntos.length) return null
  let x = puntos[0][0], y = puntos[0][1]
  for (let i = 0; i < puntos.length - 1; i++) {
    const [x0, y0, t0] = puntos[i], [x1, y1, t1] = puntos[i + 1]
    if (t >= t0 && t <= t1) { const p = inOutCubic(tramo(t, t0, t1 - t0)); x = mezclar(x0, x1, p); y = mezclar(y0, y1, p) - Math.sin(p * Math.PI) * 40 }
    else if (t > t1) { x = x1; y = y1 }
  }
  const clics = puntos.filter((q) => q[3]).map((q) => q[2])
  const ultimo = clics.filter((c) => c <= t).pop()
  const desde = ultimo !== undefined ? t - ultimo : 9
  const hunde = desde < 0.18 ? 0.82 : 1
  return (
    <>
      {desde < 0.6 && <div style={{ position: 'absolute', left: x - 60 * outExpo(desde / 0.6), top: y - 60 * outExpo(desde / 0.6), width: 120 * outExpo(desde / 0.6), height: 120 * outExpo(desde / 0.6), borderRadius: '50%', border: `4px solid ${color}`, opacity: 1 - desde / 0.6 }} />}
      <svg width={tam} height={tam} viewBox="0 0 24 24" style={{ position: 'absolute', left: x, top: y, transform: `scale(${hunde})`, transformOrigin: '0 0', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.25))' }}>
        <path d="M3 2 L3 19 L8 14.5 L11.5 22 L14.5 20.6 L11 13.4 L18 13.4 Z" fill={color} stroke={borde} strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </>
  )
}

/** Sticker: imagen (recorte) con borde blanco grueso, sombra, entrada con rebote y esquina que se despega. */
export function Sticker({ t, src, desde = 0, x = 0, y = 0, ancho = 300, rot = -6, borde = 10 }: any) {
  const p = outBack(tramo(t, desde, 0.5), 2.4)
  if (t < desde) return null
  const halo = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `drop-shadow(${(Math.cos((a * Math.PI) / 180) * borde).toFixed(1)}px ${(Math.sin((a * Math.PI) / 180) * borde).toFixed(1)}px 0 #fff)`).join(' ')
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: ancho, transform: `translate(-50%, -50%) rotate(${rot + (1 - p) * 20}deg) scale(${p})`, filter: `${halo} drop-shadow(0 14px 18px rgba(0,0,0,0.3))` }}>
      <Img src={staticFile(src)} style={{ width: '100%', display: 'block' }} />
    </div>
  )
}

// ───────────── Partículas ─────────────
/**
 * Partículas deterministas (polvo, chispas, confeti, burbujas, nieve). Cada una nace en su sitio con su semilla y su
 * posición sale de fórmulas del tiempo: no se simula paso a paso, así cualquier cuadro se pinta igual.
 */
export function Particulas({ t, ancho, alto, n = 120, semilla = 'p', desde = 0, tipo = 'polvo', colores = ['#ffffff'], tam = [3, 9], velocidad = 1, origen }: any) {
  const e = Math.max(0, t - desde) * velocidad
  const piezas = []
  for (let i = 0; i < n; i++) {
    const r = (k: string) => azar(`${semilla}-${i}-${k}`)
    const s = mezclar(tam[0], tam[1], r('t'))
    let x, y, op = 1, giro = 0
    if (tipo === 'explosion') {
      const a = r('a') * Math.PI * 2, v = mezclar(300, 1100, r('v'))
      const ox = origen?.[0] ?? ancho / 2, oy = origen?.[1] ?? alto / 2
      x = ox + Math.cos(a) * v * e * Math.exp(-e * 1.2)
      y = oy + Math.sin(a) * v * e * Math.exp(-e * 1.2) + 420 * e * e
      op = limitar(1.6 - e)
      giro = e * 400 * (r('g') - 0.5)
    } else if (tipo === 'confeti') {
      x = r('x') * ancho + Math.sin(e * 2 + r('f') * 6) * 60
      y = -40 + ((r('y') * alto + e * mezclar(250, 520, r('v'))) % (alto + 80))
      giro = e * 360 * (r('g') - 0.5) * 2
    } else {
      x = r('x') * ancho + Math.sin(e * 0.7 + r('f') * 6) * 30
      y = alto - ((r('y') * alto + e * mezclar(20, 90, r('v'))) % alto)
      op = 0.25 + 0.75 * Math.abs(Math.sin(e * 1.3 + r('p') * 6))
    }
    piezas.push(<div key={i} style={{ position: 'absolute', left: x, top: y, width: s, height: tipo === 'confeti' ? s * 0.5 : s, borderRadius: tipo === 'confeti' ? 2 : '50%', background: colores[Math.floor(r('c') * colores.length)], opacity: op, transform: `rotate(${giro}deg)`, boxShadow: tipo === 'polvo' ? `0 0 ${s * 2}px ${colores[0]}` : undefined }} />)
  }
  return <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{piezas}</div>
}

// ───────────── Texto 3D (three.js) ─────────────
const fuentes3D = new Map<string, opentype.Font>()
/** Carga una .ttf/.otf de recursos/fuentes (bájala con buscar-recursos.mjs fuente "<familia>" --ttf). */
export function useFuente3D(src: string) {
  return useCargaFuente3D(src).fuente
}

function useCargaFuente3D(src: string) {
  const [fuente, setFuente] = useState<opentype.Font | null>(() => fuentes3D.get(src) ?? null)
  const [fallo, setFallo] = useState(false)
  const [espera] = useState(() => (fuentes3D.has(src) ? null : delayRender(`Fuente 3D ${src}`)))
  useEffect(() => {
    if (fuente) return
    fetch(staticFile(src)).then((r) => r.arrayBuffer()).then((buf) => { const f = opentype.parse(buf); fuentes3D.set(src, f); setFuente(f); if (espera !== null) continueRender(espera) })
      .catch((e) => { console.error(e); setFallo(true); if (espera !== null) continueRender(espera) })
  }, [])
  return { fuente, fallo }
}

/** Geometría extruida de un texto con una fuente de opentype: centrada, en unidades de three (tam = alto de letra). */
export function geometriaTexto(fuente: opentype.Font, texto: string, { tam = 1, fondo = 0.25, bisel = 0.03, curva = 6 } = {}) {
  const ruta = fuente.getPath(texto, 0, 0, 100)
  const sp = new THREE.ShapePath()
  for (const c of ruta.commands as any[]) {
    if (c.type === 'M') sp.moveTo(c.x, -c.y)
    else if (c.type === 'L') sp.lineTo(c.x, -c.y)
    else if (c.type === 'Q') sp.quadraticCurveTo(c.x1, -c.y1, c.x, -c.y)
    else if (c.type === 'C') sp.bezierCurveTo(c.x1, -c.y1, c.x2, -c.y2, c.x, -c.y)
  }
  // Las letras con agujeros (o, a, e…): toShapes con la regla de la fuente (los contornos interiores van al revés).
  const formas = sp.toShapes(false)
  const g = new THREE.ExtrudeGeometry(formas, { depth: fondo * 100, bevelEnabled: bisel > 0, bevelThickness: bisel * 100, bevelSize: bisel * 70, bevelSegments: 3, curveSegments: curva })
  g.computeBoundingBox()
  const b = g.boundingBox!
  g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2)
  g.scale(tam / 70, tam / 70, tam / 70)
  return g
}

/** Texto 3D listo para un <ThreeCanvas>: <Texto3D src="recursos/fuentes/anton-400.ttf" texto="CREA" color="#fff" />. */
export function Texto3D({ src, texto, tam = 1, fondo = 0.3, bisel = 0.03, color = '#ffffff', metal = 0.2, rugoso = 0.35, lados, ...resto }: any) {
  const { fuente, fallo } = useCargaFuente3D(src)
  const geo = useMemo(() => (fuente ? geometriaTexto(fuente, texto, { tam, fondo, bisel }) : null), [fuente, texto, tam, fondo, bisel])
  // <ThreeCanvas> solo dibuja cuando cambia el cuadro: si la fuente llega a mitad de un cuadro, la malla entra en la
  // escena pero no se pinta y Chrome captura el cuadro sin ella (el texto 3D parpadea en el primer cuadro de cada hilo).
  // Se espera a que la malla esté montada, se dibuja una vez y solo entonces se suelta el cuadro.
  const { advance } = useThree()
  const [dibujo] = useState(() => (fuentes3D.has(src) ? null : delayRender(`Texto 3D «${texto}»`)))
  useEffect(() => {
    if (dibujo === null || (!geo && !fallo)) return
    if (geo) advance(performance.now())
    continueRender(dibujo)
  }, [geo, fallo])
  if (!geo) return null
  const frente = <meshStandardMaterial color={color} metalness={metal} roughness={rugoso} />
  return (
    <mesh geometry={geo} {...resto}>
      {lados ? [<meshStandardMaterial key="f" attach="material-0" color={color} metalness={metal} roughness={rugoso} />, <meshStandardMaterial key="l" attach="material-1" color={lados} metalness={metal} roughness={rugoso + 0.1} />] : frente}
    </mesh>
  )
}
