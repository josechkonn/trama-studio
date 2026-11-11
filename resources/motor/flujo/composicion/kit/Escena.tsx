// Una escena: su fondo vivo, una cámara que nunca se queda quieta (deriva de `desde` a `hasta`, pulso de mano, y los
// «enfoca»/«aleja» que piden los elementos) y sus elementos por capas.
import React from 'react'
import type { Camara, Escena as EscenaT } from '../tipos'
import { Fondo } from './Fondo'
import { luminancia } from './Trato'
import { type Lienzo, Pieza } from './Piezas'
import { duraAccion } from './animar'
import { mezclar, ruido, suave, tramo } from './movimiento'
import * as mov from './movimiento'
import propios from '../propios'

export function camaraEn(esc: EscenaT, t: number): Camara {
  const p = suave(tramo(t, esc.inicio, Math.max(0.1, esc.fin - esc.inicio)))
  const c: Camara = {
    x: mezclar(esc.camara.desde.x, esc.camara.hasta.x, p),
    y: mezclar(esc.camara.desde.y, esc.camara.hasta.y, p),
    zoom: mezclar(esc.camara.desde.zoom, esc.camara.hasta.zoom, p),
    rot: mezclar(esc.camara.desde.rot, esc.camara.hasta.rot, p)
  }
  // Enfocar un elemento: la cámara viaja a él y se acerca; «aleja» la devuelve a su deriva.
  const focos = esc.elementos.flatMap((el) => el.acciones.filter((a) => a.hace === 'enfoca' || a.hace === 'aleja').map((a) => ({ a, el }))).sort((u, v) => u.a.t - v.a.t)
  let fx = c.x, fy = c.y, fz = c.zoom, peso = 0
  for (const { a, el } of focos) {
    if (t < a.t) break
    const k = suave(tramo(t, a.t, a.dura ?? duraAccion(a)))
    if (a.hace === 'enfoca') {
      fx = mezclar(peso ? fx : c.x, a.x ?? el.x, k)
      fy = mezclar(peso ? fy : c.y, a.y ?? el.y, k)
      // Nunca tanto que el elemento enfocado se salga del cuadro.
      fz = mezclar(peso ? fz : c.zoom, Math.min(a.zoom ?? 1.6, 0.9 / Math.max(0.05, el.ancho ?? 0.3)), k)
      peso = 1
    } else {
      fx = mezclar(fx, c.x, k)
      fy = mezclar(fy, c.y, k)
      fz = mezclar(fz, c.zoom, k)
      if (k >= 1) peso = 0
    }
  }
  // La cámara sigue la acción: se inclina hacia lo último que entró o actuó, como un operador que acompaña la mirada.
  // Así hasta un micro-movimiento (escribir, resaltar) va con un leve viaje de cámara y nada queda en un plano muerto.
  if (esc.camara.sigue !== false) {
    const focosAccion = esc.elementos
      .flatMap((el) => [{ t: el.entra.t, el }, ...el.acciones.filter((a) => a.hace !== 'habla' && a.hace !== 'enfoca' && a.hace !== 'aleja').map((a) => ({ t: a.t, el }))])
      .filter((f) => f.el.tipo !== 'personaje' || f.t === f.el.entra.t)
      .sort((u, v) => u.t - v.t)
    let ox = 0, oy = 0, oz = 0
    for (const f of focosAccion) {
      if (t < f.t) break
      const k = suave(tramo(t, f.t, 0.9))
      ox = mezclar(ox, (f.el.x - 0.5) * 0.1, k)
      oy = mezclar(oy, (f.el.y - 0.5) * 0.1, k)
      oz = mezclar(oz, 0.035, k)
    }
    fx += ox
    fy += oy
    fz *= 1 + oz
  }
  // Pulso de mano: casi nada, pero nunca cero.
  return { x: fx + ruido(t, 7.7, 0.09) * 0.003, y: fy + ruido(t, 3.3, 0.08) * 0.003, zoom: fz * (1 + ruido(t, 5.5, 0.07) * 0.004), rot: c.rot + ruido(t, 9.9, 0.06) * 0.18 }
}

/** Lleva un punto de la escena (fracciones) a la pantalla con la cámara dada. */
export function aPantalla(cam: Camara, x: number, y: number) {
  return { x: (x - cam.x) * cam.zoom + 0.5, y: (y - cam.y) * cam.zoom + 0.5, escala: cam.zoom }
}

