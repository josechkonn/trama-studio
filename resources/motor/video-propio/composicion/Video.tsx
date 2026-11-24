// Composición del estilo «Video Propio». Todo lo que se ve sale de montaje.json; aquí solo está CÓMO se pinta:
// cámara con encuadre base/cerrado sobre la cara, las 5 composiciones, título gancho, subtítulos con palabra activa,
// tarjetas propias y golpes de atención.
import React from 'react'
import { AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Bloque, Montaje, MovimientoCamara, PiezaCamara, Plano, Tarjeta, Tramo } from './tipos'

const MONO = '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace'
const F = (t: number, fps: number) => Math.round(t * fps)
const familia = (m: Montaje) => (m.marca.fuente ? 'Marca, Inter, sans-serif' : 'Inter, sans-serif')

function evaluarMovimiento(movs: MovimientoCamara[], frameRel: number, caraFallback: { x: number; y: number }) {
  if (!movs.length) return { escala: 1, x: caraFallback.x, y: caraFallback.y }
  let activo = movs[movs.length - 1]
  for (const mv of movs) {
    if (frameRel >= mv.f0 && frameRel < mv.f1) {
      activo = mv
      break
    }
  }
  const span = Math.max(1, activo.f1 - activo.f0)
  const local = Math.max(0, Math.min(span, frameRel - activo.f0))
  let p = local / span
  if (activo.easing === 'step') p = 0
  else if (activo.easing === 'easeOut') p = Easing.out(Easing.cubic)(p)
  else if (activo.easing === 'easeInOut') p = Easing.inOut(Easing.cubic)(p)
  const x0 = activo.x0 ?? caraFallback.x
  const y0 = activo.y0 ?? caraFallback.y
  const x1 = activo.x1 ?? caraFallback.x
  const y1 = activo.y1 ?? caraFallback.y
  return {
    escala: activo.escala0 + (activo.escala1 - activo.escala0) * p,
    x: x0 + (x1 - x0) * p,
    y: y0 + (y1 - y0) * p
  }
}

function PiezaVideo({ m, pz }: { m: Montaje; pz: PiezaCamara }) {
  const f = useCurrentFrame()
  const { escala, x, y } = evaluarMovimiento(pz.movimientos, f, m.cara)
  return (
    <div style={{ position: 'absolute', inset: 0, transform: `scale(${escala})`, transformOrigin: `${x * 100}% ${y * 100}%` }}>
      <OffthreadVideo
        src={staticFile(m.camara)}
        trimBefore={Math.max(0, pz.desdeFrame)}
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${m.cara.x * 100}% ${m.cara.y * 100}%` }}
      />
    </div>
  )
}

// ───────────── Cámara ─────────────

function Camara({ m, tramoIndice, planos, trF0, t0, w, h }: { m: Montaje; tramoIndice: number; planos: Plano[]; trF0?: number; t0: number; w: number; h: number }) {
  const { fps } = useVideoConfig()
  const baseF0 = trF0 ?? F(t0, fps)
  const piezas = (m.camaraPiezas || []).filter((pz) => pz.tramo === tramoIndice)
  if (piezas.length) {
    return (
      <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'hidden', background: '#000' }}>
        {piezas.map((pz) => (
          <Sequence key={pz.pieza} from={pz.f0 - baseF0} durationInFrames={Math.max(1, pz.f1 - pz.f0)} layout="none">
            <PiezaVideo m={m} pz={pz} />
          </Sequence>
        ))}
      </div>
    )
  }
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'hidden', background: '#000' }}>
      {planos.map((pl, i) => {
        const desde = F(pl.t0, fps) - baseF0
        const dura = Math.max(1, F(pl.t1, fps) - F(pl.t0, fps))
        const escala = pl.encuadre === 'cerrado' ? m.escalaCerrado : 1
        return (
          <Sequence key={i} from={desde} durationInFrames={dura} layout="none">
            <div style={{ position: 'absolute', inset: 0, transform: `scale(${escala})`, transformOrigin: `${m.cara.x * 100}% ${m.cara.y * 100}%` }}>
              <OffthreadVideo
                src={staticFile(m.camara)}
                trimBefore={Math.max(0, F(pl.desde, fps))}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${m.cara.x * 100}% ${m.cara.y * 100}%` }}
              />
            </div>
          </Sequence>
        )
      })}
    </div>
  )
}

