// La partitura del estilo Flujo: qué hay en cada escena, cuándo entra cada cosa (en la palabra que la nombra), qué
// hace y cómo pasa a la siguiente escena. La escribe la IA en <investigación>/guiones/flujo.json; aquí se valida, se
// completa, se ancla a la voz (o a una voz estimada) y se audita: que nada se quede quieto, que las transiciones sean
// orgánicas, que el texto se lea y quede dentro de las zonas seguras.
import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { alignScenes, matchTokens, normalizeWord, tokenize } from '../medicion.mjs'

export const FPS = 30
export const LIENZOS = { vertical: { ancho: 1080, alto: 1920 }, horizontal: { ancho: 1920, alto: 1080 } }

export const TIPOS_ELEMENTO = ['texto', 'imagen', 'logo', 'icono', 'tarjeta', 'contador', 'lista', 'forma', 'personaje', 'ui', 'grafico', 'linea', 'video', 'componente', 'chip', 'buscador']
export const ENTRADAS = ['desenfoque', 'sube', 'baja', 'escala', 'mascara', 'letra', 'palabra', 'dibuja', 'gira3d', 'rebote', 'punto', 'escribe', 'desliza', 'aparece']
export const ACCIONES = ['mueve', 'escala', 'gira', 'pulso', 'salta', 'sacude', 'resalta', 'subraya', 'colorea', 'aparta', 'vuelve', 'cuenta', 'reordena', 'enfoca', 'aleja', 'pose', 'habla', 'mira', 'escribe', 'mueve-parte']
/** Transiciones y su duración por defecto (s). Las orgánicas primero; `color` y `corte` necesitan un motivo. */
export const TRANSICIONES = { morph: 0.7, hilo: 0.8, zoom: 0.7, forma: 0.65, giro: 0.6, barrido: 0.45, paneo: 0.9, foco: 0.6, fundido: 0.6, color: 0.1, corte: 0.04 }
export const ORGANICAS = ['morph', 'hilo', 'zoom', 'forma', 'giro', 'barrido', 'paneo', 'foco']
export const FONDOS = ['vivo', 'plano', 'malla', 'imagen', 'video', 'rejilla', 'degradado']

/** Cuánto dura lo que hace cada cosa (s): con esto se mide si hay movimiento en cada instante. */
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
    if (!elementos.length) errores.push(`Escena ${n}: no tiene elementos. Cada escena enseña algo.`)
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
    return { id, numero: n, locucion: String(e.locucion || ''), fondo, camara, elementos, transicion, hilo, lectura }
  })
  const hilo = p.hilo === null ? null : p.hilo ? { color: esColor(p.hilo.color) ? p.hilo.color : paleta.acento, grosor: num(p.hilo.grosor, 6), brillo: num(p.hilo.brillo, 1) } : null
  return {
    partitura: {
      titulo: String(p.titulo || 'Flujo'), formato: fmt, fps: FPS, ...LIENZOS[fmt], paleta, tipografia: p.tipografia || 'Inter', hilo,
      portada: p.portada || null, cola: Math.min(2.5, Math.max(0.4, num(p.cola, 1.2))), escenas: salida
    },
    errores, avisos
  }
}

function normalizarFondo(f, paleta, n, errores) {
  const fondo = f && typeof f === 'object' ? f : {}
  const tipo = FONDOS.includes(fondo.tipo) ? fondo.tipo : 'vivo'
  if (fondo.tipo && !FONDOS.includes(fondo.tipo)) errores.push(`Escena ${n}: fondo «${fondo.tipo}» desconocido (usa ${FONDOS.join(', ')}).`)
  if ((tipo === 'imagen' || tipo === 'video') && !fondo.src) errores.push(`Escena ${n}: el fondo ${tipo} necesita «src».`)
  const colores = (Array.isArray(fondo.colores) ? fondo.colores : []).filter(esColor)
  return { ...fondo, tipo, colores: colores.length ? colores : [paleta.fondo, paleta.acento + '66', (paleta.secundario || paleta.acento) + '44'] }
}

