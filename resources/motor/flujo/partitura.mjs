// La partitura del estilo Flujo: qué hay en cada escena, cuándo entra cada cosa (en la palabra que la nombra), qué
// hace y cómo pasa a la siguiente escena. La escribe la IA en <investigación>/guiones/flujo.json; aquí se valida, se
// completa, se ancla a la voz (o a una voz estimada) y se audita: que nada se quede quieto, que las transiciones sean
// orgánicas, que el texto se lea y quede dentro de las zonas seguras.
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { alignScenes, matchTokens, normalizeWord, tokenize } from '../medicion.mjs'

export const FPS = 30
export const LIENZOS = { vertical: { ancho: 1080, alto: 1920 }, horizontal: { ancho: 1920, alto: 1080 } }

export const TIPOS_ELEMENTO = ['texto', 'imagen', 'logo', 'icono', 'tarjeta', 'contador', 'lista', 'forma', 'personaje', 'ui', 'grafico', 'linea', 'video', 'componente', 'chip', 'buscador', 'lottie']
export const ENTRADAS = ['desenfoque', 'sube', 'baja', 'escala', 'mascara', 'letra', 'palabra', 'dibuja', 'gira3d', 'rebote', 'punto', 'escribe', 'desliza', 'aparece']
export const ACCIONES = ['mueve', 'escala', 'gira', 'pulso', 'salta', 'sacude', 'resalta', 'subraya', 'colorea', 'aparta', 'vuelve', 'cuenta', 'reordena', 'enfoca', 'aleja', 'pose', 'habla', 'mira', 'escribe', 'mueve-parte']
/** Transiciones y su duración por defecto (s). Las orgánicas primero; `color` y `corte` necesitan un motivo. */
export const TRANSICIONES = { morph: 0.7, hilo: 0.8, zoom: 0.7, forma: 0.65, giro: 0.6, barrido: 0.45, paneo: 0.9, foco: 0.6, fundido: 0.6, color: 0.1, corte: 0.04 }
export const ORGANICAS = ['morph', 'hilo', 'zoom', 'forma', 'giro', 'barrido', 'paneo', 'foco']
export const FONDOS = ['vivo', 'plano', 'malla', 'imagen', 'video', 'rejilla', 'degradado', 'rayos', 'anillos', 'particulas', 'lineas', 'papel', 'blanco', 'negro', 'textura']
export const TRATOS = ['duotono', 'byn', 'tinte', 'contraste', 'desenfoque', 'claro', 'oscuro']

/** Tipografías que el render tiene seguro (Inter va con el motor; el resto son del sistema macOS donde se renderiza). */
export const TIPOGRAFIAS = ['Inter', 'Avenir Next', 'Avenir Next Condensed', 'Futura', 'Helvetica Neue', 'Gill Sans', 'Optima', 'Trebuchet MS', 'Verdana',
  'DIN Alternate', 'DIN Condensed', 'Impact', 'Rockwell', 'Didot', 'Bodoni 72', 'Baskerville', 'Georgia', 'Palatino', 'Charter', 'New York',
  'American Typewriter', 'Courier New', 'Menlo', 'Copperplate', 'Marker Felt', 'Chalkboard SE', 'Phosphate', 'Silom']
export const IDENTIDAD = {
  sombra: ['suave', 'dura', 'ninguna', 'brillo'],
  movimiento: ['elastico', 'seco', 'flotante', 'mecanico'],
  acabado: ['grano', 'escaneo', 'papel', 'vineta', 'ninguno'],
  superficie: ['blanca', 'vidrio', 'tinta', 'oscura'],
  alinear: ['izquierda', 'centro', 'derecha']
}
/** Cómo entra lo que no dice cómo entra, según el carácter del movimiento de la identidad (y cuánto tarda). */
const MOVIMIENTO = {
  elastico: { como: 'rebote', factor: 1 },
  seco: { como: 'mascara', factor: 0.7 },
  flotante: { como: 'desenfoque', factor: 1.35 },
  mecanico: { como: 'desliza', factor: 0.85 }
}

/** Cuánto dura lo que hace cada cosa (s): con esto se mide si hay movimiento en cada instante. */
// MEDIDAS.md: en las referencias un texto vive ~0,4 s y siempre hay algo llegando (algo se mueve rápido el 60 % del
// tiempo). La tipografía cinética dura según el texto: ~0,25 s por palabra, ~0,045 s por letra; no un tiempo fijo.
const duraCinetica = (el, como) => {
  const txt = String(el.texto ?? '').trim()
  if (!txt) return undefined
  if (como === 'palabra') return Math.max(0.5, Math.min(2.2, 0.25 * txt.split(/\s+/).length))
  if (como === 'letra') return Math.max(0.5, Math.min(1.6, 0.045 * txt.replace(/\s/g, '').length))
  return undefined
}
const DURA_ENTRADA = { desenfoque: 0.55, sube: 0.5, baja: 0.5, escala: 0.6, mascara: 0.55, letra: 0.7, palabra: 0.8, dibuja: 0.9, gira3d: 0.75, rebote: 0.8, punto: 0.5, escribe: 1.0, desliza: 0.55, aparece: 0.35 }
const DURA_ACCION = { mueve: 0.7, escala: 0.5, gira: 0.8, pulso: 0.35, salta: 0.45, sacude: 0.5, resalta: 0.4, subraya: 0.5, colorea: 0.35, aparta: 0.5, vuelve: 0.5, cuenta: 1.4, reordena: 0.8, enfoca: 0.8, aleja: 0.8, pose: 0.28, habla: 2, mira: 0.3, escribe: 1.0, 'mueve-parte': 0.6 }

/** Zonas seguras (px): en vertical lo que tapa la interfaz de TikTok/Reels/Shorts; en horizontal el 5 %. */
export const ZONAS = {
  vertical: { izquierda: 80, derecha: 160, arriba: 220, abajo: 480 },
  horizontal: { izquierda: 96, derecha: 96, arriba: 54, abajo: 54 }
}

