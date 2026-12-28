// One author per style: it receives only the takes of its style, with the approved voice already timed, and writes what
// its engine needs in its own folder. Everything it must not touch (voice, other styles, subtitles) stays outside.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { aMaestro } from './linea.mjs'

const r2 = (v) => Math.round(v * 100) / 100
const huella = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24)

/** Everything one style has to know about its part of the video. */
export function crearEncargo({ estilo, local, tomas, reparto, formato, titulo, nombres = {}, grabaciones = [] }) {
  const orden = tomas.map((t) => t.id)
  const de = new Map(reparto.map((r) => [r.tomaId, r]))
  const vecino = (id, paso) => {
    const otro = tomas[orden.indexOf(id) + paso]
    if (!otro) return null
    const ref = de.get(otro.id)?.estiloId
    return ref === estilo.id ? null : { estilo: nombres[ref] || ref, visual: otro.visual, texto: otro.texto }
  }
  return {
    estilo: { id: estilo.id, nombre: estilo.nombre || estilo.id, version: estilo.version || null }, titulo, formato, fps: local.fps, total: r2(local.total), cuadros: local.cuadros,
    cortesObligados: local.cortes.map((c) => r2(c / local.fps)),
    tomas: local.tomas.map((t) => {
      const g = tomas.find((x) => x.id === t.id) || {}
      return { id: t.id, escena: g.nombre, inicio: r2(t.inicio / local.fps), fin: r2(t.fin / local.fps), enElVideo: r2(aMaestro(local.partes, t.inicio / local.fps) ?? 0), locucion: t.texto, direccionVisual: g.visual || '', motivo: de.get(t.id)?.motivo || '', vieneDe: vecino(t.id, -1), pasaA: vecino(t.id, 1) }
    }),
    ...(grabaciones.length ? { grabaciones } : {})
  }
}

/** Changes when the author has to work again. A new recording with the same words only moves times: nothing to rewrite. */
export const huellaEncargo = (e) => huella({ ...e, total: 0, cuadros: 0, cortesObligados: e.cortesObligados.length, tomas: e.tomas.map(({ inicio, fin, enElVideo, ...t }) => t) })

/** Leaves the folder ready: assignment, script and timed words, in the places each style's tools already read. */
export async function sembrarCarpeta({ carpeta, encargo, local, adaptador, motorDir }) {
  for (const c of ['guiones', 'fuentes', 'voz']) await fs.mkdir(join(carpeta, c), { recursive: true })
  await fs.writeFile(join(carpeta, 'encargo.json'), JSON.stringify(encargo, null, 1))
  await fs.writeFile(join(carpeta, 'guiones', 'guion.md'), `# ${encargo.titulo}\n\n${encargo.tomas.map((t) => t.locucion).join('\n')}\n`)
  await fs.writeFile(join(carpeta, 'voz', 'palabras.json'), JSON.stringify({ total: local.total, words: local.words.map((w) => ({ w: w.text, s: w.start, e: w.end, text: w.text, start: w.start, end: w.end })) }))
  await adaptador.sembrar?.({ carpeta, motorDir, encargo })
}

