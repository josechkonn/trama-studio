// One thin adapter per engine: { id, preparar(ctx), renderizar(ctx) → { video, cuadros, eventos, comprobaciones } }.
import { flujo } from './flujo.mjs'
import { cartoon } from './cartoon.mjs'
import { obra } from './obra.mjs'

export const ADAPTADORES = new Map([flujo, cartoon, obra].map((a) => [a.id, a]))

/** The adapter of a style: `id` is its reference and `motor` the built-in engine it runs on. Without one, `obra`. */
export const adaptadorDe = (estilo, adaptadores = ADAPTADORES) => adaptadores.get(estilo.id) || adaptadores.get(estilo.motor) || adaptadores.get('obra')

export const puedeCombinarse = (estilo) => Boolean(adaptadorDe(estilo))