const redondear = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d
const num = (v, def) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : def)
const esColor = (c) => typeof c === 'string' && /^(#[0-9a-f]{3,8}|rgba?\(.+\)|hsla?\(.+\))$/i.test(c.trim())

// ───────────────────────── 1. Normalizar ─────────────────────────

/**
 * Completa la partitura que escribió la IA con lo que falta (paleta, fondos, cámara, duraciones) y junta los errores
 * de forma. No resuelve tiempos: eso es `anclar`.
 */
export function normalizarPartitura(entrada, { formato = 'vertical' } = {}) {
  const errores = []
  const avisos = []
  const p = entrada && typeof entrada === 'object' ? entrada : {}
  const fmt = formato === 'horizontal' ? 'horizontal' : 'vertical'
  const paleta = {
    fondo: esColor(p.paleta?.fondo) ? p.paleta.fondo : '#0b0b10',
    texto: esColor(p.paleta?.texto) ? p.paleta.texto : '#f5f5f7',
    acento: esColor(p.paleta?.acento) ? p.paleta.acento : '#22c55e',
    secundario: esColor(p.paleta?.secundario) ? p.paleta.secundario : undefined,
    suave: esColor(p.paleta?.suave) ? p.paleta.suave : undefined
  }
  if (!p.paleta) avisos.push('La partitura no trae «paleta»: uso fondo oscuro, texto claro y acento verde. Elige los colores del tema.')
  const escenas = Array.isArray(p.escenas) ? p.escenas : []
  if (!escenas.length) errores.push('La partitura no tiene escenas.')
  const ids = new Set()
  const salida = escenas.map((e, i) => {
    const n = i + 1
    const id = String(e.id || `e${String(n).padStart(2, '0')}`)
    if (ids.has(id)) errores.push(`Escena ${n}: el id «${id}» se repite.`)
    ids.add(id)
    if (!String(e.locucion || '').trim()) errores.push(`Escena ${n}: falta «locucion» (lo que dice la voz mientras se ve).`)
    const fondo = normalizarFondo(e.fondo, paleta, n, errores)
    const camara = normalizarCamara(e.camara)
    const idsEl = new Set()
    const elementos = (Array.isArray(e.elementos) ? e.elementos : []).map((el, j) => normalizarElemento(el, j, n, idsEl, errores, avisos))
    // Escena de autor: un componente propio a pantalla completa (flujo/componentes/<nombre>.tsx) que la IA diseña
    // entero (3D, collage, tipografía, lo que pida la idea). Los elementos del kit van encima, si los hay.
    let lienzo
    if (e.lienzo) {
      const l = typeof e.lienzo === 'string' ? { nombre: e.lienzo } : e.lienzo
      if (!/^[A-Z][A-Za-z0-9_]*$/.test(String(l.nombre || ''))) errores.push(`Escena ${n}: «lienzo.nombre» tiene que ser el nombre de su componente en PascalCase (flujo/componentes/<Nombre>.tsx).`)
      lienzo = { nombre: String(l.nombre || ''), props: l.props && typeof l.props === 'object' ? l.props : {}, momentos: l.momentos && typeof l.momentos === 'object' ? l.momentos : {}, camara: l.camara === true, delante: l.delante === true }
    }
    if (!elementos.length && !lienzo) errores.push(`Escena ${n}: no tiene elementos ni «lienzo». Cada escena enseña algo.`)
    let transicion
    if (e.transicion && i < escenas.length - 1) {
      const tipo = String(e.transicion.tipo || '')
      if (!(tipo in TRANSICIONES)) errores.push(`Escena ${n}: transición «${tipo}» desconocida (usa ${Object.keys(TRANSICIONES).join(', ')}).`)
      transicion = { ...e.transicion, tipo: tipo in TRANSICIONES ? tipo : 'fundido', dura: num(e.transicion.dura, TRANSICIONES[tipo] ?? 0.6) }
    } else if (i < escenas.length - 1) {
      avisos.push(`Escena ${n}: no dice cómo pasa a la siguiente; uso «fundido». Elige una transición orgánica que nazca de un elemento.`)
      transicion = { tipo: 'fundido', dura: TRANSICIONES.fundido }
    }
    const hilo = e.hilo && Array.isArray(e.hilo.puntos) && e.hilo.puntos.length >= 2
      ? { ...e.hilo, puntos: e.hilo.puntos.map((q) => [num(q[0], 0.5), num(q[1], 0.5)]), dura: num(e.hilo.dura, 1.0) }
      : undefined
    const lectura = (Array.isArray(e.lectura) ? e.lectura : []).map((l) => ({ ...l, segundos: Math.min(4, num(l.segundos, 1.5)) }))
    return { id, numero: n, locucion: String(e.locucion || ''), fondo, camara, elementos, transicion, hilo, lectura, ...(lienzo ? { lienzo } : {}) }
  })
  const identidad = normalizarIdentidad(p, errores, avisos)
  aplicarMovimiento(salida, identidad.movimiento)
  const hilo = p.hilo === null ? null : p.hilo ? { color: esColor(p.hilo.color) ? p.hilo.color : paleta.acento, grosor: num(p.hilo.grosor, 6), brillo: num(p.hilo.brillo, 1) } : null
  return {
    partitura: {
      titulo: String(p.titulo || 'Flujo'), formato: fmt, fps: FPS, ...LIENZOS[fmt], paleta, tipografia: identidad.tipografia, identidad, hilo,
      portada: p.portada || null, fuentes: normalizarFuentes(p.fuentes, avisos), cola: Math.min(2.5, Math.max(0.4, num(p.cola, 1.2))), escenas: salida
    },
    errores, avisos
  }
}

/** Tipografías propias del video (bajadas a recursos/fuentes/): [{familia, src, peso, estilo}]. */
function normalizarFuentes(lista, avisos) {
  if (!Array.isArray(lista)) return []
  return lista.filter((f) => {
    const ok = f && typeof f.familia === 'string' && typeof f.src === 'string'
    if (!ok) avisos.push('Una entrada de «fuentes» necesita «familia» y «src» (recursos/fuentes/…woff2|ttf|otf).')
    return ok
  }).map((f) => ({ familia: f.familia, src: f.src, peso: String(f.peso ?? '400'), estilo: f.estilo === 'italic' ? 'italic' : 'normal' }))
}

/**
 * La identidad visual propia del video (ver PARTITURA.md, «identidad»): lo que hace que no se parezca al anterior.
 * Valores desconocidos se avisan y se quitan; sin identidad el video sale con el look de serie (y se avisa).
 */
export function normalizarIdentidad(p, errores, avisos) {
  const id = p.identidad && typeof p.identidad === 'object' ? { ...p.identidad } : null
  if (!id) avisos.push('La partitura no trae «identidad»: el video saldrá con el look de serie (Inter, tarjetas blancas redondeadas, sombra suave). Inventa una identidad propia para este tema.')
  const r = id ?? {}
  const fuera = (campo) => {
    if (r[campo] === undefined) return
    if (!IDENTIDAD[campo].includes(r[campo])) { avisos.push(`identidad.${campo} «${r[campo]}» desconocido (usa ${IDENTIDAD[campo].join(', ')}).`); delete r[campo] }
  }
  for (const campo of Object.keys(IDENTIDAD)) fuera(campo)
  const propias = new Set((Array.isArray(p.fuentes) ? p.fuentes : []).map((f) => f?.familia).filter(Boolean))
  const fuente = (f) => (TIPOGRAFIAS.includes(f) || propias.has(f) ? f : (avisos.push(`Tipografía «${f}» no disponible en el render: bájala (buscar-recursos.mjs fuente "${f}") y decláralo en «fuentes», o usa una del sistema (${TIPOGRAFIAS.join(', ')}).`), undefined))
  const tipografia = r.tipografia ?? p.tipografia
  return {
    ...r,
    tipografia: tipografia ? fuente(tipografia) ?? 'Inter' : 'Inter',
    tipografiaTitulos: r.tipografiaTitulos ? fuente(r.tipografiaTitulos) : undefined,
    esquinas: r.esquinas !== undefined ? Math.max(0, Math.min(80, num(r.esquinas, 28))) : undefined,
    borde: r.borde !== undefined ? Math.max(0, Math.min(10, num(r.borde, 0))) : undefined,
    espaciado: r.espaciado !== undefined ? Math.max(-0.08, Math.min(0.3, num(r.espaciado, 0))) : undefined,
    peso: r.peso !== undefined ? Math.max(300, Math.min(900, num(r.peso, 650))) : undefined,
    mayusculas: r.mayusculas === undefined ? undefined : Boolean(r.mayusculas)
  }
}

/** Lo que no dice cómo entra toma la entrada del carácter de movimiento del video (los textos cinéticos no se tocan). */
function aplicarMovimiento(escenas, movimiento) {
  const m = MOVIMIENTO[movimiento]
  if (!m) return
  const recorrer = (els) => {
    for (const el of els) {
      if (el.tipo !== 'personaje' && !el.entra.como) {
        el.entra.como = m.como
        if (el.entra.dura === undefined) el.entra.dura = redondear((DURA_ENTRADA[m.como] ?? 0.55) * m.factor)
      }
      if (Array.isArray(el.hijos)) recorrer(el.hijos)
    }
  }
  for (const e of escenas) recorrer(e.elementos)
}

function normalizarFondo(f, paleta, n, errores) {
  const fondo = f && typeof f === 'object' ? f : {}
  const tipo = FONDOS.includes(fondo.tipo) ? fondo.tipo : 'vivo'
  if (fondo.tipo && !FONDOS.includes(fondo.tipo)) errores.push(`Escena ${n}: fondo «${fondo.tipo}» desconocido (usa ${FONDOS.join(', ')}).`)
  if ((tipo === 'imagen' || tipo === 'video' || tipo === 'textura') && !fondo.src) errores.push(`Escena ${n}: el fondo ${tipo} necesita «src».`)
  for (const t of [fondo.trato].flat().filter(Boolean)) if (!TRATOS.includes(t)) errores.push(`Escena ${n}: trato «${t}» desconocido (usa ${TRATOS.join(', ')}).`)
  const colores = (Array.isArray(fondo.colores) ? fondo.colores : []).filter(esColor)
  const porDefecto = { papel: ['#efe9dc'], blanco: ['#f6f6f3'], negro: ['#000000'], textura: [paleta.fondo], imagen: [paleta.fondo] }[tipo]
  return { ...fondo, tipo, colores: colores.length ? colores : porDefecto ?? [paleta.fondo, paleta.acento + '66', (paleta.secundario || paleta.acento) + '44'] }
}

function normalizarCamara(c) {
  const punto = (q, def) => ({ x: num(q?.x, def.x), y: num(q?.y, def.y), zoom: Math.min(4, Math.max(0.5, num(q?.zoom, def.zoom))), rot: num(q?.rot, def.rot) })
  // Por defecto un empuje lento (el «dolly» constante de las referencias): 1 → 1,06.
  const desde = punto(c?.desde, { x: 0.5, y: 0.5, zoom: 1, rot: 0 })
  const hasta = punto(c?.hasta, { x: desde.x, y: desde.y, zoom: desde.zoom * 1.06, rot: desde.rot })
  return { desde, hasta, sigue: c?.sigue !== false }
}

/** «destacar» llega a veces como texto, número o lista mixta: siempre sale como lista de palabras sueltas. */
export function listaDestacar(v) {
  return [v].flat(Infinity)
    .filter((x) => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x)))
    .flatMap((x) => String(x).split(/[\s,;]+/))
    .filter(Boolean)
}

