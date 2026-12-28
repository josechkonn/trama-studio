// «Guardar como estilo»: turns what was made in a free chat into a complete style (skill, scripts, templates, tools and
// identity), and proves with a short sample on another topic that it can be used again.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { guardarEstiloUsuario, slugEstilo, verificarEstiloNativo } from '../estilos-paquete.mjs'
import { CATEGORIAS, MCPS_TRAMA } from './contrato.mjs'
import { archivosDe, revisarPaquete } from './revision.mjs'

const exec = promisify(execFile)
const CORRECCIONES = 2
const json = async (ruta) => { try { return JSON.parse(await fs.readFile(ruta, 'utf8')) } catch { return null } }
const error = (mensaje, status = 400, extra = {}) => Object.assign(new Error(mensaje), { status, ...extra })
const IGNORAR = /(?:^|\/)(?:node_modules|\.git|__pycache__|libre-entregas|out|dist|cache|estilos-fijados|estilo-nuevo)(?:\/|$)/
const CODIGO = /\.(?:[mc]?js|jsx|tsx?|py|sh|html|css|glsl|frag|vert)$/i

/** What the free chat left in its project: its code, its notes and the tools it really used. */
export async function fuentesDe(proyecto) {
  const rutas = (await archivosDe(proyecto)).filter((r) => !IGNORAR.test(r))
  const usados = await json(join(proyecto, 'herramientas-usadas.json')) || {}
  const video = [join(proyecto, 'libre-salida', 'video.mp4')].find(existsSync) || null
  const resultado = await json(join(proyecto, 'libre-salida', 'resultado.json'))
  // Videos made before tools were recorded only say it in their result.
  const conFlow = (usados.mcps || []).includes('omni') || /google flow|\bveo\b/i.test(JSON.stringify(resultado || ''))
  return { rutas, usados, video, resultado, conFlow, codigo: rutas.filter((r) => CODIGO.test(r)) }
}

