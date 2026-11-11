// Sello circular con texto en arco que cae con rebote y gira despacio (pieza de apoyo para varios lienzos).
import React from 'react'
import { outBack, tramo } from '../kit/autor'

export function Sello({ t, desde, x, y, r = 120, color = '#d81f26', texto = 'HECHO CON IA · ' }: any) {
  if (t < desde) return null
  const p = outBack(tramo(t, desde, 0.5), 2.2)
  const giro = (t - desde) * 40
  return (
    <svg width={r * 2.4} height={r * 2.4} viewBox="-120 -120 240 240" style={{ position: 'absolute', left: x - r * 1.2, top: y - r * 1.2, transform: `scale(${p}) rotate(${-20 + giro}deg)` }}>
      <defs><path id="arco-sello" d="M -78 0 A 78 78 0 1 1 78 0 A 78 78 0 1 1 -78 0" /></defs>
      <circle r="104" fill={color} />
      <circle r="62" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="4 6" />
      <text fill="#fff" fontSize="21" fontWeight="800" letterSpacing="2.5" fontFamily="Inter, sans-serif"><textPath href="#arco-sello">{texto.repeat(2)}</textPath></text>
      <path d="M -22 4 L -6 20 L 26 -18" fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
