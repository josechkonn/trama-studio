// Version 2 of a style: what the catalogue, the scene assignment and the fusion need to know about it. A version 1
// package is completed in memory and never rewritten.
export const CATEGORIAS = { motion: 'Motion graphics', animacion: 'Animación', '3d': '3D', camara: 'Con cámara', tutorial: 'Tutorial', documental: 'Documental', mixto: 'Mixto' }
export const ESTADOS = ['borrador', 'verificado']
/** MCP servers that ship with TRAMA. */
export const MCPS_TRAMA = ['sonido-trama', 'voz-trama', 'navegador-trama', 'compositor-trama', 'kit-trama', 'mesa-trama', 'creador-trama']

const CATEGORIA_DE_MOTOR = { flujo: 'motion', 'cartoon-3d': 'animacion', explicativo: '3d', documental: 'documental', 'tutorial-web': 'tutorial', 'video-propio': 'camara', 'reel-collage': 'camara', 'el-diff': 'documental' }
const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/
const CLAVE = /^[A-Z][A-Z0-9_]{1,60}$/
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const texto = (v, n) => String(v ?? '').trim().slice(0, n)
const lista = (v, n, largo) => (Array.isArray(v) ? [...new Set(v.map((x) => texto(x, largo)).filter(Boolean))].slice(0, n) : [])

/** Reads the version 2 fields. Wrong values are reported; absent ones are left out. */
export function leerCamposV2(m, problemas = []) {
  const s = {}
  if (m.categoria !== undefined) {
    if (Object.hasOwn(CATEGORIAS, m.categoria)) s.categoria = m.categoria
    else problemas.push(`Categoría no válida ("${m.categoria}"). Opciones: ${Object.keys(CATEGORIAS).join(', ')}.`)
  }
  if (m.palabrasClave !== undefined) s.palabrasClave = lista(m.palabrasClave, 12, 30)
  if (m.estado !== undefined) {
    if (ESTADOS.includes(m.estado)) s.estado = m.estado
    else problemas.push(`Estado no válido ("${m.estado}"). Opciones: ${ESTADOS.join(', ')}.`)
  }
  if (m.origen !== undefined) s.origen = texto(m.origen, 40)
  if (m.skills !== undefined) s.skills = lista(m.skills, 20, 60)
  if (m.capacidades !== undefined) s.capacidades = lista(m.capacidades, 20, 40)
  if (m.fusion !== undefined) s.fusion = Boolean(m.fusion)
  if (m.verificacion !== undefined && esObjeto(m.verificacion)) s.verificacion = { fecha: texto(m.verificacion.fecha, 40), tema: texto(m.verificacion.tema, 200), pasa: Boolean(m.verificacion.pasa), ...(m.verificacion.motivo ? { motivo: texto(m.verificacion.motivo, 400) } : {}) }
  if (m.identidad !== undefined) {
    const i = esObjeto(m.identidad) ? m.identidad : {}
    s.identidad = {}
    for (const k of ['fondo', 'texto', 'acento']) {
      if (i[k] === undefined) continue
      if (HEX.test(i[k])) s.identidad[k] = i[k].toLowerCase()
      else problemas.push(`El color "identidad.${k}" debe ser #rrggbb.`)
    }
    if (i.tipografia) s.identidad.tipografia = texto(i.tipografia, 60)
  }
  if (m.ficha !== undefined) {
    const f = esObjeto(m.ficha) ? m.ficha : {}
    s.ficha = { paraQue: texto(f.paraQue, 240), domina: lista(f.domina, 8, 60), evita: texto(f.evita, 240) }
  }
  // How a style without a built-in engine produces its own takes inside a fused video.
  if (m.produccion !== undefined) {
    const p = esObjeto(m.produccion) ? m.produccion : {}
    const script = texto(p.script, 200)
    if (!/^scripts\/[\w./-]+\.(mjs|py)$/.test(script) || script.includes('..')) problemas.push('"produccion.script" debe ser un .mjs o .py dentro de scripts/.')
    else s.produccion = { script }
  }
  return s
}

/** Fills what an older package does not say, without touching the files. */
export function completarContrato(m) {
  return {
    ...m,
    categoria: m.categoria || CATEGORIA_DE_MOTOR[m.motorBase] || 'mixto',
    palabrasClave: m.palabrasClave || [],
    estado: m.estado || 'verificado',
    identidad: m.identidad || {},
    capacidades: m.capacidades || [],
    ficha: m.ficha?.paraQue ? m.ficha : { paraQue: m.descripcion || '', domina: [], evita: '' }
  }
}

/** Validates mcps.json. A package never carries the value of a key, only its name. */
export function validarMcps(obj) {
  const problemas = []
  if (!esObjeto(obj)) return { valido: false, problemas: ['mcps.json debe ser un objeto JSON.'], mcps: [] }
  if (obj.version !== undefined && obj.version !== 1) problemas.push('"version" debe ser 1.')
  if (!Array.isArray(obj.mcps)) return { valido: false, problemas: [...problemas, '"mcps" debe ser una lista.'], mcps: [] }
  const ids = new Set(), mcps = []
  obj.mcps.forEach((x, i) => {
    const m = esObjeto(x) ? x : {}
    const quien = m.id ? `"${m.id}"` : `#${i + 1}`
    if (typeof m.id !== 'string' || !ID.test(m.id)) { problemas.push(`El MCP ${quien} necesita un id en minúsculas con guiones.`); return }
    if (ids.has(m.id)) { problemas.push(`El MCP ${quien} está repetido.`); return }
    ids.add(m.id)
    if (m.tipo === 'trama') {
      if (!MCPS_TRAMA.includes(m.id)) problemas.push(`TRAMA no incluye el MCP ${quien}.`)
      mcps.push({ id: m.id, tipo: 'trama', obligatorio: Boolean(m.obligatorio) })
      return
    }
    if (m.tipo !== 'externo') { problemas.push(`El MCP ${quien} debe ser de tipo "trama" o "externo".`); return }
    if (m.transporte !== undefined && m.transporte !== 'stdio') problemas.push(`El MCP ${quien} usa un transporte que TRAMA todavía no admite (${m.transporte}).`)
    const comando = texto(m.comando, 200)
    if (!comando) problemas.push(`El MCP ${quien} no dice qué programa ejecuta ("comando").`)
    const args = Array.isArray(m.args) ? m.args.map(String) : []
    if (m.env !== undefined) problemas.push(`El MCP ${quien} trae "env": declara solo el nombre de las claves en "secretos".`)
    const secretos = Array.isArray(m.secretos) ? m.secretos.map(String) : []
    for (const k of secretos) if (!CLAVE.test(k)) problemas.push(`El MCP ${quien} declara una clave con nombre no válido.`)
    if (['npx', 'uvx', 'bunx', 'pnpx'].includes(comando.split(/[\\/]/).pop())) {
      const paquete = args.find((a) => !a.startsWith('-'))
      if (!paquete || !/(@|==)\d+\.\d+\.\d+/.test(paquete)) problemas.push(`El MCP ${quien} debe fijar la versión exacta del paquete (por ejemplo, servidor@1.4.2).`)
    }
    const herramientas = lista(m.herramientas, 60, 80)
    if (!herramientas.length) problemas.push(`El MCP ${quien} debe listar las herramientas que usa el estilo.`)
    mcps.push({ id: m.id, tipo: 'externo', transporte: 'stdio', comando, args, secretos, herramientas, obligatorio: Boolean(m.obligatorio), ...(m.paraQue ? { paraQue: texto(m.paraQue, 200) } : {}) })
  })
  return { valido: !problemas.length, problemas, mcps }
}
