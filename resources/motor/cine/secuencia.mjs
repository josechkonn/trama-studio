// The plan of a film in sequence (cine/secuencia.json). A take is one continuous shot made of clips: each clip starts on the
// real last frame of the previous one, and only a new take (a cut) starts on its own key image. No disk, no network here.
import { revisarFuente, revisarLuz } from '../luz.mjs'
import { createHash } from 'node:crypto'
import { colocarVoces, duraDicho } from './voz.mjs'
import { personajeDe } from './comprobar-voz.mjs'
import { MODELO_FLOW, MODELOS, clipDeFlow, modeloConocido } from '../omni/costos.mjs'
import { MELODIAS } from './melodia.mjs'
import { esLugar } from './comprobar-personajes.mjs'
import { revisarDireccion } from './direccion.mjs'

export const FPS = 24
export const ANIMOS = ['tenso', ...Object.keys(MELODIAS)]
/** impacto, golpe and relampago also change the picture; the others are only heard. */
export const TIPOS = ['impacto', 'golpe', 'aire', 'latigazo', 'subida', 'relampago', 'ola', 'metal', 'latido', 'alas', 'apagon']
export const MUSICAS = ['original', 'biblioteca', 'ninguna']
export const ACABADOS = ['pelicula', 'limpio', 'calido', 'noir']
export const AJUSTES = ['grano', 'halos', 'vineta', 'camara', 'destellos']
const VEO = MODELOS.find((m) => /^veo/i.test(m.nombre)).nombre
/** off: heard over the picture; camara: someone in the picture says it, and the clip brings it. */
export const QUIENES = ['off', 'camara']
const ID = /^[A-Za-z0-9][\w-]{0,30}$/
const lista = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])
const dicho = (v) => typeof v === 'string' && v.trim().length > 0

/** The lines of a kind, as they were written. */
export const vocesDe = (plan, quien) => lista(plan?.voces).filter((v) => (v.quien || 'off') === quien)

/** «lento» is one stretch [start, end] or several. */
export const lentosDe = (v) => (Array.isArray(v?.[0]) ? v : v ? [v] : [])

const rangosDe = (v) => (Array.isArray(v) ? v.filter((r) => Array.isArray(r) && r[1] > r[0]) : [])

/** Every clip in order, with where it starts and ends. `previo`: the clip whose last frame it starts on. */
export function pasosDe(plan) {
  // `unida`: the image that opens this take is where the clip before it ends, so nobody sees a cut there.
  return lista(plan?.tomas).flatMap((toma, n, tomas) => lista(toma.tramos).map((t, i, todos) => ({
    id: t.id, toma: toma.id, previo: i ? todos[i - 1].id : null, desde: i ? null : toma.desde || null, hasta: t.hasta || null, referencias: Array.isArray(toma.referencias) ? toma.referencias : null,
    segundos: Number(t.segundos), prompt: t.prompt, luz: t.luz, version: t.version || 1, modelo: t.modelo === 'veo' ? VEO : MODELO_FLOW,
    unida: !i && n > 0 && toma.unida === true, sigue: i < todos.length - 1, usar: t.usar, ritmo: t.ritmo, tapar: t.tapar, lento: t.lento, parpadeo: rangosDe(t.parpadeo), paso: t.paso, dice: vocesDe(plan, 'camara').filter((v) => v.tramo === t.id), decorado: [toma.decorado, plan.decorado].find(dicho) || ''
  })))
}

