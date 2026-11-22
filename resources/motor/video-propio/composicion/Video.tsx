// Composición del estilo «Video Propio». Todo lo que se ve sale de montaje.json; aquí solo está CÓMO se pinta:
// cámara con encuadre base/cerrado sobre la cara, las 5 composiciones, título gancho, subtítulos con palabra activa,
// tarjetas propias y golpes de atención.
import React from 'react'
import { AbsoluteFill, Easing, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import type { Bloque, Montaje, Plano, Tarjeta, Tramo } from './tipos'

const MONO = '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace'
const F = (t: number, fps: number) => Math.round(t * fps)
const familia = (m: Montaje) => (m.marca.fuente ? 'Marca, Inter, sans-serif' : 'Inter, sans-serif')

// ───────────── Cámara ─────────────

function Camara({ m, planos, t0, w, h }: { m: Montaje; planos: Plano[]; t0: number; w: number; h: number }) {
  const { fps } = useVideoConfig()
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'hidden', background: '#000' }}>
      {planos.map((pl, i) => {
        const desde = F(pl.t0, fps) - F(t0, fps)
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

function Pantalla({ tr, m, dura }: { tr: Tramo; m: Montaje; dura: number }) {
  const f = useCurrentFrame()
  const z = tr.zoom
  const p = interpolate(f, [4, 22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.33, 0, 0.15, 1) })
  const escala = z ? 1 + ((z.escala ?? 1.7) - 1) * p : 1
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 30%, #1b1d26, #08090c 70%)', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: '92%', height: '80%', borderRadius: 22, overflow: 'hidden', border: `3px solid ${m.marca.acento}55`, boxShadow: '0 30px 80px #000a' }}>
        <div style={{ width: '100%', height: '100%', transform: `scale(${escala})`, transformOrigin: z ? `${z.x * 100}% ${z.y * 100}%` : 'center' }}>
          <Recurso r={tr.recurso!} ajuste="contain" dura={dura} />
        </div>
      </div>
    </AbsoluteFill>
  )
}

function Sticker({ tr, m }: { tr: Tramo; m: Montaje }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const s = spring({ frame: f, fps, config: { damping: 11, stiffness: 180 } })
  const lado = Math.round(Math.min(width, height) * 0.3)
  const pos = tr.posicion || 'arriba-der'
  const left = pos === 'arriba-izq' ? width * 0.08 : pos === 'arriba' ? (width - lado) / 2 : width * 0.92 - lado
  const top = height * (m.formato === 'vertical' ? 0.1 : 0.08)
  const flota = Math.sin(f / 12) * 6
  return (
    <div style={{ position: 'absolute', left, top: top + flota, width: lado, height: lado, transform: `scale(${s}) rotate(${(1 - s) * -12}deg)`, filter: 'drop-shadow(0 12px 24px #0009)' }}>
      <Img src={staticFile(tr.recurso!.src)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
    </div>
  )
}

// ───────────── Tarjetas propias ─────────────

function Rotulo({ texto, acento }: { texto: string; acento: string }) {
  return (
    <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 4, color: acento, fontWeight: 700, marginBottom: 26, textTransform: 'uppercase' }}>
      ● {texto}
    </div>
  )
}

