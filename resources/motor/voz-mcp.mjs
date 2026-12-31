/**
 * MCP `voz-trama`: narrations made by TRAMA with the voices of the user (VoiceStudio on this computer, ElevenLabs or
 * Google AI Studio). It only talks to the local server, so no key or session goes through here.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { servirMcp } from './mcp-stdio.mjs'
import { fueraDelAsar } from './plataforma.mjs'

const LOCAL = 'http://127.0.0.1:4949'
// Codex gives up on a tool after 60 s: a longer voice is asked for again with estado_voz.
const ESPERA_S = 40
const AQUI = fileURLToPath(import.meta.url)

async function api(ruta, cuerpo) {
  const respuesta = await fetch((process.env.TRAMA_URL || LOCAL) + ruta, cuerpo && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) throw new Error(datos?.error || `TRAMA contestó con el código ${respuesta.status}.`)
  return datos || {}
}

/** One line per voice: name, id to ask for it and what it is like. */
const lista = (voces, buscar) => voces
  .map((v) => ({ nombre: v.nombre || v.name, id: v.voiceId || v.id, sobre: [v.descripcion, v.grupo, v.idioma].filter(Boolean).join(', ') }))
  .filter((v) => !buscar || `${v.nombre} ${v.sobre}`.toLowerCase().includes(buscar.toLowerCase()))
  .map((v) => `- ${v.nombre}${v.id ? ` [voiceId=${v.id}]` : ''}${v.sobre ? `: ${v.sobre}` : ''}`)

const PROVEEDORES = {
  voicestudio: {
    titulo: 'VoiceStudio (en este equipo, sin costo)',
    async estado() {
      const e = await api('/api/voicestudio/estado')
      if (!e.instalado) return { falta: 'no está instalado' }
      const defecto = e.vozPorDefectoNombre ? [{ nombre: e.vozPorDefectoNombre, voiceId: e.vozPorDefectoId, descripcion: 'voz por defecto' }] : []
      return { voces: e.voces?.length ? e.voces : defecto, nota: e.ejecutando ? '' : 'está cerrado y se abre solo al generar' }
    }
  },
  elevenlabs: {
    titulo: 'ElevenLabs',
    async estado() {
      const { conectado, suscripcion: s, voces } = await api('/api/elevenlabs/estado')
      if (!conectado) return { falta: 'no está conectado (Opciones → Voz → ElevenLabs)' }
      return { voces, nota: s ? `quedan ${s.disponibles} de ${s.limite} tokens` : '' }
    }
  },
  'ai-studio': {
    titulo: 'Google AI Studio (sin costo)',
    async estado() {
      const { cuenta, tieneApiKey, voces } = await api('/api/voz')
      // Its voices are asked for by name: they have no other id.
      return cuenta || tieneApiKey ? { voces: (voces || []).map(({ nombre, descripcion, grupo }) => ({ nombre, descripcion, grupo })) } : { falta: 'no hay cuenta conectada (Opciones → Voz)' }
    }
  }
}

async function voces({ proveedor = 'todos', buscar }) {
  const pedidos = Object.entries(PROVEEDORES).filter(([id]) => proveedor === 'todos' || proveedor === id)
  const partes = await Promise.all(pedidos.map(async ([id, p]) => {
    const { voces = [], nota, falta } = await p.estado().catch((e) => ({ falta: e.message }))
    if (falta) return `${p.titulo}: ${falta}.`
    const lineas = lista(voces, buscar)
    return [`${p.titulo}, proveedor "${id}"${nota ? ` (${nota})` : ''}:`, ...(lineas.length ? lineas : ['- ninguna voz coincide'])].join('\n')
  }))
  return partes.join('\n\n')
}

function contarTrabajo(t) {
  if (t.estado === 'error') throw new Error(`No se pudo generar la voz: ${t.error}`)
  if (t.estado === 'lista') return `Voz lista en ${t.archivo}: ${t.segundos} s, voz ${t.voz}.`
  return `La voz todavía se está generando. Sigue con lo que no dependa de ella y llama a estado_voz con id "${t.id}".`
}

const esperar = async (id) => contarTrabajo(await api(`/api/voz/trabajos/${encodeURIComponent(id)}?esperar=${ESPERA_S}`))

