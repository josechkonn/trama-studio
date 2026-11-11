// Escena de autor: fondo pastel con manchas de luz, una frase pequeña con la palabra clave en cursiva del acento y un
// número gigante hecho de puntos (matriz 5×7) cuyos puntos nacen escalonados y ruedan hasta la cifra.
import React from 'react'
import { noise2D } from '@remotion/noise'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
const outBack = (x: number) => { const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) }

// Matriz 5×7 de cada dígito (una fila por cadena).
const DIGITOS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
}

export default function ContadorPuntos({ t, inicio, en, momentos, ancho, alto, paleta, fuente, fuenteTitulos, antes = 'Solo los', clave = 'primeros', hasta = 200, despues = 'lo consiguen' }: any) {
  const u = ancho / 1080
  const frase = outExpo(clamp((t - inicio - 0.05) / 0.5))
  const tCuenta = momentos.cuenta ?? inicio + 0.6
  const cuenta = outExpo(clamp((t - tCuenta) / 1.1))
  const valor = String(Math.round(hasta * cuenta)).padStart(String(hasta).length, '0')
  const tDespues = momentos.despues ?? tCuenta + 1.2
  const punto = 42 * u, paso = 50 * u
  const anchoDigito = 5 * paso + 34 * u
  const total = valor.length * anchoDigito
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#eef0fb' }}>
      {/* Manchas de luz pastel que derivan con ruido determinista */}
      {[['#c9d3ff', 0.2, 0.25], ['#ffd9e3', 0.85, 0.35], ['#d5f3ff', 0.4, 0.85], ['#fff1cf', 0.9, 0.9]].map(([c, x, y], k) => (
        <div key={k} style={{ position: 'absolute', width: ancho * 0.9, height: ancho * 0.9, borderRadius: '50%', background: c as string, filter: `blur(${120 * u}px)`, opacity: 0.85,
          left: ancho * ((x as number) + noise2D(`m${k}`, t * 0.15, 0) * 0.08) - ancho * 0.45, top: alto * ((y as number) + noise2D(`n${k}`, 0, t * 0.15) * 0.05) - ancho * 0.45 }} />
      ))}
      <div style={{ position: 'absolute', top: alto * 0.3, width: '100%', textAlign: 'center', fontFamily: fuente, fontSize: 78 * u, fontWeight: 600, color: '#1d2233',
        opacity: frase, transform: `translateY(${(1 - frase) * 24 * u}px)`, filter: `blur(${(1 - frase) * 10}px)` }}>
        {antes} <span style={{ fontFamily: fuenteTitulos, fontStyle: 'italic', color: paleta.acento }}>{clave}</span>
      </div>
      <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
        {valor.split('').map((d, i) => DIGITOS[d].flatMap((fila, r) => fila.split('').map((on, c) => {
          if (on !== '1') return null
          const k = i * 35 + r * 5 + c
          // Los puntos nacen escalonados en cuanto empieza la escena (en ceros) y luego ruedan en la palabra.
          const nace = outBack(clamp((t - inicio - 0.1 - k * 0.006) / 0.35))
          const x = (ancho - total) / 2 + i * anchoDigito + c * paso + punto / 2
          const y = alto * 0.4 + r * paso + Math.sin((t - tCuenta) * 3 + c * 0.6 + i) * 4 * u * cuenta
          return <circle key={`${i}-${r}-${c}`} cx={x} cy={y} r={(punto / 2) * Math.max(0, nace)} fill={paleta.acento} opacity={0.75 + 0.25 * (r / 6)} />
        })))}
      </svg>
      <div style={{ position: 'absolute', top: alto * 0.42 + 7 * paso + 40 * u, width: '100%', textAlign: 'center', fontFamily: fuente, fontSize: 58 * u, fontWeight: 600, color: '#3b4152',
        opacity: clamp((t - tDespues) / 0.4), transform: `translateY(${(1 - clamp((t - tDespues) / 0.4)) * 20 * u}px)` }}>{despues}</div>
    </div>
  )
}
