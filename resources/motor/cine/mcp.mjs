// The MCP `cine`: what the AI of «Realista» needs to direct before a single credit is spent.
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { servirMcp } from '../mcp-stdio.mjs'
import { fueraDelAsar, resolverBinario } from '../plataforma.mjs'
import { dibujarGuia } from './claves.mjs'
import { resumenDeDireccion } from './direccion.mjs'
import { estadoDeCine } from './montaje.mjs'
import { FPS, lineaDeTiempo, pasosDe } from './secuencia.mjs'

const texto = (description) => ({ type: 'string', description })
const HERRAMIENTAS = [
  { name: 'dibujar_guia', description: 'Dibuja la guía 3D cine/guias/<clave>.js y te la enseña. Es gratis: corrígela hasta que el encuadre, el tamaño y las poses cuenten el momento.', inputSchema: { type: 'object', required: ['clave'], properties: { clave: texto('id de la clave') } } },
  { name: 'pintar_clave', description: 'Pinta la imagen clave encima de su guía ya dibujada y te la enseña (tarda 1 o 2 minutos). No gasta créditos de Flow. Guarda la pintura anterior por si era mejor.', inputSchema: { type: 'object', required: ['clave'], properties: { clave: texto('id de la clave'), referencias: { type: 'array', maxItems: 2, items: { type: 'string' }, description: 'Hasta 2 imágenes del proyecto donde ya se ve el mismo reparto: claves ya pintadas, fotos del usuario o cine/cuadros/<tramo>_fin.png. Vacío solo en la primera.' }, reiluminar: { type: 'boolean', description: 'true: conserva la imagen ya pintada (o la de «sobre») y cambia solo la luz, según «iluminacion». Úsala si salió plana o si cambia el plan de luz' }, sobre: texto('Cuadro real de la película (cine/cuadros/<tramo>_fin.png u otra clave) que se retoca en vez de usar la guía: conserva cámara, lugar y tamaños. Para la imagen a la que llega un giro'), cambios: texto('Qué corregir respecto a la pintura anterior, en inglés') } } },
  { name: 'escuchar_musica', description: 'Escucha la música de un video o audio del proyecto (la referencia que mandó el usuario) y dice género, instrumentos, tempo y qué «animo» se le parece. Úsala antes de decidir la música siempre que haya una referencia con sonido.', inputSchema: { type: 'object', required: ['archivo'], properties: { archivo: texto('ruta dentro del proyecto, p. ej. fuentes/grabaciones/x.MOV') } } },
  { name: 'revisar_secuencia', description: 'Comprueba cine/secuencia.json: errores, duración, cortes, clips que faltan y créditos que costarán. Llámala antes de responder.', inputSchema: { type: 'object', properties: {} } }
]

export function crearManejadorCine({ url, proyecto, formato = 'horizontal', fetchImpl = globalThis.fetch }) {
  // A preview: past about a megabyte some engines hand the image to the model as text, and it never sees it.
  const imagen = (ruta) => ({ type: 'image', data: execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-i', ruta, '-vf', 'scale=960:960:force_original_aspect_ratio=decrease', '-frames:v', '1', '-q:v', '5', '-f', 'mjpeg', '-'], { maxBuffer: 1 << 25 }).toString('base64'), mimeType: 'image/jpeg' })
  const llamadas = {
    async dibujar_guia({ clave }) { return [{ type: 'text', text: `Guía de ${clave}. ¿Se lee la acción? ¿Las poses pesan? ¿El encuadre es el del momento?` }, imagen(await dibujarGuia({ carpeta: proyecto, clave, formato }))] },
    async pintar_clave(args) {
      const r = await (await fetchImpl(`${url}/api/cine/clave`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...args, proyecto, formato }) })).json()
      if (!r.success) throw new Error(r.error)
      return [{ type: 'text', text: [`Pintada en ${r.archivo}. Compárala con su guía y con las demás: mismo reparto, misma ropa, misma luz, y los mismos objetos del decorado: cuéntalos.`, ...r.avisos.map((a) => `⚠ ${a}`)].join('\n') }, imagen(join(proyecto, r.archivo))]
    },
    async escuchar_musica({ archivo }) {
      const r = await (await fetchImpl(`${url}/api/cine/musica`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyecto, archivo }) })).json()
      if (!r.success) throw new Error(r.error)
      return r.texto
    },
    async revisar_secuencia() {
      const e = await estadoDeCine(proyecto, formato)
      if (e.errores.length) return `Corrige antes de responder:\n- ${e.errores.join('\n- ')}`
      const pasos = pasosDe(e.plan), l = lineaDeTiempo(e.plan, (id) => e.clips[id]?.cuadros || pasos.find((p) => p.id === id).segundos * FPS)
      return [
        `Bien. ${l.total.toFixed(1)} s, ${pasos.length} clips, cortes en ${l.cortes.map((t) => `${t.toFixed(1)} s`).join(', ') || 'ninguno'}.`,
        ...l.tramos.map((t) => `- ${t.id} (toma ${t.toma}): ${t.t0.toFixed(1)}–${(t.t0 + t.cuadros / FPS).toFixed(1)} s`), ...resumenDeDireccion(e.plan, e.plan.tomas.flatMap((t) => t.tramos)), `Eventos: ${l.eventos.map((x) => `${x.tipo} ${x.t.toFixed(1)} s`).join(', ') || 'ninguno'}.`,
        `Voz: ${l.voces.length || pasos.some((p) => p.dice.length) ? [...l.voces.map((v) => `${v.t.toFixed(1)} s «${v.texto}»`), ...pasos.flatMap((p) => p.dice.map((v) => `a cámara en ${p.id} «${v.texto}»`))].join(' · ') : Array.isArray(e.plan.voces) ? 'muda, por decisión tuya. Si el usuario, su referencia o la idea aprobada llevaban voz, corrígelo.' : '⚠ falta decidirla: escribe «voces» con las frases, o [] si la escena es muda.'}`,
        `Música: ${e.plan.musica || 'original'}${(e.plan.musica || 'original') === 'original' ? `, ánimo ${e.plan.animo || 'tenso'}` : ''}. ${e.plan.musicaPorque || ''}`,
        e.pendientes.length ? `Por generar: ${e.pendientes.map((p) => p.id).join(', ')} · ${e.creditos} créditos de Flow. Díselo al usuario.` : 'No falta ningún clip: solo se vuelve a montar, gratis.', ...e.avisos.map((a) => `⚠ ${a}`)
      ].join('\n')
    }
  }
  return { tools: HERRAMIENTAS, call: async (nombre, args) => { const f = llamadas[nombre]; if (!f) throw new Error(`Herramienta desconocida: ${nombre}`); return f(args || {}) } }
}

export function mcpCine({ proyecto, formato, serverUrl } = {}) {
  return proyecto ? [{ name: 'cine', command: process.execPath, args: [fueraDelAsar(fileURLToPath(import.meta.url))], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_URL: serverUrl, TRAMA_PROYECTO: String(proyecto), TRAMA_FORMATO: formato === 'vertical' ? 'vertical' : 'horizontal' } }] : []
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) servirMcp({ nombre: 'cine', manejador: crearManejadorCine({ url: process.env.TRAMA_URL || 'http://127.0.0.1:4949', proyecto: resolve(process.env.TRAMA_PROYECTO || '.'), formato: process.env.TRAMA_FORMATO }) })
