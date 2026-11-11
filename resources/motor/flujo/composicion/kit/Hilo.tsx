// El hilo conductor: una línea de luz que viaja y une las escenas (subraya, rodea, se vuelve camino y lleva a la
// siguiente). Va encima de todo, en coordenadas de pantalla, y no se queda: pasa y se va.
import React from 'react'
import { getLength, getPointAtLength } from '@remotion/paths'
import type { Partitura } from '../tipos'
import { caminoSuave } from './Piezas'
import { estadoEn } from './animar'
import { entrada, limitar, salida, suave, tramo } from './movimiento'

interface Trazo { d: string; desde: number; hasta: number; color: string; clave: string }

function segmento(trazo: Trazo, grosor: number, brillo: number) {
  const L = getLength(trazo.d)
  if (L <= 0 || trazo.hasta <= trazo.desde) return null
  const a = trazo.desde * L
  const b = trazo.hasta * L
  const cabeza = getPointAtLength(trazo.d, Math.min(L - 0.01, b))
  const dash = `0 ${a.toFixed(1)} ${(b - a).toFixed(1)} ${(L + 10).toFixed(1)}`
  const c = trazo.color
  return (
    <g key={trazo.clave}>
      <path d={trazo.d} fill="none" stroke={c} strokeOpacity={0.35 * brillo} strokeWidth={grosor * 4} strokeLinecap="round" strokeDasharray={dash} style={{ filter: `blur(${grosor * 1.6}px)` }} />
      <path d={trazo.d} fill="none" stroke={c} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={dash} />
      <path d={trazo.d} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={grosor * 0.35} strokeLinecap="round" strokeDasharray={dash} />
      {trazo.hasta < 0.999 ? (
        <>
          <circle cx={cabeza.x} cy={cabeza.y} r={grosor * 3.2} fill={c} opacity={0.5 * brillo} style={{ filter: `blur(${grosor * 2}px)` }} />
          <circle cx={cabeza.x} cy={cabeza.y} r={grosor * 1.1} fill="#ffffff" />
        </>
      ) : null}
    </g>
  )
}

export function CapaHilo({ partitura, t }: { partitura: Partitura; t: number }) {
  const { ancho, alto } = partitura
  const conf = partitura.hilo ?? { color: partitura.paleta.acento, grosor: 6, brillo: 1 }
  const trazos: Trazo[] = []
  const px = (p: [number, number]): [number, number] => [p[0] * ancho, p[1] * alto]
  partitura.escenas.forEach((esc, i) => {
    const sig = partitura.escenas[i + 1]
    const tr = esc.transicion
    const finVis = esc.fin + (tr ? tr.dura / 2 : 0)
    const color = esc.hilo?.color ?? conf.color
    if (esc.hilo && esc.hilo.puntos.length >= 2 && t >= esc.hilo.t && t <= finVis) {
      const d = caminoSuave(esc.hilo.puntos.map(px))
      const cabeza = salida(tramo(t, esc.hilo.t, esc.hilo.dura))
      // La luz pasa y se va: poco después de dibujarse, la cola persigue a la cabeza (no se queda encima del texto
      // toda la escena). Si la escena acaba antes, se va con ella.
      const ini = Math.min(tr ? esc.fin - tr.dura / 2 : esc.fin - 0.4, esc.hilo.t + esc.hilo.dura + 0.35)
      const cola = entrada(tramo(t, ini, Math.max(0.3, Math.min(0.6, finVis - ini))))
      trazos.push({ d, desde: cola, hasta: cabeza, color, clave: `h${esc.id}` })
    }
    // Conector entre escenas: la transición «hilo» lleva la luz de una a la otra.
    if (tr?.tipo === 'hilo' && sig) {
      const desde = tr.dura
      const ini = esc.fin - desde / 2
      if (t >= ini && t <= ini + desde) {
        const elA = esc.elementos.find((e) => e.id === tr.de)
        const elB = sig.elementos.find((e) => e.id === tr.a)
        const a: [number, number] = esc.hilo?.puntos.at(-1) ?? (elA ? [estadoEn(elA, ini, ancho, alto).x, estadoEn(elA, ini, ancho, alto).y] : [0.5, 0.5])
        const b: [number, number] = sig.hilo?.puntos[0] ?? (elB ? [elB.x, elB.y] : [0.5, 0.5])
        // Curva que sale por un lado y entra por el otro: se siente que la luz arrastra la cámara.
        const medio: [number, number] = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.35, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.35]
        const d = caminoSuave([a, medio, b].map(px))
        const p = tramo(t, ini, desde)
        trazos.push({ d, desde: limitar(suave(p) - 0.45), hasta: suave(Math.min(1, p * 1.25)), color, clave: `c${esc.id}` })
      }
    }
  })
  if (!trazos.length) return null
  return (
    <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 50 }}>
      {trazos.map((tz) => segmento(tz, conf.grosor, conf.brillo))}
    </svg>
  )
}