export function promptGuardar({ proyecto, fuentes, conversacion = [], instrucciones = '', problemas = [] }) {
  if (problemas.length) return `El paquete del estilo que escribiste en esta carpeta todavía no se puede guardar. Corrige solo esto, sin cambiar lo que ya está bien:
${problemas.map((p) => `- ${p}`).join('\n')}

Responde solo «listo» cuando lo hayas corregido.`
  const lista = (l, n) => l.slice(0, n).map((r) => `- ${r}`).join('\n') + (l.length > n ? `\n- … y ${l.length - n} más` : '')
  return `${instrucciones ? `${instrucciones}\n\n` : ''}Convierte el video que se hizo en este proyecto en un ESTILO REUTILIZABLE: alguien elegirá el estilo, contará otro tema y debe salir un video que se reconozca como hermano de este.

PROYECTO (solo lectura, no cambies nada ahí): "${proyecto}"
${fuentes.video ? `- Video terminado: "${fuentes.video}". Saca fotogramas y MÍRALO antes de escribir: el estilo es lo que se ve, no lo que el código dice.\n` : ''}- Código del video:
${lista(fuentes.codigo, 60) || '- (ninguno)'}
- Herramientas que se usaron de verdad: MCPs ${(fuentes.usados.mcps || []).join(', ') || 'ninguno'} · skills ${(fuentes.usados.skills || []).join(', ') || 'ninguna'} · scripts ${(fuentes.usados.scripts || []).slice(0, 20).join(', ') || 'ninguno'}
${conversacion.length ? `- Lo que pidió el usuario (dice qué le importa del resultado):\n${conversacion.map((m) => `  · ${String(m).slice(0, 400)}`).join('\n')}\n` : ''}
SEPARA lo del estilo (composición, movimiento, ritmo, color, letra, transiciones, sonido, forma de contar) de lo de este tema (textos, datos, nombres, fotos, voz, tiempos). Lo segundo no entra en el paquete.

ESCRIBE en tu carpeta de trabajo:
1. scripts/ y plantillas/: el código del proyecto, generalizado y funcionando. Textos, tiempos, colores, medidas, duración, formato y rutas entran como parámetros o por un archivo JSON de datos; nada de este tema queda escrito dentro. Copia del proyecto lo que funcione en vez de reescribirlo. Deja plantillas/datos-ejemplo.json con otro tema y prueba con él que el código corre y produce imagen.
2. recursos/: solo lo que es parte del estilo (texturas, tramas, fuentes con licencia libre). Ni fotos ni audio de este video.
3. referencias/direccion.md: reglas visuales y de ritmo con números (tamaños, duraciones, curvas, márgenes), qué hacer y qué evitar.
4. SKILL.md: empieza con frontmatter (name en minúsculas con guiones, description en una frase) y explica paso a paso cómo hacer un video nuevo, qué archivo se usa en cada paso y con qué comando. Incluye "## Formato" con cómo cambia en vertical y en horizontal, y "## Tomas sueltas" con cómo producir solo unos segundos exactos sin audio, para combinarlo con otros estilos.${fuentes.conFlow ? ' Los planos de este video se generaron con Google Flow: explica también cómo pedir cada plano de otro tema (prompt base con cámara, luz, color y lo que se debe evitar, duración y formato).' : ''}
5. manifest.json:
{"schemaVersion":2,"id":"nombre-en-minusculas","nombre":"2 o 3 palabras que lo distingan","descripcion":"una frase","motorBase":"personalizado","version":"1.0.0","categoria":"${Object.keys(CATEGORIAS).join('|')}","palabrasClave":["6 a 10"],"identidad":{"fondo":"#rrggbb","texto":"#rrggbb","acento":"#rrggbb","tipografia":"familia real"},"ficha":{"paraQue":"para qué contenido sirve","domina":["qué hace mejor que otros"],"evita":"cuándo no usarlo"},"skills":[],"capacidades":[],"fusion":true,"etapas":[{"nombre":"Idea","listo":"fuentes/concepto.md","fase":"idea"},{"nombre":"Guion","listo":"guiones/guion.md","fase":"guion"},{"nombre":"Video","listo":"out/video.mp4","fase":"video"}],"reglas":{"formatoDual":true,"voz":"opcional"}}
   Los colores y la letra son los del video. "skills" lleva solo skills de TRAMA que el estilo necesite. Si los planos se generaron con Google Flow (Veo, Omni), añade "googleFlow": true: TRAMA conecta esa herramienta sola y no va en mcps.json.
6. mcps.json: {"version":1,"mcps":[]} con los servidores que el estilo NECESITA. Los de TRAMA (${MCPS_TRAMA.join(', ')}) van como {"id":"…","tipo":"trama","obligatorio":true}. Uno externo lleva {"id","tipo":"externo","comando","args","secretos":["NOMBRE_DE_LA_CLAVE"],"herramientas":["…"],"paraQue","obligatorio"} con la versión exacta del paquete.

NUNCA escribas una clave, un token, una contraseña ni una carpeta de este equipo. Usa solo módulos que trae TRAMA: Node, Remotion, Three.js, Python con sus librerías instaladas y FFmpeg.
Al terminar, responde solo «listo».`
}

/** Leftovers of the AI's own tests and of TRAMA's records are not part of a style. */
async function limpiar(dir) {
  await fs.rm(join(dir, 'herramientas-usadas.json'), { force: true })
  for (const r of await archivosDe(dir)) if (IGNORAR.test(r) || /(?:^|\/)\.DS_Store$/.test(r)) await fs.rm(join(dir, r), { force: true })
}

/** Everything that must be true before the user sees the proposal. */
async function comprobar(dir, opciones) {
  await limpiar(dir)
  const manifest = await json(join(dir, 'manifest.json'))
  const skillMd = await fs.readFile(join(dir, 'SKILL.md'), 'utf8').catch(() => '')
  const revision = await revisarPaquete(dir, opciones)
  const faltan = [...(manifest ? [] : ['manifest.json no existe o no es un JSON válido.']), ...(skillMd ? [] : ['Falta SKILL.md.'])]
  if (faltan.length) return { ...revision, problemas: [...faltan, ...revision.problemas], errores: faltan }
  let mcps = null
  if (existsSync(join(dir, 'mcps.json'))) mcps = await json(join(dir, 'mcps.json')) || '__invalido__'
  const v = verificarEstiloNativo({ manifest, skillMd, archivos: revision.rutas, mcps })
  const identidad = manifest.identidad?.fondo && manifest.identidad?.acento ? [] : ['manifest.json no dice los colores del estilo en "identidad".']
  const flow = opciones.conFlow && !(manifest.googleFlow === true && /google flow/i.test(skillMd)) ? ['Los planos de este video se generaron con Google Flow: pon "googleFlow": true en manifest.json y explica en SKILL.md cómo pedir cada plano de otro tema.'] : []
  return { ...revision, manifest, skillMd, mcps, errores: v.errores, problemas: [...v.errores, ...identidad, ...flow, ...revision.problemas] }
}

