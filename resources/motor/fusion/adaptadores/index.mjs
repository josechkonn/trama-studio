// One thin adapter per engine: { id, preparar(ctx), renderizar(ctx) → { video, cuadros, eventos, comprobaciones } }.
import { flujo } from './flujo.mjs'
import { cartoon } from './cartoon.mjs'

export const ADAPTADORES = new Map([flujo, cartoon].map((a) => [a.id, a]))