function normalizarElemento(el, j, n, ids, errores, avisos) {
  const e = el && typeof el === 'object' ? { ...el } : {}
  const donde = `Escena ${n}, elemento ${e.id || j + 1}`
  e.id = String(e.id || `el${j + 1}`)
  if (ids.has(e.id)) errores.push(`${donde}: el id se repite en la escena.`)
  ids.add(e.id)
  if (!TIPOS_ELEMENTO.includes(e.tipo)) errores.push(`${donde}: tipo «${e.tipo}» desconocido (usa ${TIPOS_ELEMENTO.join(', ')}).`)
  if (['imagen', 'logo', 'icono', 'video', 'lottie'].includes(e.tipo) && !e.src) errores.push(`${donde}: un ${e.tipo} necesita «src» (un archivo de recursos/).`)
  if (e.tipo === 'texto' && !String(e.texto || '').trim()) errores.push(`${donde}: un texto necesita «texto».`)
  if (e.tipo === 'componente' && !e.nombre) errores.push(`${donde}: un componente necesita «nombre» (su archivo en flujo/componentes/).`)
  if (e.tipo === 'personaje' && !e.src && !e.poses && !e.partes && !e.boca) errores.push(`${donde}: el personaje necesita «src», «poses», «boca» o «partes».`)
  e.x = num(e.x, 0.5)
  e.y = num(e.y, 0.5)
  if (e.x < -0.5 || e.x > 1.5 || e.y < -0.5 || e.y > 1.5) avisos.push(`${donde}: está muy fuera del cuadro (x ${e.x}, y ${e.y}); las posiciones van de 0 a 1.`)
  const entra = e.entra && typeof e.entra === 'object' ? { ...e.entra } : {}
  if (entra.como && !ENTRADAS.includes(entra.como)) errores.push(`${donde}: entrada «${entra.como}» desconocida (usa ${ENTRADAS.join(', ')}).`)
  e.entra = entra
  if (e.destacar !== undefined) e.destacar = listaDestacar(e.destacar)
  e.acciones = (Array.isArray(e.acciones) ? e.acciones : []).map((a, k) => {
    if (!ACCIONES.includes(a?.hace)) errores.push(`${donde}, acción ${k + 1}: «${a?.hace}» desconocida (usa ${ACCIONES.join(', ')}).`)
    if (a?.en === undefined && a?.t === undefined) errores.push(`${donde}, acción ${k + 1} («${a?.hace}»): falta «en» (las palabras de la locución en que ocurre).`)
    return { ...a }
  })
  for (const t of [e.trato].flat().filter(Boolean)) if (!TRATOS.includes(t)) errores.push(`${donde}: trato «${t}» desconocido (usa ${TRATOS.join(', ')}).`)
  if (e.tonos !== undefined && !Array.isArray(e.tonos)) e.tonos = typeof e.tonos === 'string' ? [e.tonos] : undefined
  if (e.etiquetas !== undefined && !Array.isArray(e.etiquetas)) e.etiquetas = typeof e.etiquetas === 'string' ? [e.etiquetas] : undefined
  if (e.datos !== undefined && !Array.isArray(e.datos)) e.datos = Number.isFinite(Number(e.datos)) ? [Number(e.datos)] : []
  if (e.filas !== undefined && !Array.isArray(e.filas)) e.filas = []
  if (e.puntos !== undefined && !Array.isArray(e.puntos)) e.puntos = []
  if (e.partes !== undefined && !Array.isArray(e.partes)) e.partes = []
  if (Array.isArray(e.hijos)) e.hijos = e.hijos.map((h, k) => normalizarElemento(h, k, n, new Set(), errores, avisos))
  else if (e.hijos !== undefined) delete e.hijos
  return e
}

// ───────────────────────── 2. Anclar a la voz ─────────────────────────

/**
 * Pone cada cosa en el segundo en que la voz la nombra. `words` son las palabras transcritas [{text, start, end}] y
 * `total` la duración de la voz. Devuelve la partitura resuelta (tiempos absolutos) y los avisos.
 */
export function anclarPartitura(norm, words, total, { cortes = null } = {}) {
  const escenas = norm.escenas
  const textos = escenas.map((e) => e.locucion)
  const { cuts, coverage, interpolated } = alignScenes(textos, words, total, { minCoverage: 0.5, minScene: 0.6 })
  // Fused videos: at these frames the finished video leaves to another style, so a scene must hard-cut exactly there.
  const fijos = new Set()
  for (const cuadro of cortes || []) {
    const t = cuadro / FPS
    let k = -1
    for (let i = 1; i < cuts.length - 1; i++) if (!fijos.has(i) && (k < 0 || Math.abs(cuts[i] - t) < Math.abs(cuts[k] - t))) k = i
    if (k < 0 || Math.abs(cuts[k] - t) > 0.75) throw Object.assign(new Error(`La partitura necesita cambiar de escena en ${t.toFixed(2)} s: ahí el video pasa a otro estilo.`), { status: 400 })
    cuts[k] = t - 0.002 // just before the frame, so rounding never leaves one frame of the previous scene
    fijos.add(k)
  }
  const fichas = textos.map(tokenize)
  const guion = fichas.flat()
  const match = matchTokens(guion, words.map((w) => normalizeWord(w.text)))
  const offsets = []
  let o = 0
  for (const f of fichas) { offsets.push(o); o += f.length }
  const tiempoFicha = (i, k) => {
    if (match[i] >= 0) return words[match[i]].start
    let l = i - 1; while (l >= 0 && match[l] < 0) l--
    let r = i + 1; while (r < guion.length && match[r] < 0) r++
    const tl = l >= 0 ? words[match[l]].end : cuts[k]
    const tr = r < guion.length ? words[match[r]].start : cuts[k + 1]
    const il = l >= 0 ? l : offsets[k] - 1, ir = r < guion.length ? r : offsets[k] + fichas[k].length
    return tl + (tr - tl) * ((i - il) / Math.max(1, ir - il))
  }
  const avisos = []
  const cola = norm.cola ?? 1.2
  const duracion = redondear(total + cola)
  const resueltas = escenas.map((e, k) => {
    const inicio = cuts[k]
    const fin = k === escenas.length - 1 ? duracion : cuts[k + 1]
    const desdeFicha = offsets[k]
    const hastaFicha = offsets[k] + fichas[k].length
    /** El segundo absoluto de unas palabras de esta escena (la primera aparición desde `cursor`), o null. */
    const buscar = (frase, cursor = desdeFicha) => {
      const ancla = tokenize(frase)
      if (!ancla.length) return null
      for (let i = cursor; i < hastaFicha; i++) {
        if (guion[i] !== ancla[0]) continue
        let iguales = 0
        for (let q = 0; q < ancla.length && i + q < hastaFicha; q++) if (guion[i + q] === ancla[q]) iguales++
        if (iguales / ancla.length >= 0.6) return tiempoFicha(i, k)
      }
      // Si no está desde el cursor, en toda la escena.
      return cursor > desdeFicha ? buscar(frase, desdeFicha) : null
    }
    const cuando = (m, def, donde) => {
      if (m && Number.isFinite(Number(m.t)) && m.en === undefined) return inicio + Number(m.t) + num(m.mas, 0)
      if (m && typeof m.en === 'string') {
        const t = buscar(m.en)
        if (t != null) return t + num(m.mas, 0)
        avisos.push(`Escena ${k + 1}, ${donde}: «${m.en}» no está en su locución; lo pongo donde caería.`)
      }
      return def
    }
    const resolverEl = (el, j) => {
      const pedido = cuando(el.entra, inicio + 0.12 * j, `${el.id} (entra)`)
      // After a cut from another style the scene is already alive: what opens it is half way in on its first frame.
      const abre = cortes && (k === 0 || fijos.has(k)) && pedido < inicio + 0.15
      const entraT = abre ? inicio - 0.3 + 0.04 * j : Math.max(inicio - 0.5, pedido)
      const acciones = el.acciones.map((a, q) => {
        const t = cuando(a, entraT + 0.8 + q * 0.6, `${el.id} (${a.hace})`)
        return { ...a, t: redondear(Math.max(entraT, t)), en: undefined }
      }).sort((x, y) => x.t - y.t)
      const sale = el.sale ? { ...el.sale, t: redondear(cuando(el.sale, fin - 0.4, `${el.id} (sale)`)), en: undefined } : undefined
      const hijos = el.hijos ? el.hijos.map(resolverEl) : undefined
      return { ...el, entra: { ...el.entra, t: redondear(entraT), en: undefined }, acciones, sale, hijos }
    }
    const elementos = e.elementos.map(resolverEl)
    const hilo = e.hilo ? { ...e.hilo, t: redondear(cuando(e.hilo, inicio + 0.1, 'hilo')), en: undefined } : undefined
    const lectura = e.lectura.map((l) => { const d = cuando(l, inicio, 'lectura'); return { desde: redondear(d), hasta: redondear(d + l.segundos) } })
    // El lienzo recibe sus momentos ya en segundos absolutos y cada palabra de su locución con su tiempo real.
    const lienzo = e.lienzo ? {
      ...e.lienzo,
      momentos: Object.fromEntries(Object.entries(e.lienzo.momentos || {}).map(([nombre, m]) => [nombre, redondear(cuando(typeof m === 'string' ? { en: m } : m, inicio, `lienzo (${nombre})`))])),
      palabras: fichas[k].map((p, q) => ({ p, t: redondear(tiempoFicha(desdeFicha + q, k)) }))
    } : undefined
    return { ...e, inicio: redondear(inicio), fin: redondear(fin), elementos, hilo, lectura, transicion: fijos.has(k + 1) ? { tipo: 'corte', dura: TRANSICIONES.corte, fija: true, motivo: 'El video pasa a otro estilo.' } : e.transicion ? { ...e.transicion } : undefined, ...(lienzo ? { lienzo } : {}) }
  })
  // La transición no puede comerse más de la mitad de ninguna de sus dos escenas.
  resueltas.forEach((e, k) => {
    const sig = resueltas[k + 1]
    if (e.transicion && sig) e.transicion.dura = redondear(Math.min(e.transicion.dura, (e.fin - e.inicio) * 0.9, (sig.fin - sig.inicio) * 0.9))
    // El destino de un morph no «entra»: llega por el morph. Está desde que empieza la transición.
    if (e.transicion?.tipo === 'morph' && sig) {
      const el = sig.elementos.find((x) => x.id === e.transicion.a)
      if (el) el.entra = { ...el.entra, t: redondear(e.fin - e.transicion.dura / 2), como: 'aparece', dura: 0.01, morph: true }
    }
  })
  return { partitura: { ...norm, duracion, escenas: resueltas }, avisos, coverage, interpolated }
}

