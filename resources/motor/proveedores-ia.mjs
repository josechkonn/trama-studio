/**
 * More AIs with the user's own key, or running on this computer. All of them speak the protocol of Claude, so the
 * Claude Code engine drives them with its tools and MCPs: only the address, the key and the model change.
 * Addresses from the official docs of each provider.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { appDataDir } from './plataforma.mjs';
import { escribirPrivado, leerJson } from './json-privado.mjs';
import { errorSinIA } from './falta-ia.mjs';

const PREFIJO = 'claude-code:@';
const bearer = (clave) => ({ Authorization: `Bearer ${clave}` });
const ids = (json) => (json.data || []).map((m) => ({ id: m.id, nombre: m.display_name || m.id }));

export const PROVEEDORES_IA = {
  openrouter: {
    nombre: 'OpenRouter', descripcion: 'Cientos de modelos con una sola clave.', web: 'https://openrouter.ai/settings/keys',
    base: 'https://openrouter.ai/api',
    async modelos(base, clave, pedir) {
      // The catalogue is public: only this one tells whether the key is good.
      await pedir(`${base}/v1/key`, bearer(clave));
      return (await pedir(`${base}/v1/models`, bearer(clave))).data
        .filter((m) => m.supported_parameters?.includes('tools'))
        .map((m) => ({ id: m.id, nombre: m.name, precio: { entrada: +m.pricing?.prompt, salida: +m.pricing?.completion, cache: +(m.pricing?.input_cache_read ?? m.pricing?.prompt) } }));
    }
  },
  deepseek: {
    nombre: 'DeepSeek', descripcion: 'Modelos económicos de DeepSeek.', web: 'https://platform.deepseek.com/api_keys',
    base: 'https://api.deepseek.com/anthropic',
    modelos: async (base, clave, pedir) => ids(await pedir('https://api.deepseek.com/models', bearer(clave)))
  },
  kimi: {
    nombre: 'Kimi', descripcion: 'Modelos de Moonshot AI.', web: 'https://platform.kimi.ai/console/api-keys',
    base: 'https://api.moonshot.ai/anthropic',
    modelos: async (base, clave, pedir) => ids(await pedir('https://api.moonshot.ai/v1/models', bearer(clave)))
  },
  glm: {
    nombre: 'GLM', descripcion: 'Modelos de Z.ai.', web: 'https://z.ai/manage-apikey/apikey-list',
    base: 'https://api.z.ai/api/anthropic',
    modelos: async (base, clave, pedir) => ids(await pedir(`${base}/v1/models`, bearer(clave)))
  },
  ollama: {
    nombre: 'Ollama', descripcion: 'Modelos en tu computadora, sin costo ni internet.', web: 'https://ollama.com/download',
    base: 'http://localhost:11434', local: true,
    modelos: async (base, clave, pedir) => ((await pedir(`${base}/api/tags`)).models || []).map((m) => ({ id: m.name, nombre: m.name }))
  },
  lmstudio: {
    nombre: 'LM Studio', descripcion: 'Modelos en tu computadora, sin costo ni internet.', web: 'https://lmstudio.ai/download',
    base: 'http://localhost:1234', local: true,
    modelos: async (base, clave, pedir) => ids(await pedir(`${base}/v1/models`)).filter((m) => !/embed/i.test(m.id))
  }
};

/** `claude-code:@kimi/kimi-k3` → { proveedor: 'kimi', modelo: 'kimi-k3' }. Null for the user's own Claude. */
export function leerModeloExterno(model) {
  if (typeof model !== 'string' || !model.startsWith(PREFIJO)) return null;
  const resto = model.slice(PREFIJO.length), corte = resto.indexOf('/');
  const proveedor = resto.slice(0, corte), modelo = resto.slice(corte + 1);
  return corte > 0 && modelo && Object.hasOwn(PROVEEDORES_IA, proveedor) ? { proveedor, modelo } : null;
}

const MOTIVOS = { 401: 'La clave no es válida.', 402: 'La cuenta no tiene saldo.', 403: 'La clave no tiene permiso.', 429: 'Demasiados pedidos: espera un momento.' };
const crearPedir = (fetchImpl, { nombre, local }) => async (url, headers = {}) => {
  let r;
  try { r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(20000) }); }
  catch { throw new Error(local ? `${nombre} no responde. Ábrelo en este equipo y vuelve a intentarlo.` : `No se pudo conectar con ${nombre}. Revisa tu internet.`); }
  const datos = await r.json().catch(() => null);
  if (!r.ok) throw new Error(MOTIVOS[r.status] || `${nombre} contestó con el código ${r.status}.`);
  // Some answer 200 with the error inside.
  if (!datos || datos.success === false || datos.error) throw new Error(datos && !local ? MOTIVOS[401] : `${nombre} no dio una respuesta válida.`);
  return datos;
};

