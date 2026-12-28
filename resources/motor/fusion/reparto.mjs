// Which style makes each take. The AI proposes and this code decides: what the user asked always wins, then what the
// take needs, then the proposal, then the main style. Nothing is replaced silently: every fallback leaves a notice.

/**
 * @param {object} opts
 * @param {Array<{id: string, escenaId?: string, requiere?: string[]}>} opts.tomas
 * @param {Array<{id: string, nombre?: string, formatos?: string[], capacidades?: string[], fusion?: boolean}>} opts.estilos
 *   active styles; the first one is the main style
 * @param {Array<{tomaId?: string, escenaId?: string, estiloId: string, origen?: string, motivo?: string}>} [opts.previo]
 *   current assignment: what the user chose survives a new plan
 * @param {Array<{tomaId?: string, escenaId?: string, estiloId: string, motivo?: string}>} [opts.propuesta] AI proposal
 */
export function repartir({ tomas, estilos, previo = [], propuesta = [], formato = 'vertical' }) {
  if (!estilos?.length) throw new Error('No hay estilos activos que repartir.')
  const porId = new Map(estilos.map((e) => [e.id, e]))
  const principal = estilos[0]
  const avisos = []
  const nombre = (id) => porId.get(id)?.nombre || id
  const impedimento = (estiloId, toma) => {
    const e = porId.get(estiloId)
    if (!e) return 'no está activo en este video'
    if (e.formatos?.length && !e.formatos.includes(formato)) return `no admite el formato ${formato}`
    const falta = (toma.requiere || []).filter((c) => !(e.capacidades || []).includes(c))
    return falta.length ? `no puede hacer lo que pide la toma (${falta.join(', ')})` : null
  }
  // A take-level choice beats a scene-level one.
  const elegir = (lista, toma) => lista.find((r) => r.tomaId && r.tomaId === toma.id) || lista.find((r) => !r.tomaId && r.escenaId && r.escenaId === toma.escenaId)
  const delUsuario = previo.filter((r) => r.origen === 'usuario')

  const reparto = tomas.map((toma) => {
    const base = { tomaId: toma.id, ...(toma.escenaId ? { escenaId: toma.escenaId } : {}) }
    const pedido = elegir(delUsuario, toma)
    if (pedido) {
      const no = impedimento(pedido.estiloId, toma)
      if (!no) return { ...base, estiloId: pedido.estiloId, origen: 'usuario', motivo: pedido.motivo || 'Lo elegiste tú.' }
      avisos.push({ tomaId: toma.id, estiloId: pedido.estiloId, mensaje: `Pediste ${nombre(pedido.estiloId)} en «${toma.id}», pero ${no}.` })
    }
    const idea = elegir(propuesta, toma)
    if (idea && !impedimento(idea.estiloId, toma)) return { ...base, estiloId: idea.estiloId, origen: 'ia', motivo: idea.motivo || '' }
    const apto = [principal, ...estilos.slice(1)].find((e) => !impedimento(e.id, toma))
    if (!apto) throw new Error(`Ningún estilo activo puede hacer la toma «${toma.id}».`)
    if (idea) avisos.push({ tomaId: toma.id, estiloId: idea.estiloId, mensaje: `${nombre(idea.estiloId)} ${impedimento(idea.estiloId, toma)}; «${toma.id}» usa ${nombre(apto.id)}.` })
    return { ...base, estiloId: apto.id, origen: 'ia', motivo: apto === principal ? 'Es el estilo principal.' : 'Es el que puede hacer esta toma.' }
  })
  return { reparto, avisos }
}

/** Changes the style of one take or scene on the user's request. Later plans keep it. */
export function asignar(reparto, { tomaId, escenaId, estiloId, motivo = 'Lo elegiste tú.' }) {
  let tocadas = 0
  const nuevo = reparto.map((r) => {
    if (tomaId ? r.tomaId !== tomaId : r.escenaId !== escenaId) return r
    tocadas++
    return { ...r, estiloId, origen: 'usuario', motivo }
  })
  if (!tocadas) throw new Error(`No existe ${tomaId ? `la toma «${tomaId}»` : `la escena «${escenaId}»`}.`)
  return nuevo
}