export function revisarSecuencia(plan) {
  if (!plan || typeof plan !== 'object') return { errores: ['cine/secuencia.json no existe o no es un JSON válido.'], avisos: [] }
  const errores = [], avisos = []
  const ids = (cosas, que) => {
    const vistos = new Set()
    for (const c of cosas) {
      if (!ID.test(String(c.id || ''))) errores.push(`El id de ${que} «${c.id ?? ''}» lleva solo letras, números, guiones y guion bajo.`)
      else if (vistos.has(String(c.id).toLowerCase())) errores.push(`El id «${c.id}» de ${que} está repetido.`)
      vistos.add(String(c.id).toLowerCase())
    }
  }
  for (const [k, que] of [['look', 'el aspecto de la película'], ['reparto', 'quién sale y cómo es']]) if (!dicho(plan[k])) errores.push(`Falta «${k}»: ${que}, en inglés.`)
  const claves = lista(plan.claves), tomas = lista(plan.tomas), pasos = pasosDe(plan)
  if (!tomas.length) errores.push('Hace falta al menos una toma.')
  ids(claves, 'clave'); ids(tomas, 'toma'); ids(pasos, 'tramo')
  for (const c of claves) errores.push(...revisarFuente(c))
  for (const c of claves) if (!dicho(c.descripcion)) errores.push(`La clave «${c.id}» no dice qué se ve («descripcion», en inglés).`)
  const existe = (id, quien) => { if (id && !claves.some((c) => c.id === id)) errores.push(`${quien} usa la clave «${id}», que no está en «claves».`) }
  for (const toma of tomas) {
    const tramos = lista(toma.tramos)
    if (!tramos.length) errores.push(`La toma ${toma.id} no tiene tramos.`)
    existe(toma.desde, `La toma ${toma.id}`)
    if (toma.unida !== undefined && (typeof toma.unida !== 'boolean' || (toma.unida && (toma === tomas[0] || !toma.desde)))) errores.push(`La toma ${toma.id}: «unida» es true cuando su «desde» es la misma imagen en la que termina la toma anterior; la primera no la lleva.`)
    if (toma.referencias !== undefined) {
      const r = toma.referencias
      if (!Array.isArray(r) || r.length < 2 || r.length > 3 || toma.desde || tramos.length > 1 || tramos.some((t) => t.hasta || t.modelo === 'veo')) errores.push(`La toma ${toma.id}: «referencias» son 2 o 3 claves (cómo empieza, los personajes de frente, cómo termina) para una escena entera en un solo clip: sin «desde», sin «hasta» y con un solo tramo.`)
      else r.forEach((id) => existe(id, `La toma ${toma.id}`))
    } else if (!toma.desde && tramos[0]?.modelo !== 'veo') errores.push(`La toma ${toma.id} necesita «desde»: la clave con la que empieza tras el corte.`)
    tramos.forEach((t, i) => {
      const quien = `El tramo ${t.id}`
      existe(t.hasta, quien)
      if (t.desde) errores.push(`${quien} no lleva «desde»: ${i ? 'empieza en el último cuadro del tramo anterior' : 'va en la toma'}.`)
      if (!dicho(t.prompt)) errores.push(`${quien} no tiene prompt.`)
      else if (t.prompt.length > 4500) errores.push(`El prompt del tramo ${t.id} pasa de 4500 caracteres.`)
      const libre = t.modelo === 'veo'
      if (t.modelo && !['veo', 'omni'].includes(t.modelo)) errores.push(`${quien}: «modelo» es omni o veo.`)
      if (libre && (toma.desde || t.hasta || tramos.length > 1)) errores.push(`${quien}: Veo solo hace planos libres, solos en su toma y sin claves. Para una secuencia usa Omni.`)
      if (!Number.isInteger(t.segundos) || t.segundos < 3 || t.segundos > (libre ? 8 : t.hasta ? 10 : 15)) errores.push(`${quien} dura de 3 a ${libre ? 8 : t.hasta ? 10 : 15} segundos enteros.`)
      if (t.usar !== undefined && !(Array.isArray(t.usar) && t.usar.length === 2 && t.usar.every(Number.isFinite) && t.usar[0] >= 0 && t.usar[1] - t.usar[0] >= 0.5 && t.usar[1] <= (libre ? 8 : t.segundos))) errores.push(`${quien}: «usar» es [inicio, fin] en segundos del clip, medio segundo como mínimo.`)
      if (t.usar && i < tramos.length - 1 && t.usar[1] < t.segundos) errores.push(`${quien}: el siguiente continúa desde su último cuadro, así que «usar» no puede cortarle el final.`)
      if (t.usar && i && t.usar[0] > 0) errores.push(`${quien}: continúa al anterior, así que «usar» no puede cortarle el principio.`)
      if (t.tapar !== undefined && !(Array.isArray(t.tapar) && t.tapar.every((x) => x > 0 && x < t.segundos))) errores.push(`${quien}: «tapar» es una lista de segundos dentro del tramo.`)
      if (t.lento !== undefined && !(Array.isArray(t.lento) && t.lento.length && lentosDe(t.lento).every((x, k, todos) => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) && x[0] >= (todos[k - 1]?.[1] ?? 0) && x[1] - x[0] >= 0.25 && x[1] <= t.segundos))) errores.push(`${quien}: «lento» es [inicio, fin] en segundos del clip, o varios en orden; esa parte va a media velocidad.`)
      if (t.encuadre !== undefined && !(Array.isArray(t.encuadre) && t.encuadre.every((e) => e && e.en >= 0 && e.en <= t.segundos && (e.zoom ?? 1) >= 1 && (e.zoom ?? 1) <= 1.6 && [e.x ?? 0.5, e.y ?? 0.5].every((v) => v >= 0 && v <= 1)))) errores.push(`${quien}: «encuadre» es una lista de { en, zoom (1 a 1.6), x, y (0 a 1) }.`)
      if (t.ritmo && !['natural', 'pausa'].includes(t.ritmo)) errores.push(`${quien}: «ritmo» solo puede ser pausa.`)
    })
  }
  for (const e of lista(plan.eventos)) {
    const p = pasos.find((x) => x.id === e.tramo)
    if (!p || !TIPOS.includes(e.tipo) || !(e.en >= 0 && e.en <= p.segundos)) errores.push(`Hay un evento mal puesto (${JSON.stringify(e).slice(0, 90)}): lleva «tramo», «en» (segundo del clip) y «tipo» (${TIPOS.join(' o ')}).`)
  }
  for (const v of lista(plan.voces)) {
    const p = pasos.find((x) => x.id === v.tramo), frase = `La frase «${String(v.texto || '').slice(0, 50)}»`
    if (!p || !dicho(v.texto) || !QUIENES.includes(v.quien || 'off') || !(v.en >= 0 && v.en < p.segundos)) { errores.push(`Hay una frase mal puesta en «voces» (${JSON.stringify(v).slice(0, 90)}): lleva «tramo», «en» (segundo del clip), «texto» y «quien» (${QUIENES.join(' o ')}).`); continue }
    if (v.quien !== 'camara') continue
    if (duraDicho(v.texto) > (estira(p, p.segundos * FPS) - estira(p, Math.round(v.en * FPS))) / FPS + 0.5) errores.push(`${frase} no cabe en el tramo ${p.id}: acórtala o dale más segundos.`)
    if (p.lento || p.usar) errores.push(`${frase} se dice a cámara: el tramo ${p.id} no puede llevar «lento» ni «usar», cortarían la voz.`)
  }
  // Each clip is generated on its own: the same person only sounds the same when every clip gets the same description.
  const aCamara = vocesDe(plan, 'camara').filter((v) => dicho(v.texto))
  if (aCamara.length > 1 && aCamara.some((v) => !dicho(v.personaje) || !dicho(v.voz))) errores.push('Con varias frases a cámara, cada una lleva «personaje» y «voz» (su descripción en inglés).')
  else for (const [quien, suyas] of Map.groupBy(aCamara, personajeDe)) {
    if (new Set(suyas.map((v) => v.voz?.trim())).size > 1) errores.push(`«${quien}» tiene varias descripciones de «voz»: usa exactamente la misma en todas sus frases.`)
    if (vocesDe(plan, 'off').some((v) => dicho(v.personaje) && personajeDe(v) === quien)) errores.push(`«${quien}» habla en off y a cámara: sonaría con dos voces. Pon todas sus frases de una sola forma.`)
  }
  if (plan.voces !== undefined && !Array.isArray(plan.voces)) errores.push('«voces» es una lista de frases; [] si la escena es muda.')
  if (plan.subtitulos !== undefined && typeof plan.subtitulos !== 'boolean') errores.push('«subtitulos» es true o false.')
  if (!errores.length && vocesDe(plan, 'off').length) {
    const l = lineaDeTiempo(plan, (id) => pasos.find((p) => p.id === id).segundos * FPS)
    if (!colocarVoces(l.voces.map((v) => ({ ...v, dura: duraDicho(v.texto) })), l.total)) errores.push(`Las frases de «voces» no caben en ${l.total.toFixed(1)} s: quita palabras (unas ${Math.floor(l.total * 2.3)} como mucho).`)
  }
  if (plan.animo && !ANIMOS.includes(plan.animo)) errores.push(`«animo» es ${ANIMOS.join(' o ')}.`)
  if (plan.musica && !MUSICAS.includes(plan.musica)) errores.push(`«musica» es ${MUSICAS.join(', ')}.`)
  const a = plan.acabado || {}
  if (a.estilo && !ACABADOS.includes(a.estilo)) errores.push(`«acabado.estilo» es ${ACABADOS.join(', ')}.`)
  for (const k of AJUSTES) if (a[k] !== undefined && !(a[k] >= 0 && a[k] <= 2)) errores.push(`«acabado.${k}» va de 0 (nada) a 2 (el doble); 1 es lo normal.`)
  if (a.barras !== undefined && typeof a.barras !== 'boolean') errores.push('«acabado.barras» es true (formato de cine 2.39) o false.')
  if (claves.length > 1 && pasos.every((p) => !p.decorado)) avisos.push('Falta «decorado»: qué objetos hay en el lugar, cuántos y dónde. Sin él, el fondo cambia de un clip a otro.')
  if (plan.musica !== 'ninguna' && !dicho(plan.musicaPorque)) avisos.push('Falta «musicaPorque»: de dónde sale la música (lo que pidió el usuario, la referencia que escuchaste o el ánimo de la historia).')
  if ((plan.musica || 'original') === 'original' && !plan.animo) avisos.push(`Falta «animo» (${ANIMOS.join(', ')}): sin él suena tensa.`)
  if (plan.originales !== undefined && (!Array.isArray(plan.originales) || [true, false].some((l) => plan.originales.filter((o) => esLugar(o) === l).length > 3) || plan.originales.some((o) => !dicho(o?.quien) || !dicho(o?.imagen) || !['personaje', 'lugar', 'objeto'].includes(o.tipo ?? 'personaje')))) errores.push('«originales» lleva hasta 3 personajes y hasta 3 lugares u objetos, cada uno con «quien» (en inglés), «imagen» (archivo del proyecto) y «tipo»: personaje, lugar u objeto.')
  else if (lista(plan.originales).length && !plan.originales.some((o) => o.tipo === 'lugar')) avisos.push('Los personajes son conocidos y falta el lugar original: busca con buscar_imagenes cómo es de verdad ese sitio, por fuera y por dentro, guárdalo y ponlo en «originales» con tipo «lugar». Si el lugar es inventado, díselo al usuario.')
  for (const p of pasos) {
    if (p.paso !== undefined && !(Array.isArray(p.paso) && p.paso[0] >= 0 && p.paso[1] > p.paso[0] && p.paso[1] <= p.segundos)) errores.push(`«paso» del tramo ${p.id} es [inicio, fin] en segundos del clip: mientras se camina.`)
    if (p.parpadeo.some(([a, b]) => a < 0 || b > p.segundos) || p.parpadeo.reduce((s, [a, b]) => s + b - a, 0) > p.segundos / 2) errores.push(`«parpadeo» del tramo ${p.id} es una lista de [inicio, fin] en segundos del clip, y quita como mucho la mitad.`)
    if (p.parpadeo.length && (p.dice.length || p.lento)) errores.push(`El tramo ${p.id} no puede llevar «parpadeo» con «lento» ni con una frase a cámara.`)
  }
  const luz = revisarLuz(plan)
  errores.push(...luz.errores); avisos.push(...luz.avisos)
  const direccion = revisarDireccion(plan, tomas.flatMap((t) => lista(t.tramos)))
  errores.push(...direccion.errores); avisos.push(...direccion.avisos)
  // Reaching the image that opens the next joined take is what makes that join invisible.
  const forzados = pasos.filter((p, i) => p.hasta && !(pasos[i + 1]?.unida && pasos[i + 1].desde === p.hasta)).length
  if (forzados) avisos.push(`${forzados} ${forzados === 1 ? 'tramo obliga' : 'tramos obligan'} al modelo a llegar a una imagen pintada aparte («hasta»): es lo que más rompe la continuidad (funde una imagen con otra, los objetos saltan). Quítalo y cuenta la acción en el prompt, salvo que las dos imágenes tengan la misma cámara y el mismo sitio de cada objeto.`)
  const cortes = tomas.slice(1).filter((t) => t.unida !== true), ojos = tomas.slice(1).filter((t) => t.parpadeo === true).length + pasos.reduce((n, p) => n + p.parpadeo.length, 0)
  const aLaVista = cortes.some((t) => t.parpadeo !== true)
  if (ojos) avisos.push(`Hay ${ojos} ${ojos === 1 ? 'parpadeo' : 'parpadeos'}: interrumpe la toma. Es la última opción: antes, une con un clip puente («unida») o cambia de encuadre o de cámara con motivo.`)
  if (aLaVista) avisos.push(`Hay ${cortes.length} ${cortes.length === 1 ? 'corte' : 'cortes'}. Si todo pasa en el mismo lugar y momento, hazlo en una sola toma: así se ve como una escena.`)
  const usadas = new Set([...tomas.flatMap((t) => [t.desde, ...(Array.isArray(t.referencias) ? t.referencias : [])]), ...pasos.map((p) => p.hasta)])
  for (const c of claves) if (!usadas.has(c.id)) avisos.push(`La clave «${c.id}» no se usa en ningún tramo.`)
  if (aLaVista && Array.isArray(plan.tomas) && plan.tomas.length > 1 && plan.tomas.every((t) => t?.tramos?.length === 1 && !t.unida)) avisos.push('Ningún clip continúa al anterior: cada uno es una toma nueva. Une en una sola toma la acción que sigue en el mismo lugar, salvo que el usuario pidiera planos sueltos.')
  return { errores, avisos }
}