function TarjetaPropia({ t, m, w }: { t: Tarjeta; m: Montaje; w: number }) {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const a = m.marca.acento
  const entra = spring({ frame: f, fps, config: { damping: 16, stiffness: 160 } })
  const base: React.CSSProperties = { opacity: entra, transform: `translateY(${(1 - entra) * 40}px)`, width: w * 0.86, fontFamily: familia(m), color: '#fff' }
  if (t.tipo === 'lista') {
    return (
      <div style={base}>
        {t.etiqueta && <Rotulo texto={t.etiqueta} acento={a} />}
        {(t.items || []).map((it, i) => {
          const fi = f - 6 - i * 7
          const o = interpolate(fi, [0, 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          const ok = interpolate(fi, [10, 14], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          return (
            <div key={i} style={{ opacity: o, transform: `translateX(${(1 - o) * -30}px)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff10', border: '1px solid #ffffff22', borderRadius: 18, padding: '22px 28px', marginBottom: 16, fontSize: 42, fontWeight: 700 }}>
              <span>{it}</span>
              <span style={{ width: 52, height: 52, borderRadius: 26, border: `3px solid ${ok > 0 ? a : '#ffffff44'}`, background: ok > 0 ? a : 'transparent', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, transform: `scale(${0.6 + 0.4 * ok})` }}>{ok > 0.5 ? '✓' : ''}</span>
            </div>
          )
        })}
      </div>
    )
  }
  if (t.tipo === 'codigo') {
    const texto = (t.lineas || []).join('\n')
    const n = Math.floor(Math.max(0, f - 4) * 3)
    return (
      <div style={base}>
        {t.etiqueta && <Rotulo texto={t.etiqueta} acento={a} />}
        <div style={{ background: '#0d0f14', border: '1px solid #ffffff22', borderRadius: 18, overflow: 'hidden', boxShadow: '0 30px 70px #000b' }}>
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
    const p = interpolate(f, [2, 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })
    const dec = t.decimales ?? (Number.isInteger(t.valor) ? 0 : 2)
    const v = ((t.valor || 0) * p).toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })
    return (
      <div style={{ ...base, textAlign: 'center' }}>
        {t.etiqueta && <Rotulo texto={t.etiqueta} acento={a} />}
        <div style={{ fontFamily: MONO, fontWeight: 800, fontSize: 150, color: a, textShadow: `0 0 40px ${a}66` }}>{t.prefijo || ''}{v}{t.sufijo || ''}</div>
        {t.texto && <div style={{ fontSize: 40, fontWeight: 600, opacity: 0.8, marginTop: 10 }}>{t.texto}</div>}
      </div>
    )
  }
  if (t.tipo === 'sello') {
    const s = interpolate(f, [0, 6], [1.8, 1], { extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) })
    const o = interpolate(f, [0, 4], [0, 1], { extrapolateRight: 'clamp' })
    return (
      <div style={{ width: w * 0.86, display: 'flex', justifyContent: 'center', opacity: o }}>
        <div style={{ transform: `rotate(-8deg) scale(${s})`, border: `8px double ${a}`, color: a, borderRadius: 14, padding: '18px 40px', fontFamily: MONO, fontWeight: 800, fontSize: 92, letterSpacing: 6, textTransform: 'uppercase' }}>{t.texto}</div>
      </div>
    )
  }
  // etiqueta: rótulo de sección grande
  return (
    <div style={{ ...base, textAlign: 'center' }}>
      <Rotulo texto={t.etiqueta || 'SECCIÓN'} acento={a} />
      {t.texto && <div style={{ fontSize: 96, fontWeight: 900, lineHeight: 1.02, textTransform: 'uppercase' }}>{t.texto}</div>}
    </div>
  )
}

// ───────────── Golpes ─────────────

function GolpePalabra({ texto, m }: { texto: string; m: Montaje }) {
  const f = useCurrentFrame()
  const { fps, width } = useVideoConfig()
  if (f >= 15) return null
  const s = spring({ frame: f, fps, config: { damping: 12, stiffness: 220 } })
  return (
    <AbsoluteFill style={{ background: '#000', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ fontFamily: familia(m), fontWeight: 900, color: '#fff', fontSize: Math.min(210, (width * 1.2) / Math.max(3, texto.length)), maxWidth: width * 0.9, textAlign: 'center', textTransform: 'uppercase', transform: `scale(${0.7 + 0.3 * s})`, borderBottom: `14px solid ${m.marca.acento}` }}>{texto}</div>
    </AbsoluteFill>
  )
}

function Polaroid({ tr }: { tr: Tramo }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const s = spring({ frame: f, fps, config: { damping: 13, stiffness: 170 } })
  const lado = Math.min(width, height) * 0.5
  return (
    <div style={{ position: 'absolute', left: (width - lado) / 2, top: height * 0.22, width: lado, background: '#f4f1ea', padding: '18px 18px 70px', boxShadow: '0 30px 70px #000c', transform: `rotate(${-6 + (1 - s) * -14}deg) scale(${0.6 + 0.4 * s})`, opacity: s }}>
      <Img src={staticFile(tr.recurso!.src)} style={{ width: '100%', height: lado - 36, objectFit: 'cover', filter: 'grayscale(0.4) contrast(1.1)' }} />
    </div>
  )
}

function Tachado() {
  const f = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const l = Math.min(width, height) * 0.42
  const p1 = interpolate(f, [3, 9], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const p2 = interpolate(f, [8, 14], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <svg style={{ position: 'absolute', left: (width - l) / 2, top: height * 0.25, width: l, height: l }} viewBox="0 0 100 100">
      <path d="M12 12 L88 88" stroke="#ff2d2d" strokeWidth="11" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p1} />
      <path d="M88 12 L12 88" stroke="#ff2d2d" strokeWidth="11" strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={p2} />
    </svg>
  )
}

// ───────────── Tramo ─────────────

function TramoVista({ tr, m }: { tr: Tramo; m: Montaje }) {
  const f = useCurrentFrame()
  const { fps, width: W, height: H } = useVideoConfig()
  const dura = F(tr.t1, fps) - F(tr.t0, fps)
  const planos = m.planos.filter((p) => p.tramo === tr.indice)
  const vertical = m.formato === 'vertical'
  const filtro = tr.golpe === 'bn' && f < 13 ? 'grayscale(1) contrast(1.35) brightness(1.05)' : 'none'
  const sac = tr.golpe === 'sacudida' && f < 9 ? Math.sin(f * 2.6) * (9 - f) * 3 : 0
  let contenido: React.ReactNode
  if (tr.composicion === 'CAM' || tr.composicion === 'STICKER') {
    contenido = (
      <>
        <Camara m={m} planos={planos} t0={tr.t0} w={W} h={H} />
        {tr.composicion === 'STICKER' && <Sticker tr={tr} m={m} />}
      </>
    )
  } else if (tr.composicion === 'CAM+TARJETA') {
    const cw = vertical ? W : Math.round(W * 0.4)
    const ch = vertical ? Math.round(H / 2) : H
    contenido = (
      <>
        <AbsoluteFill style={{ background: `radial-gradient(circle at ${vertical ? '50% 80%' : '75% 50%'}, ${m.marca.acento}22, #07080b 60%)` }} />
        <Camara m={m} planos={planos} t0={tr.t0} w={cw} h={ch} />
        <div style={{ position: 'absolute', left: vertical ? 0 : cw, top: vertical ? ch : 0, width: vertical ? W : W - cw, height: vertical ? H - ch : H, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: vertical ? '40px 0 380px' : 40, boxSizing: 'border-box' }}>
          {tr.tarjeta ? <TarjetaPropia t={tr.tarjeta} m={m} w={vertical ? W : W - cw} /> : <div style={{ width: '88%', height: '88%' }}><Recurso r={tr.recurso!} ajuste="contain" dura={dura} /></div>}
        </div>
      </>
    )
  } else if (tr.composicion === 'BROLL') {
    contenido = <AbsoluteFill style={{ background: '#000' }}><Recurso r={tr.recurso!} kenBurns dura={dura} /></AbsoluteFill>
  } else {
    contenido = <Pantalla tr={tr} m={m} dura={dura} />
  }
  return (
    <AbsoluteFill style={{ filter: filtro, transform: sac ? `translate(${sac}px, ${sac * 0.6}px) scale(1.05)` : undefined }}>
      {contenido}
      {tr.golpe === 'polaroid' && tr.composicion !== 'BROLL' && <Polaroid tr={tr} />}
      {tr.golpe === 'tachado' && <Tachado />}
      {tr.golpe === 'palabra' && tr.palabraGolpe && <GolpePalabra texto={tr.palabraGolpe} m={m} />}
    </AbsoluteFill>
  )
}

// ───────────── Gancho y subtítulos ─────────────

function TituloGancho({ m }: { m: Montaje }) {
  const f = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  const palabras = m.gancho!.titulo.trim().split(/\s+/)
  const vertical = m.formato === 'vertical'
  const tam = vertical ? (palabras.join(' ').length > 22 ? 112 : 132) : 110
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg, #000c 0%, #0006 45%, #0000 70%)', alignItems: 'center', paddingTop: vertical ? height * 0.14 : height * 0.1 }}>
      <div style={{ width: width * 0.86, textAlign: 'center', fontFamily: familia(m), fontWeight: 900, fontSize: tam, lineHeight: 1.0, textTransform: 'uppercase', color: '#fff', textShadow: '0 6px 30px #000c' }}>
        {palabras.map((p, i) => {
          const s = spring({ frame: f - i * 2, fps, config: { damping: 13, stiffness: 200 } })
          return <span key={i} style={{ display: 'inline-block', margin: '0 0.12em', transform: `translateY(${(1 - s) * 50}px) scale(${0.85 + 0.15 * s})`, opacity: s, color: i === palabras.length - 1 ? m.marca.acento : '#fff' }}>{p}</span>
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
  if (tr?.golpe === 'palabra' && t - tr.t0 < 0.5) return null
  const b: Bloque | undefined = m.subtitulos.find((x) => t >= x.inicio && t < x.fin)
  if (!b) return null
  const vertical = m.formato === 'vertical'
  const centro = vertical ? (tr?.composicion === 'CAM+TARJETA' ? height / 2 - 70 : height * 0.65) : height * 0.81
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
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {m.tramos.map((tr, i) => (
        <Sequence key={i} from={F(tr.t0, fps)} durationInFrames={Math.max(1, F(tr.t1, fps) - F(tr.t0, fps))}>
          <TramoVista tr={tr} m={m} />
        </Sequence>
      ))}
      {m.gancho && (
        <Sequence from={0} durationInFrames={Math.max(1, F(m.gancho.hasta, fps))}>
          <TituloGancho m={m} />
        </Sequence>
      )}
      <Subtitulos m={m} />
    </AbsoluteFill>
  )
}
