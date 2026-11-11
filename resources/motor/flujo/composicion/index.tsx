// Entrada de Remotion del estilo Flujo. La partitura resuelta (tiempos ya anclados a la voz) la deja montaje.mjs en
// src/datos/partitura.json; de ahí salen el tamaño, la duración y todo lo que pasa.
import React, { useEffect, useState } from 'react'
import { Composition, continueRender, delayRender, registerRoot, staticFile } from 'remotion'
import { FlujoVideo } from './Video'
import type { Partitura } from './tipos'
import datos from './datos/partitura.json'

const partitura = datos as unknown as Partitura

const PESOS: [string, number][] = [['Inter-600.woff2', 600], ['Inter-700.woff2', 700], ['Inter-900.woff2', 900]]

function ConFuentes({ partitura: p }: { partitura: Partitura }) {
  const [espera] = useState(() => delayRender('Cargando tipografías'))
  useEffect(() => {
    const caras = [
      ...PESOS.map(([archivo, peso]) => new FontFace('Inter', `url(${staticFile(`fuentes/${archivo}`)})`, { weight: String(peso) })),
      // Las tipografías propias del video (bajadas por la IA a recursos/fuentes/).
      ...(p.fuentes ?? []).map((f) => new FontFace(f.familia, `url(${staticFile(f.src)})`, { weight: f.peso, style: f.estilo }))
    ]
    Promise.all(caras.map((cara) => cara.load().then((f) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(f) }).catch(() => {})))
      .then(() => continueRender(espera))
  }, [espera])
  return <FlujoVideo partitura={p} />
}

function Raiz() {
  const fps = partitura.fps || 30
  return (
    <Composition
      id="FlujoVideo"
      component={ConFuentes}
      durationInFrames={Math.max(1, Math.round(partitura.duracion * fps))}
      fps={fps}
      width={partitura.ancho}
      height={partitura.alto}
      defaultProps={{ partitura }}
    />
  )
}

registerRoot(Raiz)
