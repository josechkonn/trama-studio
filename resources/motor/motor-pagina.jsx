// Page of the monitor: plays the composition of a project with the Remotion Player, before rendering it.
// servidor.mjs bundles it with the packages of the project; `trama:raiz` is the project's own entry.
//
// CompositionMonitor.tsx sends { vivo: 'ir' | 'play' | 'pausa' | 'velocidad' | 'silencio' | 'bucle' | 'props', ... }
// and receives { vivo: 'listo' | 'tiempo' | 'tecla' | 'error', ... }. Times are always in seconds.
import { Player } from '@remotion/player'
import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import 'trama:raiz'

const { useEffect, useRef, useState } = React
const decir = (vivo, datos) => parent.postMessage({ vivo, ...datos }, '*')
const decirError = (error) => decir('error', { mensaje: String(error?.message || error).slice(0, 400) })
const TECLAS = new Set(['Space', 'ArrowLeft', 'ArrowRight'])

/** The first video that the project registers. The bridge of servidor.mjs notes the compositions as they are drawn. */
async function leerComposicion() {
  const Raiz = globalThis.__tramaRaiz
  if (!Raiz) throw new Error('El proyecto no registra su composición con registerRoot.')
  const registradas = (globalThis.__tramaComposiciones = [])
  const oculto = createRoot(document.createElement('div'))
  flushSync(() => oculto.render(<Raiz />))
  oculto.unmount()
  const base = registradas.find((r) => !r.still) || registradas[0]
  if (!base) throw new Error('El proyecto no tiene ninguna <Composition>.')
  const defaultProps = base.defaultProps || {}
  const calculado = await base.calculateMetadata?.({ defaultProps, props: defaultProps, compositionId: base.id, abortSignal: new AbortController().signal, isRendering: false })
  const { component, lazyComponent, durationInFrames, fps, width, height, props = defaultProps } = { ...base, props: undefined, ...calculado }
  return { component: component || React.lazy(lazyComponent), durationInFrames, fps, width, height, props: props || defaultProps }
}

/** Length of the video when the monitor changes its scenes. */
const cuadrosDe = (escenas, fps) => escenas.reduce((total, e) => total + Math.max(1, Math.round((Number(e.duration) || 1) * fps)), 0)

function AvisoError({ error }) {
  useEffect(() => decirError(error), [error])
  return null
}

function Monitor({ video }) {
  const { fps, width, height } = video
  const player = useRef(null)
  const [props, setProps] = useState(video.props)
  const [cuadros, setCuadros] = useState(video.durationInFrames)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [tramo, setTramo] = useState(null)

  // `ir` depends on the current length; the rest never changes, so the listeners are connected only once.
  const limite = useRef(cuadros)
  limite.current = cuadros
  useEffect(() => decir('listo', { duracion: cuadros / fps, fps, ancho: width, alto: height }), [cuadros])

  useEffect(() => {
    const p = player.current
    const alternar = () => (p.isPlaying() ? p.pause() : p.play())
    const ordenes = {
      ir: ({ t }) => p.seekTo(Math.min(limite.current - 1, Math.max(0, Math.round(t * fps)))),
      play: () => p.play(),
      pausa: () => p.pause(),
      velocidad: ({ x }) => setPlaybackRate(x),
      silencio: ({ si }) => (si ? p.mute() : p.unmute()),
      bucle: ({ si, desde, hasta }) => setTramo(si ? { inFrame: Math.round(desde * fps), outFrame: Math.round(hasta * fps) } : null),
      props: ({ props: nuevas }) => {
        if (!nuevas) return
        setProps((antes) => ({ ...antes, ...nuevas }))
        if (Array.isArray(nuevas.scenes)) setCuadros(cuadrosDe(nuevas.scenes, fps))
      }
    }
    const alOir = ({ source, data }) => { if (source === parent) ordenes[data?.vivo]?.(data) }
    // The keys of the monitor also work when the video has the focus.
    const alTeclear = (e) => {
      if (!TECLAS.has(e.code)) return
      e.preventDefault()
      decir('tecla', { code: e.code, shift: e.shiftKey })
    }
    const alAvanzar = () => decir('tiempo', { t: p.getCurrentFrame() / fps, playing: p.isPlaying() })
    const cambios = ['frameupdate', 'seeked', 'play', 'pause', 'ended']
    cambios.forEach((c) => p.addEventListener(c, alAvanzar))
    window.addEventListener('message', alOir)
    window.addEventListener('keydown', alTeclear)
    window.addEventListener('click', alternar)
    return () => {
      cambios.forEach((c) => p.removeEventListener(c, alAvanzar))
      window.removeEventListener('message', alOir)
      window.removeEventListener('keydown', alTeclear)
      window.removeEventListener('click', alternar)
    }
  }, [])

  const repetido = tramo && tramo.outFrame > tramo.inFrame ? { inFrame: tramo.inFrame, outFrame: Math.min(cuadros - 1, tramo.outFrame) } : {}
  return (
    <Player ref={player} component={video.component} inputProps={props} durationInFrames={cuadros} fps={fps} compositionWidth={width} compositionHeight={height}
      style={{ width: '100%', height: '100%' }} playbackRate={playbackRate} loop={Boolean(tramo)} {...repetido}
      clickToPlay={false} doubleClickToFullscreen={false} spaceKeyToPlayOrPause={false} moveToBeginningWhenEnded={false} acknowledgeRemotionLicense
      errorFallback={({ error }) => <AvisoError error={error} />} />
  )
}

leerComposicion().then((video) => createRoot(document.getElementById('raiz')).render(<Monitor video={video} />), decirError)