/** The AI writes the package in a folder of its own and corrects what the review finds. Nothing reaches the catalogue yet. */
export async function proponerEstilo({ proyecto, carpeta, conversacion, instrucciones, escribir, revisar = {}, avisar = () => {} }) {
  const fuentes = await fuentesDe(proyecto)
  if (!fuentes.video && !fuentes.codigo.length) throw error('Todavía no hay nada que guardar: primero haz un video en este chat.', 409)
  await fs.rm(carpeta, { recursive: true, force: true })
  await fs.mkdir(carpeta, { recursive: true })
  const opciones = { ...revisar, usados: fuentes.usados, conFlow: fuentes.conFlow, teniaCodigo: fuentes.codigo.length > 0 }
  avisar('separando')
  await escribir({ carpeta, prompt: promptGuardar({ proyecto, fuentes, conversacion, instrucciones }) })
  avisar('revisando')
  let r = await comprobar(carpeta, opciones)
  for (let i = 0; i < CORRECCIONES && (r.problemas.length || r.claves.length); i++) {
    avisar('corrigiendo')
    const problemas = [...r.claves.map((f) => `${f} contiene algo que parece una clave: quítala y declara solo su nombre en "secretos" de mcps.json.`), ...r.problemas]
    await escribir({ carpeta, prompt: promptGuardar({ problemas }) })
    r = await comprobar(carpeta, opciones)
  }
  if (r.claves.length) throw error(`No se puede guardar: hay algo que parece una clave en ${r.claves.join(', ')}.`, 422, { claves: r.claves })
  if (r.errores.length) throw error(`El estilo quedó incompleto: ${r.errores[0]}`, 422)
  const de = (p) => r.rutas.filter((x) => x.startsWith(p))
  return {
    fuentes, avisos: r.problemas,
    propuesta: {
      nombre: r.manifest.nombre, descripcion: r.manifest.descripcion, categoria: r.manifest.categoria || 'mixto', palabrasClave: r.manifest.palabrasClave || [],
      identidad: r.manifest.identidad || {}, scripts: [...de('scripts/'), ...de('plantillas/')], skills: r.manifest.skills || [], mcps: (r.mcps?.mcps || []).map((m) => ({ id: m.id, externo: m.tipo === 'externo' })),
      reglas: [...de('referencias/'), 'SKILL.md'], recursos: de('recursos/')
    }
  }
}

const recortar = (ffmpeg, video, salida, desde) => exec(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-ss', String(desde), '-t', '5', '-i', video, '-an', '-vf', "scale='min(720,iw)':-2", '-c:v', 'libx264', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', salida], { timeout: 120000 })