/** Clips that are missing or no longer match the plan. `clips`: { [id]: { firma } }; `shaClave(id)`: digest of a key image. */
export function pendientesDe(plan, clips = {}, shaClave = () => '', formato = 'horizontal') {
  const firmas = {}
  return pasosDe(plan).map((p) => {
    // The previous signature is part of this one: whatever changes before a clip changes the frame it starts on.
    const datos = [p.prompt, p.segundos, p.modelo, p.version, formato, plan.look, p.previo ? firmas[p.previo] : p.desde && shaClave(p.desde), p.hasta && shaClave(p.hasta), !p.previo && !p.desde && plan.reparto, ...(p.referencias ? [p.referencias.map(shaClave)] : []), ...(p.decorado ? [p.decorado] : []), ...(p.dice.length ? [p.dice] : []), ...(plan.iluminacion ? [plan.iluminacion, p.luz || ''] : [])]
    firmas[p.id] = createHash('sha256').update(JSON.stringify(datos)).digest('hex').slice(0, 16)
    return { ...p, firma: firmas[p.id] }
  }).filter((p) => clips[p.id]?.firma !== p.firma)
}

/** Credits of Flow for these clips, at the price of a free account. Above 10 s only an account with a plan can make them. */
export const costeDePasos = (pasos) => pasos.reduce((s, p) => s + (clipDeFlow(modeloConocido(p.modelo), { segundos: p.segundos, plan: p.segundos > 10 ? 'pro' : 'gratis' }).creditos || 0), 0)

