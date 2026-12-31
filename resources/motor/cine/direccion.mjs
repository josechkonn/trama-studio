// The direction of a film («direccion» in cine/secuencia.json): where each clip happens, what it changes, what the hands do.
// It never reaches Flow nor the price: it is there so that a flat scene is noticed before it is paid.
export const MIRADAS = ['primera-persona', 'testigo']
const dicho = (v) => typeof v === 'string' && v.trim().length > 0
const objeto = (v) => v && typeof v === 'object' && !Array.isArray(v)
const sinManos = (d) => /^no\b/i.test(d.manos.trim())
/** From this length on, one place and nothing planted leave the scene flat. */
const LARGA = 12

/** `tramos`: every clip in order, as written in the plan. */
export function revisarDireccion(plan, tramos) {
  const errores = [], avisos = [], d = plan.direccion
  if (d === undefined) return { errores, avisos: ['Falta «direccion» (skill direccion-cine): la historia en una frase, desde qué mirada, los lugares que se recorren y, en cada tramo, qué cambia y qué hacen las manos.'] }
  if (!objeto(d) || !dicho(d.historia) || !Array.isArray(d.lugares) || !d.lugares.length || !d.lugares.every(dicho)) return { errores: ['«direccion» lleva «historia» (una frase), «mirada» y «lugares» (la lista de sitios que se recorren).'], avisos }
  if (!MIRADAS.includes(d.mirada)) errores.push(`«direccion.mirada» es ${MIRADAS.join(' o ')}.`)
  const ojos = d.mirada === 'primera-persona', orden = new Map(tramos.map((t, i) => [t.id, i]))
  for (const t of tramos) {
    const x = t.direccion
    if (!objeto(x) || !dicho(x.lugar) || !dicho(x.cambia)) { errores.push(`El tramo ${t.id} necesita «direccion» con «lugar» y «cambia»: qué sabe o siente quien mira que no sabía antes.`); continue }
    if (!d.lugares.includes(x.lugar)) errores.push(`El tramo ${t.id} pasa en «${x.lugar}», que no está en «direccion.lugares».`)
    if (ojos && !dicho(x.manos)) errores.push(`El tramo ${t.id} es primera persona: di en «direccion.manos» qué hacen, o «no: el motivo».`)
  }
  const siembra = d.siembra ?? []
  if (!Array.isArray(siembra) || siembra.some((s) => !dicho(s?.objeto) || !orden.has(s.aparece) || !orden.has(s.vuelve) || orden.get(s.aparece) >= orden.get(s.vuelve))) errores.push('«direccion.siembra» es una lista de { objeto, aparece, vuelve }: dos tramos que existen, y vuelve después de aparecer.')
  const logica = d.logica
  if (logica !== undefined && (!Array.isArray(logica) || logica.some((l) => !['objeto', 'origen', 'mueve', 'porque'].every((k) => dicho(l?.[k]))))) errores.push('«direccion.logica» es una lista de { objeto, origen, mueve, porque }: dónde está cada cosa desde el primer cuadro, quién la mueve a la vista y para qué.')
  if (errores.length) return { errores, avisos }
  if (!logica) avisos.push('Falta «direccion.logica»: por cada objeto o personaje que se mueve o cambia, de dónde sale, quién lo mueve a la vista y por qué. Lo que no tenga las tres respuestas se quita de la historia.')
  if (!dicho(d.sinSonido)) avisos.push('Falta «direccion.sinSonido»: qué entiende, en una frase, alguien que ve el video sin voz y sin leer el guion. Si hace falta explicarlo, la historia no está en la imagen.')

  const segundos = tramos.reduce((s, t) => s + (Number(t.segundos) || 0), 0)
  if (segundos >= LARGA && new Set(tramos.map((t) => t.direccion.lugar)).size < 2) avisos.push(`Todo pasa en un solo lugar durante ${segundos} s: la escena se siente quieta. Recorre el sitio sin cortar (entrar, acercarse, un rincón, salir), salvo que el encierro sea la historia.`)
  if (segundos >= LARGA && tramos.length > 1 && !siembra.length) avisos.push('Falta «siembra»: un objeto que se ve al principio y vuelve después con sentido. Es lo que hace que el lugar cuente algo.')
  if (ojos) {
    const con = tramos.filter((t) => !sinManos(t.direccion))
    if (con.length * 3 < tramos.length * 2) avisos.push(`Las manos se ven en ${con.length} de ${tramos.length} tramos: en primera persona, sin manos que toquen algo la cámara es un dron. Dales un motivo en al menos dos de cada tres.`)
    for (const t of con) if (!/\b(hands?|palms?|fingers?|fingertips?)\b/i.test(t.prompt || '')) avisos.push(`El tramo «${t.id}» dice que las manos actúan, pero no salen en su prompt: escribe qué mano, qué toca y qué responde lo que toca.`)
  }
  return { errores, avisos }
}

/** One line per clip, for the AI to read the scene back as a viewer. */
export const resumenDeDireccion = (plan, tramos) => (objeto(plan.direccion) ? [`Historia: ${plan.direccion.historia}`, ...tramos.map((t) => `- ${t.id} · ${t.direccion.lugar} · ${t.direccion.cambia}${t.direccion.manos ? ` · manos: ${t.direccion.manos}` : ''}`)] : [])
