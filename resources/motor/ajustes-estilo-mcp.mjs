// MCP `ajustes-estilo`: lets the AI read and change the style's own controls (camposPropios) from the chat.
// Values live in <proyecto>/ajustes-estilo.json; the server syncs them with the studio selectors around each turn.
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const ARCHIVO_AJUSTES = 'ajustes-estilo.json';

export function leerAjustesEstilo(proyectoDir) {
  try {
    const v = JSON.parse(readFileSync(join(proyectoDir, ARCHIVO_AJUSTES), 'utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function escribirAjustesEstilo(proyectoDir, valores) {
  const destino = join(proyectoDir, ARCHIVO_AJUSTES);
  mkdirSync(dirname(destino), { recursive: true });
  const tmp = `${destino}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(valores, null, 2));
  renameSync(tmp, destino);
}

const HERRAMIENTAS = [
  {
    name: 'leer_ajustes',
    description: 'Lista los selectores propios del estilo (los que el creador ve bajo el chat) con su valor actual, su defecto y sus opciones. Léelo antes de preguntar algo que el creador ya pudo haber elegido.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'cambiar_ajuste',
    description: 'Cambia el valor de un selector del estilo cuando el creador lo pida en el chat (o cuando lo aclare al contestar). Valida el valor contra las opciones o el rango del campo.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Id del campo, tal como sale en leer_ajustes.' },
        valor: { description: 'Nuevo valor: una opción (select), true/false (toggle), número (numero) o texto.' }
      },
      required: ['id', 'valor']
    }
  }
];

function validarValor(campo, valor) {
  if (campo.tipo === 'select') {
    const opciones = (campo.opciones || []).map((o) => o.valor);
    if (!opciones.includes(valor)) throw new Error(`"${valor}" no está entre las opciones de "${campo.id}": ${opciones.join(', ')}.`);
    return valor;
  }
  if (campo.tipo === 'toggle') {
    if (valor === true || valor === 'true') return true;
    if (valor === false || valor === 'false') return false;
    throw new Error(`"${campo.id}" solo acepta true o false.`);
  }
  if (campo.tipo === 'numero') {
    const n = typeof valor === 'number' ? valor : Number(valor);
    if (!Number.isFinite(n)) throw new Error(`"${campo.id}" necesita un número.`);
    const fuera = (typeof campo.min === 'number' && n < campo.min) || (typeof campo.max === 'number' && n > campo.max);
    if (fuera) throw new Error(`"${campo.id}" debe estar en el rango entre ${campo.min ?? '-∞'} y ${campo.max ?? '∞'}.`);
    return n;
  }
  return String(valor ?? '').slice(0, 200);
}

export function crearManejadorAjustesMcp({ proyectoDir, camposPropios = [] }) {
  const handlers = {
    async leer_ajustes() {
      const actuales = leerAjustesEstilo(proyectoDir);
      return JSON.stringify({
        campos: camposPropios.map((c) => ({
          id: c.id,
          etiqueta: c.etiqueta,
          tipo: c.tipo,
          valor: actuales[c.id] ?? c.defecto,
          defecto: c.defecto,
          ...(c.tipo === 'select' ? { opciones: (c.opciones || []).map((o) => o.valor) } : {}),
          ...(c.tipo === 'numero' ? { min: c.min, max: c.max } : {})
        }))
      });
    },
    async cambiar_ajuste(args = {}) {
      const campo = camposPropios.find((c) => c.id === args.id);
      if (!campo) throw new Error(`El campo "${args.id}" no existe en este estilo. Campos: ${camposPropios.map((c) => c.id).join(', ') || 'ninguno'}.`);
      const valor = validarValor(campo, args.valor);
      escribirAjustesEstilo(proyectoDir, { ...leerAjustesEstilo(proyectoDir), [campo.id]: valor });
      return JSON.stringify({ ok: true, id: campo.id, valor });
    }
  };
  return {
    tools: HERRAMIENTAS,
    async call(name, args) {
      const fn = handlers[name];
      if (!fn) throw new Error(`Herramienta desconocida: ${name}`);
      return fn(args || {});
    }
  };
}

const responder = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
const fallar = (id, code, message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) {
  let campos = [];
  try { campos = JSON.parse(process.env.TRAMA_CAMPOS_ESTILO || '[]'); } catch {}
  const manejador = crearManejadorAjustesMcp({ proyectoDir: resolve(process.env.TRAMA_PROYECTO || '.'), camposPropios: campos });
  let cola = Promise.resolve();
  createInterface({ input: process.stdin }).on('line', (linea) => {
    cola = cola.then(async () => {
      let m;
      try { m = JSON.parse(linea); } catch { return; }
      if (m.id === undefined) return;
      try {
        if (m.method === 'initialize') {
          return responder(m.id, { protocolVersion: m.params?.protocolVersion || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'ajustes-estilo', version: '1.0.0' } });
        }
        if (m.method === 'ping') return responder(m.id, {});
        if (m.method === 'tools/list') return responder(m.id, { tools: manejador.tools });
        if (m.method === 'tools/call') {
          try {
            const texto = await manejador.call(m.params?.name, m.params?.arguments || {});
            return responder(m.id, { content: [{ type: 'text', text: texto }] });
          } catch (e) {
            return responder(m.id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
          }
        }
        fallar(m.id, -32601, `Método no soportado: ${m.method}`);
      } catch (e) {
        fallar(m.id, -32603, e.message);
      }
    });
  });
}

/** Descriptor for the engines' `mcpExtra` ({name, command, args, env}); empty when the style declares no controls. */
export function mcpAjustesEstilo({ proyecto, camposPropios = [] }) {
  if (!proyecto || !camposPropios.length) return [];
  let script = fileURLToPath(import.meta.url);
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/');
  return [{
    name: 'ajustes-estilo',
    command: process.execPath,
    args: [script],
    env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto), TRAMA_CAMPOS_ESTILO: JSON.stringify(camposPropios) }
  }];
}