/** Saves the confirmed proposal as a draft that can be used right away. */
export async function confirmarEstilo({ ws, carpeta, proyecto, fuentes, nombre, categoria, descripcion, portada = 0, ffmpeg = 'ffmpeg', revisar = {} }) {
  // The folder may have waited for the user a long time: it is looked at again right before saving.
  const r = await comprobar(carpeta, { ...revisar, usados: fuentes.usados, teniaCodigo: false })
  if (r.claves.length) throw error(`No se puede guardar: hay algo que parece una clave en ${r.claves.join(', ')}.`, 422, { claves: r.claves })
  if (r.errores.length) throw error(r.errores[0], 422)
  const final = String(nombre || r.manifest.nombre || '').trim()
  if (!final) throw error('Escribe un nombre para el estilo.')
  if (categoria && !Object.hasOwn(CATEGORIAS, categoria)) throw error('Esa categoría no existe.')
  const base = slugEstilo(final)
  let id = base
  for (let n = 2; existsSync(join(ws, 'estilos-usuario', id)); n++) id = `${base.slice(0, 56)}-${n}`
  if (fuentes.video) {
    await fs.mkdir(join(carpeta, 'muestras'), { recursive: true })
    await recortar(ffmpeg, fuentes.video, join(carpeta, 'muestras', 'origen.mp4'), Math.max(0, Number(portada) || 0)).catch(() => fs.rm(join(carpeta, 'muestras', 'origen.mp4'), { force: true }))
  }
  await fs.writeFile(join(carpeta, 'procedencia.json'), JSON.stringify({ version: 1, creado: new Date().toISOString(), titulo: fuentes.resultado?.titulo || '', usados: { mcps: fuentes.usados.mcps || [], skills: fuentes.usados.skills || [] } }, null, 2))
  const manifest = { ...r.manifest, schemaVersion: 2, id, nombre: final, ...(descripcion ? { descripcion } : {}), ...(categoria ? { categoria } : {}), estado: 'borrador', origen: 'chat', verificacion: undefined, creado: undefined }
  const g = await guardarEstiloUsuario(ws, { manifest, skillMd: r.skillMd, origenDir: carpeta })
  await fs.rm(carpeta, { recursive: true, force: true })
  return g.manifest
}

/**
 * Makes a short video on another topic in a clean folder with a copy of the package. Only a sample that passes turns
 * the style into a verified one; otherwise it stays a usable draft that says why.
 * @param {(o:{paqueteDir:string, brief:string}) => Promise<{aprobado:boolean, video:string|null, motivo:string}>} producir
 */
export async function verificarEstilo({ ws, id, trabajo, producir, medir, ffmpeg = 'ffmpeg' }) {
  const dir = join(ws, 'estilos-usuario', id), manifest = await json(join(dir, 'manifest.json'))
  if (!manifest) throw error('Ese estilo ya no existe.', 404)
  const antes = manifest.actualizado
  await fs.rm(trabajo, { recursive: true, force: true })
  const paqueteDir = join(trabajo, 'paquete')
  await fs.cp(dir, paqueteDir, { recursive: true })
  // Its own video and origin stay out, so the sample cannot be a copy of them.
  const origen = (await json(join(dir, 'procedencia.json')))?.titulo || ''
  for (const n of ['muestras', 'procedencia.json']) await fs.rm(join(paqueteDir, n), { recursive: true, force: true })
  const brief = `un tema que elijas tú, adecuado para «${manifest.nombre}»${manifest.ficha?.paraQue ? ` (${manifest.ficha.paraQue})` : ''}${origen ? `, y que no tenga nada que ver con «${origen}»` : ''}`
  let r
  try { r = await producir({ paqueteDir, brief }) } catch (e) { if (e.name === 'AbortError') throw e; r = { aprobado: false, video: null, motivo: e.message } }
  const fallos = r.video && existsSync(r.video) ? await medir(r.video) : ['No llegó a producir un video.']
  const pasa = Boolean(r.aprobado && !fallos.length)
  const motivo = pasa ? '' : (fallos[0] || r.motivo || 'La muestra no se parece lo suficiente al estilo.').slice(0, 300)
  const actual = await json(join(dir, 'manifest.json'))
  if (!actual) throw error('El estilo se borró mientras se hacía la muestra.', 409)
  if (actual.actualizado !== antes) throw error('El estilo cambió mientras se hacía la muestra. Vuelve a crearla.', 409)
  if (pasa) {
    await fs.mkdir(join(dir, 'muestras'), { recursive: true })
    await recortar(ffmpeg, r.video, join(dir, 'muestras', 'muestra.mp4'), 1)
    await fs.rm(join(dir, 'muestras', 'origen.mp4'), { force: true })
  }
  const nuevo = { ...actual, schemaVersion: 2, estado: pasa ? 'verificado' : 'borrador', verificacion: { fecha: new Date().toISOString(), tema: brief, pasa, ...(motivo ? { motivo } : {}) }, actualizado: new Date().toISOString() }
  await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(nuevo, null, 2))
  return { pasa, motivo, manifest: nuevo }
}