export function crearProveedoresIA({ dir = join(appDataDir(), 'data'), fetchImpl = (...a) => fetch(...a) } = {}) {
  const ruta = join(dir, 'proveedores-ia.json');
  const leer = () => leerJson(ruta, {});
  const guardar = (datos) => { mkdirSync(dir, { recursive: true }); escribirPrivado(ruta, datos); };
  const definicion = (id) => {
    if (!Object.hasOwn(PROVEEDORES_IA, id)) throw new Error('No conozco ese proveedor.');
    return PROVEEDORES_IA[id];
  };

  /** What the interface may know: never the key. */
  const estado = () => {
    const datos = leer();
    return Object.entries(PROVEEDORES_IA).map(([id, p]) => {
      const c = datos[id];
      return {
        id, nombre: p.nombre, descripcion: p.descripcion, web: p.web, local: Boolean(p.local), conectado: Boolean(c),
        modelos: (c?.modelos || []).map(({ id: m, nombre }) => ({ id: m, nombre, elegido: c.elegidos.includes(m) }))
      };
    });
  };

  /** The chosen models, with the shape of the ones of Claude and Codex. */
  const paraSelector = () => estado().flatMap((p) => p.modelos.filter((m) => m.elegido).map((m) => ({
    id: `${PREFIJO}${p.id}/${m.id}`, model: m.id, name: m.nombre, proveedor: p.nombre, description: p.nombre, isDefault: false, defaultEffort: '', efforts: []
  })));

  async function conectar(id, clave = '') {
    const p = definicion(id), datos = leer();
    const usada = p.local ? id : String(clave).trim() || datos[id]?.clave;
    if (!usada) throw new Error('Pega tu clave.');
    const modelos = await p.modelos(p.base, usada, crearPedir(fetchImpl, p));
    if (!modelos.length) throw new Error(p.local ? `${p.nombre} no tiene ningún modelo descargado.` : `${p.nombre} no ofrece modelos para esta clave.`);
    const siguen = (datos[id]?.elegidos || []).filter((e) => modelos.some((m) => m.id === e));
    // A short list is shown whole; from a long one the user chooses.
    guardar({ ...leer(), [id]: { clave: usada, modelos, elegidos: siguen.length ? siguen : modelos.length <= 12 ? modelos.map((m) => m.id) : [] } });
    return estado();
  }

  function elegir(id, elegidos) {
    definicion(id);
    const datos = leer();
    if (!datos[id]) throw new Error('Conecta primero este proveedor.');
    datos[id].elegidos = datos[id].modelos.map((m) => m.id).filter((m) => elegidos.includes(m));
    guardar(datos);
    return estado();
  }

  function desconectar(id) {
    const { [id]: _, ...resto } = leer();
    guardar(resto);
    return estado();
  }

  /**
   * Environment for the engine. Its own settings folder keeps the user's Claude session and preferences out of it.
   */
  function entorno(model, env = process.env) {
    const { proveedor, modelo } = leerModeloExterno(model);
    const p = definicion(proveedor), c = leer()[proveedor];
    if (!c) throw errorSinIA('otras-ia', `Conecta ${p.nombre} en Opciones → Más IA.`);
    const { CLAUDE_CODE_OAUTH_TOKEN, CLAUDE_CODE_USE_BEDROCK, CLAUDE_CODE_USE_VERTEX, ...limpio } = env;
    return {
      ...limpio,
      ANTHROPIC_BASE_URL: p.base, ANTHROPIC_AUTH_TOKEN: c.clave, ANTHROPIC_API_KEY: '',
      // Every internal call goes to the same model: the provider does not serve the ones of Claude.
      ...Object.fromEntries(['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'CLAUDE_CODE_SUBAGENT_MODEL'].map((v) => [v, modelo])),
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: '1',
      CLAUDE_CONFIG_DIR: join(dir, 'claude-otras-ia')
    };
  }

  /** Dollars of a turn, or null if the provider does not publish its prices. */
  function costo(model, { entrada = 0, cache = 0, salida = 0 }) {
    const { proveedor, modelo } = leerModeloExterno(model);
    if (PROVEEDORES_IA[proveedor].local) return 0;
    const precio = leer()[proveedor]?.modelos.find((m) => m.id === modelo)?.precio;
    const total = precio ? entrada * precio.entrada + cache * precio.cache + salida * precio.salida : NaN;
    return Number.isFinite(total) && total >= 0 ? total : null;
  }

  function registrarRutas(app) {
    const ruta = (fn) => async (req, res) => {
      try { const proveedores = await fn(req); res.json({ success: true, proveedores: proveedores || estado(), modelos: paraSelector() }); }
      catch (e) { res.status(400).json({ success: false, error: e.message }); }
    };
    app.get('/api/proveedores-ia', ruta(() => estado()));
    app.post('/api/proveedores-ia/:id/conectar', ruta((req) => conectar(req.params.id, req.body?.clave)));
    app.post('/api/proveedores-ia/:id/modelos', ruta((req) => elegir(req.params.id, Array.isArray(req.body?.elegidos) ? req.body.elegidos : [])));
    app.delete('/api/proveedores-ia/:id', ruta((req) => desconectar(req.params.id)));
  }

  return { estado, paraSelector, conectar, elegir, desconectar, entorno, costo, registrarRutas };
}

export const proveedoresIA = crearProveedoresIA();
