// What happens when two styles compete for the same thing. Deterministic rules: no AI and no "last one wins".
const estable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
const seguro = (s) => String(s).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')

/**
 * Joins the MCP servers of every active style. Same name and same configuration: one shared server. Same name and
 * different configuration: each style keeps its own under `<style>__<name>`.
 * @param {Array<{estiloId: string, servidores: Record<string, object>}>} grupos
 */
export function resolverMcps(grupos) {
  const porNombre = new Map()
  for (const { estiloId, servidores } of grupos) {
    for (const [nombre, config] of Object.entries(servidores || {})) {
      if (!porNombre.has(nombre)) porNombre.set(nombre, [])
      porNombre.get(nombre).push({ estiloId, config, huella: estable(config) })
    }
  }
  const servidores = {}, porEstilo = {}, conflictos = []
  const anotar = (estiloId, original, final) => { (porEstilo[estiloId] ||= {})[original] = final }
  for (const [nombre, usos] of porNombre) {
    if (new Set(usos.map((u) => u.huella)).size === 1) {
      servidores[nombre] = usos[0].config
      for (const u of usos) anotar(u.estiloId, nombre, nombre)
      continue
    }
    for (const u of usos) {
      const final = `${seguro(u.estiloId)}__${nombre}`
      if (final in servidores || porNombre.has(final)) throw new Error(`Dos herramientas acabarían con el mismo nombre: ${final}.`)
      servidores[final] = u.config
      anotar(u.estiloId, nombre, final)
    }
    conflictos.push({ recurso: 'mcp', nombre, estilos: usos.map((u) => u.estiloId), regla: 'Configuraciones distintas: cada estilo usa la suya.' })
  }
  return { servidores, porEstilo, conflictos }
}

/** What is common to the whole video comes from the main style; the project can override it. */
export function resolverComun({ estilos, proyecto = {} }) {
  const [principal, ...resto] = estilos
  if (!principal) throw new Error('No hay estilo principal.')
  const comun = {}, conflictos = []
  for (const clave of ['voz', 'subtitulos', 'color', 'musica']) {
    comun[clave] = proyecto[clave] ?? principal.comun?.[clave] ?? null
    const otros = resto.filter((e) => e.comun?.[clave] != null && estable(e.comun[clave]) !== estable(comun[clave]))
    if (otros.length) conflictos.push({ recurso: clave, estilos: [principal.id, ...otros.map((e) => e.id)], regla: proyecto[clave] != null ? 'Manda lo que pediste para este video.' : `Manda el estilo principal (${principal.id}).` })
  }
  return { principal: principal.id, ...comun, conflictos }
}
