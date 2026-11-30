// Cached status checks (ffmpeg, Python, transcription…): each check may spawn processes and take seconds, so the
// UI gets the last known state at once while a stale one is re-checked in the background. Checks run in parallel,
// concurrent reads share one run, and a failed check is never cached.
// With `persistir` ({ leer, guardar }) the last known states survive a restart: they answer at once and are
// re-checked in the background on first use.
export function crearCacheEstados(fuentes, { ttlMs = 60000, persistir = null } = {}) {
  const entradas = new Map()
  const generacion = new Map()
  try {
    const previos = persistir?.leer() || {}
    for (const [n, valor] of Object.entries(previos)) if (fuentes[n] && valor !== undefined) entradas.set(n, { valor, t: 0, tiene: true })
  } catch {}
  let guardando = null
  const guardar = () => {
    if (!persistir || guardando) return
    guardando = setTimeout(() => {
      guardando = null
      const datos = Object.fromEntries([...entradas].filter(([, e]) => e.tiene).map(([n, e]) => [n, e.valor]))
      try { persistir.guardar(datos) } catch {}
    }, 0)
  }

  function comprobar(nombre) {
    const e = entradas.get(nombre) || {}
    if (e.promesa) return e.promesa
    const gen = generacion.get(nombre) || 0
    const promesa = Promise.resolve()
      .then(() => fuentes[nombre]())
      .then((valor) => {
        if ((generacion.get(nombre) || 0) === gen) { entradas.set(nombre, { valor, t: Date.now(), tiene: true }); guardar() }
        return valor
      })
      .finally(() => {
        const actual = entradas.get(nombre)
        if (actual?.promesa === promesa) delete actual.promesa
      })
    entradas.set(nombre, { ...e, promesa })
    return promesa
  }

  async function leer(nombre) {
    if (!fuentes[nombre]) throw new Error(`Estado desconocido: ${nombre}`)
    const e = entradas.get(nombre)
    if (!e?.tiene) return comprobar(nombre)
    if (Date.now() - e.t >= ttlMs) comprobar(nombre).catch(() => {})
    return e.valor
  }

  // With esperaMaxMs, pieces whose first check is still running come back as undefined (see pendientes()) instead
  // of holding the whole answer until the slowest one ends.
  async function leerTodos({ esperaMaxMs } = {}) {
    const nombres = Object.keys(fuentes)
    const PENDIENTE = Symbol('pendiente')
    const limite = Number.isFinite(esperaMaxMs) ? new Promise((ok) => setTimeout(() => ok(PENDIENTE), esperaMaxMs).unref?.()) : null
    const valores = await Promise.all(nombres.map((n) => {
      const p = leer(n)
      return limite ? Promise.race([p, limite]) : p
    }))
    return Object.fromEntries(nombres.map((n, i) => [n, valores[i] === PENDIENTE ? undefined : valores[i]]))
  }

  const pendientes = () => Object.keys(fuentes).filter((n) => !entradas.get(n)?.tiene && entradas.get(n)?.promesa)

  return {
    leer,
    leerTodos,
    pendientes,
    invalidar(nombre) { entradas.delete(nombre); generacion.set(nombre, (generacion.get(nombre) || 0) + 1) },
    precalentar: () => Promise.allSettled(Object.keys(fuentes).map((n) => comprobar(n)))
  }
}
