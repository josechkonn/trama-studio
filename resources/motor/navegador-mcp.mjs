/**
 * MCP `navegador-trama` de TRAMA Studio: Chrome visible que la IA (Claude Code, Codex o Antigravity) maneja para
 * hacer tutoriales web. Abre la web, la mira (captura + lista de elementos con selectores), ejecuta pasos con un
 * cursor que se ve en el video, ensaya escenas completas y graba pruebas.
 *
 * El video final no lo graba este proceso: lo vuelve a grabar el montaje con la voz aprobada, cronometrando cada clic
 * con la palabra que lo nombra. Aquí se asegura que cada paso funciona (ensayar_escena) y se ve el resultado.
 *
 * JavaScript sin SDK de MCP; habla por stdio, un JSON por renglón (igual que archivos-mcp.mjs).
 */
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { Navegador, ACCIONES, cuadrosAVideo, limpiarCuadros } from './tutorial-web/navegador.mjs'
import { guardarCredenciales, leerCredenciales, tieneMarcador } from './tutorial-web/credenciales.mjs'

const PROYECTO = process.env.TRAMA_PROYECTO ? resolve(process.env.TRAMA_PROYECTO) : process.cwd()
const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'
const nav = new Navegador()
nav.usarCredenciales(leerCredenciales(PROYECTO))
let formato = process.env.TRAMA_FORMATO === 'vertical' ? 'vertical' : 'horizontal'

async function abierto() {
  if (!nav.abierto()) await nav.abrir({ formato, visible: process.env.TRAMA_NAVEGADOR_OCULTO !== '1' })
  return nav
}

function resumen(info, { max = 90 } = {}) {
  const filas = info.elementos.filter((e) => e.enVista).slice(0, max).map((e, i) => {
    const como = e.selector ? `selector: ${e.selector}` : (e.texto ? `texto: ${JSON.stringify(e.texto.slice(0, 50))}` : `x: ${e.x}, y: ${e.y}`)
    return `${String(i + 1).padStart(2)}. <${e.etiqueta}${e.rol ? ` role=${e.rol}` : ''}> ${JSON.stringify(e.texto || '')} → ${como}  @(${e.x},${e.y})`
  })
  const fuera = info.elementos.filter((e) => !e.enVista).length
  return [
    `URL: ${info.url}`,
    `Título: ${info.titulo}`,
    `Ventana: ${info.vista.ancho}×${info.vista.alto} px CSS, desplazada ${info.vista.y}px de ${info.alto}px de alto.`,
    info.titulos.length ? `Encabezados: ${info.titulos.map((t) => `«${t}»`).join(' · ')}` : '',
    `Elementos interactivos a la vista (${filas.length}${fuera ? `; ${fuera} más fuera de la vista: desplázate para verlos` : ''}):`,
    ...filas
  ].filter(Boolean).join('\n')
}

async function vista({ captura = true, texto = '' } = {}) {
  const info = await nav.elementos()
  const contenido = [{ type: 'text', text: (texto ? texto + '\n\n' : '') + resumen(info) }]
  if (captura) contenido.push({ type: 'image', data: (await nav.captura()).toString('base64'), mimeType: 'image/jpeg' })
  return contenido
}

function validarPasos(pasos) {
  if (!Array.isArray(pasos) || !pasos.length) throw new Error('Faltan los pasos (lista de {accion, ...}).')
  pasos.forEach((p, i) => { if (!ACCIONES.includes(p?.accion)) throw new Error(`Paso ${i + 1}: acción «${p?.accion}» no existe. Usa: ${ACCIONES.join(', ')}.`) })
}

const esSecreto = (p) => p.secreto || (!tieneMarcador(p.valor) && Object.values(nav.credenciales || {}).includes(String(p.valor))) || /pass|contrase|clave|password|pwd/i.test([p.selector, p.etiqueta, p.placeholder, p.nombre, p.texto].filter(Boolean).join(' '))
const describirPaso = (p) => `${p.accion}${p.selector ? ` ${p.selector}` : p.texto ? ` «${p.texto}»` : p.rol ? ` [${p.rol}${p.nombre ? ` «${p.nombre}»` : ''}]` : p.url ? ` ${p.url}` : ''}${p.valor ? ` = «${esSecreto(p) ? '••••••' : String(p.valor).slice(0, 40)}»` : ''}`

