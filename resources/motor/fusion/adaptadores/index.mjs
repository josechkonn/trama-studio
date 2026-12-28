// One thin adapter per engine: { id, preparar(ctx), renderizar(ctx) → { video, cuadros, eventos, comprobaciones } }.
import { flujo } from './flujo.mjs'
import { cartoon } from './cartoon.mjs'

export const ADAPTADORES = new Map([flujo, cartoon].map((a) => [a.id, a]))

/** The adapter of a style: `id` is its reference and `motor` the built-in engine it runs on. */
export const adaptadorDe = (estilo, adaptadores = ADAPTADORES) => adaptadores.get(estilo.id) || adaptadores.get(estilo.motor)

export const puedeCombinarse = (estilo) => Boolean(adaptadorDe(estilo))
