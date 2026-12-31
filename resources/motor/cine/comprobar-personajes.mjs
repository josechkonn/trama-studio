// Keeps characters, places and objects faithful: compares them with their original pictures before paying for a clip and after every clip.
// It only stops the work with a clear answer; if nobody can look at the pictures, it says so and the work goes on.
import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import { join, resolve } from 'node:path'
import { preguntarConImagenes } from '../vision.mjs'

const lista = (v) => (Array.isArray(v) ? v : [])
export const esLugar = (o) => o?.tipo === 'lugar' || o?.tipo === 'objeto'
/** Up to three characters and three places or objects, the characters first: the same order for painting and for checking. */
export const originalesDelPlan = (plan) => [lista(plan?.originales).filter((o) => !esLugar(o)), lista(plan?.originales).filter(esLugar)].flatMap((l) => l.slice(0, 3))
export const originalesDe = (plan, carpeta) => originalesDelPlan(plan).map((o) => ({ quien: String(o.quien), imagen: resolve(carpeta, String(o.imagen)), ...(esLugar(o) ? { tipo: o.tipo } : {}) })).filter((o) => existsSync(o.imagen))
const presentar = (originales) => originales.map((o, i) => `Imagen ${i + 1}: ${esLugar(o) ? `así es de verdad ${o.tipo === 'lugar' ? 'el lugar' : 'el objeto'}` : 'diseño ORIGINAL de'} ${o.quien}.`).join(' ')
const REGLA_LUGAR = 'De los lugares y objetos compara la arquitectura y la forma (techo, muros, puerta, ventanas), de qué están hechos, los colores y los elementos que los hacen reconocibles. No cuentan la materia realista (que sea más mate, más áspera o menos azul que el dibujo), la luz, la hora, el ángulo, lo que queda fuera de cuadro ni los muebles y objetos añadidos. Es fiel si alguien que conoce el lugar lo reconoce al instante; no lo es si es otra construcción, otro material u otra versión.'
const REGLA = 'Compara silueta, forma y color de la cara, ojos (forma, tamaño, si se tocan), pico o boca, extremidades y colores. No cuentan la materia realista, la luz, la expresión, la nieve ni la ropa añadida; tampoco los ojos cerrados o entrecerrados, el gesto triste ni diferencias pequeñas de tamaño. Es fiel si alguien que conoce al personaje lo reconoce al instante; no lo es si le cambió la cara, el pico, las patas o parece otro animal u otra versión.'
const validos = (...claves) => (j) => { for (const k of claves) if (typeof j[k] !== 'boolean') throw new Error('respuesta incompleta') }
const motivo = (j) => String(j.motivo || '').replace(/\s+/g, ' ').trim().slice(0, 300)

/** Before spending: the first frame is all the model knows, so it must show the right design, and the face if it will be seen. */
export async function revisarClave({ originales, clave, acciones, llega = false, preguntar = preguntarConImagenes, ...con }) {
  const n = originales.length + 1
  const j = await preguntar({ ...con, imagenes: [...originales.map((o) => o.imagen), clave], valida: validos('fiel', 'caraVisible', 'mostraraCara'), texto: `${presentar(originales)} Imagen ${n}: ${llega ? 'último' : 'primer'} cuadro de un video que una IA va a animar. ${REGLA}\nLo que pasará en el video: ${acciones}\nResponde SOLO JSON en español: {"fiel":true si los personajes que se ven en la imagen ${n} respetan su original (lo que no se ve no cuenta en contra),"caraVisible":true si en la imagen ${n} se distinguen la cara y los ojos de TODOS ellos,"mostraraCara":true si durante el video se llega a ver la cara de alguno que en la imagen ${n} no la muestra,"motivo":"una frase concreta"}` })
  if (!j.fiel) return `no se parecen a su original: ${motivo(j)}`
  if (!llega && !j.caraVisible && j.mostraraCara) return 'el primer cuadro no muestra su cara y luego se giran: la IA de video la inventaría'
  return ''
}

/** Before spending, too: the model keeps whatever set the picture shows, so a wrong place stays wrong until the end. */
export async function revisarLugar({ originales, clave, preguntar = preguntarConImagenes, ...con }) {
  const n = originales.length + 1
  const j = await preguntar({ ...con, imagenes: [...originales.map((o) => o.imagen), clave], valida: validos('fiel'), texto: `${presentar(originales)} Imagen ${n}: un cuadro de una película que ocurre ahí. Mira solo los lugares y objetos, no a los personajes. ${REGLA_LUGAR}\nResponde SOLO JSON en español: {"fiel":true si lo que se ve en la imagen ${n} respeta su original (lo que no se ve no cuenta en contra),"motivo":"una frase concreta: qué no coincide y cómo es en el original"}` })
  return j.fiel ? '' : motivo(j) || 'no es el lugar original'
}

/** After a clip: frames of it against the originals. */
export async function revisarClip({ originales, cuadros, preguntar = preguntarConImagenes, ...con }) {
  const n = originales.length
  const j = await preguntar({ ...con, imagenes: [...originales.map((o) => o.imagen), ...cuadros], valida: validos('fiel'), texto: `${presentar(originales)} Imágenes ${n + 1} a ${n + cuadros.length}: cuadros de un clip, en orden. ${[originales.some((o) => !esLugar(o)) && REGLA, originales.some(esLugar) && REGLA_LUGAR].filter(Boolean).join(' ')}\nResponde SOLO JSON en español: {"fiel":true si en todos los cuadros ${originales.some(esLugar) ? 'los personajes, lugares y objetos respetan' : 'los personajes respetan'} su original (de espaldas, tapados o fuera de cuadro no cuentan en contra),"motivo":"una frase concreta: quién o qué cambió y en qué"}` })
  return j.fiel ? '' : motivo(j) || 'cambiaron de aspecto'
}

/** A warning already shown for the same picture and action does not stop the work twice: going on is the user's call. */
export async function yaAvisado(carpeta, datos) {
  const ruta = join(carpeta, 'cine', 'avisos-personajes.json'), sello = createHash('sha256').update(JSON.stringify(datos)).digest('hex').slice(0, 20)
  const vistos = await fs.readFile(ruta, 'utf8').then(JSON.parse).catch(() => [])
  if (vistos.includes(sello)) return true
  await fs.writeFile(ruta, JSON.stringify([...vistos, sello].slice(-50)))
  return false
}