export function buildAutorPrompt({ adaptador, encargo, carpeta, motorDir, skillPath, seccionEstilo = '', instrucciones = '', notas = [], problemas = [], yaExiste = false, investigacion = null, estilo = {}, runtime = '', python }) {
  const lista = encargo.tomas.map((t) => [
    `- ${t.id} (${t.inicio}–${t.fin} s) «${t.locucion}»`, t.direccionVisual && `  Se ve: ${t.direccionVisual}`, t.motivo && `  Por qué este estilo: ${t.motivo}`,
    t.vieneDe && `  Antes hay una toma en ${t.vieneDe.estilo}: ${t.vieneDe.visual || t.vieneDe.texto}`, t.pasaA && `  Después sigue una toma en ${t.pasaA.estilo}: ${t.pasaA.visual || t.pasaA.texto}`
  ].filter(Boolean).join('\n')).join('\n')
  return `${instrucciones ? `<focal>\n${instrucciones}\n</focal>\n\n` : ''}${seccionEstilo ? `${seccionEstilo.trim()}\n\n` : ''}Eres el autor de las tomas en «${encargo.estilo.nombre}» de un video que mezcla varios estilos. Haces SOLO tus tomas, con todo el
oficio de tu estilo. Las demás las hace otro autor y el motor las une después; tú nunca imitas ni mencionas otro estilo.

TUS TOMAS (también en encargo.json). El reloj de tu parte empieza en 0 y tus tomas van seguidas:
${lista}

LO QUE YA ESTÁ DECIDIDO (no lo cambies)
- La voz está grabada y aprobada: las palabras con su tiempo están en voz/palabras.json (${encargo.total} s). Conserva cada
  locución palabra por palabra. No generes voz.
- Formato ${encargo.formato}, ${encargo.fps} cuadros por segundo.
- Sin subtítulos: si el video los lleva, los pone el motor igual en todas las tomas.
${encargo.cortesObligados.length ? `- Corte seco obligado en ${encargo.cortesObligados.map((c) => `${c} s`).join(', ')}: ahí el video estaba en otro estilo. Ninguna escena, transición ni movimiento
  cruza ese instante, y lo que sale después ya está en pantalla y en movimiento desde su primer cuadro.\n` : ''}- Donde tu toma toca otra de otro estilo, usa el elemento que las une (forma, color, posición o gesto) si se propone.
${encargo.grabaciones?.length ? `- Grabaciones del usuario: ${encargo.grabaciones.map((g) => `"${g.path}"${g.duration ? ` (${r2(g.duration)} s)` : ''}`).join(', ')}. Si su audio es la voz aprobada, el segundo X de la voz es el segundo X de la grabación: usa "enElVideo" de cada toma para que los labios coincidan.\n` : ''}${investigacion ? `- La investigación del video está en «${investigacion}» (solo lectura).\n` : ''}${yaExiste ? `\nTU TRABAJO ANTERIOR ESTÁ EN ESTA CARPETA: parte de él y cambia solo lo necesario.\n` : ''}${notas.length ? `\nCAMBIO QUE PIDE EL USUARIO (manda sobre lo anterior; aplícalo a tus tomas):\n${notas.map((n) => `- ${n}`).join('\n')}\n` : ''}${problemas.length ? `\nTU ENTREGA ANTERIOR NO PASÓ LA REVISIÓN DEL MOTOR. Corrige esto:\n${problemas.map((p) => `- ${p}`).join('\n')}\n` : ''}
Carpeta: "${carpeta}". Escribe solo dentro de ella. Skill: ${skillPath}

${adaptador.instrucciones({ carpeta, motorDir, skillPath, encargo, estilo, runtime, python })}

Termina con una o dos frases: qué se ve en tus tomas.`
}

/**
 * Writes (or rewrites) the takes of one style and proves them against the engine; one correction round with the exact
 * problems. Throws if it still fails: a style is never swapped for another in silence.
 * @param {(o: {prompt: string, carpeta: string, estilo: object}) => Promise<void>} escribir runs the AI
 */
export async function autorarEstilo({ estilo, adaptador, encargo, local, carpeta, motorDir, notas = [], investigacion = null, promptBase = {}, escribir, probar, signal }) {
  const marca = join(carpeta, 'encargo.huella'), clave = huellaEncargo(encargo)
  const hecho = () => existsSync(join(carpeta, adaptador.fuente))
  const previa = await fs.readFile(marca, 'utf8').catch(() => null)
  await sembrarCarpeta({ carpeta, encargo, local, adaptador, motorDir })
  let problemas = []
  let pendiente = !hecho() || previa !== clave || notas.length > 0
  const reutilizado = !pendiente
  for (let vuelta = 0; ; vuelta++) {
    if (signal?.aborted) throw new Error('Preparación cancelada.')
    if (pendiente) {
      await escribir({ estilo, carpeta, prompt: buildAutorPrompt({ ...promptBase, estilo, adaptador, encargo, carpeta, motorDir, investigacion, notas, problemas, yaExiste: hecho() && previa !== null }) })
      if (!hecho()) problemas = [`Falta ${adaptador.fuente}.`]
    }
    if (hecho()) {
      try {
        const preparado = await probar()
        problemas = (preparado.comprobaciones || []).filter((c) => !c.pasa).flatMap((c) => c.detalle).map(String)
        if (!problemas.length || vuelta >= 2) {
          await fs.writeFile(marca, clave)
          return { preparado, reutilizado, avisos: problemas }
        }
      } catch (e) {
        if (signal?.aborted) throw e
        problemas = [e.message]
      }
    }
    if (vuelta >= 2) throw Object.assign(new Error(`${encargo.estilo.nombre} no pudo terminar sus tomas: ${problemas.slice(0, 3).join(' · ')}`), { status: 422, estiloId: estilo.id })
    pendiente = true
  }
}
