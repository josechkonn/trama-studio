/**
 * El MCP `voz`: las herramientas con que un agente (Claude, Codex u OpenCode) pide la voz de un video a Sloth, que la
 * genera en Google AI Studio con la cuenta del usuario (`index.ts`). Solo habla con la API del servidor (`SLOTH_URL`):
 * la sesión de Google no pasa por aquí. Es JavaScript sin paquetes, para que el Node de Sloth lo corra igual en el repo
 * y en la app compilada (`scripts/compilar.mjs` lo copia tal cual). Habla MCP por stdio, un JSON por renglón.
 *
 * Cada herramienta espera como mucho 40 s a que acabe la voz: Codex corta una herramienta a los 60. Si no acabó, dice
 * el id para seguir esperando con `estado_voz`.
 */
import { createInterface } from 'node:readline'

const URL_SLOTH = process.env.SLOTH_URL ?? 'http://127.0.0.1:4949'
const ESPERA = 40

const HERRAMIENTAS = [
  {
    name: 'voces',
    description:
      'Lista las voces disponibles en Google AI Studio (gratis) y en ElevenLabs (incluyendo voces personalizadas/clonadas y tokens restantes si está conectado).',
    inputSchema: {
      type: 'object',
      properties: {
        buscar: { type: 'string', description: 'Filtro opcional por nombre, descripción o grupo («Bity», «deep», «Podcast»)' },
        proveedor: { type: 'string', enum: ['todos', 'ai-studio', 'elevenlabs'], description: 'Filtrar por proveedor (por defecto todos)' }
      }
    }
  },
  {
    name: 'generar_voz',
    description:
      'Genera la narración en Google AI Studio o ElevenLabs y deja el WAV masterizado (24 kHz mono, -16 LUFS) en `salida`. Para usar una voz personalizada de ElevenLabs pasa `proveedor: "elevenlabs"` y el nombre o `voiceId`.',
    inputSchema: {
      type: 'object',
      properties: {
        proveedor: { type: 'string', enum: ['ai-studio', 'elevenlabs'], description: 'Proveedor de voz (por defecto ai-studio)' },
        voz: { type: 'string', description: 'Nombre de la voz en AI Studio (Achird, Kore, Fola…) o nombre/ID en ElevenLabs (ej. Bity)' },
        voiceId: { type: 'string', description: 'ID exacto de voz de ElevenLabs (opcional si se pasa el nombre en `voz`)' },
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
    description: 'Espera hasta 40 s a una voz que pediste con generar_voz y dice si ya está (y dónde) o por qué falló.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'El id que dio generar_voz' } }, required: ['id'] }
  }
]

async function pedir(ruta, datos) {
  const r = await fetch(`${URL_SLOTH}${ruta}`, datos ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) } : {})
  const json = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(json.error ?? `Sloth respondió ${r.status}`)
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
    if (proveedor !== 'elevenlabs') {
      const e = await pedir('/api/voz')
      if (!e.cuenta && !e.tieneApiKey) {
        bloques.push('Google AI Studio: sin cuenta conectada (conéctala en Opciones → Voz).')
      } else {
        const voces = (e.voces || []).filter((v) => !b || `${v.nombre} ${v.descripcion} ${v.grupo}`.toLowerCase().includes(b))
        const grupos = Map.groupBy(voces, (v) => v.grupo)
        bloques.push([`Google AI Studio (${e.cuenta || 'API Key'}). ${voces.length} voces${b ? ` con «${buscar}»` : ''}:`, ...[...grupos].map(([g, vs]) => `${g}: ${vs.map((v) => `${v.nombre} (${v.descripcion})`).join('; ')}`)].join('\n'))
      }
    }
    if (proveedor !== 'ai-studio') {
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
    if (proveedor === 'elevenlabs' || voiceId) {
      let textoFinal = texto
      if (!textoFinal && archivo) {
        const { readFileSync } = await import('node:fs')
        textoFinal = readFileSync(archivo, 'utf8')
      }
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
        const { copyFileSync, mkdirSync } = await import('node:fs')
        const { dirname } = await import('node:path')
        mkdirSync(dirname(salida), { recursive: true })
        copyFileSync(r.audioPath, salida)
      }
      return `Lista (ElevenLabs): ${salida || r.audioPath} (${r.duration} s de voz, ${r.voice}, tokens usados: ${r.caracteresUsados ?? 0}, restantes: ${r.cuotaRestante ?? '—'}).`
    }
    const t = await pedir('/api/voz/generar', { voz, texto, archivo, salida })
    return contar(t.estado === 'lista' || t.estado === 'error' ? t : await pedir(`/api/voz/trabajos/${t.id}?esperar=${ESPERA}`))
  },
  async estado_voz({ id }) {
    return contar(await pedir(`/api/voz/trabajos/${encodeURIComponent(id)}?esperar=${ESPERA}`))
  }
}

const responder = (id, cosa) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...cosa })}\n`)

createInterface({ input: process.stdin }).on('line', async (renglon) => {
  let m
  try {
    m = JSON.parse(renglon)
  } catch {
    return
  }
  if (m.id === undefined) return // las notificaciones no se contestan
  if (m.method === 'initialize')
    return responder(m.id, { result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'voz', version: '1.0.0' } } })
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
