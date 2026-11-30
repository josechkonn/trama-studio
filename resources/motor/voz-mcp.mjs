/**
 * El MCP `voz`: las herramientas con que un agente (Claude, Codex u OpenCode) pide la voz de un video a TRAMA, que la
 * genera en Google AI Studio con la cuenta del usuario (`index.ts`). Solo habla con la API del servidor (`TRAMA_URL`):
 * la sesión de Google no pasa por aquí. Es JavaScript sin paquetes, para que el Node de TRAMA lo corra igual en el repo
 * y en la app compilada (`scripts/compilar.mjs` lo copia tal cual). Habla MCP por stdio, un JSON por renglón.
 *
 * Cada herramienta espera como mucho 40 s a que acabe la voz: Codex corta una herramienta a los 60. Si no acabó, dice
 * el id para seguir esperando con `estado_voz`.
 */
import { createInterface } from 'node:readline'
import { existsSync, readFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const URL_TRAMA = process.env.TRAMA_URL ?? 'http://127.0.0.1:4949'
const ESPERA = 40

const HERRAMIENTAS = [
  {
    name: 'voces',
    description:
      'Lista las voces disponibles en VoiceStudio local (gratis, clonadas en Apple Silicon), ElevenLabs (incluyendo voces personalizadas y tokens restantes) y Google AI Studio (gratis).',
    inputSchema: {
      type: 'object',
      properties: {
        buscar: { type: 'string', description: 'Filtro opcional por nombre, descripción o grupo («Bity», «deep», «Podcast»)' },
        proveedor: { type: 'string', enum: ['todos', 'voicestudio', 'ai-studio', 'elevenlabs'], description: 'Filtrar por proveedor (por defecto todos)' }
      }
    }
  },
  {
    name: 'generar_voz',
    description:
      'Genera la narración usando VoiceStudio local (voicestudio), ElevenLabs (elevenlabs) o Google AI Studio (ai-studio) y deja el WAV masterizado (-16 LUFS) en `salida`. Para la voz clonada local de VoiceStudio pasa `proveedor: "voicestudio"`, `voz` y opcionalmente `voiceId`.',
    inputSchema: {
      type: 'object',
      properties: {
        proveedor: { type: 'string', enum: ['voicestudio', 'ai-studio', 'elevenlabs'], description: 'Proveedor de voz (voicestudio, elevenlabs o ai-studio; por defecto ai-studio)' },
        voz: { type: 'string', description: 'Nombre de la voz en VoiceStudio (ej. Bity), ElevenLabs o AI Studio (Achird, Kore, Fola…)' },
        voiceId: { type: 'string', description: 'ID exacto de voz en VoiceStudio o ElevenLabs (opcional si se pasa el nombre en `voz`)' },
        modelo: { type: 'string', description: 'Modelo de ElevenLabs (por defecto eleven_v4 con emociones [tags]; también eleven_v4_turbo, eleven_v3, eleven_multilingual_v2)' },
        autoEmociones: { type: 'boolean', description: 'Inyectar automáticamente Audio Tags de emoción [excited], [curious], [softly]… para Eleven v4/v3 (por defecto true)' },
        texto: { type: 'string', description: 'Lo que se narra' },
        archivo: { type: 'string', description: 'O la ruta absoluta de un .md o .txt con lo que se narra' },
        salida: { type: 'string', description: 'La ruta absoluta del .wav que deja' }
      },
      required: ['voz', 'salida']
    }
  },
  {
    name: 'estado_voz',
    description: 'Espera hasta 40 s a una voz que pediste con generar_voz (AI Studio) y dice si ya está (y dónde) o por qué falló.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'El id que dio generar_voz' } }, required: ['id'] }
  }
]

async function pedir(ruta, datos) {
  const r = await fetch(`${URL_TRAMA}${ruta}`, datos ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) } : {})
  const json = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(json.error ?? `TRAMA respondió ${r.status}`)
  return json
}

