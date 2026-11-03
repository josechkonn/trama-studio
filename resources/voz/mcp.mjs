/**
 * Servidor MCP `voz` de FOCAL Studio (100% autónomo, arquitectura idéntica a Sloth):
 * Conecta a cualquier agente IA con el motor de Google AI Studio de FOCAL Studio (`/api/voz`).
 * La sesión de Google vive en FOCAL Studio (`~/Library/Application Support/FOCAL Studio/data/voz/perfil`),
 * nunca pasa por el agente. Habla MCP por stdio (JSON-RPC línea por línea).
 */
import { createInterface } from 'node:readline';

const FOCAL_URL = process.env.FOCAL_URL ?? 'http://127.0.0.1:4949';
const ESPERA = 40;

const HERRAMIENTAS = [
  {
    name: 'voces',
    description:
      'Lista las voces reales de Google AI Studio (Gemini 3.8 Flash TTS) disponibles en FOCAL Studio, incluyendo Achird, Kore, Zephyr, Puck, Charon, Fenrir, Orus, Fola, Bodi, Lumi, Enzo, Riko y más de 2.000 voces del buscador de AI Studio. Indica también si hay cuenta de Google conectada.',
    inputSchema: {
      type: 'object',
      properties: {
        buscar: {
          type: 'string',
          description: 'Filtra por nombre, descripción o grupo («Achird», «Podcast», «Storyteller», «deep»)'
        }
      }
    }
  },
  {
    name: 'generar_voz',
    description:
      'Genera la locución real en Google AI Studio usando la cuenta de Google conectada en FOCAL Studio, y guarda el WAV (24 kHz mono, -16 LUFS) en `salida`. Soporta instrucciones de estilo (`estilo`), `velocidad` (0.85 a 1.25) y etiquetas en línea como <short pause>, <sigh> o <laugh>. Si el texto, voz, estilo y velocidad no cambiaron, devuelve el WAV al instante por huella SHA-1.',
    inputSchema: {
      type: 'object',
      properties: {
        voz: { type: 'string', description: 'Nombre de la voz en Google AI Studio (ej. Achird, Fola, Kore, Orus, Puck)' },
        texto: { type: 'string', description: 'Texto literal a narrar' },
        archivo: { type: 'string', description: 'O ruta absoluta de un .md o .txt con el guion a narrar' },
        estilo: { type: 'string', description: 'Instrucciones de actuación/tono para Style instructions de AI Studio' },
        velocidad: { type: 'number', description: 'Velocidad de locución (ej. 1.0 normal, 1.15 ágil, 0.90 pausada)' },
        salida: { type: 'string', description: 'Ruta absoluta del archivo .wav de salida' }
      },
      required: ['voz', 'salida']
    }
  },
  {
    name: 'estado_voz',
    description: 'Espera hasta 40 s a una voz en curso pedida con generar_voz y devuelve si ya está lista o si falló.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'ID del trabajo devuelto por generar_voz' } },
      required: ['id']
    }
  }
];

async function pedir(ruta, datos) {
  const r = await fetch(
    `${FOCAL_URL}${ruta}`,
    datos ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) } : {}
  );
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error ?? `FOCAL Studio respondió ${r.status}`);
  return json;
}

function contar(t) {
  if (t.estado === 'lista') {
    return `Lista: ${t.archivo} (${t.segundos} s de voz, ${t.voz}, ${t.palabras} palabras).`;
  }
  if (t.estado === 'error') {
    throw new Error(`La voz no salió: ${t.error}`);
  }
  return `Sigue ${t.estado === 'en-fila' ? 'esperando su turno' : 'generándose en AI Studio'} (${t.palabras} palabras, voz ${t.voz}). Llama a estado_voz con id "${t.id}" para esperarla.`;
}

const LLAMADAS = {
  async voces({ buscar } = {}) {
    const e = await pedir('/api/voz');
    if (!e.cuenta && !e.tieneApiKey) {
      return 'No hay cuenta de Google conectada para AI Studio: pide al usuario que la conecte en la sección Voz («Conectar con Google») o en Opciones → Google AI Studio.';
    }
    const b = buscar?.toLowerCase();
    const voces = (e.voces || []).filter((v) => !b || `${v.nombre} ${v.descripcion} ${v.grupo}`.toLowerCase().includes(b));
    const grupos = new Map();
    for (const v of voces) {
      const g = v.grupo || 'AI Studio';
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(v);
    }
    return [
      `Cuenta: ${e.cuenta || 'API Key Gemini'}. ${voces.length} voces${b ? ` con «${buscar}»` : ''}:`,
      ...[...grupos.entries()].map(([g, vs]) => `${g}: ${vs.map((v) => `${v.nombre} (${v.descripcion})`).join('; ')}`)
    ].join('\n');
  },
  async generar_voz({ voz, texto, archivo, estilo, velocidad, salida }) {
    const t = await pedir('/api/voz/generar', { voz, texto, archivo, estilo, velocidad, salida });
    return contar(
      t.estado === 'lista' || t.estado === 'error'
        ? t
        : await pedir(`/api/voz/trabajos/${t.id}?esperar=${ESPERA}`)
    );
  },
  async estado_voz({ id }) {
    return contar(await pedir(`/api/voz/trabajos/${encodeURIComponent(id)}?esperar=${ESPERA}`));
  }
};

const responder = (id, cosa) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id, ...cosa })}\n`);

createInterface({ input: process.stdin }).on('line', async (renglon) => {
  let m;
  try {
    m = JSON.parse(renglon);
  } catch {
    return;
  }
  if (m.id === undefined) return;
  if (m.method === 'initialize') {
    return responder(m.id, {
      result: {
        protocolVersion: m.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'voz', version: '1.0.0' }
      }
    });
  }
  if (m.method === 'ping') return responder(m.id, { result: {} });
  if (m.method === 'tools/list') return responder(m.id, { result: { tools: HERRAMIENTAS } });
  if (m.method === 'tools/call') {
    const llamada = LLAMADAS[m.params?.name];
    if (!llamada) {
      return responder(m.id, { error: { code: -32602, message: `No hay herramienta ${m.params?.name}` } });
    }
    try {
      responder(m.id, { result: { content: [{ type: 'text', text: await llamada(m.params.arguments ?? {}) }] } });
    } catch (e) {
      responder(m.id, {
        result: { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true }
      });
    }
    return;
  }
  responder(m.id, { error: { code: -32601, message: `No sé hacer ${m.method}` } });
});
