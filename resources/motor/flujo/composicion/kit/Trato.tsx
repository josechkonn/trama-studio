// El tratamiento de una foto o textura para que pertenezca al video y no parezca pegada: duotono con los colores de la
// paleta, blanco y negro duro, tinte de un color, más contraste o desenfoque. Lo usan las imágenes y los fondos.
import React from 'react'
import { Img, staticFile } from 'remotion'
import type { Paleta } from '../tipos'

const fuente = (src?: string) => (!src ? '' : /^(https?:|data:)/.test(src) ? src : staticFile(src))
export type Trato = 'duotono' | 'byn' | 'tinte' | 'contraste' | 'desenfoque' | 'claro' | 'oscuro'

/** '#rrggbb', '#rgb' o '#rrggbbaa' → [r, g, b] en 0–1. */
export function rgb(hex: string): [number, number, number] {
  let h = String(hex || '#000').replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255 || 0
  return [n(0), n(2), n(4)]
}

/** Luminancia relativa (0 negro, 1 blanco) de un color. */
export function luminancia(hex: string) {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  const [r, g, b] = rgb(hex).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function ImagenTratada({ src, trato, tonos, paleta, id, ajuste = 'cubre', posicion = 'center', estilo, imagenEstilo }: {
  src?: string; trato?: Trato | Trato[]; tonos?: string[]; paleta: Paleta; id: string; ajuste?: 'cubre' | 'contiene'
  posicion?: string; estilo?: React.CSSProperties; imagenEstilo?: React.CSSProperties
}) {
  const lista = (Array.isArray(trato) ? trato : trato ? [trato] : []) as Trato[]
  const filtros: string[] = []
  const filtroId = `duo-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const duo = lista.includes('duotono')
  if (duo) filtros.push(`url(#${filtroId})`)
  if (lista.includes('byn') || lista.includes('tinte')) filtros.push('grayscale(1) contrast(1.18)')
  if (lista.includes('contraste')) filtros.push('contrast(1.25) saturate(1.15)')
  if (lista.includes('desenfoque')) filtros.push('blur(14px)')
  if (lista.includes('claro')) filtros.push('brightness(1.25) contrast(0.85)')
  if (lista.includes('oscuro')) filtros.push('brightness(0.6)')
  const [oscuro, claroT] = [tonos?.[0] ?? paleta.fondo, tonos?.[1] ?? paleta.acento]
  const [o, c] = [rgb(oscuro), rgb(claroT)]
  return (
    <div style={{ position: 'relative', overflow: 'hidden', ...estilo }}>
      {duo ? (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id={filtroId} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0" />
            <feComponentTransfer>
              <feFuncR type="table" tableValues={`${o[0]} ${c[0]}`} />
              <feFuncG type="table" tableValues={`${o[1]} ${c[1]}`} />
              <feFuncB type="table" tableValues={`${o[2]} ${c[2]}`} />
            </feComponentTransfer>
          </filter>
        </svg>
      ) : null}
      <Img src={fuente(src)} style={{ width: '100%', height: '100%', display: 'block', objectFit: ajuste === 'contiene' ? 'contain' : 'cover', objectPosition: posicion, filter: filtros.join(' ') || undefined, ...imagenEstilo }} />
      {lista.includes('tinte') ? <div style={{ position: 'absolute', inset: 0, background: tonos?.[0] ?? paleta.acento, mixBlendMode: 'color', opacity: 0.85 }} /> : null}
    </div>
  )
}