function contar(t) {
  if (t.estado === 'lista') return `Lista: ${t.archivo} (${t.segundos} s de voz, ${t.voz}, ${t.palabras} palabras).`
  if (t.estado === 'error') throw new Error(`La voz no salió: ${t.error}`)
  return `Sigue ${t.estado === 'en-fila' ? 'esperando su turno' : 'generándose'} (${t.palabras} palabras, voz ${t.voz}). Llama a estado_voz con id "${t.id}" para esperarla; mientras, sigue con lo que no necesita la voz.`
}

const LLAMADAS = {
  async voces({ buscar, proveedor = 'todos' } = {}) {
    const b = buscar?.toLowerCase()
    const bloques = []
    if (proveedor === 'todos' || proveedor === 'voicestudio') {
      const vs = await pedir('/api/voicestudio/estado').catch(() => null)
      if (vs?.instalado) {
        const vocesVs = (vs.voces || []).filter((v) => !b || `${v.nombre || v.name || ''} ${v.descripcion || ''} ${v.idioma || ''}`.toLowerCase().includes(b))
        const listaVs = vocesVs.map((v) => `${v.nombre || v.name} [id=${v.voiceId || v.id}]`).join('; ')
        const fallbackDefecto = !listaVs && vs.vozPorDefectoNombre
          ? `Voz por defecto guardada: ${vs.vozPorDefectoNombre}${vs.vozPorDefectoId ? ` [id=${vs.vozPorDefectoId}]` : ''} (VoiceStudio arrancará automáticamente al llamar a generar_voz)`
          : '(VoiceStudio está dormido; se iniciará automáticamente al llamar a generar_voz con el nombre o voiceId asignado)'
        bloques.push([
          `VoiceStudio local (${vs.ejecutando ? 'activo' : 'instalado · se inicia automático al sintetizar'}). ${vocesVs.length} voces:`,
          listaVs || fallbackDefecto
        ].join('\n'))
      } else if (proveedor === 'voicestudio') {
        bloques.push('VoiceStudio local: no instalado en esta máquina.')
      }
    }
    if (proveedor === 'todos' || proveedor === 'ai-studio') {
      const e = await pedir('/api/voz')
      if (!e.cuenta && !e.tieneApiKey) {
        bloques.push('Google AI Studio: sin cuenta conectada (conéctala en Opciones → Voz).')
      } else {
        const voces = (e.voces || []).filter((v) => !b || `${v.nombre} ${v.descripcion} ${v.grupo}`.toLowerCase().includes(b))
        const grupos = Map.groupBy(voces, (v) => v.grupo)
        bloques.push([`Google AI Studio (${e.cuenta || 'API Key'}). ${voces.length} voces${b ? ` con «${buscar}»` : ''}:`, ...[...grupos].map(([g, vs]) => `${g}: ${vs.map((v) => `${v.nombre} (${v.descripcion})`).join('; ')}`)].join('\n'))
      }
    }
    if (proveedor === 'todos' || proveedor === 'elevenlabs') {
      const el = await pedir('/api/elevenlabs/estado').catch(() => null)
      if (el?.conectado) {
        const sub = el.suscripcion
        const vocesEl = (el.voces || []).filter((v) => !b || `${v.nombre} ${v.descripcion} ${v.grupo} ${v.idioma}`.toLowerCase().includes(b))
        const gruposEl = Map.groupBy(vocesEl, (v) => v.grupo)
        bloques.push([
          `ElevenLabs (Plan ${sub?.tier || 'activo'} · ${sub ? `${sub.disponibles}/${sub.limite} tokens disponibles` : 'conectado'}). ${vocesEl.length} voces:`,
          ...[...gruposEl].map(([g, vs]) => `${g}: ${vs.map((v) => `${v.nombre} [id=${v.voiceId}] (${v.descripcion})`).join('; ')}`)
        ].join('\n'))
      } else if (proveedor === 'elevenlabs') {
        bloques.push('ElevenLabs: sin conectar (configúralo en Opciones → Voz → ElevenLabs).')
      }
    }
    return bloques.join('\n\n')
  },
  async generar_voz({ proveedor = 'ai-studio', voz, voiceId, modelo, autoEmociones = true, texto, archivo, salida }) {
    const prov = String(proveedor || 'ai-studio').toLowerCase()
    if (prov === 'voicestudio') {
      const textoFinal = texto || (archivo ? readFileSync(archivo, 'utf8') : '')
      if (!String(textoFinal || '').trim()) throw new Error('Falta texto o archivo para sintetizar con VoiceStudio.')
      const r = await pedir('/api/voice/synthesize', {
        provider: 'voicestudio',
        voice: voz,
        voiceId,
        text: textoFinal,
        projectId: 'mcp'
      })
      if (salida && r.audioPath && r.audioPath !== salida) {
        mkdirSync(dirname(salida), { recursive: true })
        copyFileSync(r.audioPath, salida)
      }
      return `Lista (VoiceStudio local): ${salida || r.audioPath} (${r.duration} s de voz, ${r.voice}, voiceId=${r.voiceId || voiceId || ''}).`
    }
    if (prov === 'elevenlabs' || voiceId) {
      const textoFinal = texto || (archivo ? readFileSync(archivo, 'utf8') : '')
      const r = await pedir('/api/voice/synthesize', {
        provider: 'elevenlabs',
        voice: voz,
        voiceId,
        modelId: modelo || 'eleven_v4',
        autoEmociones,
        text: textoFinal,
        projectId: 'mcp'
      })
      if (salida && r.audioPath && r.audioPath !== salida) {
        mkdirSync(dirname(salida), { recursive: true })
        copyFileSync(r.audioPath, salida)
      }
      return `Lista (${r.provider === 'voicestudio' ? 'VoiceStudio respaldo' : 'ElevenLabs'}): ${salida || r.audioPath} (${r.duration} s de voz, ${r.voice}, tokens usados: ${r.caracteresUsados ?? 0}, restantes: ${r.cuotaRestante ?? '—'}).`
    }
    const t = await pedir('/api/voz/generar', { voz, texto, archivo, salida })
    return contar(t.estado === 'lista' || t.estado === 'error' ? t : await pedir(`/api/voz/trabajos/${t.id}?esperar=${ESPERA}`))
  },
  async estado_voz({ id }) {
    return contar(await pedir(`/api/voz/trabajos/${encodeURIComponent(id)}?esperar=${ESPERA}`))
  }
}