function normalizarCamara(c) {
  const punto = (q, def) => ({ x: num(q?.x, def.x), y: num(q?.y, def.y), zoom: Math.min(4, Math.max(0.5, num(q?.zoom, def.zoom))), rot: num(q?.rot, def.rot) })
  // Por defecto un empuje lento (el «dolly» constante de las referencias): 1 → 1,06.
  const desde = punto(c?.desde, { x: 0.5, y: 0.5, zoom: 1, rot: 0 })
  const hasta = punto(c?.hasta, { x: desde.x, y: desde.y, zoom: desde.zoom * 1.06, rot: desde.rot })
  return { desde, hasta, sigue: c?.sigue !== false }
}

function normalizarElemento(el, j, n, ids, errores, avisos) {
  const e = el && typeof el === 'object' ? { ...el } : {}
  const donde = `Escena ${n}, elemento ${e.id || j + 1}`
  e.id = String(e.id || `el${j + 1}`)
  if (ids.has(e.id)) errores.push(`${donde}: el id se repite en la escena.`)
  ids.add(e.id)
  if (!TIPOS_ELEMENTO.includes(e.tipo)) errores.push(`${donde}: tipo «${e.tipo}» desconocido (usa ${TIPOS_ELEMENTO.join(', ')}).`)
  if (['imagen', 'logo', 'icono', 'video'].includes(e.tipo) && !e.src) errores.push(`${donde}: un ${e.tipo} necesita «src» (un archivo de recursos/).`)
  if (e.tipo === 'texto' && !String(e.texto || '').trim()) errores.push(`${donde}: un texto necesita «texto».`)
  if (e.tipo === 'componente' && !e.nombre) errores.push(`${donde}: un componente necesita «nombre» (su archivo en flujo/componentes/).`)
  if (e.tipo === 'personaje' && !e.src && !e.poses && !e.partes && !e.boca) errores.push(`${donde}: el personaje necesita «src», «poses», «boca» o «partes».`)
  e.x = num(e.x, 0.5)
  e.y = num(e.y, 0.5)
  if (e.x < -0.5 || e.x > 1.5 || e.y < -0.5 || e.y > 1.5) avisos.push(`${donde}: está muy fuera del cuadro (x ${e.x}, y ${e.y}); las posiciones van de 0 a 1.`)
  const entra = e.entra && typeof e.entra === 'object' ? { ...e.entra } : {}
  if (entra.como && !ENTRADAS.includes(entra.como)) errores.push(`${donde}: entrada «${entra.como}» desconocida (usa ${ENTRADAS.join(', ')}).`)
  e.entra = entra
  e.acciones = (Array.isArray(e.acciones) ? e.acciones : []).map((a, k) => {
    if (!ACCIONES.includes(a?.hace)) errores.push(`${donde}, acción ${k + 1}: «${a?.hace}» desconocida (usa ${ACCIONES.join(', ')}).`)
    if (a?.en === undefined && a?.t === undefined) errores.push(`${donde}, acción ${k + 1} («${a?.hace}»): falta «en» (las palabras de la locución en que ocurre).`)
    return { ...a }
  })
  if (Array.isArray(e.hijos)) e.hijos = e.hijos.map((h, k) => normalizarElemento(h, k, n, new Set(), errores, avisos))
  return e
}

// ───────────────────────── 2. Anclar a la voz ─────────────────────────

/**
 * Pone cada cosa en el segundo en que la voz la nombra. `words` son las palabras transcritas [{text, start, end}] y
 * `total` la duración de la voz. Devuelve la partitura resuelta (tiempos absolutos) y los avisos.
 */