// ───────────── Recursos ─────────────

function Recurso({ r, ajuste = 'cover', kenBurns = false, dura }: { r: NonNullable<Tramo['recurso']>; ajuste?: 'cover' | 'contain'; kenBurns?: boolean; dura: number }) {
  const f = useCurrentFrame()
  const s = kenBurns ? interpolate(f, [0, dura], [1, 1.08], { extrapolateRight: 'clamp' }) : 1
  const estilo: React.CSSProperties = { width: '100%', height: '100%', objectFit: ajuste, transform: `scale(${s})` }
  return r.video ? <OffthreadVideo src={staticFile(r.src)} muted style={estilo} /> : <Img src={staticFile(r.src)} style={estilo} />
}

function Pantalla({ tr, m, dura, planos }: { tr: Tramo; m: Montaje; dura: number; planos: Plano[] }) {
  const f = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const esCorte = tr.transicion === 'corte'
  const z = tr.zoom
  const p = interpolate(f, [4, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.33, 0, 0.15, 1) })
  const escala = z ? 1 + ((z.escala ?? 1.45) - 1) * p : 1

  const inRaw = esCorte ? 1 : interpolate(f, [0, 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  const outRaw = esCorte || dura < 16 ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
  const vis = Math.min(inRaw, outRaw)
  const ty = esCorte ? 0 : (f < dura / 2 ? (1 - inRaw) * 84 : (1 - outRaw) * 52)
  const scVentana = esCorte ? 1 : 0.92 + 0.08 * vis

  return (
    <AbsoluteFill style={{ background: '#08090c', alignItems: 'center', justifyContent: 'center' }}>
      {/* Cámara real a tamaño constante detrás para transición suave sin redimensionar video ni cuadro negro */}
      {!esCorte && vis < 0.99 && <Camara m={m} tramoIndice={tr.indice} planos={planos} trF0={tr.f0} t0={tr.t0} w={W} h={H} />}
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 30%, #1b1d26, #08090c 72%)`, opacity: vis }} />
      <div
        style={{
          position: 'relative',
          width: '92%',
          height: '78%',
          borderRadius: 24,
          overflow: 'hidden',
          border: `3px solid ${m.marca.acento}66`,
          boxShadow: '0 32px 90px #000c',
          opacity: vis,
          transform: `translateY(${ty}px) scale(${scVentana})`
        }}
      >
        <div style={{ width: '100%', height: '100%', transform: `scale(${escala})`, transformOrigin: z ? `${z.x * 100}% ${z.y * 100}%` : 'center' }}>
          <Recurso r={tr.recurso!} ajuste="contain" dura={dura} />
        </div>
      </div>
    </AbsoluteFill>
  )
}

function geometriaSticker(tr: Tramo, m: Montaje, width: number, height: number) {
  const lado = Math.round(Math.min(width, height) * 0.28)
  const pos = tr.posicion || 'arriba-der'
  const left = pos === 'arriba-izq' ? width * 0.08 : pos === 'arriba' ? (width - lado) / 2 : width * 0.92 - lado
  // Evitar solape con TituloGancho si coincide en los primeros segundos
  const chocaGancho = Boolean(m.gancho && tr.t0 < m.gancho.hasta)
  const top = height * (chocaGancho ? (m.formato === 'vertical' ? 0.30 : 0.26) : (m.formato === 'vertical' ? 0.1 : 0.08))
  return { lado, left, top }
}

function Sticker({ tr, m, dura }: { tr: Tramo; m: Montaje; dura: number }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const esCorte = tr.transicion === 'corte'
  const inRaw = esCorte ? 1 : spring({ frame: f, fps, config: { damping: 13, stiffness: 210 } })
  const outRaw = esCorte || dura < 14 ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
  const vis = Math.min(inRaw, outRaw)
  const s = esCorte ? 1 : 0.72 + 0.28 * vis
  const ty = esCorte ? 0 : (f < dura / 2 ? (1 - inRaw) * 26 : (1 - outRaw) * -16)
  const rot = esCorte ? 0 : (1 - inRaw) * -10 + (1 - outRaw) * 8
  const blurMov = esCorte ? 0 : (1 - vis) * 5
  const { lado, left, top } = geometriaSticker(tr, m, width, height)
  const flota = Math.sin(f / 14) * 5
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top: top + flota + ty,
        width: lado,
        height: lado,
        opacity: vis,
        transform: `scale(${s}) rotate(${rot}deg)`,
        filter: `drop-shadow(0 14px 26px #000a)${blurMov > 0.25 ? ` blur(${blurMov.toFixed(1)}px)` : ''}`
      }}
    >
      <Img src={staticFile(tr.recurso!.src)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
  )
}

