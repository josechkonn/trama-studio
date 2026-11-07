// El personaje que traiga el usuario, hecho motion graphics: respira, se aplasta y se estira al llegar y al saltar,
// mira a un lado y al otro, cambia de pose en la palabra que lo pide y mueve la boca con la amplitud de la voz.
// Si viene por partes (cabeza, cuerpo, brazos con su pivote), cada parte se mueve por su cuenta: un rig 2D.
import React from 'react'
import { Img, staticFile } from 'remotion'
import type { Elemento } from '../tipos'
import { type Estado, ultima } from './animar'
import { campana, limitar, resorte, ruido, semilla, suave, tramo } from './movimiento'

const fuente = (src: string) => (/^(https?:|data:)/.test(src) ? src : staticFile(src))

export function Personaje({ el, est, t, amplitud, ancho }: { el: Elemento; est: Estado; t: number; amplitud: number; ancho: number }) {
  const s = semilla(el.id)
  const w = (el.ancho ?? 0.4) * ancho
  const poses = el.poses ?? {}
  const pose = ultima(el, 'pose', t)?.pose ?? el.pose ?? Object.keys(poses)[0]
  // Cambio de pose: un pequeño «pop» (escala) para que no sea un salto seco.
  const cambio = ultima(el, 'pose', t)
  const pop = cambio ? campana(tramo(t, cambio.t, 0.28)) : 0

  // Hablar: en la ventana de una acción «habla» o todo el tiempo si el elemento lo dice.
  const ventana = el.acciones.find((a) => a.hace === 'habla' && t >= a.t && t <= a.t + (a.dura ?? 2))
  const hablando = Boolean(ventana) || Boolean(el.habla)
  const abierta = hablando && amplitud > 0.18
  const src = abierta && el.boca ? el.boca.abierta : !abierta && el.boca ? el.boca.cerrada : poses[pose] ?? el.src

  // Aplastar y estirar: al llegar (rebote/escala) y en cada salto.
  const pE = tramo(t, el.entra.t, 0.8)
  let squash = 0
  if (el.entra.como === 'rebote' || el.entra.como === 'escala') squash += (resorte(pE, 0.6) - pE) * 0.42
  for (const a of el.acciones) if (a.hace === 'salta') {
    const p = tramo(t, a.t, a.dura ?? 0.45)
    squash += p < 0.18 ? -0.12 * campana(p / 0.18) : p > 0.82 ? 0.14 * campana((p - 0.82) / 0.18) : 0.06 * campana(p)
  }
  // Respira y se balancea siempre (vida propia, además de la del elemento).
  const respira = Math.sin(t * 2 * Math.PI / 3.4 + s * 6) * 0.014
  const habla = hablando ? amplitud * 0.03 : 0
  const sy = 1 + respira + squash + habla
  const sx = 1 - respira * 0.6 - squash * 0.55
  // Mirar: voltea pasando por el perfil (escala X por 0), no de golpe.
  const mira = ultima(el, 'mira', t)
  let flip = el.mira === 'izquierda' ? -1 : 1
  if (mira) {
    const antes = flip
    const despues = mira.direccion === 'izquierda' ? -1 : 1
    flip = antes + (despues - antes) * suave(tramo(t, mira.t, 0.3))
  }
  const ladeo = ruido(t, s + 2.2, 0.18) * 2.2 + (hablando ? Math.sin(t * 7) * amplitud * 2 : 0)

  return (
    <div style={{ width: w, position: 'relative', transformOrigin: '50% 100%', transform: `scaleX(${sx * flip}) scaleY(${sy}) rotate(${ladeo}deg) scale(${1 + pop * 0.06})` }}>
      {el.partes?.length ? (
        <div style={{ position: 'relative', width: w, height: (el.alto ?? el.ancho ?? 0.4) * ancho }}>
          {el.partes.slice().sort((a, b) => (a.capa ?? 0) - (b.capa ?? 0)).map((p) => {
            const giro = el.acciones.filter((a) => a.hace === 'mueve-parte' && a.parte === p.id && t >= a.t)
              .reduce((g, a) => g + (a.grados ?? 20) * campana(tramo(t, a.t, a.dura ?? 0.6)), 0)
            const vaiven = (p.vaiven ?? 0) * Math.sin(t * 2 * Math.PI / 2.2 + semilla(p.id) * 5)
            const [px, py] = p.pivote ?? [0.5, 0.5]
            return (
              <Img key={p.id} src={fuente(p.src)} style={{
                position: 'absolute', left: `${p.x * 100}%`, top: `${p.y * 100}%`, width: `${p.ancho * 100}%`,
                transformOrigin: `${px * 100}% ${py * 100}%`, transform: `translate(-50%, -50%) rotate(${giro + vaiven}deg)`
              }} />
            )
          })}
        </div>
      ) : src ? (
        <Img src={fuente(src)} style={{ width: '100%', display: 'block', filter: `drop-shadow(0 ${w * 0.03}px ${w * 0.05}px rgba(0,0,0,0.35))` }} />
      ) : null}
      {/* Sombra en el piso: se encoge cuando salta. */}
      <div style={{
        position: 'absolute', left: '18%', right: '18%', bottom: -w * 0.02, height: w * 0.05, borderRadius: '50%',
        background: 'rgba(0,0,0,0.35)', filter: `blur(${w * 0.02}px)`, transform: `scaleX(${limitar(1 - Math.abs(est.ty) / 300, 0.4, 1)})`, zIndex: -1
      }} />
    </div>
  )
}