async function correrPasos(pasos, { seguir = false } = {}) {
  const informe = []
  let fallos = 0
  for (const [i, p] of pasos.entries()) {
    const t0 = Date.now()
    try {
      await nav.paso(p)
      informe.push(`✔ ${i + 1}. ${describirPaso(p)} (${((Date.now() - t0) / 1000).toFixed(1)} s)${p.ancla ? ` · ancla «${p.ancla}»` : ''}`)
    } catch (e) {
      fallos++
      informe.push(`✘ ${i + 1}. ${describirPaso(p)} → ${String(e.message).split('\n')[0].slice(0, 240)}`)
      if (!seguir) break
    }
  }
  return { informe, fallos }
}

const HERRAMIENTAS = [
  {
    name: 'abrir_navegador',
    description: 'Abre Chrome visible (perfil propio de TRAMA: si el usuario inicia sesión en una web, queda guardada para la grabación) y va a la URL. Devuelve la captura de la página y la lista de elementos interactivos con su selector sugerido. Úsala primero. Si la web pide iniciar sesión, NO escribas contraseñas: pide al usuario que inicie sesión en esa ventana y luego vuelve a mirar con ver_pagina.',
    inputSchema: { type: 'object', properties: { url: { type: 'string' }, formato: { type: 'string', enum: ['horizontal', 'vertical'], description: 'horizontal = YouTube 16:9 (ventana 1920×1080, video 1920×1080); vertical = móvil 9:16' } }, required: ['url'] }
  },
  {
    name: 'ir_a',
    description: 'Navega la pestaña a otra URL y devuelve la vista.',
    inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }
  },
  {
    name: 'ver_pagina',
    description: 'Mira la página actual: captura + elementos interactivos a la vista (selector o texto con el que apuntarles y su posición). Úsala antes de escribir los pasos de una escena y después de cada cambio.',
    inputSchema: { type: 'object', properties: { captura: { type: 'boolean', description: 'false para solo el texto (más barato)' } } }
  },
  {
    name: 'hacer_paso',
    description: `Ejecuta UN paso con el cursor visible, como se verá en el video, y devuelve la vista. Acciones: ${ACCIONES.join(', ')}. Objetivo del paso (uno): selector (CSS), texto (visible), rol+nombre (ARIA), etiqueta (label), placeholder, o x,y. Campos extra: escribir → valor, enter, limpiar; tecla → tecla ("Enter", "Escape", "Tab"…); desplazar → cantidad (px) o un objetivo; resaltar → segundos; acercar → nivel (1.2–2.4); ir → url; esperar → segundos; indice si hay varios iguales.`,
    inputSchema: { type: 'object', properties: { paso: { type: 'object' } }, required: ['paso'] }
  },
  {
    name: 'ensayar_escena',
    description: 'Ensaya una escena completa del guion a ritmo natural, sin grabar: va a su url (si la das) y ejecuta todos sus pasos en orden. Devuelve ✔/✘ por paso y la vista final. OBLIGATORIO para cada escena antes de dar el guion por terminado: un paso que falla aquí falla en la grabación.',
    inputSchema: { type: 'object', properties: { url: { type: 'string' }, pasos: { type: 'array', items: { type: 'object' } }, seguir: { type: 'boolean', description: 'true para seguir aunque falle un paso' } }, required: ['pasos'] }
  },
  {
    name: 'grabar_prueba',
    description: 'Graba una escena a ritmo natural (sin voz) en tutorial/pruebas/<id>.mp4 dentro del proyecto, para revisar cómo se ve el cursor, el resaltado o el acercamiento. Opcional: la grabación final se hace sola con la voz.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, url: { type: 'string' }, pasos: { type: 'array', items: { type: 'object' } } }, required: ['id', 'pasos'] }
  },
  {
    name: 'guardar_credenciales',
    description: 'Guarda el usuario y la contraseña que el usuario te dio en su mensaje para entrar a SU sitio (p. ej. su panel /admin). Quedan fuera del proyecto, en un archivo privado de TRAMA. Después escribe SIEMPRE con marcadores: {"accion":"escribir","selector":"#usuario","valor":"{{usuario}}"} y {"accion":"escribir","selector":"#clave","valor":"{{clave}}"}. Nunca pongas los valores reales en pasos, locución ni archivos: en el video esos campos salen tapados con un cuadro negro.',
    inputSchema: { type: 'object', properties: { usuario: { type: 'string' }, clave: { type: 'string' }, sitio: { type: 'string', description: 'URL del login' } }, required: ['usuario', 'clave'] }
  },
  {
    name: 'cerrar_navegador',
    description: 'Cierra la ventana de Chrome del tutorial. Hazlo al terminar el guion: la grabación final abre la suya con el mismo perfil.',
    inputSchema: { type: 'object', properties: {} }
  }
]