// ───────────── Tarjetas propias ─────────────

function Rotulo({ texto, acento, f = 99 }: { texto: string; acento: string; f?: number }) {
  const op = interpolate(f, [0, 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const tx = interpolate(f, [0, 7], [-14, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  const linea = interpolate(f, [2, 11], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  return (
    <div style={{ opacity: op, transform: `translateX(${tx}px)`, marginBottom: 24 }}>
      <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 4, color: acento, fontWeight: 700, textTransform: 'uppercase' }}>
        ● {texto}
      </div>
      <div style={{ height: 3, width: `${linea}%`, maxWidth: 160, marginTop: 10, borderRadius: 2, background: `linear-gradient(90deg, ${acento}, transparent)` }} />
    </div>
  )
}

function TarjetaPropia({ t, m, w, dura, animarSalida = true }: { t: Tarjeta; m: Montaje; w: number; dura: number; animarSalida?: boolean }) {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const a = m.marca.acento
  const duraSegura = Math.max(1, dura)
  const corto = duraSegura < 12
  const inRaw = corto ? 1 : spring({ frame: f, fps, config: { damping: 16, stiffness: 220 } })
  const outRaw = (!animarSalida || corto || duraSegura < 16) ? 1 : interpolate(f, [duraSegura - 6, duraSegura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
  const vis = Math.min(inRaw, outRaw)
  const blurMov = corto ? 0 : (1 - vis) * 6
  const ty = corto ? 0 : (f < duraSegura / 2 ? (1 - inRaw) * 36 : (1 - outRaw) * -22)
  const base: React.CSSProperties = {
    opacity: vis,
    transform: `translateY(${ty}px) scale(${0.96 + 0.04 * vis})`,
    filter: blurMov > 0.25 ? `blur(${blurMov.toFixed(1)}px)` : undefined,
    width: w * 0.86,
    fontFamily: familia(m),
    color: '#fff'
  }
  // Entrada ágil (<= 40–48% del tramo) para que el contenido completo quede legible la mayor parte del tiempo
  const finLista = Math.max(6, Math.min(30, Math.floor(duraSegura * 0.44)))
  const finCodigo = Math.max(5, Math.min(32, Math.floor(duraSegura * 0.48)))
  const finNumero = Math.max(4, Math.min(20, Math.floor(duraSegura * 0.36)))
  if (t.tipo === 'lista') {
    const items = t.items || []
    const pasoCheck = items.length ? Math.max(3, Math.floor(Math.max(4, finLista - 6) / items.length)) : 4
    return (
      <div style={base}>
        {t.etiqueta && <Rotulo texto={t.etiqueta} acento={a} f={corto ? 99 : f} />}
        {items.map((it, i) => {
          // Estilo @midudev: filas entran rápido en cascada y los checks se encienden uno a uno con pop
          const fFila = corto ? 99 : f - 2 - i * 2
          const o = corto ? 1 : interpolate(fFila, [0, 5], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          const fCheck = corto ? 99 : f - 7 - i * pasoCheck
          const ok = corto ? 1 : spring({ frame: Math.max(0, fCheck), fps, config: { damping: 12, stiffness: 260 } })
          const marcado = fCheck >= 0 && ok > 0.2
          return (
            <div key={i} style={{ opacity: o, transform: `translateX(${(1 - o) * -28}px)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: marcado ? `${a}16` : '#ffffff0e', border: `1px solid ${marcado ? `${a}66` : '#ffffff22'}`, borderRadius: 18, padding: '22px 28px', marginBottom: 16, fontSize: 42, fontWeight: 700, boxShadow: marcado ? `0 8px 28px ${a}18` : 'none' }}>
              <span>{it}</span>
              <span style={{ width: 52, height: 52, borderRadius: 26, border: `3px solid ${marcado ? a : '#ffffff44'}`, background: marcado ? a : 'transparent', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 900, transform: `scale(${marcado ? 0.65 + 0.35 * ok : 1})` }}>{marcado ? '✓' : ''}</span>
            </div>
          )
        })}
      </div>
    )
  }
  if (t.tipo === 'codigo') {
    const texto = (t.lineas || []).join('\n')
    const n = corto ? texto.length : Math.floor(interpolate(f, [2, finCodigo], [0, texto.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }))
    return (
      <div style={base}>
        {t.etiqueta && <Rotulo texto={t.etiqueta} acento={a} f={corto ? 99 : f} />}
        <div style={{ background: '#0d0f14', border: `1px solid ${a}33`, borderRadius: 18, overflow: 'hidden', boxShadow: '0 30px 70px #000b' }}>
          <div style={{ display: 'flex', gap: 10, padding: '16px 20px', borderBottom: '1px solid #ffffff14', alignItems: 'center' }}>
            {['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} style={{ width: 16, height: 16, borderRadius: 8, background: c }} />)}
            <span style={{ fontFamily: MONO, fontSize: 22, color: '#ffffff77', marginLeft: 12 }}>{t.titulo || 'terminal'}</span>
          </div>
          <pre style={{ margin: 0, padding: '24px 28px', fontFamily: MONO, fontSize: 34, lineHeight: 1.45, color: '#e6e6e6', whiteSpace: 'pre-wrap' }}>
            {texto.slice(0, n)}<span style={{ background: a, color: a, opacity: Math.floor(f / 8) % 2 ? 1 : 0 }}>▍</span>
          </pre>
        </div>
      </div>
    )
  }
  if (t.tipo === 'numero') {
    const p = corto ? 1 : interpolate(f, [2, finNumero], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
    const dec = t.decimales ?? (Number.isInteger(t.valor) ? 0 : 2)
    const v = ((t.valor || 0) * p).toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })
    const subOp = corto ? 1 : interpolate(f, [6, 13], [0, 0.85], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    return (
      <div style={{ ...base, textAlign: 'center', position: 'relative' }}>
        <div style={{ position: 'absolute', left: '50%', top: '50%', width: 420, height: 220, transform: `translate(-50%, -50%) scale(${0.7 + 0.35 * p})`, background: `radial-gradient(circle, ${a}38, transparent 70%)`, pointerEvents: 'none' }} />
        {t.etiqueta && <div style={{ display: 'flex', justifyContent: 'center' }}><Rotulo texto={t.etiqueta} acento={a} f={corto ? 99 : f} /></div>}
        <div style={{ position: 'relative', fontFamily: MONO, fontWeight: 800, fontSize: 156, color: a, textShadow: `0 0 46px ${a}77` }}>{t.prefijo || ''}{v}{t.sufijo || ''}</div>
        {t.texto && <div style={{ position: 'relative', fontSize: 40, fontWeight: 600, opacity: subOp, marginTop: 10 }}>{t.texto}</div>}
      </div>
    )
  }
  if (t.tipo === 'sello') {
    const s = corto ? 1 : interpolate(f, [0, 6], [1.75, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6)) })
    const o = Math.min(corto ? 1 : interpolate(f, [0, 4], [0, 1], { extrapolateRight: 'clamp' }), outRaw)
    return (
      <div style={{ width: w * 0.86, display: 'flex', justifyContent: 'center', opacity: o }}>
        <div style={{ transform: `rotate(-7deg) scale(${s})`, border: `8px double ${a}`, color: a, borderRadius: 14, padding: '18px 40px', fontFamily: MONO, fontWeight: 800, fontSize: 92, letterSpacing: 6, textTransform: 'uppercase', boxShadow: `0 0 40px ${a}33` }}>{t.texto}</div>
      </div>
    )
  }
  // etiqueta: rótulo de sección grande con subrayado animado
  const barraW = corto ? 100 : interpolate(f, [4, 13], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
  return (
    <div style={{ ...base, textAlign: 'center' }}>
      <div style={{ display: 'flex', justifyContent: 'center' }}><Rotulo texto={t.etiqueta || 'SECCIÓN'} acento={a} f={corto ? 99 : f} /></div>
      {t.texto && <div style={{ fontSize: 94, fontWeight: 900, lineHeight: 1.04, textTransform: 'uppercase' }}>{t.texto}</div>}
      <div style={{ height: 8, width: `${barraW}%`, maxWidth: 360, margin: '22px auto 0', borderRadius: 4, background: a, boxShadow: `0 0 24px ${a}88` }} />
    </div>
  )
}

// ───────────── Golpes ─────────────

function GolpePalabra({ texto, m, dura }: { texto: string; m: Montaje; dura: number }) {
  const f = useCurrentFrame()
  const { fps, width } = useVideoConfig()
  const limite = Math.min(dura, 26)
  if (f >= limite) return null
  const s = spring({ frame: f, fps, config: { damping: 14, stiffness: 220 } })
  const op = f > limite - 5 ? interpolate(f, [limite - 5, limite], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1
  const blurIn = interpolate(f, [0, 4], [6, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill style={{ background: '#000', alignItems: 'center', justifyContent: 'center', opacity: op }}>
      <div style={{ fontFamily: familia(m), fontWeight: 900, color: '#fff', fontSize: Math.min(210, (width * 1.2) / Math.max(3, texto.length)), maxWidth: width * 0.9, textAlign: 'center', textTransform: 'uppercase', transform: `scale(${0.76 + 0.24 * s})`, filter: blurIn > 0.2 ? `blur(${blurIn.toFixed(1)}px)` : undefined, borderBottom: `14px solid ${m.marca.acento}` }}>{texto}</div>
    </AbsoluteFill>
  )
}

function Polaroid({ tr, dura }: { tr: Tramo; dura: number }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const s = spring({ frame: f, fps, config: { damping: 13, stiffness: 170 } })
  const outOp = dura < 14 ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const lado = Math.min(width, height) * 0.5
  return (
    <div style={{ position: 'absolute', left: (width - lado) / 2, top: height * 0.22, width: lado, background: '#f4f1ea', padding: '18px 18px 70px', boxShadow: '0 30px 70px #000c', transform: `rotate(${-6 + (1 - s) * -14}deg) scale(${0.6 + 0.4 * s})`, opacity: Math.min(s, outOp) }}>
      <Img src={staticFile(tr.recurso!.src)} style={{ width: '100%', height: lado - 36, objectFit: 'cover', filter: 'grayscale(0.4) contrast(1.1)' }} />
    </div>
  )
}

function Tachado({ tr, m, dura }: { tr: Tramo; m: Montaje; dura: number }) {
  const f = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const p1 = interpolate(f, [4, 10], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const p2 = interpolate(f, [9, 15], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const outOp = tr.transicion === 'corte' || dura < 14 ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  // Si el tramo es STICKER, tacha el sticker en su misma posición (nunca la cara del presentador)
  const geo = tr.composicion === 'STICKER'
    ? geometriaSticker(tr, m, width, height)
    : { lado: Math.min(width, height) * 0.36, left: (width - Math.min(width, height) * 0.36) / 2, top: height * 0.48 }
  return (
    <svg style={{ position: 'absolute', left: geo.left, top: geo.top, width: geo.lado, height: geo.lado, opacity: outOp, filter: 'drop-shadow(0 6px 14px #000a)' }} viewBox="0 0 100 100">
      <path d="M12 12 L88 88" stroke="#ff2d2d" strokeWidth="11" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p1} />
      <path d="M88 12 L12 88" stroke="#ff2d2d" strokeWidth="11" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p2} />
    </svg>
  )
}

// ───────────── Tramo ─────────────

function TramoVista({ tr, m, prevTramo, nextTramo }: { tr: Tramo; m: Montaje; prevTramo: Tramo | null; nextTramo: Tramo | null }) {
  const f = useCurrentFrame()
  const { fps, width: W, height: H } = useVideoConfig()
  const dura = Math.max(1, (tr.f1 ?? F(tr.t1, fps)) - (tr.f0 ?? F(tr.t0, fps)))
  const planos = m.planos.filter((p) => p.tramo === tr.indice)
  const vertical = m.formato === 'vertical'
  const esCorte = tr.transicion === 'corte'
  // El filtro B/N dura todo el tramo con entrada suave (nunca un parpadeo de medio segundo que se quita de golpe)
  const bnP = tr.golpe === 'bn' ? interpolate(f, [0, 5], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0
  const filtro = bnP > 0 ? `grayscale(${bnP.toFixed(2)}) contrast(${(1 + 0.22 * bnP).toFixed(2)}) brightness(${(1 + 0.03 * bnP).toFixed(2)})` : 'none'
  const sac = tr.golpe === 'sacudida' && f < 9 ? Math.sin(f * 2.6) * (9 - f) * 3 : 0
  let contenido: React.ReactNode
  if (tr.composicion === 'CAM' || tr.composicion === 'STICKER') {
    contenido = (
      <>
        <Camara m={m} tramoIndice={tr.indice} planos={planos} trF0={tr.f0} t0={tr.t0} w={W} h={H} />
        {tr.composicion === 'STICKER' && <Sticker tr={tr} m={m} dura={dura} />}
      </>
    )
  } else if (tr.composicion === 'CAM+TARJETA') {
    // Proporción estilo @midudev: cámara estable arriba (44% en vertical) sin redimensionar OffthreadVideo (evita artefactos ANGLE),
    // mientras el panel amplio abajo (56%) entra/sale deslizándose suavemente por encima.
    const cw = vertical ? W : Math.round(W * 0.4)
    const ch = vertical ? Math.round(H * 0.44) : H
    const panelH = vertical ? H - ch : H
    const panelW = vertical ? W : W - cw
    const encadenaAntes = prevTramo?.composicion === 'CAM+TARJETA'
    const encadenaDespues = nextTramo?.composicion === 'CAM+TARJETA'
    const pIn = (esCorte || encadenaAntes) ? 1 : interpolate(f, [0, 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
    const pOut = (esCorte || encadenaDespues || dura < 16) ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
    const panelP = Math.min(pIn, pOut)
    const panelShiftY = vertical ? Math.round((1 - panelP) * panelH) : 0
    const panelShiftX = vertical ? 0 : Math.round((1 - panelP) * panelW)
    // Desplaza suavemente la cámara verticalmente solo si la cara quedaría debajo de la mitad visible (sin cortar la frente)
    const camShiftY = vertical ? -Math.round(Math.max(0, m.cara.y * H - ch * 0.48) * panelP) : 0
    contenido = (
      <>
        <div style={{ position: 'absolute', inset: 0, transform: camShiftY ? `translateY(${camShiftY}px)` : undefined }}>
          <Camara m={m} tramoIndice={tr.indice} planos={planos} trF0={tr.f0} t0={tr.t0} w={vertical ? W : cw} h={H} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: vertical ? 0 : cw,
            top: vertical ? ch : 0,
            width: panelW,
            height: panelH,
            transform: `translate(${panelShiftX}px, ${panelShiftY}px)`,
            backgroundColor: '#07080b',
            backgroundImage: `radial-gradient(circle at ${vertical ? '50% 45%' : '55% 50%'}, ${m.marca.acento}28, #07080b 68%)`,
            borderTop: vertical ? `3px solid ${m.marca.acento}99` : undefined,
            borderLeft: !vertical ? `3px solid ${m.marca.acento}99` : undefined,
            boxShadow: '0 -18px 50px #000c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: vertical ? '44px 0 210px' : 44,
            boxSizing: 'border-box',
            overflow: 'hidden'
          }}
        >
          {tr.tarjeta
            ? <TarjetaPropia t={tr.tarjeta} m={m} w={panelW} dura={dura} animarSalida={!esCorte} />
            : <div style={{ width: '88%', height: '88%', opacity: panelP, transform: `scale(${0.94 + 0.06 * panelP})` }}><Recurso r={tr.recurso!} ajuste="contain" dura={dura} /></div>}
        </div>
      </>
    )
  } else if (tr.composicion === 'BROLL') {
    const modo = tr.transicion && tr.transicion !== 'auto' ? tr.transicion : 'zoom'
    const inP = esCorte ? 1 : interpolate(f, [0, 7], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
    const outP = (esCorte || dura < 16) ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
    const vis = Math.min(inP, outP)
    const blurMov = esCorte || tr.recurso?.video ? 0 : (1 - vis) * 6
    const sc = modo === 'zoom' && !esCorte ? 1 + (1 - vis) * 0.12 : 1
    const ty = modo === 'deslizar' && !esCorte ? (f < dura / 2 ? (1 - inP) * 90 : (1 - outP) * -60) : 0
    contenido = (
      <AbsoluteFill style={{ background: '#000' }}>
        {!esCorte && vis < 0.99 && <Camara m={m} tramoIndice={tr.indice} planos={planos} trF0={tr.f0} t0={tr.t0} w={W} h={H} />}
        <AbsoluteFill style={{ opacity: vis, transform: `translateY(${ty}px) scale(${sc})`, filter: blurMov > 0.25 ? `blur(${blurMov.toFixed(1)}px)` : undefined }}>
          <Recurso r={tr.recurso!} kenBurns dura={dura} />
        </AbsoluteFill>
      </AbsoluteFill>
    )
  } else {
    contenido = <Pantalla tr={tr} m={m} dura={dura} planos={planos} />
  }
  return (
    <AbsoluteFill style={{ filter: filtro, transform: sac ? `translate(${sac}px, ${sac * 0.6}px) scale(1.05)` : undefined }}>
      {contenido}
      {tr.golpe === 'polaroid' && tr.composicion !== 'BROLL' && <Polaroid tr={tr} dura={dura} />}
      {tr.golpe === 'tachado' && <Tachado tr={tr} m={m} dura={dura} />}
      {tr.golpe === 'palabra' && tr.palabraGolpe && <GolpePalabra texto={tr.palabraGolpe} m={m} dura={dura} />}
    </AbsoluteFill>
  )
}

// ───────────── Gancho y subtítulos ─────────────

function TituloGancho({ m, dura }: { m: Montaje; dura: number }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const palabras = m.gancho!.titulo.trim().split(/\s+/)
  const vertical = m.formato === 'vertical'
  const tam = vertical ? (palabras.join(' ').length > 22 ? 112 : 132) : 110
  const outP = dura < 12 ? 1 : interpolate(f, [dura - 6, dura], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #000c 0%, #0006 45%, #0000 70%)', alignItems: 'center', paddingTop: vertical ? height * 0.12 : height * 0.08, opacity: outP }}>
      <div style={{ width: width * 0.86, textAlign: 'center', fontFamily: familia(m), fontWeight: 900, fontSize: tam, lineHeight: 1.0, textTransform: 'uppercase', color: '#fff', textShadow: '0 6px 30px #000c', transform: `translateY(${(1 - outP) * -18}px)` }}>
        {palabras.map((p, i) => {
          const s = spring({ frame: Math.max(0, f - i), fps, config: { damping: 14, stiffness: 220 } })
          const op = 0.92 + 0.08 * s
          const ty = (1 - s) * 14
          const sc = 0.92 + 0.08 * s
          return <span key={i} style={{ display: 'inline-block', margin: '0 0.12em', transform: `translateY(${ty}px) scale(${sc})`, opacity: op, color: i === palabras.length - 1 ? m.marca.acento : '#fff' }}>{p}</span>
        })}
      </div>
    </AbsoluteFill>
  )
}

function Subtitulos({ m }: { m: Montaje }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const t = f / fps
  if (m.gancho && t < m.gancho.hasta) return null
  const tr = m.tramos.find((x) => t >= x.t0 && t < x.t1)
  if (tr?.golpe === 'palabra' && t - tr.t0 < Math.min(tr.t1 - tr.t0, 26 / fps)) return null
  const b: Bloque | undefined = m.subtitulos.find((x) => t >= x.inicio && t < x.fin)
  if (!b) return null
  const vertical = m.formato === 'vertical'
  const centro = vertical ? (tr?.composicion === 'CAM+TARJETA' ? height * 0.44 - 44 : height * 0.65) : height * 0.81
  const entra = interpolate(t - b.inicio, [0, 0.12], [0.9, 1], { extrapolateRight: 'clamp' })
  let activa = 0
  b.palabras.forEach((w, i) => { if (t >= w.inicio) activa = i })
  return (
    <div style={{ position: 'absolute', left: width * 0.07, width: width * 0.86, top: centro, transform: `translateY(-50%) scale(${entra})`, textAlign: 'center', fontFamily: familia(m), fontWeight: 800, fontSize: vertical ? 72 : 60, lineHeight: 1.12, color: '#fff', WebkitTextStroke: '10px #000', paintOrder: 'stroke fill', textShadow: '0 4px 16px #0009' }}>
      {b.palabras.map((w, i) => (
        <span key={i} style={{ color: i === activa ? m.marca.acento : '#fff', margin: '0 0.14em', display: 'inline-block' }}>{w.texto}</span>
      ))}
    </div>
  )
}

export function VideoPropio({ montaje: m }: { montaje: Montaje }) {
  const { fps } = useVideoConfig()
  const ganchoFrames = m.gancho ? Math.max(1, F(m.gancho.hasta, fps)) : 0
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {m.tramos.map((tr, i) => {
        const from = tr.f0 ?? F(tr.t0, fps)
        const dura = Math.max(1, (tr.f1 ?? F(tr.t1, fps)) - from)
        return (
          <Sequence key={i} from={from} durationInFrames={dura}>
            <TramoVista tr={tr} m={m} prevTramo={i > 0 ? m.tramos[i - 1] : null} nextTramo={i < m.tramos.length - 1 ? m.tramos[i + 1] : null} />
          </Sequence>
        )
      })}
      {m.gancho && (
        <Sequence from={0} durationInFrames={ganchoFrames}>
          <TituloGancho m={m} dura={ganchoFrames} />
        </Sequence>
      )}
      <Subtitulos m={m} />
    </AbsoluteFill>
  )
}
