// Cada tipo de elemento de la partitura, ya colocado: el envoltorio pone posición, profundidad, desenfoque y máscara
// (lo que calcula animar.ts); cada pieza pinta lo suyo.
import React, { useEffect, useState } from 'react'
import { Freeze, Img, OffthreadVideo, cancelRender, continueRender, delayRender, staticFile, useVideoConfig } from 'remotion'
import { Lottie } from '@remotion/lottie'
import { evolvePath } from '@remotion/paths'
import type { Elemento, Identidad, Paleta } from '../tipos'
import { type Estado, estadoEn, ultima, valorContador } from './animar'
import * as mov from './movimiento'
import { Personaje } from './Personaje'
import { Texto } from './Texto'
import { ImagenTratada } from './Trato'
import propios from '../propios'

const { limitar, mezclar, salida, suave, tramo, campana, expo } = mov
export type { Estado }
const fuente = (src?: string) => (!src ? '' : /^(https?:|data:)/.test(src) ? src : staticFile(src))

export interface Lienzo { ancho: number; alto: number; paleta: Paleta; fuente: string; fuenteTitulos?: string; amplitud: number; identidad?: Identidad; anidado?: boolean }

/** Coloca la pieza: centro en (x, y) del lienzo, con su transformación 3D. */
export function Pieza({ el, t, lz, estado, oculto }: { el: Elemento; t: number; lz: Lienzo; estado?: Estado; oculto?: boolean }) {
  const est = estado ?? estadoEn(el, t, lz.ancho, lz.alto)
  if (!est.visible || est.opacidad <= 0.001 || oculto) return null
  const w = el.ancho !== undefined ? el.ancho * lz.ancho : undefined
  const h = el.alto !== undefined ? el.alto * lz.alto : undefined
  const recorte = est.recorte > 0 ? `inset(${(est.recorte * 100).toFixed(2)}% 0 0 0)` : undefined
  // La perspectiva solo cuando de verdad gira en 3D y nunca dentro de otra pieza: una capa 3D dentro de una tarjeta
  // con overflow:hidden hace que Chrome la deje sin pintar en algunos cuadros al renderizar con varios hilos (parpadeo).
  const en3d = !lz.anidado && (Math.abs(est.rotX) > 0.01 || Math.abs(est.rotY) > 0.01)
  const giro3d = en3d ? ` perspective(1400px) rotateX(${est.rotX}deg) rotateY(${est.rotY}deg)` : ''
  return (
    <div style={{
      position: 'absolute', left: est.x * lz.ancho, top: est.y * lz.alto, width: w ?? (el.tipo === 'texto' || el.tipo === 'contador' || el.tipo === 'chip' ? 'max-content' : undefined), maxWidth: lz.ancho * 0.94, height: h,
      transform: `translate(-50%, -50%) translate(${est.tx}px, ${est.ty}px)${giro3d} rotateZ(${est.rotZ}deg) scale(${est.escala})`,
      opacity: est.opacidad, filter: est.blur > 0.05 ? `blur(${est.blur.toFixed(2)}px)` : undefined, clipPath: recorte, zIndex: el.capa ?? 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      <Contenido el={el} est={est} t={t} lz={lz} />
    </div>
  )
}

/** La sombra según la identidad del video: suave (flotante), dura (desplazada, de cartel), brillo o ninguna. */
function sombra(el: Elemento, lz: Lienzo) {
  const s: string[] = []
  const tipo = lz.identidad?.sombra ?? 'suave'
  const u = Math.min(lz.ancho, lz.alto) / 1080
  if (el.sombra !== false) {
    if (tipo === 'suave') s.push('0 30px 80px rgba(0,0,0,0.35)', '0 8px 22px rgba(0,0,0,0.22)')
    else if (tipo === 'dura') s.push(`${Math.round(14 * u)}px ${Math.round(14 * u)}px 0 ${lz.paleta.texto}`)
    else if (tipo === 'brillo') s.push(`0 0 ${Math.round(70 * u)}px ${lz.paleta.acento}77`)
  }
  if (el.brillo) s.push(`0 0 60px ${lz.paleta.acento}66`)
  return s.join(', ') || undefined
}

/** El borde de tinta de la identidad (0 = sin borde). */
function bordeTinta(lz: Lienzo) {
  const b = lz.identidad?.borde ?? 0
  return b > 0 ? `${b}px solid ${lz.paleta.texto}` : undefined
}

function Contenido({ el, est, t, lz }: { el: Elemento; est: Estado; t: number; lz: Lienzo }) {
  const { paleta } = lz
  const w = (el.ancho ?? 0.4) * lz.ancho
  const h = el.alto !== undefined ? el.alto * lz.alto : undefined
  const r = el.redondeo ?? lz.identidad?.esquinas ?? 28
  const resalteBorde = est.resalte > 0 ? `0 0 0 ${3 * est.resalte}px ${paleta.acento}, 0 0 ${50 * est.resalte}px ${paleta.acento}88` : ''
  switch (el.tipo) {
    case 'texto':
      return <Texto el={el} est={est} paleta={paleta} fuente={lz.fuente} fuenteTitulos={lz.fuenteTitulos} identidad={lz.identidad} t={t} />

    case 'imagen': {
      // Una foto con su tratamiento (duotono, byn, tinte…). Un recorte (PNG con transparencia) va sin caja: con
      // `contorno`, el borde blanco de tijera de los collages, y su sombra sigue la silueta.
      const recorte = Boolean(el.contorno) || /recortes\//.test(el.src ?? '')
      const g = Math.max(3, w * 0.008)
      const silueta = [
        el.contorno ? `drop-shadow(${g}px 0 0 #fff) drop-shadow(-${g}px 0 0 #fff) drop-shadow(0 ${g}px 0 #fff) drop-shadow(0 -${g}px 0 #fff)` : '',
        el.sombra !== false ? `drop-shadow(0 ${w * 0.03}px ${w * 0.05}px rgba(0,0,0,0.4))` : ''
      ].filter(Boolean).join(' ')
      return (
        <div style={{ filter: recorte ? silueta || undefined : undefined, boxShadow: recorte ? resalteBorde || undefined : [sombra(el, lz), resalteBorde].filter(Boolean).join(', '), borderRadius: recorte ? 0 : r, border: recorte ? undefined : bordeTinta(lz), overflow: 'hidden' }}>
          <ImagenTratada id={el.id} src={el.src} trato={el.trato as never} tonos={el.tonos} paleta={paleta} ajuste={recorte ? 'contiene' : el.ajuste}
            estilo={{ width: w, height: h, borderRadius: recorte ? 0 : r }} imagenEstilo={!h ? { height: 'auto' } : undefined} />
        </div>
      )
    }
    case 'logo':
      return (
        <Img src={fuente(el.src)} style={{
          width: w, height: h, objectFit: 'contain', borderRadius: 0,
          boxShadow: el.tipo === 'logo' ? undefined : [sombra(el, lz), resalteBorde].filter(Boolean).join(', '),
          filter: el.tipo === 'logo' && el.brillo ? `drop-shadow(0 0 ${w * 0.08}px ${paleta.acento})` : undefined
        }} />
      )

    case 'icono': {
      // Un SVG de una sola tinta (Iconify, Simple Icons): se tiñe con máscara para que siga la paleta.
      const c = est.color && est.mezclaColor > 0 ? est.color : el.color ?? paleta.texto
      const lado = w
      return (
        <div style={{
          width: lado, height: h ?? lado, backgroundColor: c, WebkitMaskImage: `url(${fuente(el.src)})`, maskImage: `url(${fuente(el.src)})`,
          WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center',
          filter: el.brillo || est.resalte > 0 ? `drop-shadow(0 0 ${lado * 0.12 * Math.max(est.resalte, el.brillo ? 1 : 0)}px ${paleta.acento})` : undefined
        }} />
      )
    }

    case 'tarjeta':
    case 'ui': {
      const telefono = el.marco === 'telefono'
      const ventana = el.marco === 'ventana'
      const alto = h ?? (telefono ? w * 2.05 : w * 0.62)
      const sup = lz.identidad?.superficie
      const vidrio = el.vidrio ?? sup === 'vidrio'
      const fondoTarjeta = el.relleno ?? (vidrio ? 'rgba(255,255,255,0.08)' : sup === 'tinta' ? paleta.acento : sup === 'oscura' ? '#14151a' : paleta.suave ?? '#ffffff')
      const oscura = /^#(0|1|2)/i.test(fondoTarjeta) || fondoTarjeta.startsWith('rgba')
      const colorTexto = el.color ?? (oscura ? '#f4f4f6' : '#111216')
      return (
        <div style={{
          width: w, height: alto, borderRadius: telefono ? w * 0.14 : r, background: fondoTarjeta, overflow: 'hidden', position: 'relative',
          boxShadow: [sombra(el, lz), resalteBorde].filter(Boolean).join(', '), backdropFilter: vidrio ? 'blur(24px)' : undefined,
          border: telefono ? `${w * 0.035}px solid #111` : bordeTinta(lz) ?? (vidrio ? '1px solid rgba(255,255,255,0.18)' : undefined), fontFamily: lz.fuente, color: colorTexto
        }}>
          {telefono ? <div style={{ position: 'absolute', top: w * 0.03, left: '50%', width: w * 0.3, height: w * 0.075, borderRadius: 99, background: '#111', transform: 'translateX(-50%)', zIndex: 5 }} /> : null}
          {ventana ? (
            <div style={{ height: 44, display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px', background: oscura ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }}>
              {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 13, height: 13, borderRadius: 99, background: c }} />)}
            </div>
          ) : null}
          {el.src ? <Img src={fuente(el.src)} style={{ position: 'absolute', inset: ventana ? '44px 0 0 0' : 0, width: '100%', height: ventana ? 'calc(100% - 44px)' : '100%', objectFit: 'cover', objectPosition: 'top' }} /> : null}
          {el.titulo || el.subtitulo || el.texto ? (
            <div style={{ position: 'absolute', left: w * 0.08, right: w * 0.08, top: (ventana ? 44 : 0) + w * 0.08 }}>
              {el.titulo ? <div style={{ fontSize: el.tam ?? 44, fontWeight: 700, letterSpacing: '-0.02em', fontFamily: lz.fuenteTitulos ?? lz.fuente, textTransform: lz.identidad?.mayusculas ? 'uppercase' : undefined }}>{el.titulo}</div> : null}
              {el.subtitulo ? <div style={{ fontSize: (el.tam ?? 44) * 0.55, opacity: 0.6, marginTop: 8 }}>{el.subtitulo}</div> : null}
              {el.texto ? <div style={{ fontSize: (el.tam ?? 44) * 0.62, opacity: 0.85, marginTop: 18, lineHeight: 1.3 }}>{el.texto}</div> : null}
            </div>
          ) : null}
          {el.hijos?.length ? (
            <div style={{ position: 'absolute', inset: 0 }}>
              {el.hijos.map((hijo) => <Pieza key={hijo.id} el={hijo} t={t} lz={{ ...lz, ancho: w, alto, anidado: true }} />)}
            </div>
          ) : null}
        </div>
      )
    }

    case 'contador': {
      const v = valorContador(el, t)
      const dec = el.decimales ?? 0
      const texto = `${el.prefijo ?? ''}${v.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: true })}${el.sufijo ?? ''}`
      // Mientras rueda rápido, un poco de desenfoque vertical (los dígitos «corren»).
      const v2 = valorContador(el, t + 1 / 30)
      const rapidez = limitar(Math.abs(v2 - v) / Math.max(1, Math.abs(el.hasta ?? 1)) * 40)
      return (
        <div style={{ fontFamily: lz.fuente, fontSize: el.tam ?? 160, fontWeight: el.peso ?? 750, color: el.color ?? paleta.texto, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', filter: rapidez > 0.05 ? `blur(${rapidez * 2.5}px)` : undefined, textShadow: el.brillo ? `0 0 40px ${paleta.acento}` : undefined, whiteSpace: 'nowrap' }}>
          {texto}
        </div>
      )
    }

    case 'lista': {
      const filas = el.filas ?? []
      const altoFila = (el.tam ?? 46) * 2.1
      const reordena = ultima(el, 'reordena', t)
      const orden = reordena?.orden ?? filas.map((_, i) => i)
      const p = reordena ? suave(tramo(t, reordena.t, reordena.dura ?? 0.8)) : 1
      return (
        <div style={{ width: w, height: filas.length * altoFila, position: 'relative', fontFamily: lz.fuente }}>
          {filas.map((f, i) => {
            const nueva = orden.indexOf(i)
            const y = mezclar(i, nueva < 0 ? i : nueva, reordena ? p : 0) * altoFila
            // Entran escalonadas, una cada 70 ms.
            const q = salida(tramo(t, el.entra.t + i * 0.07, 0.45))
            const subiendo = reordena && f.yo ? campana(p) : 0
            return (
              <div key={i} style={{
                position: 'absolute', left: 0, right: 0, top: y, height: altoFila * 0.86, display: 'flex', alignItems: 'center', gap: 18, padding: '0 22px', borderRadius: 18,
                background: f.yo ? `${paleta.acento}22` : 'rgba(255,255,255,0.06)', border: f.yo ? `2px solid ${paleta.acento}` : '1px solid rgba(255,255,255,0.08)',
                boxShadow: f.yo ? `0 0 ${30 + 40 * subiendo}px ${paleta.acento}66` : undefined, opacity: q, transform: `translateX(${(1 - q) * 40}px) scale(${1 + subiendo * 0.04})`, zIndex: f.yo ? 2 : 1,
                color: el.color ?? paleta.texto, fontSize: el.tam ?? 40
              }}>
                <div style={{ width: (el.tam ?? 40) * 0.9, opacity: 0.55, fontWeight: 600 }}>{(nueva < 0 ? i : reordena && p > 0.5 ? nueva : i) + 1}</div>
                {f.icono ? <Img src={fuente(f.icono)} style={{ width: (el.tam ?? 40) * 1.2, height: (el.tam ?? 40) * 1.2, borderRadius: 99, objectFit: 'cover' }} /> : <div style={{ width: (el.tam ?? 40) * 0.8, height: (el.tam ?? 40) * 0.8, borderRadius: 99, background: f.color ?? paleta.secundario ?? paleta.acento }} />}
                <div style={{ flex: 1, fontWeight: f.yo ? 700 : 550 }}>{f.texto}</div>
                {f.valor ? <div style={{ opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>{f.valor}</div> : null}
              </div>
            )
          })}
        </div>
      )
    }

    case 'chip': {
      const activo = est.resalte > 0.01 || el.brillo
      const k = activo ? Math.max(est.resalte, el.brillo ? 1 : 0) : 0
      return (
        <div style={{
          fontFamily: lz.fuente, fontSize: el.tam ?? 40, fontWeight: 600, padding: `${(el.tam ?? 40) * 0.38}px ${(el.tam ?? 40) * 0.8}px`, borderRadius: 999, whiteSpace: 'nowrap',
          background: k > 0 ? `color-mix(in srgb, ${paleta.acento} ${Math.round(k * 100)}%, rgba(255,255,255,0.1))` : el.relleno ?? 'rgba(255,255,255,0.1)',
          color: k > 0.5 ? '#0b0b0b' : el.color ?? paleta.texto, boxShadow: k > 0 ? `0 0 ${40 * k}px ${paleta.acento}88` : undefined, border: '1px solid rgba(255,255,255,0.14)'
        }}>{el.texto}</div>
      )
    }

    case 'buscador': {
      const escribe = ultima(el, 'escribe', t)
      const texto = escribe?.texto ?? el.texto ?? ''
      const p = escribe ? tramo(t, escribe.t, escribe.dura ?? Math.max(0.6, texto.length * 0.055)) : est.revelado
      const n = Math.round(texto.length * p)
      const tam = el.tam ?? 50
      return (
        <div style={{
          width: w, height: tam * 2.3, borderRadius: 999, background: el.relleno ?? '#ffffff', display: 'flex', alignItems: 'center', gap: tam * 0.5, padding: `0 ${tam * 0.8}px`,
          boxShadow: [`0 20px 60px rgba(0,0,0,0.18)`, `0 0 0 ${3 + 3 * est.resalte}px ${paleta.acento}${est.resalte > 0 ? 'ff' : '55'}`].join(', '), fontFamily: lz.fuente, fontSize: tam, color: el.color ?? '#202124'
        }}>
          <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={paleta.acento} strokeWidth={2.4} strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.6-3.6" /></svg>
          <div style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden' }}>
            {texto.slice(0, n)}
            <span style={{ opacity: p < 1 || Math.floor(t * 2.2) % 2 === 0 ? 1 : 0, color: paleta.acento }}>|</span>
          </div>
        </div>
      )
    }

    case 'forma': {
      const forma = el.forma ?? 'circulo'
      const lado = w
      const altoF = h ?? (forma === 'pildora' ? lado * 0.4 : lado)
      if (forma === 'anillo') {
        const rr = lado / 2 - 8
        const L = 2 * Math.PI * rr
        return (
          <svg width={lado} height={lado} style={{ overflow: 'visible' }}>
            <circle cx={lado / 2} cy={lado / 2} r={rr} fill="none" stroke={el.trazo ?? paleta.acento} strokeWidth={el.tam ?? 10} strokeLinecap="round"
              strokeDasharray={L} strokeDashoffset={L * (1 - est.revelado)} transform={`rotate(-90 ${lado / 2} ${lado / 2})`} style={{ filter: el.brillo ? `drop-shadow(0 0 14px ${paleta.acento})` : undefined }} />
          </svg>
        )
      }
      const relleno = est.color && est.mezclaColor > 0 ? est.color : el.relleno ?? paleta.acento
      return (
        <div style={{
          width: lado, height: altoF, background: relleno, border: el.trazo ? `${el.tam ?? 4}px solid ${el.trazo}` : undefined,
          borderRadius: forma === 'rect' ? r : forma === 'mancha' ? `${42 + mov.ruido(t, 1.1, 0.3) * 12}% ${58 + mov.ruido(t, 2.2, 0.3) * 12}% ${50 + mov.ruido(t, 3.3, 0.3) * 12}% ${46 + mov.ruido(t, 4.4, 0.3) * 12}%` : 999,
          boxShadow: el.brillo ? `0 0 ${lado * 0.25}px ${relleno}` : undefined, transform: `scale(${est.revelado})`
        }} />
      )
    }

    case 'linea': {
      const pts = el.puntos ?? []
      if (pts.length < 2) return null
      const d = caminoSuave(pts.map(([x, y]) => [x * lz.ancho, y * lz.alto]))
      const ev = evolvePath(est.revelado, d)
      const c = el.trazo ?? paleta.acento
      return (
        <svg width={lz.ancho} height={lz.alto} style={{ position: 'absolute', left: -est.x * lz.ancho, top: -est.y * lz.alto, overflow: 'visible' }}>
          <path d={d} fill="none" stroke={c} strokeWidth={el.tam ?? 8} strokeLinecap="round" strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset}
            style={{ filter: el.brillo !== false ? `drop-shadow(0 0 10px ${c}) drop-shadow(0 0 24px ${c}aa)` : undefined }} />
        </svg>
      )
    }

    case 'grafico': {
      const datos = el.datos ?? []
      const max = Math.max(1, ...datos)
      const altoG = h ?? w * 0.6
      const tipo = el.grafico ?? 'barras'
      if (tipo === 'linea') {
        const pts = datos.map((v, i) => [(i / Math.max(1, datos.length - 1)) * w, altoG - (v / max) * altoG * 0.9] as [number, number])
        const d = caminoSuave(pts)
        const ev = evolvePath(expo(est.revelado), d)
        return (
          <svg width={w} height={altoG} style={{ overflow: 'visible' }}>
            <path d={d} fill="none" stroke={paleta.acento} strokeWidth={el.tam ?? 8} strokeLinecap="round" strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} style={{ filter: `drop-shadow(0 0 12px ${paleta.acento})` }} />
          </svg>
        )
      }
      if (tipo === 'anillo') {
        const v = (datos[0] ?? 0) / (datos[1] ?? 100)
        const rr = w / 2 - 14
        const L = 2 * Math.PI * rr
        const p = expo(tramo(t, el.entra.t, 1.2))
        return (
          <svg width={w} height={w}>
            <circle cx={w / 2} cy={w / 2} r={rr} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={el.tam ?? 22} />
            <circle cx={w / 2} cy={w / 2} r={rr} fill="none" stroke={paleta.acento} strokeWidth={el.tam ?? 22} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - v * p)} transform={`rotate(-90 ${w / 2} ${w / 2})`} />
          </svg>
        )
      }
      const n = datos.length || 1
      const gap = w * 0.04
      const bw = (w - gap * (n - 1)) / n
      return (
        <div style={{ width: w, height: altoG, display: 'flex', alignItems: 'flex-end', gap, fontFamily: lz.fuente }}>
          {datos.map((v, i) => {
            const p = resorteSuave(tramo(t, el.entra.t + i * 0.08, 0.7))
            return (
              <div key={i} style={{ width: bw, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div style={{ width: '100%', height: (v / max) * altoG * 0.85 * p, borderRadius: 14, background: i === n - 1 ? paleta.acento : paleta.secundario ?? 'rgba(255,255,255,0.25)', boxShadow: i === n - 1 ? `0 0 30px ${paleta.acento}88` : undefined }} />
                {el.etiquetas?.[i] ? <div style={{ fontSize: Math.max(30, Math.min(48, bw * 0.2)) * mov.unidad(lz.ancho, lz.alto), fontWeight: 700, color: paleta.texto, opacity: 0.85, whiteSpace: 'nowrap' }}>{el.etiquetas[i]}</div> : null}
              </div>
            )
          })}
        </div>
      )
    }

    case 'video':
      return <OffthreadVideo src={fuente(el.src)} muted style={{ width: w, height: h, objectFit: 'cover', borderRadius: r, boxShadow: sombra(el, lz) }} />

    case 'lottie':
      return <PiezaLottie el={el} t={t} w={w ?? lz.ancho * 0.4} h={h} />

    case 'personaje':
      return <Personaje el={el} est={est} t={t} amplitud={lz.amplitud} ancho={lz.ancho} />

    case 'componente': {
      const C = (propios as Record<string, React.ComponentType<any>>)[el.nombre ?? '']
      if (!C) return <div style={{ color: 'red', fontSize: 40 }}>Falta el componente «{el.nombre}» en src/propios</div>
      return <C t={t} el={el} est={est} ancho={lz.ancho} alto={lz.alto} paleta={paleta} fuente={lz.fuente} amplitud={lz.amplitud} kit={mov} {...(el.props ?? {})} />
    }
  }
  return null
}

const resorteSuave = (p: number) => mov.resorte(p, 0.2)

// Animaciones Lottie (LottieFiles): el JSON se carga una vez y cada cuadro se fija con Freeze al segundo que lleva
// desde su entrada, así el render es determinista (igual en el ensayo y en el final) y arranca en la palabra.
const cacheLottie = new Map<string, unknown>()
function PiezaLottie({ el, t, w, h }: { el: Elemento; t: number; w: number; h?: number }) {
  const src = fuente(el.src)
  const { fps } = useVideoConfig()
  const [datos, setDatos] = useState<unknown>(() => cacheLottie.get(src) ?? null)
  const [espera] = useState(() => (cacheLottie.has(src) ? null : delayRender(`Lottie ${el.src}`)))
  useEffect(() => {
    if (datos) { if (espera !== null) continueRender(espera); return }
    fetch(src).then((r) => r.json()).then((j) => { cacheLottie.set(src, j); setDatos(j); if (espera !== null) continueRender(espera) }).catch((e) => cancelRender(e))
  }, [])
  if (!datos) return null
  const desde = (el.entra?.t ?? 0) + ((el as any).retraso ?? 0)
  const cuadro = Math.max(0, Math.round((t - desde) * fps))
  return (
    <div style={{ width: w, height: h ?? w, filter: (el as any).filtro }}>
      <Freeze frame={cuadro}>
        <Lottie animationData={datos as any} loop={(el as any).bucle !== false} playbackRate={(el as any).velocidad ?? 1} style={{ width: '100%', height: '100%' }} />
      </Freeze>
    </div>
  )
}

/** Camino suave (Catmull-Rom → Bézier) por los puntos dados, en px. */
export function caminoSuave(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d
}
