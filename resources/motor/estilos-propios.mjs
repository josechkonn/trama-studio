// Los estilos visuales propios del usuario: se crean conversando con la IA (que hace de directora de arte), se guardan
// en <espacio de trabajo>/estilos-propios/<id>/estilo.json y se usan como estilo fijo de los videos del motor Flujo.
// El usuario decide si se quedan o se eliminan (al eliminar van a .eliminados, por si se arrepiente).
import { existsSync, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { IDENTIDAD, TIPOGRAFIAS, normalizarIdentidad } from './flujo/partitura.mjs'

const CARPETA = 'estilos-propios'
const esColor = (c) => typeof c === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())
const carpeta = (raiz) => join(raiz, CARPETA)
const idValido = (id) => typeof id === 'string' && /^[a-z0-9-]{3,60}$/.test(id)

export function slug(texto = '') {
  const base = String(texto).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return `${base || 'estilo'}-${Date.now().toString(36)}`
}

/** Contraste WCAG entre dos colores hex. */
export function contraste(a, b) {
  const lum = (hex) => {
    let h = hex.replace('#', '')
    if (h.length === 3) h = [...h].map((c) => c + c).join('')
    const [r, g, bl] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

/**
 * Deja el estilo en una forma que el motor entiende y mide su calidad. Los problemas son lo que la IA tiene que
 * corregir (texto ilegible, acento que no se ve, tipografías que el render no tiene…).
 */
export function validarEstilo(entrada = {}) {
  const problemas = []
  const avisos = []
  const e = entrada && typeof entrada === 'object' ? entrada : {}
  const nombre = String(e.nombre || '').trim().slice(0, 60)
  if (!nombre) problemas.push('Falta el nombre del estilo.')
  const paleta = {}
  for (const k of ['fondo', 'texto', 'acento', 'secundario', 'suave']) if (esColor(e.paleta?.[k])) paleta[k] = e.paleta[k].trim()
  for (const k of ['fondo', 'texto', 'acento']) if (!paleta[k]) problemas.push(`La paleta necesita «${k}» en hex (#rrggbb).`)
  if (paleta.fondo && paleta.texto && contraste(paleta.fondo, paleta.texto) < 4.5)
    problemas.push(`El texto sobre el fondo no se lee (contraste ${contraste(paleta.fondo, paleta.texto).toFixed(1)}:1, mínimo 4.5:1).`)
  if (paleta.fondo && paleta.acento && contraste(paleta.fondo, paleta.acento) < 2.2)
    problemas.push(`El acento casi no se distingue del fondo (contraste ${contraste(paleta.fondo, paleta.acento).toFixed(1)}:1, mínimo 2.2:1).`)
  const errores = []
  const identidad = normalizarIdentidad({ identidad: { ...(e.identidad || {}), nombre }, tipografia: e.identidad?.tipografia || e.tipografia }, errores, avisos)
  for (const a of avisos) if (/desconocido|no disponible/.test(a)) problemas.push(a)
  const lista = (v, max = 12) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [])
  const direccion = {
    referente: String(e.direccion?.referente || '').trim(),
    composicion: String(e.direccion?.composicion || '').trim(),
    recursos: lista(e.direccion?.recursos),
    fondos: lista(e.direccion?.fondos),
    transiciones: lista(e.direccion?.transiciones),
    evitar: lista(e.direccion?.evitar),
    notas: lista(e.direccion?.notas, 30)
  }
  if (!direccion.referente) problemas.push('Falta el referente (de qué mundo visual sale el estilo).')
  if (!direccion.composicion) problemas.push('Falta cómo se componen las escenas (direccion.composicion).')
  return {
    estilo: {
      id: idValido(e.id) ? e.id : undefined, nombre, descripcion: String(e.descripcion || '').trim().slice(0, 280),
      paleta, identidad, direccion, pedidos: lista(e.pedidos, 60), estado: e.estado === 'guardado' ? 'guardado' : 'borrador',
      version: Number(e.version) || 1, creado: e.creado, actualizado: e.actualizado
    },
    problemas
  }
}

export async function listarEstilos(raiz) {
  const dir = carpeta(raiz)
  let nombres = []
  try { nombres = await fs.readdir(dir) } catch { return [] }
  const estilos = []
  for (const n of nombres) {
    if (!idValido(n)) continue
    try { estilos.push(JSON.parse(await fs.readFile(join(dir, n, 'estilo.json'), 'utf8'))) } catch {}
  }
  return estilos.sort((a, b) => String(b.actualizado || '').localeCompare(String(a.actualizado || '')))
}

export async function leerEstilo(raiz, id) {
  if (!idValido(id)) return null
  try { return JSON.parse(await fs.readFile(join(carpeta(raiz), id, 'estilo.json'), 'utf8')) } catch { return null }
}

export async function guardarEstilo(raiz, estilo) {
  const id = idValido(estilo.id) ? estilo.id : slug(estilo.nombre)
  const dir = join(carpeta(raiz), id)
  await fs.mkdir(dir, { recursive: true })
  const ahora = new Date().toISOString()
  const final = { ...estilo, id, creado: estilo.creado || ahora, actualizado: ahora }
  const tmp = join(dir, `.estilo-${process.pid}.json`)
  await fs.writeFile(tmp, JSON.stringify(final, null, 2))
  await fs.rename(tmp, join(dir, 'estilo.json'))
  return final
}

/** Eliminar no borra: mueve a estilos-propios/.eliminados/<id>-<fecha> para poder recuperarlo a mano. */
export async function eliminarEstilo(raiz, id) {
  if (!idValido(id)) return false
  const dir = join(carpeta(raiz), id)
  if (!existsSync(dir)) return false
  const papelera = join(carpeta(raiz), '.eliminados')
  await fs.mkdir(papelera, { recursive: true })
  await fs.rename(dir, join(papelera, `${id}-${Date.now()}`))
  return true
}

/** El prompt de la directora de arte: crea o ajusta el estilo según lo que pide el cliente. */
export function promptDisenoEstilo({ estilo = null, mensaje, problemas = [] }) {
  return `Eres directora de arte de motion graphics. El cliente está creando SU estilo visual propio para sus videos
(motion graphics 2D, vertical u horizontal, con el motor Flujo de TRAMA). Tu trabajo: convertir lo que pide en un
estilo con identidad y de calidad profesional, y ajustarlo cada vez que pida algo, sin perder lo que ya pidió antes.

${estilo ? `ESTILO ACTUAL (versión ${estilo.version || 1}):\n${JSON.stringify({ ...estilo, pedidos: undefined }, null, 1)}\n\nLO QUE YA PIDIÓ ANTES:\n${(estilo.pedidos || []).map((p) => `- ${p}`).join('\n') || '- (nada)'}\n` : 'Todavía no hay estilo: créalo desde cero.\n'}
LO QUE PIDE AHORA: "${mensaje}"
${problemas.length ? `\nTU PROPUESTA ANTERIOR TENÍA ESTOS PROBLEMAS DE CALIDAD (corrígelos):\n${problemas.map((p) => `- ${p}`).join('\n')}\n` : ''}
CÓMO DECIDES
- Interpreta lo que pide aunque lo diga con palabras vagas («más serio», «como de los 90», «que se sienta caro»)
  y tradúcelo a decisiones concretas. Si pide algo que daña la calidad (texto ilegible, cinco acentos), haz lo más
  cercano que sí funcione y explícalo.
- Parte de UN referente visual claro (un cartel suizo, un manual técnico, un fanzine, una revista de moda, una
  interfaz retro, un cuaderno…): de él salen la tipografía, la paleta, las superficies, el movimiento y el acabado.
  Que tenga carácter propio: nada de look genérico (Inter + tarjetas blancas redondeadas + acento azul + línea de luz).
- Reglas de oficio que siempre se cumplen: texto con contraste ≥ 4.5:1 sobre el fondo, UN acento que se distinga,
  como mucho dos tipografías, nada que tape lo que se lee, todo en movimiento con curvas con carácter.
- Tipografías disponibles (solo estas): ${TIPOGRAFIAS.join(', ')}.

Responde SOLO con un bloque JSON (sin texto antes ni después) con el estilo COMPLETO actualizado:
\`\`\`json
{
  "nombre": "2–4 palabras",
  "descripcion": "Una o dos frases: cómo se ve y se siente",
  "paleta": { "fondo": "#rrggbb", "texto": "#rrggbb", "acento": "#rrggbb", "secundario": "#rrggbb", "suave": "#rrggbb" },
  "identidad": {
    "tipografia": "texto corrido", "tipografiaTitulos": "titulares", "mayusculas": true, "espaciado": 0.02, "peso": 800,
    "alinear": "${IDENTIDAD.alinear.join('|')}", "esquinas": 0, "sombra": "${IDENTIDAD.sombra.join('|')}", "borde": 0,
    "superficie": "${IDENTIDAD.superficie.join('|')}", "movimiento": "${IDENTIDAD.movimiento.join('|')}",
    "acabado": "${IDENTIDAD.acabado.join('|')}", "porque": "qué tiene del referente"
  },
  "direccion": {
    "referente": "el mundo visual del que sale",
    "composicion": "cómo se encuadran las escenas (asimetría, márgenes, escala del texto, aire)",
    "recursos": ["qué tipo de imágenes y objetos usa"],
    "fondos": ["qué fondos usa (papel, negro, textura, foto tratada…)"],
    "transiciones": ["las transiciones que lo definen"],
    "evitar": ["lo que este estilo nunca hace"],
    "notas": ["matices que pidió el cliente y hay que respetar"]
  },
  "respuesta": "Dos o tres frases para el cliente: qué cambiaste y por qué, y una idea para seguir afinándolo."
}
\`\`\``
}

/** Lo que recibe la IA que dirige un video con un estilo propio: el look es fijo, la composición de cada escena no. */
export function seccionEstiloPropio(estilo) {
  const { paleta, identidad, direccion } = estilo
  return `
ESTILO PROPIO DEL CLIENTE: «${estilo.nombre}» (OBLIGATORIO, sustituye a inventar una identidad)
${estilo.descripcion}
El cliente creó y guardó este estilo: el video tiene que reconocerse como suyo. En la partitura copia EXACTAMENTE:
  "paleta": ${JSON.stringify(paleta)},
  "tipografia": ${JSON.stringify(identidad.tipografia)},
  "identidad": ${JSON.stringify({ ...identidad, tipografia: undefined })}
Dirección del estilo:
- Referente: ${direccion.referente}
- Composición: ${direccion.composicion}
${direccion.recursos.length ? `- Recursos: ${direccion.recursos.join('; ')}\n` : ''}${direccion.fondos.length ? `- Fondos: ${direccion.fondos.join('; ')}\n` : ''}${direccion.transiciones.length ? `- Transiciones: ${direccion.transiciones.join('; ')}\n` : ''}${direccion.evitar.length ? `- Nunca: ${direccion.evitar.join('; ')}\n` : ''}${direccion.notas.length ? `- Matices del cliente: ${direccion.notas.join('; ')}\n` : ''}Lo fijo es el look; lo que se ve en cada escena (la idea, los objetos, el encuadre) lo inventas para este tema.
Si en este chat el cliente pide cambiar algo del ESTILO (no solo de este video), añade al JSON final
"estiloAprendido": {"notas": ["el matiz, en una frase"]} para que su estilo lo recuerde la próxima vez.
`
}

/** Une lo aprendido en un video al estilo guardado (notas nuevas, sin repetir). */
export function aprender(estilo, aprendido) {
  const nuevas = (Array.isArray(aprendido?.notas) ? aprendido.notas : []).map((n) => String(n).trim()).filter(Boolean)
  if (!nuevas.length) return null
  const notas = [...new Set([...(estilo.direccion?.notas || []), ...nuevas])].slice(-30)
  return { ...estilo, direccion: { ...estilo.direccion, notas }, version: (estilo.version || 1) + 1 }
}