export function anclarPartitura(norm, words, total) {
  const escenas = norm.escenas
  const textos = escenas.map((e) => e.locucion)
  const { cuts, coverage, interpolated } = alignScenes(textos, words, total, { minCoverage: 0.5, minScene: 0.6 })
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
      const entraT = Math.max(inicio - 0.5, cuando(el.entra, inicio + 0.12 * j, `${el.id} (entra)`))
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
    return { ...e, inicio: redondear(inicio), fin: redondear(fin), elementos, hilo, lectura, transicion: e.transicion ? { ...e.transicion } : undefined }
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
    v.push([el.entra.t, el.entra.t + (el.entra.dura ?? DURA_ENTRADA[como] ?? 0.55), `${esc.id}/${el.id} entra`])
    if (el.tipo === 'contador' && !el.acciones.some((a) => a.hace === 'cuenta')) v.push([el.entra.t, el.entra.t + 1.4, `${esc.id}/${el.id} cuenta`])
    if (el.tipo === 'lista') v.push([el.entra.t, el.entra.t + 0.45 + 0.07 * (el.filas?.length ?? 0), `${esc.id}/${el.id} filas`])
    for (const a of el.acciones) if (a.hace !== 'habla') v.push([a.t, a.t + (a.dura ?? DURA_ACCION[a.hace] ?? 0.5), `${esc.id}/${el.id} ${a.hace}`])
    if (el.sale) v.push([el.sale.t, el.sale.t + (el.sale.dura ?? 0.45), `${esc.id}/${el.id} sale`])
    for (const h of el.hijos ?? []) recorrer(h, esc)
  }
  part.escenas.forEach((esc, i) => {
    for (const el of esc.elementos) recorrer(el, esc)
    if (esc.hilo) v.push([esc.hilo.t, esc.hilo.t + esc.hilo.dura, `${esc.id} hilo`])
    if (esc.transicion && part.escenas[i + 1]) v.push([esc.fin - esc.transicion.dura / 2, esc.fin + esc.transicion.dura / 2, `${esc.id} → transición ${esc.transicion.tipo}`])
  })
  return v.sort((a, b) => a[0] - b[0])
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
    if (tr.tipo === 'corte') cortes++
    if (tr.tipo === 'morph' && (!e.elementos.some((x) => x.id === tr.de) || !sig.elementos.some((x) => x.id === tr.a))) errores.push(`Escena ${i + 1} → ${i + 2}: el morph va de «${tr.de}» (escena ${i + 1}) a «${tr.a}» (escena ${i + 2}) y alguno no existe.`)
    if (['zoom', 'forma', 'hilo'].includes(tr.tipo) && tr.de && !e.elementos.some((x) => x.id === tr.de)) errores.push(`Escena ${i + 1}: la transición ${tr.tipo} nace de «${tr.de}», que no está en la escena.`)
    if (['zoom', 'forma', 'hilo', 'giro'].includes(tr.tipo) && !tr.de && !tr.a) avisos.push(`Escena ${i + 1} → ${i + 2}: la transición ${tr.tipo} no nace de ningún elemento («de»); sale del centro.`)
    if (escenas[i - 1]?.transicion?.tipo === tr.tipo && escenas[i - 2]?.transicion?.tipo === tr.tipo) avisos.push(`Escenas ${i - 1}–${i + 2}: tres transiciones «${tr.tipo}» seguidas. Varía.`)
    // Lo que se revela no puede estar vacío: algo de la escena nueva ya está cuando la transición la descubre.
    const revelada = sig.inicio + (tr.tipo === 'corte' || tr.tipo === 'color' ? 0.05 : 0.1)
    if (tr.tipo !== 'morph' && !sig.elementos.some((x) => x.entra.t <= revelada)) avisos.push(`Escena ${i + 2}: la transición la revela vacía (lo primero entra a los ${(Math.min(...sig.elementos.map((x) => x.entra.t)) - sig.inicio).toFixed(2)} s). Que un elemento ya esté: «mas»: -0.3 en su entrada, o que la transición lo traiga (morph, «a»).`)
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
  if (base) for (const r of recursos) {
    if (/^(https?:|data:)/.test(r)) { avisos.push(`El recurso «${r.slice(0, 60)}» es una URL: bájalo a recursos/ (con su crédito) para que el render no dependa de internet.`); continue }
    const ruta = isAbsolute(r) ? r : join(base, r)
    if (!existsSync(ruta)) errores.push(`Falta el recurso «${r}» (lo busqué en ${ruta}).`)
  }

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
    cortesSecos: cortes
  }
  if (metricas.eventosPorSegundo < 0.8) avisos.push(`${metricas.eventosPorSegundo} eventos por segundo: las referencias van de 1 a 2. Más acciones ancladas a palabras.`)
  if (escenas.length > 2 && metricas.organicasPorCiento < 60) avisos.push(`Solo el ${metricas.organicasPorCiento} % de las transiciones son orgánicas (morph, hilo, zoom, forma, giro, barrido, paneo, foco).`)
  return { errores, avisos, metricas, huecos }
}