/** Construye la entrada mcpExtra `voz-trama` para Claude Code, Codex y Antigravity ACP. */
export function mcpVoz({ serverUrl = 'http://127.0.0.1:4949' } = {}) {
  let script = fileURLToPath(new URL('./voz-mcp.mjs', import.meta.url))
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) {
    script = script.replace('app.asar/', 'app.asar.unpacked/')
  }
  if (!existsSync(script)) return []
  return [{
    name: 'voz-trama',
    command: process.execPath,
    args: [script],
    env: {
      ELECTRON_RUN_AS_NODE: '1',
      TRAMA_URL: String(serverUrl || 'http://127.0.0.1:4949')
    }
  }]
}

const responder = (id, cosa) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...cosa })}\n`)

const esMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
if (esMain) {
  createInterface({ input: process.stdin }).on('line', async (renglon) => {
    let m
    try {
      m = JSON.parse(renglon)
    } catch {
      return
    }
    if (m.id === undefined) return // las notificaciones no se contestan
    if (m.method === 'initialize')
      return responder(m.id, { result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'voz-trama', version: '1.1.0' } } })
    if (m.method === 'ping') return responder(m.id, { result: {} })
    if (m.method === 'tools/list') return responder(m.id, { result: { tools: HERRAMIENTAS } })
    if (m.method === 'tools/call') {
      const llamada = LLAMADAS[m.params?.name]
      if (!llamada) return responder(m.id, { error: { code: -32602, message: `No hay herramienta ${m.params?.name}` } })
      try {
        responder(m.id, { result: { content: [{ type: 'text', text: await llamada(m.params.arguments ?? {}) }] } })
      } catch (e) {
        responder(m.id, { result: { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true } })
      }
      return
    }
    responder(m.id, { error: { code: -32601, message: `No sé hacer ${m.method}` } })
  })
}
