// Escena de autor: isometría. Una ciudad de bloques crece escalonada desde el suelo (BloqueIso del kit de autor), un
// cursor llega y hace clic en el edificio más alto, que se enciende y suelta confeti.
import React from 'react'
import { BloqueIso, Cursor, Particulas, iso, outBack, outExpo, tramo } from '../kit/autor'

const EDIFICIOS = [[0, 0, 2], [1.4, 0, 3.2], [2.8, 0, 1.6], [0, 1.4, 1.2], [1.4, 1.4, 4.6], [2.8, 1.4, 2.4], [0, 2.8, 2.8], [1.4, 2.8, 1.8], [2.8, 2.8, 3.6]]

export default function CiudadIso({ t, inicio, momentos, ancho, alto, paleta, fuenteTitulos, titulo = 'Tu idea, construida' }: any) {
  const u = ancho / 1080
  const cx = ancho / 2, cy = alto * 0.5
  const clic = momentos.clic ?? inicio + 2
  const enc = tramo(t, clic, 0.4)
  const pIso = (x: number, y: number) => iso(x, y, 0, 95 * u)
  const centro = pIso(1.4, 1.4)
  const tituloP = outExpo(tramo(t, inicio + 0.2, 0.6))
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, #fdfbf6, #efe9dc)' }}>
      <Particulas t={t} ancho={ancho} alto={alto} tipo="polvo" n={40} semilla="aire" colores={[paleta.acento]} tam={[3, 6]} />
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${1 + tramo(t, inicio, 6) * 0.16})`, transformOrigin: '50% 48%' }}>
      <div style={{ position: 'absolute', top: alto * 0.14, width: '100%', textAlign: 'center', fontFamily: fuenteTitulos, fontWeight: 700, fontSize: 96 * u, color: '#1f2230', letterSpacing: '-0.02em', opacity: tituloP, transform: `translateY(${(1 - tituloP) * 40 * u}px)` }}>{titulo}</div>
      <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
        {/* Suelo */}
        <polygon points={[[-0.6, -0.6], [4.6, -0.6], [4.6, 4.6], [-0.6, 4.6]].map(([a, b]) => { const p = pIso(a, b); return `${cx - centro.x + p.x},${cy - centro.y + p.y}` }).join(' ')} fill="#e3dccd" />
        {/* Bloques de atrás hacia delante para que se tapen bien */}
        {EDIFICIOS.slice().sort((a, b) => a[0] + a[1] - (b[0] + b[1])).map(([x, y, h], i) => {
          const crece = outBack(tramo(t, inicio + 0.3 + i * 0.09, 0.6), 1.4)
          const alto3 = Math.max(0.02, h * crece + (h === 4.6 ? Math.sin((t - clic) * 3) * 0.12 * enc : 0))
          const elegido = h === 4.6
          // Tras el clic, una ola de luz recorre los edificios uno a uno.
          const ola = t > clic + 0.4 + i * 0.28 && t < clic + 1.3 + i * 0.28
          return <BloqueIso key={i} x={x} y={y} z={0} an={1} fo={1} al={alto3} u={95 * u} cx={cx - centro.x} cy={cy - centro.y} color={elegido && enc > 0 ? paleta.acento : ola ? '#9fb6ff' : '#c9cfdc'} />
        })}
      </svg>
      <Cursor t={t} tam={64 * u} puntos={[[ancho * 0.9, alto * 0.82, inicio + 1.0], [cx + 10 * u, cy - 290 * u, clic - 0.05, true], [cx + 60 * u, cy - 240 * u, clic + 1.2]]} />
      </div>
      <Particulas t={t} ancho={ancho} alto={alto} tipo="explosion" desde={clic} origen={[cx, cy - 300 * u]} n={70} semilla="confeti" colores={[paleta.acento, '#ffcc4d', '#ff6b8b', '#4fd1a5']} tam={[10, 18]} />
    </div>
  )
}