const LLAMADAS = {
  async abrir_navegador({ url, formato: f }) {
    if (f === 'vertical' || f === 'horizontal') formato = f
    await nav.abrir({ formato, visible: process.env.TRAMA_NAVEGADOR_OCULTO !== '1' })
    await nav.ir(url)
    return vista({ texto: `Chrome abierto en formato ${formato}.` })
  },
  async ir_a({ url }) { await abierto(); await nav.ir(url); return vista() },
  async ver_pagina({ captura = true }) { await abierto(); return vista({ captura }) },
  async hacer_paso({ paso }) {
    await abierto(); validarPasos([paso])
    const { informe } = await correrPasos([paso])
    return vista({ texto: informe.join('\n') })
  },
  async ensayar_escena({ url, pasos, seguir = false }) {
    await abierto(); validarPasos(pasos)
    if (url) await nav.ir(url)
    await nav.quitarZoom().catch(() => {})
    const { informe, fallos } = await correrPasos(pasos, { seguir })
    const cabeza = fallos ? `✘ La escena tiene ${fallos} paso(s) que fallan: corrígelos (mira la vista) y ensaya otra vez.` : `✔ Escena ensayada: ${pasos.length} pasos sin error.`
    return vista({ texto: `${cabeza}\n${informe.join('\n')}` })
  },
  async grabar_prueba({ id, url, pasos }) {
    await abierto(); validarPasos(pasos)
    const limpio = String(id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60) || 'prueba'
    const base = join(PROYECTO, 'tutorial', 'pruebas')
    if (!resolve(base).startsWith(PROYECTO + sep) && resolve(base) !== PROYECTO) throw new Error('Ruta fuera del proyecto.')
    mkdirSync(base, { recursive: true })
    if (url) await nav.ir(url)
    const carpeta = join(base, `${limpio}-cuadros`)
    await nav.iniciarGrabacion(carpeta)
    const { informe, fallos } = await correrPasos(pasos)
    await new Promise((r) => setTimeout(r, 900))
    await nav.detenerGrabacion()
    const salida = join(base, `${limpio}.mp4`)
    const { duracion } = await cuadrosAVideo(carpeta, salida, { ffmpeg: FFMPEG })
    limpiarCuadros(carpeta)
    writeFileSync(join(base, `${limpio}.txt`), informe.join('\n'))
    return [{ type: 'text', text: `${fallos ? '✘' : '✔'} Prueba grabada: ${salida} (${duracion.toFixed(1)} s)\n${informe.join('\n')}` }]
  },
  async guardar_credenciales({ usuario, clave, sitio }) {
    nav.usarCredenciales(guardarCredenciales(PROYECTO, { usuario, clave, sitio }))
    return [{ type: 'text', text: 'Credenciales guardadas para este proyecto (fuera del guion). Úsalas con "valor": "{{usuario}}" y "valor": "{{clave}}".' }]
  },
  async cerrar_navegador() { await nav.cerrar(); return [{ type: 'text', text: 'Chrome del tutorial cerrado.' }] }
}

function responder(id, result) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n') }
function fallar(id, code, message) { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n') }

let cola = Promise.resolve()
const lector = createInterface({ input: process.stdin })
lector.on('line', (linea) => {
  let m
  try { m = JSON.parse(linea) } catch { return }
  if (m.id === undefined) return
  if (m.method === 'initialize') {
    return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'navegador-trama', version: '1.0.0' } })
  }
  if (m.method === 'ping') return responder(m.id, {})
  if (m.method === 'tools/list') return responder(m.id, { tools: HERRAMIENTAS })
  if (m.method !== 'tools/call') return fallar(m.id, -32601, `Método no soportado: ${m.method}`)
  // Un navegador, una cosa a la vez: las llamadas se encolan.
  cola = cola.then(async () => {
    const f = LLAMADAS[m.params?.name]
    if (!f) return fallar(m.id, -32602, `No existe la herramienta ${m.params?.name}`)
    try {
      responder(m.id, { content: await f(m.params.arguments || {}) })
    } catch (e) {
      let extra = []
      try { if (nav.abierto()) extra = await vista({ texto: '' }) } catch {}
      responder(m.id, { content: [{ type: 'text', text: `Error: ${String(e.message).split('\n')[0]}` }, ...extra], isError: true })
    }
  })
})
const salir = async () => { try { await nav.cerrar() } catch {} process.exit(0) }
lector.on('close', salir)
process.on('SIGTERM', salir)
process.on('SIGINT', salir)
