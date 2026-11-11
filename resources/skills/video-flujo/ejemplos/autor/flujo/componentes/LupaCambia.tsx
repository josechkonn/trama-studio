// Escena de autor: una tarjeta con una palabra («GRATIS»); una lupa entra en arco, pasa por encima y bajo su lente la
// palabra ya es otra («DE PAGO»); al irse la lupa, el cambio queda, la tarjeta se sacude y se tiñe.
import React from 'react'
import { Particulas } from '../kit/autor'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

export default function LupaCambia({ t, inicio, momentos, ancho, alto, paleta, fuente, fuenteTitulos, antes = 'GRATIS', despues = 'DE PAGO', etiqueta = 'Plan · primeros 200', rojo = '#e0563b' }: any) {
  const u = ancho / 1080
  const tarjeta = outExpo(clamp((t - inicio) / 0.6))
  const tLupa = momentos.lupa ?? inicio + 0.5
  const recorrido = inOut(clamp((t - tLupa) / 1.4))
  const cambiado = t > tLupa + 0.7
  const golpe = cambiado ? Math.exp(-(t - tLupa - 0.7) * 6) : 0
  const W = 900 * u, H = 520 * u
  // Después del cambio: empuje lento y un sello que cae, para que el cierre no se quede quieto.
  const empuje = 1 + clamp((t - tLupa - 0.7) / 2.5) * 0.18 + Math.sin(t * 2.4) * 0.01
  const sello = clamp((t - tLupa - 1.2) / 0.45)
  const cx = ancho / 2, cy = alto * 0.46
  // La lupa: entra desde abajo a la izquierda en arco y sale arriba a la derecha.
  const lx = cx - W * 0.75 + recorrido * W * 1.5
  const ly = cy + H * 0.9 - Math.sin(recorrido * Math.PI) * H * 0.9 - recorrido * H * 0.2
  const radio = 120 * u
  const palabra = (texto: string, color: string, escala = 1) => (
    <div style={{ fontFamily: fuenteTitulos, fontWeight: 800, fontSize: 170 * u * escala, letterSpacing: '-0.02em', color, lineHeight: 1 }}>{texto}</div>
  )
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: cambiado ? `radial-gradient(circle at 50% 46%, #fff3ec, #f6d8cc ${70 + 20 * clamp((t - tLupa - 0.7) / 1)}%)` : 'radial-gradient(circle at 50% 46%, #ffffff, #e9edf8 75%)' }}>
      <div style={{ position: 'absolute', left: cx - W / 2, top: cy - H / 2, width: W, height: H, borderRadius: 34 * u, background: cambiado ? '#fff7f4' : '#ffffff',
        boxShadow: `0 ${30 * u}px ${80 * u}px rgba(40,50,90,0.18), 0 0 0 ${2 * u}px rgba(30,40,70,0.06)`,
        transform: `translateY(${(1 - tarjeta) * 120 * u + Math.sin(t * 2.2) * 14 * u}px) scale(${(0.9 + 0.1 * tarjeta) * empuje}) rotate(${Math.sin(t * 60) * 4 * golpe}deg)`, opacity: tarjeta,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 * u }}>
        <div style={{ fontFamily: fuente, fontSize: 30 * u, color: '#7a8196', fontWeight: 600 }}>{etiqueta}</div>
        {palabra(cambiado ? despues : antes, cambiado ? rojo : paleta.acento)}
      </div>
      {cambiado && <Particulas t={t} ancho={ancho} alto={alto} tipo="confeti" desde={tLupa + 0.7} n={46} semilla="pago" colores={[rojo, '#ffb199', '#2a2f3d']} tam={[14, 22]} velocidad={0.8} />}
      {sello > 0 && (
        <div style={{ position: 'absolute', left: cx + W * 0.28, top: cy - H * 0.62, transform: `rotate(-12deg) scale(${2.2 - 1.2 * (1 - Math.pow(1 - sello, 3))})`, opacity: sello,
          border: `${6 * u}px solid ${rojo}`, color: rojo, borderRadius: 18 * u, padding: `${8 * u}px ${22 * u}px`, fontFamily: fuenteTitulos, fontWeight: 800, fontSize: 46 * u, letterSpacing: '0.06em', background: 'rgba(255,247,244,0.9)' }}>DESDE EL 201</div>
      )}
      {/* Lo que se ve dentro de la lente: la palabra nueva, aumentada */}
      {recorrido > 0 && recorrido < 1 && (
        <div style={{ position: 'absolute', left: lx - radio, top: ly - radio, width: radio * 2, height: radio * 2, borderRadius: '50%', overflow: 'hidden', background: '#fff7f4' }}>
          <div style={{ position: 'absolute', inset: 0, transform: 'scale(1.25)', transformOrigin: `${radio}px ${radio}px` }}>
            <div style={{ position: 'absolute', left: cx - lx + radio, top: cy - ly + radio + 22 * u, transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap' }}>
              {palabra(despues, rojo)}
            </div>
          </div>
        </div>
      )}
      {recorrido > 0 && recorrido < 1 && (
        <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
          <line x1={lx + radio * 0.7} y1={ly + radio * 0.7} x2={lx + radio * 1.9} y2={ly + radio * 1.9} stroke="#2a2f3d" strokeWidth={30 * u} strokeLinecap="round" />
          <circle cx={lx} cy={ly} r={radio} fill="rgba(255,255,255,0.08)" stroke="#2a2f3d" strokeWidth={16 * u} />
          <circle cx={lx - radio * 0.35} cy={ly - radio * 0.35} r={radio * 0.22} fill="rgba(255,255,255,0.55)" />
        </svg>
      )}
    </div>
  )
}