const largo = ([a, b, paso]) => Math.floor((b - a) / paso) + 1

/** A run of frames as [first, last, step] ranges, which is what the filter reads. */
const enRangos = (f) => f.reduce((r, x) => {
  const u = r.at(-1)
  if (u && (u[0] === u[1] || x - u[1] === u[2])) { u[2] = x - u[1]; u[1] = x } else r.push([x, x, 1])
  return r
}, [])

/**
 * The frames of a clip without the hold around its joins: the model reaches the end pose early and freezes, and the next clip
 * starts from rest. There, frames are skipped until the picture has moved enough (three at a time at most, so a beat is still a beat).
 */
function sinPausa(mueve, ini, fin, entra, sale, lento) {
  const piso = 0.7 * [...mueve].sort((a, b) => a - b)[Math.floor(mueve.length * 0.75)], f = [ini]
  while (f.at(-1) < fin) {
    const x = f.at(-1), junto = !lento.some(([a, b]) => x >= a && x < b) && ((entra && x < ini + 20) || (sale && x > fin - 36))
    let paso = 1
    for (let m = mueve[x] ?? 0; junto && m < piso && paso < 3 && x + paso < fin; paso++) m += mueve[x + paso] ?? 0
    f.push(x + paso)
  }
  return enRangos(f)
}