/** Voz estimada (sin audio): palabras a `ppm` palabras por minuto, con pausas al final de cada frase y escena. */
export function vozEstimada(norm, { ppm = 165 } = {}) {
  const words = []
  let t = 0.15
  const paso = 60 / ppm
  for (const e of norm.escenas) {
    for (const w of String(e.locucion).split(/\s+/).filter(Boolean)) {
      words.push({ text: w, start: redondear(t), end: redondear(t + paso * 0.8) })
      t += paso + (/[.!?…]$/.test(w) ? 0.28 : /[,;:]$/.test(w) ? 0.12 : 0)
    }
    t += 0.25
  }
  return { words, total: redondear(t) }
}

// ───────────────────────── 3. Auditar ─────────────────────────

/** Ventanas de movimiento declarado: [desde, hasta, qué] para cada entrada, acción, salida, transición e hilo. */
export function ventanasDeMovimiento(part) {
  const v = []
  const recorrer = (el, esc) => {
    const como = el.entra.como || 'desenfoque'
    v.push([el.entra.t, el.entra.t + (el.entra.dura ?? duraCinetica(el, como) ?? DURA_ENTRADA[como] ?? 0.55), `${esc.id}/${el.id} entra`])
    if (el.tipo === 'contador' && !el.acciones.some((a) => a.hace === 'cuenta')) v.push([el.entra.t, el.entra.t + 1.4, `${esc.id}/${el.id} cuenta`])
    if (el.tipo === 'lista') v.push([el.entra.t, el.entra.t + 0.45 + 0.07 * (el.filas?.length ?? 0), `${esc.id}/${el.id} filas`])
    for (const a of el.acciones) if (a.hace !== 'habla') v.push([a.t, a.t + (a.dura ?? DURA_ACCION[a.hace] ?? 0.5), `${esc.id}/${el.id} ${a.hace}`])
    if (el.sale) v.push([el.sale.t, el.sale.t + (el.sale.dura ?? 0.45), `${esc.id}/${el.id} sale`])
    for (const h of el.hijos ?? []) recorrer(h, esc)
  }
  part.escenas.forEach((esc, i) => {
    for (const el of esc.elementos) recorrer(el, esc)
    // Un lienzo se mueve por dentro (lo escribe la IA): cuenta como movimiento continuo en tramos de 0,8 s y sus
    // momentos como eventos. Su movimiento real lo mide comprobar-movimiento en el render, cuadro a cuadro.
    if (esc.lienzo) {
      for (let a = esc.inicio; a < esc.fin; a += 0.8) v.push([a, Math.min(esc.fin, a + 0.8), `${esc.id} lienzo ${esc.lienzo.nombre}`])
      for (const [nombre, tm] of Object.entries(esc.lienzo.momentos ?? {})) v.push([tm, tm + 0.5, `${esc.id} lienzo ${nombre}`])
    }
    if (esc.hilo) v.push([esc.hilo.t, esc.hilo.t + esc.hilo.dura, `${esc.id} hilo`])
    if (esc.transicion && part.escenas[i + 1]) v.push([esc.fin - esc.transicion.dura / 2, esc.fin + esc.transicion.dura / 2, `${esc.id} → transición ${esc.transicion.tipo}`])
  })
  return v.sort((a, b) => a[0] - b[0])
}

/**
 * Lee el código de cada escena de autor y avisa de lo que en el render se ve pobre: titulares pequeños y escenas que
 * son solo paneles con texto (sin objeto, ilustración, foto, 3D ni tipografía grande). Es lo que hacía que los lienzos
 * salieran como un panel de control oscuro con avisos pequeños.
 */
