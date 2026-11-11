// Escena de autor: portada editorial. Papel gris con grano, un titular serif rojo enorme que cae línea a línea en las
// palabras que la voz dice, un arco rojo que sube desde abajo y un televisor CRT dibujado en código con un anillo que
// orbita dentro de la pantalla.
import React from 'react'
import { Sello } from './Sello'

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const outExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x))
const outBack = (x: number) => { const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) }

export default function PortadaEditorial({ t, inicio, en, ancho, alto, paleta, fuenteTitulos, familia, lineas = [] as { texto: string; en: string; tam?: number }[], rojo = '#d81f26' }: any) {
  const sube = outExpo(clamp((t - inicio) / 1.1))
  const tv = outBack(clamp((t - inicio - 0.35) / 0.9))
  const giro = (t - inicio) * 70
  const u = ancho / 1080
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#e7e5e1', overflow: 'hidden' }}>
      {/* Empuje lento de cámara y una leve deriva: la portada nunca se congela */}
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${1 + (t - inicio) * 0.035}) translateY(${-(t - inicio) * 6 * u}px)`, transformOrigin: '50% 40%' }}>
      {/* Grano de papel: ruido SVG fijo (determinista) multiplicado sobre el fondo */}
      <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.55 }}>
        <filter id="grano"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="7" /><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.54  0 0 0 0 0.52  0 0 0 0.9 0" /></filter>
        <rect width="100%" height="100%" filter="url(#grano)" />
        <radialGradient id="vin" cx="50%" cy="35%" r="75%"><stop offset="55%" stopColor="#fff" stopOpacity="0" /><stop offset="100%" stopColor="#6b6760" stopOpacity="0.45" /></radialGradient>
        <rect width="100%" height="100%" fill="url(#vin)" />
      </svg>

      {/* Titular: cada línea cae en su palabra, con desenfoque que se resuelve y una sombra de tinta */}
      <div style={{ position: 'absolute', top: alto * 0.075, width: '100%', textAlign: 'center' }}>
        {lineas.map((l: any, i: number) => {
          const p = outExpo(clamp((t - en(l.en, -0.15)) / 0.55))
          return (
            <div key={i} style={{ fontFamily: familia ? `'${familia}', serif` : fuenteTitulos, fontSize: (l.tam ?? 170) * u, lineHeight: 0.9, color: rojo, letterSpacing: '-0.02em',
              opacity: p, transform: `translateY(${(1 - p) * 60 * u}px) scale(${1.06 - 0.06 * p})`, filter: `blur(${(1 - p) * 14}px)`,
              textShadow: `0 ${4 * u}px 0 rgba(120,10,15,0.18), 0 0 ${30 * u}px rgba(255,255,255,0.5)` }}>{l.texto}</div>
          )
        })}
      </div>

      {/* Arco rojo que sube: el escenario del televisor */}
      <svg width={ancho} height={alto} style={{ position: 'absolute', inset: 0 }}>
        <path d={`M0 ${alto * (1.12 - 0.5 * sube)} Q ${ancho / 2} ${alto * (0.96 - 0.5 * sube)} ${ancho} ${alto * (1.12 - 0.5 * sube)} L ${ancho} ${alto} L 0 ${alto} Z`} fill={rojo} />
        <path d={`M0 ${alto * (1.14 - 0.3 * sube)} Q ${ancho / 2} ${alto * (0.98 - 0.3 * sube)} ${ancho} ${alto * (1.1 - 0.3 * sube)} L ${ancho} ${alto} L 0 ${alto} Z`} fill="#d9d6d0" />
      </svg>

      {/* Televisor CRT en código */}
      <svg viewBox="0 0 800 640" width={ancho * 0.8} style={{ position: 'absolute', left: '50%', top: alto * 0.72, transform: `translate(-50%, -50%) translateY(${(1 - tv) * 260 * u + Math.sin((t - inicio) * 2.2) * 10 * u}px) rotate(${(1 - tv) * -6 + Math.sin((t - inicio) * 1.6) * 1.2}deg)`, opacity: clamp(tv * 1.5) }}>
        <defs>
          <linearGradient id="cuerpo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9dadc" /><stop offset="1" stopColor="#8d9096" /></linearGradient>
          <radialGradient id="pantalla" cx="45%" cy="40%" r="70%"><stop offset="0" stopColor="#5a5c60" /><stop offset="1" stopColor="#141516" /></radialGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="6" /></filter>
          <clipPath id="vidrio"><rect x="70" y="80" width="500" height="410" rx="60" /></clipPath>
        </defs>
        <ellipse cx="400" cy="610" rx="330" ry="22" fill="rgba(0,0,0,0.28)" />
        <rect x="20" y="30" width="760" height="560" rx="46" fill="url(#cuerpo)" stroke="#5c5f64" strokeWidth="4" />
        <rect x="50" y="60" width="540" height="450" rx="70" fill={rojo} />
        <rect x="70" y="80" width="500" height="410" rx="60" fill="url(#pantalla)" />
        <g clipPath="url(#vidrio)">
          {/* Esfera con anillo que orbita: lo que «crea» la IA */}
          <circle cx="320" cy="285" r="120" fill="#2b2c2f" stroke="#777" strokeWidth="2" />
          {[...Array(7)].map((_, k) => <ellipse key={k} cx="320" cy="285" rx={120} ry={120 * Math.abs(Math.cos((giro + k * 26) * Math.PI / 180))} fill="none" stroke="rgba(220,220,220,0.25)" />)}
          <ellipse cx="320" cy="285" rx="200" ry="52" fill="none" stroke={rojo} strokeWidth="5" transform={`rotate(${-18 + Math.sin(giro / 40) * 4} 320 285)`} filter="url(#glow)" />
          <ellipse cx="320" cy="285" rx="200" ry="52" fill="none" stroke="#ff6b6b" strokeWidth="2.5" transform={`rotate(${-18 + Math.sin(giro / 40) * 4} 320 285)`} />
          <circle cx={320 + 200 * Math.cos(giro * Math.PI / 90)} cy={285 + 52 * Math.sin(giro * Math.PI / 90)} r="9" fill="#fff" transform={`rotate(-18 320 285)`} />
          {/* Líneas de barrido del CRT */}
          {[...Array(41)].map((_, k) => <rect key={k} x="70" y={80 + k * 10} width="500" height="3" fill="rgba(0,0,0,0.22)" />)}
          <rect x="70" y={80 + ((t * 160) % 410)} width="500" height="26" fill="rgba(255,255,255,0.05)" />
        </g>
        <rect x="70" y="80" width="500" height="410" rx="60" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3" />
        <circle cx="690" cy="170" r="52" fill="#b6b8bc" stroke="#5c5f64" strokeWidth="4" />
        <rect x="684" y="122" width="12" height="40" rx="6" fill="#5c5f64" transform={`rotate(${giro * 0.3} 690 170)`} />
        {[...Array(10)].map((_, k) => <rect key={k} x="630" y={290 + k * 22} width="120" height="10" rx="5" fill="#6f7277" />)}
      </svg>
      </div>
      {/* Sello giratorio que cae después del titular: el remate que mantiene viva la portada */}
      <Sello t={t} desde={en(lineas[lineas.length - 1]?.en ?? '', 0.5)} x={ancho * 0.84} y={alto * 0.53} r={110 * u} color={rojo} texto="HECHO CON CÓDIGO · HECHO CON IA · " />
    </div>
  )
}