async function generar({ proveedor, voz, voiceId, modelo, autoEmociones = true, texto, archivo, salida }) {
  const quien = String(proveedor || (voiceId ? 'elevenlabs' : 'ai-studio')).toLowerCase()
  if (!PROVEEDORES[quien]) throw new Error(`No conozco el proveedor "${proveedor}". Usa ${Object.keys(PROVEEDORES).join(', ')}.`)
  if (quien === 'ai-studio' && !voiceId) {
    const trabajo = await api('/api/voz/generar', { voz, texto, archivo, salida })
    return ['lista', 'error'].includes(trabajo.estado) ? contarTrabajo(trabajo) : esperar(trabajo.id)
  }
  const narrado = texto || (archivo && readFileSync(archivo, 'utf8')) || ''
  if (!narrado.trim()) throw new Error('No hay nada que narrar: pasa `texto` o `archivo`.')
  const deEleven = quien !== 'voicestudio'
  const r = await api('/api/voice/synthesize', {
    provider: deEleven ? 'elevenlabs' : quien, voice: voz, voiceId, text: narrado, projectId: 'mcp',
    ...(deEleven && { modelId: modelo || 'eleven_v4', autoEmociones })
  })
  if (salida && r.audioPath && resolve(salida) !== resolve(r.audioPath)) {
    mkdirSync(dirname(salida), { recursive: true })
    copyFileSync(r.audioPath, salida)
  }
  const detalles = [`${r.duration} s`, `voz ${r.voice}`, r.voiceId && `voiceId ${r.voiceId}`]
  if (r.provider === 'elevenlabs') detalles.push(`${r.caracteresUsados ?? 0} tokens usados`, `quedan ${r.cuotaRestante ?? 'sin dato'}`)
  else if (deEleven) detalles.push('hecha con VoiceStudio porque ElevenLabs no estaba disponible')
  return `Voz lista en ${salida || r.audioPath}: ${detalles.filter(Boolean).join(', ')}.`
}

const cadena = (description, extra) => ({ type: 'string', description, ...extra })
const HERRAMIENTAS = {
  voces: {
    hacer: voces,
    description: 'Voces que el usuario puede usar ahora mismo, con su proveedor, su voiceId y los tokens que le quedan.',
    propiedades: { proveedor: cadena('Solo las de este proveedor', { enum: ['todos', ...Object.keys(PROVEEDORES)] }), buscar: cadena('Parte del nombre o de la descripción') }
  },
  generar_voz: {
    hacer: generar,
    description: 'Narra un texto con una voz del usuario y deja un WAV masterizado a -16 LUFS en `salida`.',
    propiedades: {
      voz: cadena('Nombre de la voz'),
      salida: cadena('Ruta absoluta del WAV que se crea'),
      texto: cadena('Lo que se narra, sin títulos ni acotaciones'),
      archivo: cadena('En lugar de texto: ruta absoluta de un .md o .txt'),
      proveedor: cadena('De quién es la voz; ai-studio si no se dice', { enum: Object.keys(PROVEEDORES) }),
      voiceId: cadena('Id de la voz en VoiceStudio o ElevenLabs'),
      modelo: cadena('Solo ElevenLabs: eleven_v4 (por defecto), eleven_v4_turbo, eleven_v3 o eleven_multilingual_v2'),
      autoEmociones: { type: 'boolean', description: 'Solo ElevenLabs v3 y v4: añade etiquetas de emoción al texto (activado)' }
    },
    required: ['voz', 'salida']
  },
  estado_voz: {
    hacer: ({ id }) => esperar(id),
    description: `Espera hasta ${ESPERA_S} s a una voz de AI Studio que seguía generándose y dice dónde quedó o por qué falló.`,
    propiedades: { id: cadena('El id que dio generar_voz') },
    required: ['id']
  }
}

/** Entry for `mcpExtra`, the same for Claude Code, Codex and Antigravity. */
export function mcpVoz({ serverUrl = LOCAL } = {}) {
  const script = fueraDelAsar(AQUI)
  return existsSync(script) ? [{ name: 'voz-trama', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_URL: serverUrl || LOCAL } }] : []
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(AQUI)) {
  servirMcp({
    nombre: 'voz-trama',
    manejador: {
      tools: Object.entries(HERRAMIENTAS).map(([name, h]) => ({ name, description: h.description, inputSchema: { type: 'object', properties: h.propiedades, required: h.required || [] } })),
      call(nombre, argumentos) {
        if (!HERRAMIENTAS[nombre]) throw new Error(`No existe la herramienta ${nombre}.`)
        return HERRAMIENTAS[nombre].hacer(argumentos)
      }
    }
  })
}