function auditarLienzos(escenas, base, errores, avisos) {
  const flojas = []
  const lienzos = escenas.filter((e) => e.lienzo)
  for (const e of lienzos) {
    const ruta = [join(base, 'flujo', 'componentes', `${e.lienzo.nombre}.tsx`), join(base, '..', 'src', 'propios', `${e.lienzo.nombre}.tsx`)].find((r) => existsSync(r))
    if (!ruta) continue
    let src = ''
    try { src = readFileSync(ruta, 'utf8') } catch { continue }
    // El tamaño de letra más grande (en px de un cuadro de 1080 de ancho): fontSize: 120 * u, fontSize={120}, (l.tam ?? 170) * u, props tam.
    const tams = [...src.matchAll(/fontSize\s*[:=]\s*\{?\s*\(?\s*(?:[\w.]+\s*\?\?\s*)?(\d{2,3})/g)].map((m) => Number(m[1]))
    const props = JSON.stringify(e.lienzo.props ?? {})
    for (const m of props.matchAll(/"tam\w*"\s*:\s*(\d{2,3})/g)) tams.push(Number(m[1]))
    const maxTam = tams.length ? Math.max(...tams) : 0
    // Piezas visuales de peso: 3D, foto o clip, Lottie, isometría, partículas, stickers, trazos que se dibujan o se
    // transforman, ruido orgánico, ilustración SVG trabajada. Un par de círculos o un ícono no son una idea visual.
    const pesoVisual = /ThreeCanvas|<Img|Texto3D|Lottie|BloqueIso|Sticker|Particulas|evolvePath|interpolatePath|OffthreadVideo|<polygon|noise2D|noise3D|DefsLiquido|DefsHervor/.test(src)
      || (src.match(/<(path|ellipse|circle|rect|line)\b/g) || []).length >= 12
    const n = e.numero ?? escenas.indexOf(e) + 1
    const pobre = []
    if (maxTam && maxTam < 110 && !pesoVisual) pobre.push(`su texto más grande mide ${maxTam} px y no tiene una pieza visual de peso (3D, foto, ilustración, isometría, partículas, Lottie): es un panel con avisos pequeños. El protagonista va a 140–260 px o es un objeto que llena la pantalla`)
    else if (!maxTam && !pesoVisual) pobre.push('no tiene ni tipografía grande ni una pieza visual de peso')
    if (pobre.length) { flojas.push(n); avisos.push(`Escena ${n} (lienzo ${e.lienzo.nombre}): ${pobre.join('; ')}. Mira ejemplos/autor/ y TECNICAS.md: una técnica con un objeto o una tipografía que llene la pantalla.`) }
  }
  if (lienzos.length >= 2 && flojas.length / lienzos.length > 0.5) errores.push(`${flojas.length} de ${lienzos.length} escenas de autor se ven como paneles con texto pequeño (escenas ${flojas.join(', ')}): ese es el look genérico. Rehaz sus lienzos con una técnica de TECNICAS.md al nivel de ejemplos/autor/.`)
}

/**
 * Variedad: que el video no sea la misma escena con otro texto. Moverse mucho no basta (cada cosa puede latir y la
 * pantalla seguir igual): cambian el fondo, la composición, el sitio del personaje y lo que se ve.
 */
export function auditarVariedad(part, errores, avisos) {
  const escenas = part.escenas
  const n = escenas.length
  const vacia = { fondos: 0, composiciones: 0, camaraConViaje: 0, soloTexto: 0 }
  if (n < 4) return vacia

  // Fondo: tipo + color de base (+ archivo). Tres escenas seguidas con el mismo fondo se ven como una sola.
  // Una escena de autor (lienzo) es su propio mundo: cuenta como fondo, imagen y composición distintos.
  const firmaFondo = (f) => `${f.tipo}|${String(f.colores?.[0] || '').toLowerCase().slice(0, 7)}|${f.src || ''}`
  const fondos = escenas.map((e) => (e.lienzo ? `lienzo|${e.lienzo.nombre}` : firmaFondo(e.fondo)))
  let racha = 1
  for (let i = 1; i < n; i++) {
    racha = fondos[i] === fondos[i - 1] ? racha + 1 : 1
    if (racha === 3) avisos.push(`Escenas ${i - 1}–${i + 1}: el mismo fondo (${escenas[i].fondo.tipo}, base ${escenas[i].fondo.colores?.[0]}) tres veces seguidas; se ven como una sola escena. Cambia el tipo (papel, blanco, negro, textura, imagen, rayos, anillos, particulas, lineas, rejilla, malla, degradado) o el color de base cuando cambia la idea.`)
  }
  // Dirección de arte: un video entero de luces de neón sobre oscuro se siente genérico («hecho con IA»). Hacen falta
  // otros mundos: papel o blanco, negro puro, una foto o una textura de verdad.
  const NEON = new Set(['vivo', 'malla', 'rayos', 'anillos', 'particulas', 'lineas', 'rejilla', 'degradado', 'plano'])
  const lum = (hex) => { const h = String(hex || '#000').replace('#', '').slice(0, 6).padEnd(6, '0'); const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  const esNeon = (f) => NEON.has(f.tipo) && lum(f.colores?.[0]) < 0.25 && f.tipo !== 'plano'
  const otrosMundos = escenas.filter((e) => e.lienzo || !esNeon(e.fondo)).length
  if (n >= 6 && otrosMundos < 2) avisos.push(`${n - otrosMundos} de ${n} escenas son luces de neón sobre fondo oscuro: se siente genérico, hecho con IA. Al menos dos escenas en otro mundo: «papel» o «blanco» (el texto pasa a oscuro solo), «negro» puro, una «textura» real (hormigón, papel, metal: buscar-recursos.mjs textura) o una foto de fondo («imagen» con trato duotono o byn).`)
  else if (n >= 6 && otrosMundos / n < 0.25) avisos.push(`Solo ${otrosMundos} de ${n} escenas salen del neón oscuro. Mezcla más: papel, blanco, negro puro, textura, foto.`)

  // Texto sobre una foto sin tratarla: el texto compite con la foto y no se lee.
  escenas.forEach((e, i) => {
    const f = e.fondo
    if (!['imagen', 'textura', 'video'].includes(f.tipo) || f.oscurecer || f.aclarar || typeof f.claro === 'boolean') return
    if ([f.trato].flat().some((t) => t === 'oscuro' || t === 'claro' || t === 'desenfoque')) return
    if (e.elementos.some((el) => el.tipo === 'texto')) avisos.push(`Escena ${i + 1}: texto sobre una foto sin «oscurecer», «aclarar» ni trato «oscuro»/«claro»/«desenfoque»: mira en la revisión que se lea.`)
  })

  // Recursos reales: fotos, recortes, capturas o clips, no solo íconos.
  const real = (el) => el.tipo === 'imagen' || el.tipo === 'video' || ((el.tipo === 'tarjeta' || el.tipo === 'ui') && el.src) || (el.hijos ?? []).some(real)
  const conReal = escenas.filter((e) => e.lienzo || ['imagen', 'video', 'textura'].includes(e.fondo.tipo) || e.elementos.some(real)).length
  const minimoReal = Math.max(2, Math.round(n / 4))
  if (n >= 6 && conReal < minimoReal) avisos.push(`Solo ${conReal} de ${n} escenas tienen una imagen real (foto, recorte, captura, clip, textura): con íconos solos el video se ve simple. Busca fotos de lo que se nombra (el lugar, el objeto, la empresa, la gente) con buscar-recursos.mjs foto, recórtalas (foto --recortar) y trátalas (trato: duotono, byn, tinte) para que combinen. Al menos ${minimoReal}.`)

  const tiposFondo = new Set(escenas.map((e) => (e.lienzo ? `lienzo:${e.lienzo.nombre}` : e.fondo.tipo)))
  const minimo = Math.min(4, Math.ceil(n / 3))
  if (tiposFondo.size < minimo && !escenas.some((e) => e.lienzo)) avisos.push(`Solo ${tiposFondo.size} tipo(s) de fondo en ${n} escenas (${[...tiposFondo].join(', ')}): usa al menos ${minimo}. El fondo cuenta la idea: una foto del lugar, una textura real, papel o blanco para lo explicativo, negro puro para el golpe, rayos para un dato que deslumbra, anillos para energía, lineas para velocidad, malla para el giro.`)

  // Composición: dónde está cada cosa (en una rejilla de 0,1). Si la cámara viaja de verdad, el encuadre ya cambia.
  const conViaje = (e) => {
    const { desde: a, hasta: b } = e.camara
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 0.05 || Math.abs(a.zoom - b.zoom) > 0.15 || Math.abs(a.rot - b.rot) > 1.5 ||
      e.elementos.some((el) => el.acciones.some((x) => x.hace === 'enfoca'))
  }
  const huecos = (e) => new Set(e.elementos.filter((el) => el.tipo !== 'linea').map((el) => `${Math.round(el.x * 10)},${Math.round(el.y * 10)}`))
  // MEDIDAS.md: en las referencias la tipografía cinética va al centro escena tras escena; lo que cambia es el MUNDO
  // (fondo claro ↔ oscuro ↔ golpe de acento) y la ESCALA (texto pequeño ↔ golpe enorme). Eso también es recomponer.
  const claroHex = (h) => { const m = /^#?([0-9a-f]{6})/i.exec(String(h || '')); if (!m) return false; const n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.6 }
  const mundo = (e) => { const f = e.fondo; if (['blanco', 'papel'].includes(f.tipo) || f.claro === true) return 'claro'; if (['plano', 'degradado', 'malla'].includes(f.tipo) && claroHex(f.colores?.[0])) return 'claro'; if (['imagen', 'video', 'textura'].includes(f.tipo)) return 'foto'; return 'oscuro' }
  const escala = (e) => Math.max(1, ...e.elementos.map((el) => el.tam ?? (el.ancho ?? 0) * 100))
  const parecidas = (a, b) => {
    if (a.lienzo || b.lienzo) return a.lienzo?.nombre === b.lienzo?.nombre && a.lienzo != null
    if (mundo(a) !== mundo(b)) return false
    const ea = escala(a), eb = escala(b)
    if (Math.max(ea, eb) / Math.min(ea, eb) >= 1.5) return false
    const A = huecos(a), B = huecos(b)
    const comunes = [...A].filter((k) => B.has(k)).length
    return comunes / Math.max(1, new Set([...A, ...B]).size) >= 0.6
  }
  let iguales = 0
  racha = 1
  for (let i = 1; i < n; i++) {
    const igual = parecidas(escenas[i - 1], escenas[i]) && !conViaje(escenas[i])
    if (igual) iguales++
    racha = igual ? racha + 1 : 1
    if (racha === 3) errores.push(`Escenas ${i - 1}–${i + 1}: la misma composición (las cosas en los mismos sitios) tres veces seguidas; parece una plantilla con otro texto. Recompón: el número enorme a un lado y el personaje al otro, el objeto llenando la pantalla, el texto abajo, la cámara que entra a un detalle (enfoca) o viaja (desde/hasta).`)
  }
  if (iguales / (n - 1) > 0.5) errores.push(`${iguales} de ${n - 1} cambios de escena dejan la composición igual. Cada escena necesita su encuadre.`)

  // El personaje no vive clavado en el mismo sitio y tamaño.
  const pj = escenas.flatMap((e) => e.elementos.filter((el) => el.tipo === 'personaje').map((el) => `${Math.round(el.x * 12)},${Math.round(el.y * 12)},${Math.round((el.ancho ?? 0.4) * 12)}`))
  if (pj.length >= 4) {
    const cuenta = {}
    for (const k of pj) cuenta[k] = (cuenta[k] || 0) + 1
    const max = Math.max(...Object.values(cuenta))
    if (max / pj.length > 0.5) avisos.push(`El personaje está en el mismo sitio y con el mismo tamaño en ${max} de ${pj.length} escenas: queda de adorno. Muévelo (a un lado, abajo, grande en primer plano, pequeño en una esquina, que salga y vuelva) y que reaccione a lo que pasa.`)
  }

  // La cámara viaja en algunas escenas (no solo el empuje lento).
  const camaraConViaje = escenas.filter(conViaje).length
  if (camaraConViaje / n < 0.3) avisos.push(`La cámara solo viaja en ${camaraConViaje} de ${n} escenas: el resto es el mismo empuje lento. Que entre a un detalle (enfoca), recorra (desde/hasta con x/y distintos) o gire un poco (rot).`)

  // Lo que se ve: escenas que solo tienen texto (y el personaje) se sienten como diapositivas.
  const visual = new Set(['imagen', 'logo', 'icono', 'tarjeta', 'ui', 'lista', 'buscador', 'forma', 'linea', 'grafico', 'video', 'componente', 'lottie'])
  const soloTexto = escenas.filter((e) => !e.lienzo && !e.elementos.some((el) => visual.has(el.tipo))).length
  // MEDIDAS.md: la tipografía cinética (1–3 palabras que cambian con la voz) es la mitad o más de una referencia; lo que
  // no puede faltar es algo que mirar en los datos. Error solo si casi todo es texto.
  if (soloTexto / n > 0.85) errores.push(`${soloTexto} de ${n} escenas solo tienen texto: se sienten como diapositivas. Que cada dato tenga su imagen (un gráfico, un mapa, un objeto, un logo, una captura).`)
  else if (soloTexto / n > 0.6) avisos.push(`${soloTexto} de ${n} escenas solo tienen texto. Dale a cada una algo que mirar (gráfico, ícono grande, foto, interfaz).`)

  // Cifras: un número se entiende mejor comparado.
  const contadores = escenas.reduce((s, e) => s + e.elementos.filter((el) => el.tipo === 'contador').length, 0)
  const graficos = escenas.reduce((s, e) => s + e.elementos.filter((el) => el.tipo === 'grafico' || el.tipo === 'lista').length, 0)
  if (contadores >= 2 && !graficos) avisos.push(`Hay ${contadores} cifras y ningún gráfico ni lista: haz que al menos una se compare (barras que crecen, un anillo que se llena).`)

  // Tarjetas casi vacías: un título y una línea gris no se leen en un teléfono.
  escenas.forEach((e, i) => {
    for (const el of e.elementos) if ((el.tipo === 'tarjeta' || el.tipo === 'ui') && !el.src && !el.hijos?.length && !el.texto)
      avisos.push(`Escena ${i + 1}, «${el.id}»: la tarjeta solo tiene título${el.subtitulo ? ' y subtítulo' : ''}; en un teléfono se ve vacía. Llénala (hijos: un gráfico, un número, íconos; o una captura en src) o usa otra cosa.`)
  })

  // El hilo de luz es un recurso entre muchos, no una firma: si está en casi todas las escenas, el video se vuelve el
  // de siempre. Y como va encima de todo, nunca puede cruzar un texto mientras se lee.
  const conHilo = escenas.filter((e) => e.hilo).length + escenas.filter((e) => e.transicion?.tipo === 'hilo').length
  if (n >= 4 && conHilo > Math.ceil(n / 3)) avisos.push(`El hilo de luz aparece en ${conHilo} de ${n} escenas: se vuelve muletilla. Úsalo solo donde cuenta algo (un recorrido, una conexión) y deja que el resto se mueva a su manera.`)
  escenas.forEach((e, i) => {
    if (!e.hilo?.puntos?.length) return
    const muestras = []
    for (let k = 0; k + 1 < e.hilo.puntos.length; k++) {
      const [a, b] = [e.hilo.puntos[k], e.hilo.puntos[k + 1]]
      for (let q = 0; q <= 1; q += 0.05) muestras.push([(a[0] + (b[0] - a[0]) * q) * part.ancho, (a[1] + (b[1] - a[1]) * q) * part.alto])
    }
    const finHilo = e.hilo.t + (e.hilo.dura ?? 1) + 0.9
    // El hilo va en coordenadas de pantalla y el texto en las de la escena: el texto pasa por la cámara (su deriva).
    const camara = (t) => {
      const q = Math.min(1, Math.max(0, (t - e.inicio) / Math.max(0.1, e.fin - e.inicio)))
      const k = q < 0.5 ? 8 * q ** 4 : 1 - Math.pow(-2 * q + 2, 4) / 2
      const [a, b] = [e.camara?.desde ?? {}, e.camara?.hasta ?? {}]
      const m = (u, v, d) => (u ?? d) + ((v ?? u ?? d) - (u ?? d)) * k
      return { x: m(a.x, b.x, 0.5), y: m(a.y, b.y, 0.5), zoom: m(a.zoom, b.zoom, 1) }
    }
    for (const el of e.elementos) {
      if (el.tipo !== 'texto' && el.tipo !== 'contador') continue
      const c = el.tipo === 'texto' ? cajaTexto(el, part.ancho) : { ancho: String(el.hasta ?? '').length * (el.tam ?? 160) * 0.72, alto: (el.tam ?? 160) * 1.1 }
      let dentro = false
      for (let t = Math.max(e.hilo.t, el.entra.t); t <= finHilo && !dentro; t += 0.1) {
        if (el.sale && t > el.sale.t) break
        const cam = camara(t)
        const [cx, cy] = [((el.x - cam.x) * cam.zoom + 0.5) * part.ancho, ((el.y - cam.y) * cam.zoom + 0.5) * part.alto]
        dentro = muestras.some(([x, y]) => Math.abs(x - cx) < c.ancho * cam.zoom * 0.45 && Math.abs(y - cy) < c.alto * cam.zoom * 0.5)
      }
      if (dentro) errores.push(`Escena ${i + 1}: el hilo de luz cruza «${String(el.texto ?? el.id).slice(0, 30)}» mientras se lee. Llévalo por el aire de la escena (o quítalo).`)
    }
  })
  // Solapes: el personaje (o una imagen) encima de un texto que hay que leer.
  const W = part.ancho, H = part.alto
  const caja = (el) => {
    const w = (el.ancho ?? 0.4) * W
    if (el.tipo === 'texto') { const c = cajaTexto(el, W); return { w: c.ancho, h: c.alto } }
    if (el.tipo === 'contador') { const largo = `${el.prefijo ?? ''}${el.hasta ?? el.desde ?? 0}${el.sufijo ?? ''}`.length + 1; return { w: largo * (el.tam ?? 160) * 0.62, h: (el.tam ?? 160) * 1.1 } }
    if (el.tipo === 'chip') return { w: String(el.texto || '').length * (el.tam ?? 40) * 0.55 + (el.tam ?? 40) * 1.6, h: (el.tam ?? 40) * 2 }
    if (el.tipo === 'personaje') {
      // Las poses son cuadradas, con algo de aire; si salta, sube un tercio de su alto.
      const salta = el.acciones.some((a) => a.hace === 'salta')
      return { w: w * 0.85, h: w * (salta ? 1.25 : 0.95), oy: salta ? -w * 0.15 : 0 }
    }
    if (el.tipo === 'grafico') return { w, h: el.alto ? el.alto * H : w * 0.6 }
    if (el.tipo === 'tarjeta' || el.tipo === 'ui') return { w, h: el.alto ? el.alto * H : w * 0.62 }
    return { w, h: el.alto ? el.alto * H : w }
  }
  const leible = new Set(['texto', 'contador', 'chip'])
  const tapan = new Set(['personaje', 'icono', 'logo', 'imagen', 'tarjeta', 'ui', 'grafico', 'video'])
  const vida = (el, e) => [el.entra.t, el.sale?.t ?? e.fin]
  const apartado = (el, t) => { let a = false; for (const x of el.acciones) if (x.t <= t) { if (x.hace === 'aparta') a = true; if (x.hace === 'vuelve') a = false } return a }
  escenas.forEach((e, i) => {
    // Cada elemento en su sitio de partida y en el último al que viaja (mueve).
    const sitios = (el) => [[el.x, el.y], ...el.acciones.filter((a) => a.hace === 'mueve').map((a) => [a.x ?? el.x, a.y ?? el.y])]
    for (const tx of e.elementos) for (const ob of e.elementos.filter((x) => tapan.has(x.tipo) && x !== tx)) {
      // Lo que hay que leer (texto, número, chip) no lo tapa nada; un gráfico no lo tapa el personaje.
      if (!leible.has(tx.tipo) && !(tx.tipo === 'grafico' && ob.tipo === 'personaje')) continue
      if (ob.tipo === 'grafico' && ob.grafico === 'anillo') continue // el número dentro del anillo es a propósito
      const [a0, a1] = vida(tx, e), [b0, b1] = vida(ob, e)
      const desde = Math.max(a0, b0), hasta = Math.min(a1, b1)
      if (hasta - desde < 0.3 || apartado(ob, (desde + hasta) / 2)) continue
      const A = caja(tx), B = caja(ob)
      let parte = 0
      for (const [ax, ay] of sitios(tx)) for (const [bx, by] of sitios(ob)) {
        const ix = Math.max(0, Math.min(ax * W + A.w / 2, bx * W + B.w / 2) - Math.max(ax * W - A.w / 2, bx * W - B.w / 2))
        const ya = ay * H + (A.oy ?? 0), yb = by * H + (B.oy ?? 0)
        const iy = Math.max(0, Math.min(ya + A.h / 2, yb + B.h / 2) - Math.max(ya - A.h / 2, yb - B.h / 2))
        parte = Math.max(parte, (ix * iy) / Math.max(1, A.w * A.h))
      }
      const personaje = ob.tipo === 'personaje'
      if (parte < (personaje ? 0.04 : 0.12)) continue
      const msg = `Escena ${i + 1}: «${ob.id}» tapa el ${Math.round(parte * 100)} % de «${tx.id}» durante ${(hasta - desde).toFixed(1)} s. Sepáralos (otra y, otro lado, más pequeño) o que uno se aparte.`
      if (personaje || parte > 0.4) errores.push(msg)
      else avisos.push(msg)
    }
  })
  return { fondos: new Set(fondos).size, tiposFondo: tiposFondo.size, composicionesIguales: iguales, camaraConViaje, soloTexto }
}

/** Tramos sin ningún movimiento declarado (la vida de fondo no cuenta): [{desde, hasta, dura}]. */
export function tramosQuietos(part, { inicio = 0 } = {}) {
  const v = ventanasDeMovimiento(part)
  const huecos = []
  let cubierto = inicio
  for (const [a, b] of v) {
    if (a > cubierto) huecos.push({ desde: redondear(cubierto), hasta: redondear(a), dura: redondear(a - cubierto) })
    cubierto = Math.max(cubierto, b)
  }
  if (part.duracion > cubierto) huecos.push({ desde: redondear(cubierto), hasta: redondear(part.duracion), dura: redondear(part.duracion - cubierto), final: true })
  return huecos
}

/** Caja aproximada (px) de un texto: para las zonas seguras. */
function cajaTexto(el, W) {
  const tam = el.tam ?? 96
  const ancho = el.ancho ? el.ancho * W : Math.min(W * 0.9, String(el.texto || '').length * tam * 0.55)
  const lineas = Math.max(1, Math.ceil((String(el.texto || '').length * tam * 0.55) / Math.max(1, ancho)))
  return { ancho, alto: lineas * tam * 1.1 }
}

/**
 * La auditoría de calidad de la partitura resuelta. Errores: lo que no se entrega así. Avisos: lo que conviene
 * mirar. Métricas: para comparar con las referencias (REFERENCIAS.md de la skill).
 */
export function auditarPartitura(part, { base = null, quietoMax = 1.0, quietoAviso = 0.75 } = {}) {
  const errores = []
  const avisos = []
  const W = part.ancho, H = part.alto
  const zona = ZONAS[part.formato] ?? ZONAS.vertical
  const escenas = part.escenas

  // Transiciones: orgánicas, con su elemento ancla, y los cortes con motivo.
  const tipos = {}
  let cortes = 0
  escenas.forEach((e, i) => {
    const tr = e.transicion
    const sig = escenas[i + 1]
    if (!tr || !sig) return
    tipos[tr.tipo] = (tipos[tr.tipo] || 0) + 1
    if ((tr.tipo === 'corte' || tr.tipo === 'color') && !String(tr.motivo || '').trim()) errores.push(`Escena ${i + 1} → ${i + 2}: un «${tr.tipo}» necesita «motivo» (por qué un cambio seco cuenta mejor que uno orgánico).`)
    if (tr.tipo === 'corte' && !tr.fija) cortes++
    if (tr.tipo === 'morph' && (!e.elementos.some((x) => x.id === tr.de) || !sig.elementos.some((x) => x.id === tr.a))) errores.push(`Escena ${i + 1} → ${i + 2}: el morph va de «${tr.de}» (escena ${i + 1}) a «${tr.a}» (escena ${i + 2}) y alguno no existe.`)
    if (['zoom', 'forma', 'hilo'].includes(tr.tipo) && tr.de && !e.elementos.some((x) => x.id === tr.de)) errores.push(`Escena ${i + 1}: la transición ${tr.tipo} nace de «${tr.de}», que no está en la escena.`)
    if (['zoom', 'forma', 'hilo', 'giro'].includes(tr.tipo) && !tr.de && !tr.a) avisos.push(`Escena ${i + 1} → ${i + 2}: la transición ${tr.tipo} no nace de ningún elemento («de»); sale del centro.`)
    if (escenas[i - 1]?.transicion?.tipo === tr.tipo && escenas[i - 2]?.transicion?.tipo === tr.tipo) avisos.push(`Escenas ${i - 1}–${i + 2}: tres transiciones «${tr.tipo}» seguidas. Varía.`)
    // Lo que se revela no puede estar vacío: algo de la escena nueva ya está cuando la transición la descubre.
    const revelada = sig.inicio + (tr.tipo === 'corte' || tr.tipo === 'color' ? 0.05 : 0.1)
    if (tr.tipo !== 'morph' && !sig.lienzo && !sig.elementos.some((x) => x.entra.t <= revelada)) avisos.push(`Escena ${i + 2}: la transición la revela vacía (lo primero entra a los ${(Math.min(...sig.elementos.map((x) => x.entra.t)) - sig.inicio).toFixed(2)} s). Que un elemento ya esté: «mas»: -0.3 en su entrada, o que la transición lo traiga (morph, «a»).`)
  })
  const nTrans = Math.max(1, escenas.length - 1)
  if (cortes > Math.max(1, Math.floor(part.duracion / 15))) errores.push(`Hay ${cortes} cortes secos en ${part.duracion.toFixed(0)} s: como mucho uno cada 15 s, y con motivo.`)
  if ((tipos.fundido || 0) / nTrans > 0.34 && escenas.length > 3) avisos.push(`El ${Math.round((tipos.fundido / nTrans) * 100)} % de las transiciones son fundidos: el fundido es el último recurso. Busca morph, hilo, zoom o forma.`)
  const organicas = ORGANICAS.reduce((s, k) => s + (tipos[k] || 0), 0)

  // Dinamismo: ningún tramo sin movimiento declarado, salvo para leer.
  const huecos = tramosQuietos(part)
  const lecturas = escenas.flatMap((e) => e.lectura)
  const cubiertoPorLectura = (h) => lecturas.some((l) => l.desde <= h.desde + 0.15 && l.hasta >= h.hasta - 0.15)
  for (const h of huecos) {
    if (h.final) {
      if (h.dura > 2.2) errores.push(`El final se queda quieto ${h.dura.toFixed(1)} s (desde ${h.desde.toFixed(1)} s): el cierre reposa como mucho 2 s.`)
      continue
    }
    if (cubiertoPorLectura(h)) continue
    if (h.dura > quietoMax) errores.push(`Quieto ${h.dura.toFixed(1)} s (${h.desde.toFixed(1)}–${h.hasta.toFixed(1)} s): nada entra, se mueve ni cambia. Añade una acción anclada a una palabra de ese tramo, o márcalo como «lectura» si hay que leer.`)
    else if (h.dura > quietoAviso) avisos.push(`Casi quieto ${h.dura.toFixed(2)} s (${h.desde.toFixed(1)}–${h.hasta.toFixed(1)} s).`)
  }
  for (const l of lecturas) if (l.hasta - l.desde > 3.5) avisos.push(`Una lectura de ${(l.hasta - l.desde).toFixed(1)} s es larga: parte el texto.`)

  // Elementos: zonas seguras, tiempo de lectura, poses, recursos, demasiadas entradas a la vez.
  const entradas = []
  const recursos = new Set()
  escenas.forEach((e, i) => {
    const visibles = []
    if (e.fondo?.src) recursos.add(e.fondo.src)
    for (const el of e.elementos) {
      entradas.push(el.entra.t)
      for (const r of [el.src, el.boca?.abierta, el.boca?.cerrada, ...Object.values(el.poses ?? {}), ...(el.partes ?? []).map((q) => q.src), ...(el.filas ?? []).map((f) => f.icono)]) if (r) recursos.add(r)
      if (el.tipo === 'texto' || el.tipo === 'contador') {
        // El contador ocupa lo que su número más largo ya formateado (prefijo, separadores de miles, sufijo).
        const largo = `${el.prefijo ?? ''}${Number(el.hasta ?? el.desde ?? 0).toLocaleString('es-ES', { maximumFractionDigits: el.decimales ?? 0 })}${el.sufijo ?? ''}`.length
        const { ancho, alto } = el.tipo === 'texto' ? cajaTexto(el, W) : { ancho: largo * (el.tam ?? 160) * 0.72, alto: (el.tam ?? 160) * 1.1 }
        const x0 = el.x * W - ancho / 2, x1 = el.x * W + ancho / 2, y0 = el.y * H - alto / 2, y1 = el.y * H + alto / 2
        const fuera = [x0 < zona.izquierda && 'izquierda', x1 > W - zona.derecha && 'derecha', y0 < zona.arriba && 'arriba', y1 > H - zona.abajo && 'abajo'].filter(Boolean)
        if (fuera.length && el.camaraLibre !== true) avisos.push(`Escena ${i + 1}, «${el.id}»: el texto se sale de la zona segura por ${fuera.join(' y ')} (lo taparía la interfaz${part.formato === 'vertical' ? ' de TikTok/Reels' : ''}).`)
        const palabras = String(el.texto || '').split(/\s+/).filter(Boolean).length
        const salida = el.sale?.t ?? e.fin
        const necesita = 0.3 * palabras + 0.4
        if (el.tipo === 'texto' && palabras >= 4 && salida - el.entra.t < necesita) avisos.push(`Escena ${i + 1}, «${el.id}»: ${palabras} palabras en ${(salida - el.entra.t).toFixed(1)} s no se alcanzan a leer (≈${necesita.toFixed(1)} s).`)
        if (el.tipo === 'texto' && palabras > 9) avisos.push(`Escena ${i + 1}, «${el.id}»: ${palabras} palabras en pantalla. En motion graphics se escribe la palabra clave, no la frase: la frase la dice la voz.`)
      }
      if (el.tipo === 'personaje') {
        const poses = new Set(Object.keys(el.poses ?? {}))
        for (const a of el.acciones) if (a.hace === 'pose' && poses.size && !poses.has(a.pose)) errores.push(`Escena ${i + 1}, «${el.id}»: la pose «${a.pose}» no está en sus poses (${[...poses].join(', ')}).`)
        const vive = e.fin - el.entra.t
        if (vive > 4 && el.acciones.filter((a) => a.hace !== 'habla').length < Math.floor(vive / 3)) avisos.push(`Escena ${i + 1}, «${el.id}»: el personaje pasa ${vive.toFixed(1)} s con ${el.acciones.length} acción(es). Que reaccione: pose, salto, mirada, señalar… una cada 2–3 s.`)
      }
      visibles.push(el)
    }
    if (visibles.filter((x) => x.tipo === 'texto').length > 4) avisos.push(`Escena ${i + 1}: ${visibles.filter((x) => x.tipo === 'texto').length} textos; un foco a la vez.`)
  })
  entradas.sort((a, b) => a - b)
  for (let i = 0; i + 4 < entradas.length; i++) if (entradas[i + 4] - entradas[i] < 0.3) { avisos.push(`Cinco cosas entran en menos de 0,3 s (en ${entradas[i].toFixed(1)} s): escalónalas, una tras otra.`); break }
  for (const f of part.fuentes ?? []) recursos.add(f.src)
  if (base) auditarLienzos(escenas, base, errores, avisos)
  if (base) for (const e of escenas) {
    const nombres = [e.lienzo?.nombre, ...e.elementos.filter((el) => el.tipo === 'componente').map((el) => el.nombre)].filter(Boolean)
    for (const nombre of nombres) if (!existsSync(join(base, 'flujo', 'componentes', `${nombre}.tsx`)) && !existsSync(join(base, '..', 'src', 'propios', `${nombre}.tsx`))) errores.push(`Escena ${e.numero ?? '?'}: falta el componente flujo/componentes/${nombre}.tsx.`)
  }
  if (base) for (const r of recursos) {
    if (/^(https?:|data:)/.test(r)) { avisos.push(`El recurso «${r.slice(0, 60)}» es una URL: bájalo a recursos/ (con su crédito) para que el render no dependa de internet.`); continue }
    const ruta = isAbsolute(r) ? r : join(base, r)
    if (!existsSync(ruta)) errores.push(`Falta el recurso «${r}» (lo busqué en ${ruta}).`)
  }

  const variedad = auditarVariedad(part, errores, avisos)

  // Métricas comparables con las referencias.
  const v = ventanasDeMovimiento(part)
  const quietoTotal = huecos.filter((h) => !h.final).reduce((s, h) => s + h.dura, 0)
  const metricas = {
    duracion: part.duracion,
    escenas: escenas.length,
    eventosPorSegundo: redondear(v.length / Math.max(1, part.duracion), 2),
    huecoMaximo: redondear(Math.max(0, ...huecos.filter((h) => !h.final && !cubiertoPorLectura(h)).map((h) => h.dura)), 2),
    quietoPorCiento: Math.round((quietoTotal / Math.max(1, part.duracion)) * 100),
    transiciones: tipos,
    organicasPorCiento: Math.round((organicas / nTrans) * 100),
    cortesSecos: cortes,
    variedad
  }
  if (metricas.eventosPorSegundo < 0.8) avisos.push(`${metricas.eventosPorSegundo} eventos por segundo: las referencias van de 1 a 2. Más acciones ancladas a palabras.`)
  if (escenas.length > 2 && metricas.organicasPorCiento < 60) avisos.push(`Solo el ${metricas.organicasPorCiento} % de las transiciones son orgánicas (morph, hilo, zoom, forma, giro, barrido, paneo, foco).`)
  return { errores, avisos, metricas, huecos }
}