/** ¿El fondo de la escena es claro? Lo dice el fondo o se deduce de su tipo y de su color de base. */
export function fondoClaro(esc: EscenaT) {
  const f = esc.fondo
  if (typeof f.claro === 'boolean') return f.claro
  if (f.tipo === 'papel' || f.tipo === 'blanco') return true
  if (f.tipo === 'imagen' || f.tipo === 'textura' || f.tipo === 'video') return Boolean(f.aclarar && f.aclarar >= 0.5)
  return luminancia(f.colores?.[0] ?? '#000') > 0.45
}

export function Escena({ esc, t, cuadro, lz: lzVideo, ocultar }: { esc: EscenaT; t: number; cuadro: number; lz: Lienzo; ocultar?: string }) {
  const cam = camaraEn(esc, t)
  const { ancho: W, alto: H } = lzVideo
  // Sobre un fondo claro, el texto y las tarjetas se invierten; la escena puede cambiar además sus propios colores.
  const claro = fondoClaro(esc)
  const paleta = { ...lzVideo.paleta, ...(claro ? { texto: '#141416', suave: '#ffffff' } : {}), ...(esc.fondo.paleta ?? {}) }
  const lz = { ...lzVideo, paleta }
  const elementos = esc.elementos.slice().sort((a, b) => (a.capa ?? 0) - (b.capa ?? 0))
  // El fondo acompaña a la cámara con paralaje (se mueve menos): da profundidad.
  const fondoT = `translate(${(0.5 - cam.x) * W * 0.18}px, ${(0.5 - cam.y) * H * 0.18}px) scale(${1.12 + (cam.zoom - 1) * 0.25})`
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, transform: fondoT }}>
        <Fondo fondo={esc.fondo} t={t} cuadro={cuadro} ancho={W} alto={H} id={esc.id} paleta={paleta} />
      </div>
      {esc.lienzo && !esc.lienzo.camara && !esc.lienzo.delante && <LienzoAutor esc={esc} t={t} cuadro={cuadro} lz={lz} />}
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0', transform: `translate(${W / 2}px, ${H / 2}px) rotate(${cam.rot}deg) scale(${cam.zoom}) translate(${-cam.x * W}px, ${-cam.y * H}px)` }}>
        {esc.lienzo?.camara && <LienzoAutor esc={esc} t={t} cuadro={cuadro} lz={lz} />}
        {elementos.map((el) => <Pieza key={el.id} el={el} t={t} lz={lz} oculto={el.id === ocultar} />)}
      </div>
      {esc.lienzo?.delante && <LienzoAutor esc={esc} t={t} cuadro={cuadro} lz={lz} />}
    </div>
  )
}

const normal = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]/g, '')

/**
 * La escena de autor: el componente de la IA a pantalla completa. Recibe el tiempo del video y el de la escena, sus
 * momentos y palabras ya anclados a la voz, el lienzo en px, la paleta, las tipografías y el kit de curvas.
 */
function LienzoAutor({ esc, t, cuadro, lz }: { esc: EscenaT; t: number; cuadro: number; lz: Lienzo }) {
  const l = esc.lienzo!
  const C = (propios as Record<string, React.ComponentType<any>>)[l.nombre]
  if (!C) return <div style={{ position: 'absolute', inset: 0, color: 'red', fontSize: 48, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Falta el lienzo «{l.nombre}» en src/propios</div>
  /** El segundo absoluto en que se dicen unas palabras de esta escena (o el inicio si no están). */
  const en = (frase: string, mas = 0) => {
    const ancla = String(frase).split(/\s+/).map(normal).filter(Boolean)
    for (let i = 0; i < l.palabras.length; i++) if (ancla.every((w, q) => l.palabras[i + q]?.p === w)) return l.palabras[i].t + mas
    return esc.inicio + mas
  }
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: lz.ancho, height: lz.alto, overflow: 'hidden' }}>
      <C t={t} local={t - esc.inicio} inicio={esc.inicio} fin={esc.fin} dura={esc.fin - esc.inicio} cuadro={cuadro}
        momentos={l.momentos} palabras={l.palabras} en={en} ancho={lz.ancho} alto={lz.alto} paleta={lz.paleta}
        fuente={lz.fuente} fuenteTitulos={lz.fuenteTitulos ?? lz.fuente} amplitud={lz.amplitud} kit={mov} {...l.props} />
    </div>
  )
}