/** Frames where the picture jumps: a cut that the model made on its own inside the clip. */
const saltosDe = (mueve) => mueve.flatMap((m, i) => {
  const cerca = [...mueve.slice(Math.max(0, i - 6), i), ...mueve.slice(i + 1, i + 7)].sort((a, b) => a - b)
  return m > 8 && m > 4 * (cerca[Math.floor(cerca.length / 2)] ?? m) ? [i + 1] : []
})

/** Frame of a clip once its slow part plays at half speed. */
const estira = (p, f) => lentosDe(p.lento).reduce((s, [a, b]) => s + Math.max(0, Math.min(f, Math.round(b * FPS)) - Math.round(a * FPS)), f)

/**
 * Which frames of each clip are used and when they play. Between two clips of a take the first two frames repeat the join and
 * are left out, and the hold around it is skipped («ritmo»: pausa = keep it). `mueveDe(id)`: how much each frame moves from
 * the one before; without it (nothing generated yet) the length is an estimate.
 */
export function lineaDeTiempo(plan, cuadrosDe, mueveDe = () => null, quitaDe = () => 0) {
  const pasos = pasosDe(plan), planos = {}
  // Joined takes are one shot on screen: the framing travels through all of them.
  for (const p of pasos) planos[p.toma] ??= p.unida ? Object.values(planos).at(-1) : p.toma
  let cuadro = 0
  const tramos = pasos.map((p, i) => {
    const n = estira(p, cuadrosDe(p.id))
    // In a joined take every frame plays: skipping some would hurry the snow, the smoke or the water.
    const ini = p.previo ? 2 : p.usar ? estira(p, Math.round(p.usar[0] * FPS)) : p.unida ? 1 : 0
    const fin = Math.min(n - 1, p.usar ? estira(p, Math.round(p.usar[1] * FPS)) - 1 : n - 1) - quitaDe(p.id)
    const antes = p.previo && pasos[i - 1], mueve = mueveDe(p.id)
    // Measured motion already leaves what moves alone, so «natural» only counts while the length is an estimate.
    // Skipping frames would also take the lips away from the words.
    const deja = (x) => x.ritmo === 'pausa' || x.dice.length > 0 || (!mueve && x.ritmo === 'natural')
    const entra = antes?.hasta && !deja(antes) && !deja(p) ? 12 : 0
    const sale = p.sigue && p.hasta && !deja(p) ? 24 : 0
    const enteros = mueve && (entra || sale) ? sinPausa(mueve, ini, fin, entra, sale, lentosDe(p.lento).map((r) => r.map((x) => estira(p, Math.round(x * FPS))))) : [...(entra ? [[ini, ini + entra - 1, 2]] : []), [ini + entra, fin - sale, 1], ...(sale ? [[fin - sale + 1, fin, 2]] : [])].filter(([a, b]) => b >= a)
    // A blink takes out a stretch of the clip: the lids close on what comes before it and open on what comes after.
    const tapados = p.parpadeo.map(([a, b]) => [Math.round(a * FPS), Math.round(b * FPS)]), visto = (f) => !tapados.some(([a, b]) => f >= a && f < b)
    const rangos = tapados.length ? enRangos(enteros.flatMap(([a, b, paso]) => Array.from({ length: largo([a, b, paso]) }, (_, k) => a + k * paso)).filter(visto)) : enteros
    if (!rangos.length) rangos.push([ini, ini, 1])
    const t = { id: p.id, toma: p.toma, plano: planos[p.toma], corte: !p.previo && !p.unida && i > 0, rangos, cuadros: rangos.reduce((s, r) => s + largo(r), 0), t0: cuadro / FPS, ...(quitaDe(p.id) ? { quita: quitaDe(p.id) } : {}) }
    cuadro += t.cuadros
    return t
  })
  const momento = ({ tramo, en, cuadro: exacto }) => {
    const t = tramos.find((x) => x.id === tramo), f = exacto ?? estira(pasos.find((x) => x.id === tramo), Math.round(en * FPS))
    let pasados = 0
    for (const r of t.rangos) {
      if (f <= r[1]) return t.t0 + (pasados + Math.max(0, Math.floor((f - r[0]) / r[2]))) / FPS
      pasados += largo(r)
    }
    return t.t0 + (t.cuadros - 1) / FPS
  }
  const dentro = (id, f) => { const r = tramos.find((t) => t.id === id).rangos; return f > r[0][0] && f <= r.at(-1)[1] }
  return {
    tramos, total: cuadro / FPS,
    parpadeos: [...pasos.flatMap((p) => p.parpadeo.map(([a]) => momento({ tramo: p.id, en: a }))), ...lista(plan.tomas).slice(1).filter((x) => x.parpadeo && lista(x.tramos).length).map((x) => { const i = tramos.findIndex((t) => t.toma === x.id); return tramos[i].t0 + (tramos[i - 1]?.quita || 0) / 2 / FPS })].sort((a, b) => a - b),
    pasos: pasos.filter((p) => Array.isArray(p.paso)).map((p) => [momento({ tramo: p.id, en: p.paso[0] }), momento({ tramo: p.id, en: p.paso[1] })]),
    saltos: pasos.flatMap((p) => [...saltosDe(mueveDe(p.id) || []).filter((f) => dentro(p.id, f) && !p.parpadeo.some(([a, b]) => f >= a * FPS - 1 && f <= b * FPS + 1)).map((f) => ({ tramo: p.id, t: momento({ tramo: p.id, cuadro: f }) })), ...(p.tapar || []).map((en) => ({ tramo: p.id, t: momento({ tramo: p.id, en }), pedido: true }))]), encuadres: lista(plan.tomas).flatMap((toma) => lista(toma.tramos).flatMap((t) => lista(t.encuadre).map((e) => ({ toma: planos[toma.id], t: momento({ tramo: t.id, en: e.en }), zoom: e.zoom ?? 1, x: e.x ?? 0.5, y: e.y ?? 0.5 })))).sort((a, b) => a.t - b.t), cortes: tramos.filter((t) => t.corte).map((t) => t.t0),
    voces: vocesDe(plan, 'off').map((v) => ({ ...v, t: momento(v) })).sort((a, b) => a.t - b.t),
    eventos: lista(plan.eventos).map((e) => ({ tipo: e.tipo, t: momento(e), ...(e.vol === undefined ? {} : { vol: e.vol }) })).sort((a, b) => a.t - b.t)
  }
}
