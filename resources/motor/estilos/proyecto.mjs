// The styles of a project. Pure module: the studio (Vite) and the server share exactly the same rules.
// `estilos` is the truth, main style first. `estilo`, `estiloPropioId` and `estiloUsuarioId` are derived only here.

export const refPaquete = (id) => `paquete:${id}`
export const refVisual = (id) => `visual:${id}`
/** 'paquete:cine-director' → { clase: 'paquete', id: 'cine-director' } */
export function partirRef(ref) {
  const m = /^(paquete|visual):(.+)$/.exec(String(ref))
  return m ? { clase: m[1], id: m[2] } : { clase: 'fabrica', id: String(ref) }
}

/** The styles a project made before this version had. A free project has none. */
export function estilosDeLegado(p) {
  if (p.estiloUsuarioId) return [{ id: refPaquete(p.estiloUsuarioId) }]
  if (p.estiloPropioId && p.estilo === 'motion-flujo') return [{ id: refVisual(p.estiloPropioId) }]
  return !p.estilo || p.estilo === 'libre' ? [] : [{ id: p.estilo }]
}

export const estilosDe = (p) => (Array.isArray(p.estilos) ? p.estilos : estilosDeLegado(p))

/** Old fields for the code that still reads them. `motorDe(ref)` gives the engine of a package. */
export function derivarLegado(estilos, motorDe = () => 'libre') {
  const principal = estilos[0]
  if (!principal) return { estilo: 'libre', estiloPropioId: undefined, estiloUsuarioId: undefined }
  const { clase, id } = partirRef(principal.id)
  if (clase === 'visual') return { estilo: 'motion-flujo', estiloPropioId: id, estiloUsuarioId: undefined }
  if (clase === 'paquete') return { estilo: motorDe(principal.id) || 'libre', estiloPropioId: undefined, estiloUsuarioId: id }
  return { estilo: id, estiloPropioId: undefined, estiloUsuarioId: undefined }
}

/** Opens a project of any version. Nothing of the old fields is removed. */
export function migrarProyecto(p) {
  return Array.isArray(p.estilos) ? p : { ...p, estilos: estilosDeLegado(p) }
}

export function alternarEstilo(estilos, ref, version) {
  return estilos.some((e) => e.id === ref) ? estilos.filter((e) => e.id !== ref) : [...estilos, version ? { id: ref, version } : { id: ref }]
}

export function hacerPrincipal(estilos, ref) {
  const e = estilos.find((x) => x.id === ref)
  return e ? [e, ...estilos.filter((x) => x.id !== ref)] : estilos
}

const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Search by name, keyword, category or description. Every word must appear; a name match goes first. */
export function buscarEstilos(catalogo, consulta) {
  const palabras = plano(consulta).split(/\s+/).filter(Boolean)
  if (!palabras.length) return catalogo
  return catalogo.map((e) => {
    const nombre = plano(e.nombre), todo = plano([e.nombre, e.categoria, ...(e.palabrasClave || []), e.descripcion].join(' '))
    if (!palabras.every((w) => todo.includes(w))) return null
    return { e, puntos: nombre.startsWith(palabras[0]) ? 0 : nombre.includes(palabras[0]) ? 1 : (e.palabrasClave || []).some((k) => plano(k).startsWith(palabras[0])) ? 2 : 3 }
  }).filter(Boolean).sort((a, b) => a.puntos - b.puntos).map((x) => x.e)
}

/** Up to `n` styles that fit what the user wrote, by their keywords. Empty when nothing really matches. */
export function sugerirEstilos(catalogo, texto, n = 3) {
  const dicho = new Set(plano(texto).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 3).map((w) => w.slice(0, 6)))
  if (!dicho.size) return []
  return catalogo.map((e) => ({ e, p: [...(e.palabrasClave || []), e.nombre].filter((k) => plano(k).split(/\s+/).some((w) => w.length > 3 && dicho.has(w.slice(0, 6)))).length }))
    .filter((x) => x.p).sort((a, b) => b.p - a.p).slice(0, n).map((x) => x.e)
}

/** Styles named with @ in a message: "la escena 3 en @Cartoon". The longest name wins. */
export function mencionesDe(catalogo, texto) {
  const t = plano(texto), vistos = new Set()
  for (const m of t.matchAll(/@([a-z0-9ñ][^@\n]*)/g)) {
    const candidatos = catalogo.filter((e) => m[1].startsWith(plano(e.nombre)) || (m[1].split(/[\s,.;:!?]/)[0].length > 2 && plano(e.nombre).startsWith(m[1].split(/[\s,.;:!?]/)[0])))
    candidatos.sort((a, b) => (m[1].startsWith(plano(b.nombre)) ? b.nombre.length : 0) - (m[1].startsWith(plano(a.nombre)) ? a.nombre.length : 0))
    if (candidatos[0]) vistos.add(candidatos[0].ref)
  }
  return [...vistos]
}
