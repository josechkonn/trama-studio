// Entrada de Remotion del estilo «Video Propio». montaje.mjs deja el plan ya afinado (tiempos de salida) en
// src/datos/montaje.json; de ahí salen el tamaño, la duración y todo lo que pasa.
import React, { useEffect, useState } from 'react'
import { Composition, continueRender, delayRender, registerRoot, staticFile } from 'remotion'
import { VideoPropio } from './Video'
import type { Montaje } from './tipos'
import datos from './datos/montaje.json'

const montaje = datos as unknown as Montaje
const PESOS: [string, number][] = [['Inter-600.woff2', 600], ['Inter-700.woff2', 700], ['Inter-900.woff2', 900]]

function ConFuentes({ montaje: m }: { montaje: Montaje }) {
  const [espera] = useState(() => delayRender('Cargando tipografías'))
  useEffect(() => {
    const caras = [
      ...PESOS.map(([archivo, peso]) => new FontFace('Inter', `url(${staticFile(`fuentes/${archivo}`)})`, { weight: String(peso) })),
      ...(m.marca.fuente ? [new FontFace('Marca', `url(${staticFile(m.marca.fuente)})`)] : [])
    ]
    Promise.all(caras.map((cara) => cara.load().then((f) => { (document.fonts as unknown as { add: (f: FontFace) => void }).add(f) }).catch(() => {})))
      .then(() => continueRender(espera))
  }, [espera])
  return <VideoPropio montaje={m} />
}

function Raiz() {
  return (
    <Composition
      id="VideoPropio"
      component={ConFuentes}
      durationInFrames={Math.max(1, Math.round(montaje.duracion * montaje.fps))}
      fps={montaje.fps}
      width={montaje.ancho}
      height={montaje.alto}
      defaultProps={{ montaje }}
    />
  )
}

registerRoot(Raiz)
