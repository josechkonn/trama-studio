import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync } from 'node:fs';
import { appDataDir, carpetasHerramientas, nombreEjecutable } from './plataforma.mjs';
import { rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { dirname, join, extname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DIRECCION_IA } from './direccion-ia.mjs';
import { fileURLToPath } from 'node:url';

/** MCP `archivos-pc`: la IA busca y trae al proyecto archivos del computador del usuario (personajes, logos, fotos). */
function mcpArchivosPc(cwd) {
  try {
    let script = fileURLToPath(new URL('./archivos-mcp.mjs', import.meta.url));
    // En la app empaquetada el motor vive fuera del asar (asarUnpack): un proceso hijo no puede leer dentro de él.
    if (script.includes('app.asar' + '/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar' + '/', 'app.asar.unpacked/');
    if (!existsSync(script)) return [];
    return [{
      name: 'archivos-pc',
      command: process.execPath,
      args: [script],
      env: [{ name: 'ELECTRON_RUN_AS_NODE', value: '1' }, { name: 'TRAMA_PROYECTO', value: String(cwd) }]
    }];
  } catch { return []; }
}

/** MCP extra del estilo ({name, command, args, env:{}}) en el formato de ACP (env como lista). */
function mcpAcp(lista = []) {
  return lista.map(m => ({ name: m.name, command: m.command, args: m.args || [], env: Object.entries(m.env || {}).map(([name, value]) => ({ name, value: String(value) })) }));
}

export class RpcLineas {
  constructor(nombre, command, args, opciones = {}, eventos = {}) {
    this.nombre = nombre;
    this.eventos = eventos;
    this.proc = spawn(command, args, { ...opciones, windowsHide: true, stdio: 'pipe' });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (d) => this.leer(d));
    this.proc.stderr.setEncoding('utf8');
    this.proc.stderr.on('data', (d) => {
      this.errores = (this.errores + d).slice(-4000);
      for (const linea of d.split('\n')) {
        if (linea.trim()) this.eventos.alTexto?.(linea.trim());
      }
    });
    this.proc.on('error', (e) => this.finalizar(e));
    this.proc.on('exit', (code) => {
      this.finalizar(new Error(`${this.nombre} se cerró (código ${code})${this.ultimoError()}.`), false);
    });
    this.proc.stdin.on('error', (e) => this.finalizar(e));
  }

  siguiente = 0;
  pendientes = new Map();
  resto = '';
  errores = '';
  terminado = false;

  ultimoError() {
    const linea = this.errores.trim().split('\n').pop()?.trim();
    return linea ? `: ${linea.slice(0, 300)}` : '';
  }

  leer(trozo) {
    this.rearmarRelojes();
    this.resto += trozo;
    let i;
    while ((i = this.resto.indexOf('\n')) >= 0) {
      const linea = this.resto.slice(0, i).replace(/\r$/, '');
      this.resto = this.resto.slice(i + 1);
      if (!linea.trim()) continue;
      let m;
      try {
        m = JSON.parse(linea);
      } catch {
        this.eventos.alTexto?.(linea.trim());
        continue;
      }
      if (m.method && m.id !== undefined) {
        this.contestar(m.id, m.method, m.params);
      } else if (m.method) {
        this.eventos.alAvisar?.(m.method, m.params);
      } else if (typeof m.id === 'number') {
        const p = this.pendientes.get(m.id);
        if (!p) continue;
        clearTimeout(p.reloj);
        this.pendientes.delete(m.id);
        if (m.error) {
          const err = new Error(m.error.message + (typeof m.error.data === 'string' ? ` (${m.error.data})` : ''));
          err.code = m.error.code;
          p.mal(err);
        } else {
          p.ok(m.result);
        }
      }
    }
  }

  async contestar(id, method, params) {
    try {
      const result = await this.eventos.alPedir?.(method, params);
      this.escribir({ jsonrpc: '2.0', id, result: result ?? null });
    } catch (e) {
      this.escribir({ jsonrpc: '2.0', id, error: { code: -32601, message: e instanceof Error ? e.message : String(e) } });
    }
  }

  escribir(m) {
    if (!this.terminado) {
      this.proc.stdin.write(JSON.stringify(m) + '\n');
    }
  }

  /**
   * El plazo de una petición es de INACTIVIDAD, no de duración total: cada mensaje que llega del agente
   * (avisos de herramientas, texto, pensamiento) lo reinicia. Un turno largo que sigue trabajando no se corta;
   * solo se corta el que lleva `ms` sin dar señales. Tope absoluto: 3 horas.
   */
  rearmarRelojes() {
    const ahora = Date.now();
    for (const [id, p] of this.pendientes) {
      if (!p.ms) continue;
      clearTimeout(p.reloj);
      if (ahora - p.inicio > 3 * 3600 * 1000) { this.pendientes.delete(id); p.mal(new Error(`${this.nombre} no contestó a tiempo (${p.metodo}).`)); continue; }
      p.reloj = this.programarReloj(id, p);
    }
  }

  programarReloj(id, p) {
    return setTimeout(() => {
      this.pendientes.delete(id);
      p.mal(new Error(`${this.nombre} no contestó a tiempo (${p.metodo}).`));
    }, p.ms);
  }

  request(method, params = {}, timeoutMs = 60000) {
    if (this.terminado) return Promise.reject(new Error(`${this.nombre} ya está cerrado.`));
    const id = ++this.siguiente;
    return new Promise((ok, mal) => {
      const p = { ok, mal, ms: timeoutMs || 0, metodo: method, inicio: Date.now(), reloj: undefined };
      if (p.ms) p.reloj = this.programarReloj(id, p);
      this.pendientes.set(id, p);
      this.escribir({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method, params = {}) {
    this.escribir({ jsonrpc: '2.0', method, params });
  }

  close(esperar = false) {
    this.finalizar(undefined, true, esperar);
  }

  finalizar(error, matar = true, esperar = false) {
    if (!this.terminado) {
      this.terminado = true;
      for (const p of this.pendientes.values()) {
        clearTimeout(p.reloj);
        p.mal(error ?? new Error(`Se cerró ${this.nombre}.`));
      }
      this.pendientes.clear();
      if (matar) matarArbol(this.proc, esperar);
      this.eventos.alCerrar?.(error);
    }
  }
}

function matarArbol(proc, esperar = false) {
  if (!proc.pid || proc.exitCode !== null || proc.signalCode !== null) return;
  if (process.platform !== 'win32') {
    try { proc.kill('SIGTERM'); } catch {}
    return;
  }
  const args = ['/PID', String(proc.pid), '/T', '/F'];
  if (esperar) {
    spawnSync('taskkill', args, { windowsHide: true, stdio: 'ignore', timeout: 5000 });
  } else {
    spawn('taskkill', args, { windowsHide: true, stdio: 'ignore' }).on('error', () => proc.kill());
  }
}

const IMAGE_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

const ORDEN_ESFUERZO = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

/** Convierte la respuesta de `session/new` de Antigravity ACP en el catálogo dinámico del plan activo. */
export function catalogoAntigravity(sessionRes = {}) {
  const modelOpt = (sessionRes.configOptions || []).find(c => c.id === 'model' || c.category === 'model');
  const disponibles = sessionRes.models?.availableModels || [];
  const opciones = modelOpt?.options?.length
    ? modelOpt.options
    : disponibles.map(m => ({ value: m.modelId.replace(/-(low|medium|high|xhigh)$/, ''), name: m.name }));
  const vistos = new Set();
  const models = [];
  for (const opt of opciones) {
    const rawId = opt.value;
    if (!rawId) continue;
    const id = rawId.replace(/-(low|medium|high|xhigh)$/, '');
    if (vistos.has(id)) continue;
    vistos.add(id);
    const variantes = disponibles.filter(m => m.modelId === rawId || m.modelId === id || m.modelId.startsWith(`${id}-`));
    const extraidos = variantes
      .map(m => m.modelId.startsWith(`${id}-`) ? m.modelId.slice(id.length + 1) : (rawId.match(/-(low|medium|high|xhigh)$/)?.[1] || 'medium'))
      .filter(Boolean);
    const esfuerzos = [...new Set(extraidos)].sort((a, b) => ORDEN_ESFUERZO.indexOf(a) - ORDEN_ESFUERZO.indexOf(b));
    const defaultEffort = extraidos[0] || esfuerzos[0] || 'medium';
    const name = (opt.name || id).replace(/\s*\((Low|Medium|High|XHigh|Extra)\)\s*$/i, '');
    models.push({
      id,
      model: rawId,
      name,
      description: opt.description && opt.description !== rawId ? opt.description : '',
      isDefault: rawId === modelOpt?.currentValue || id === modelOpt?.currentValue,
      defaultEffort,
      efforts: (esfuerzos.length ? esfuerzos : ['medium']).map(e => ({ id: e, description: '' }))
    });
  }
  const tier = sessionRes._meta?.antigravity?.tier || null;
  return { models, tier };
}

/** Abre una sesión de control sin enviar prompt (0 tokens) para leer los modelos del plan actual en Antigravity. */
export async function listarModelosAntigravity({ baseAppSupport, binary } = {}) {
  const { command, args, env } = lanzarAgyAcp(baseAppSupport, binary);
  const rpc = new RpcLineas('ACP-Models', command, args, { env });
  try {
    await rpc.request('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
      clientInfo: { name: 'zed', version: '0.0.0' }
    }, 30000);
    await rpc.request('authenticate', { methodId: 'oauth-personal' }, 30000);
    const s = await rpc.request('session/new', { cwd: tmpdir(), mcpServers: [] }, 30000);
    return catalogoAntigravity(s);
  } finally {
    try { rpc.close(false); } catch {}
  }
}

function normalizarHerramienta(t) {
  const r = (t.rawInput && typeof t.rawInput === 'object') ? t.rawInput : {};
  const ruta = t.locations?.[0]?.path ?? r.path ?? r.file_path ?? r.filePath ?? r.AbsolutePath ?? r.TargetFile;
  const titulo = t.title ?? '';
  if (/^mcp__/.test(titulo)) return { name: titulo.split(/\s/)[0], operation: 'mcp', target: titulo, input: r };
  switch (t.kind) {
    case 'execute':
      return {
        name: 'Bash',
        operation: 'exec',
        target: r.command ?? r.CommandLine ?? r.cmd ?? titulo,
        input: { command: r.command ?? r.CommandLine ?? r.cmd ?? titulo, description: titulo }
      };
    case 'edit':
    case 'delete':
    case 'move':
      return {
        name: 'Edit',
        operation: 'edit',
        target: ruta ?? titulo,
        input: { ...r, file_path: ruta ?? titulo }
      };
    case 'read':
      return {
        name: 'Read',
        operation: 'read',
        target: ruta ?? titulo,
        input: { ...r, file_path: ruta ?? titulo }
      };
    case 'search':
      return {
        name: 'Grep',
        operation: 'search',
        target: ruta ?? titulo,
        input: { pattern: r.pattern ?? r.query ?? titulo, path: ruta }
      };
    case 'fetch':
      return {
        name: 'WebFetch',
        operation: 'search',
        target: r.url ?? titulo,
        input: { url: r.url ?? titulo, prompt: titulo }
      };
  }
  return { name: titulo || 'Herramienta', operation: 'other', target: titulo, input: r };
}

function formatearSalida(u) {
  const texto = (u.content ?? [])
    .map((c) => (c.type === 'content' && c.content?.type === 'text' ? c.content.text : c.type === 'diff' ? `${c.path}` : ''))
    .filter(Boolean)
    .join('\n');
  return texto || (typeof u.rawOutput === 'string' ? u.rawOutput : u.rawOutput ? JSON.stringify(u.rawOutput, null, 2) : '');
}

export function buscarCliAntigravity({ dirs, platform = process.platform } = {}) {
  // Solo el CLI `agy` expone el subcomando `acp`. El binario `antigravity` / `antigravity.exe`
  // pertenece al IDE de escritorio (VS Code) y al lanzarlo con `acp` abre la ventana del IDE.
  const nombres = platform === 'win32'
    ? ['agy.exe', 'agy.cmd']
    : ['agy'];
  let searchDirs = dirs;
  if (!searchDirs) {
    const pathDirs = String(process.env.PATH || '').split(platform === 'win32' ? ';' : ':').filter(Boolean);
    const winDirs = platform === 'win32'
      ? [
          join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'npm'),
          join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Microsoft', 'WinGet', 'Links')
        ]
      : [];
    searchDirs = [...new Set([...carpetasHerramientas(), ...winDirs, ...pathDirs])];
  }
  for (const dir of searchDirs) {
    for (const nombre of nombres) {
      const full = join(dir, nombre);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

/**
 * Lanza el servidor ACP de Antigravity garantizando autenticación OAuth personal
 */
export function lanzarAgyAcp(baseAppSupport = appDataDir(), binary = process.env.TRAMA_ACP_BIN, fallbackAppSupport = appDataDir()) {
  const exeCandidates = [...new Set([
    ...(binary ? [binary] : []),
    join(baseAppSupport, 'piezas', 'agentes', 'antigravity', '1.4.1', 'agy_acp_server.par'),
    ...(fallbackAppSupport && fallbackAppSupport !== baseAppSupport
      ? [join(fallbackAppSupport, 'piezas', 'agentes', 'antigravity', '1.4.1', 'agy_acp_server.par')]
      : []),
    ...(process.resourcesPath ? [join(process.resourcesPath, 'agy_acp_server.par')] : [])
  ])];

  let exe = binary || exeCandidates.find(p => existsSync(p));
  let args = [];
  if (!exe) {
    const cli = buscarCliAntigravity();
    if (cli) {
      exe = cli;
      args = ['acp'];
    }
  }
  if (!exe) {
    throw new Error('No se encontró el CLI de Antigravity (agy) en este equipo. Instala Antigravity CLI (agy) o configura credenciales OAuth en Opciones avanzadas.');
  }

  const datosAgy = join(baseAppSupport, 'data', 'antigravity');
  const tokenDir = join(datosAgy, 'antigravity-acp');
  const tokenFile = join(tokenDir, 'acp_token.json');
  const settingsFile = join(tokenDir, 'settings.json');

  mkdirSync(tokenDir, { recursive: true });
  if (!existsSync(settingsFile)) {
    writeFileSync(settingsFile, JSON.stringify({ auth: { type: 'oauth-personal' } }, null, 2));
  }

  // Si no hay token de ACP, importarlo desde jetski
  if (!existsSync(tokenFile)) {
    const jetski = join(homedir(), '.gemini', 'jetski-standalone-oauth-token');
    if (existsSync(jetski)) {
      try {
        const t = JSON.parse(readFileSync(jetski, 'utf8'));
        const rf = t?.token?.refresh_token;
        if (rf) {
          const clientId = process.env.TRAMA_GOOGLE_OAUTH_CLIENT_ID;
          const clientSecret = process.env.TRAMA_GOOGLE_OAUTH_CLIENT_SECRET;
          if (clientId && clientSecret) {
            writeFileSync(tokenFile, JSON.stringify({
              client_id: clientId,
              client_secret: clientSecret,
              refresh_token: rf,
              type: 'authorized_user'
            }, null, 2), { mode: 0o600 });
          }
        }
      } catch {}
    }
  }

  const harnessCandidates = [...new Set([
    join(dirname(exe), 'localharness_external'),
    join(baseAppSupport, 'piezas', 'agentes', 'antigravity', '1.4.1', 'localharness_external'),
    ...(fallbackAppSupport && fallbackAppSupport !== baseAppSupport
      ? [join(fallbackAppSupport, 'piezas', 'agentes', 'antigravity', '1.4.1', 'localharness_external')]
      : [])
  ])];
  const harness = harnessCandidates.find(p => existsSync(p)) || 'localharness_external';

  const env = {
    ...process.env,
    GEMINI_HOME: datosAgy,
    AGY_ACP_FORCE_FILE_STORAGE: '1',
    PYTHONUNBUFFERED: '1',
    ANTIGRAVITY_HARNESS_PATH: harness
  };

  return { command: exe, args, env };
}

/**
 * Ejecuta un turno completo de Antigravity vía ACP emitiendo eventos directos al cliente SSE
 */
export async function runAcpSession({
  cwd,
  model = 'gemini-3.8-flash',
  effort = 'medium',
  userPrompt,
  images = [],
  instructions = '',
  onEvent = () => {},
  signal,
  promptTimeoutMs = 0,
  binary,
  onReady,
  validateResponse,
  keepOpen = false,
  reanudar = null,
  mcpExtra = []
}) {
  if(signal?.aborted)throw new Error('Turno cancelado');
  const { command, args, env } = lanzarAgyAcp(undefined,binary);

  return new Promise((resolvePromise, rejectPromise) => {
    let rpc = null;
    let sessionId = null;
    let turnCount = 0;
    let toolStepCount = 0;
    let accumulatedThinking = '';
    let accumulatedText = '';
    let tokens;
    let isEnded = false;
    let quotaError = null;
    const corrections = [];
    let abortHandler;

    const cleanup = () => {
      signal?.removeEventListener('abort',abortHandler);
      if (rpc) {
        try { rpc.close(false); } catch {}
        rpc = null;
      }
    };

    if (signal) {
      abortHandler = () => {
        if (!isEnded) {
          isEnded = true;
          if (rpc && sessionId) {
            rpc.notify('session/cancel', { sessionId });
          }
          cleanup();
          rejectPromise(new Error('Turno cancelado por el usuario'));
        }
      };
      signal.addEventListener('abort',abortHandler,{once:true});
    }

    rpc = new RpcLineas(
      'Antigravity-ACP',
      command,
      args,
      { cwd, env },
      {
        alPedir: async (method, params) => {
          if (method === 'session/request_permission') {
            const ops = params?.options ?? [];
            const elegida = ops.find(o => o.kind === 'allow_always') ?? ops.find(o => o.kind === 'allow_once') ;
            return elegida ? { outcome: { outcome: 'selected', optionId: elegida.optionId } } : { outcome: { outcome: 'cancelled' } };
          }
          if (method === 'fs/read_text_file') {
            try {
              const lines = readFileSync(params.path, 'utf8').split('\n');
              const from = Math.max(0, (params.line ?? 1) - 1);
              return { content: lines.slice(from, params.limit ? from + params.limit : undefined).join('\n') };
            } catch (err) {
              throw new Error(`No se pudo leer el archivo: ${err.message}`);
            }
          }
          if (/ask_user_question|exit_plan_mode/.test(method)) {
            return { outcome: 'cancelled' };
          }
          return null;
        },
        alAvisar: (method, params) => {
          if (method !== 'session/update' || params?.sessionId !== sessionId) return;
          const u = params.update ?? {};

          switch (u.sessionUpdate) {
            case 'tool_call': {
              toolStepCount++;
              const h = normalizarHerramienta(u);
              onEvent({
                type: 'tool_start',
                tool: {
                  id: u.toolCallId,
                  name: h.name,
                  operation: h.operation,
                  target: h.target,
                  status: 'running',
                  input: h.input
                }
              });
              onEvent({
                type: 'trama_event',
                event: { t: 'tool', id: u.toolCallId, name: h.name, input: h.input }
              });
              break;
            }
            case 'tool_call_update': {
              if (u.status === 'completed' || u.status === 'failed') {
                const out = formatearSalida(u);
                if (out && /error 429|quota reached|quota_exhausted|resource_exhausted/i.test(out)) {
                  quotaError = out;
                }
                onEvent({
                  type: 'tool_complete',
                  toolId: u.toolCallId,
                  output: out
                });
                onEvent({
                  type: 'trama_event',
                  event: {
                    t: 'tool_update',
                    id: u.toolCallId,
                    done: true,
                    error: u.status === 'failed',
                    output: out
                  }
                });
              }
              break;
            }
            case 'agent_thought_chunk': {
              const delta = u.content?.type === 'text' ? u.content.text : '';
              if (delta) {
                accumulatedThinking += delta;
                onEvent({ type: 'thinking_delta', delta });
                onEvent({
                  type: 'trama_event',
                  event: { t: 'thinking', id: `th_${turnCount}`, delta }
                });
              }
              break;
            }
            case 'agent_message_chunk': {
              const delta = u.content?.type === 'text' ? u.content.text : '';
              if (delta) {
                accumulatedText += delta;
                if (/usage limit reached|quota reached|quota_exhausted|resource_exhausted|error 429/i.test(accumulatedText)) {
                  quotaError = accumulatedText;
                }
                onEvent({ type: 'text_delta', delta });
                onEvent({
                  type: 'trama_event',
                  event: { t: 'text', id: `tx_${turnCount}`, delta }
                });
              }
              break;
            }
            case 'plan': {
              onEvent({
                type: 'trama_event',
                event: {
                  t: 'tool',
                  id: `plan_${Date.now()}`,
                  name: 'TodoWrite',
                  input: { todos: u.entries ?? [] }
                }
              });
              break;
            }
            case 'usage_update': {
              if (typeof u.used === 'number' && Number.isFinite(u.size) && u.size > 0) {
                onEvent({
                  type: 'trama_event',
                  event: { t: 'context', used: u.used, max: u.size }
                });
              }
              break;
            }
          }
        },
        alCerrar: (error) => {
          if (!isEnded) {
            isEnded = true;
            cleanup();
            if (error) rejectPromise(error);
          }
        }
      }
    );

    (async () => {
      try {
        // 1. initialize
        await rpc.request('initialize', {
          protocolVersion: 1,
          clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
          clientInfo: { name: 'zed', version: '0.0.0' }
        }, 180000);

        // 2. authenticate
        await rpc.request('authenticate', { methodId: 'oauth-personal' }, 180000);

        // 3. session/load (retomar una conversación guardada) o session/new.
        // Mientras se carga, sessionId sigue en null: el historial que el agente reproduce no se reenvía a la interfaz.
        let sessionRes = null, reanudada = false;
        if (reanudar?.sessionId) {
          try {
            sessionRes = await rpc.request('session/load', { sessionId: reanudar.sessionId, cwd, mcpServers: [...mcpArchivosPc(cwd), ...mcpAcp(mcpExtra)] }, 180000);
            reanudada = true;
          } catch (error) {
            console.warn(`[ACP] No se pudo retomar la sesión ${reanudar.sessionId}; se abre una nueva:`, error.message);
          }
        }
        if (!sessionRes) sessionRes = await rpc.request('session/new', { cwd, mcpServers: [...mcpArchivosPc(cwd), ...mcpAcp(mcpExtra)] }, 120000);
        sessionId = reanudada ? reanudar.sessionId : sessionRes.sessionId;
        onReady?.({rpc,sessionId,steer(text){
          if(isEnded)throw new Error('La sesión ya terminó.');
          corrections.push(text);
          rpc.notify('session/cancel',{sessionId});
        }});

        // 4. set model & config options
        let configs = sessionRes.configOptions ?? [];
        const setConfig = async (cat, val) => {
          const opt = configs.find(c => c.category === cat || c.id === cat);
          if (!opt || !val) return false;
          const match = opt.options?.length
            ? opt.options.find(o => o.value === val || o.value.replace(/-(low|medium|high|xhigh)$/, '') === val)?.value
            : val;
          if (!match) return false;
          try {
            const r = await rpc.request('session/set_config_option', { sessionId, configId: opt.id, value: match });
            if (Array.isArray(r?.configOptions)) configs = r.configOptions;
            return true;
          } catch (error) {
            throw new Error(`ACP rechazó ${cat}=${val}: ${error.message}`);
          }
        };

        if(!await setConfig('mode','yolo') && sessionRes.modes?.availableModes?.some(mode=>mode.id==='yolo')) {
          await rpc.request('session/set_mode',{sessionId,modeId:'yolo'});
        }
        await setConfig('model', model);
        await setConfig('thinking_level', effort);

        // 5. Build prompt with skill instructions and user text
        const fullPromptText = instructions
          ? `<trama>\n${instructions}\n</trama>\n\n${userPrompt}`
          : userPrompt;

        // Un turno sobre la sesión abierta; con keepOpen se repite sobre el mismo contexto (lo ya leído no se vuelve a leer).
        const turno = async (texto, imgs, plazo) => {
        accumulatedText = ''; accumulatedThinking = ''; quotaError = null; toolStepCount = 0; tokens = undefined;
        const promptBlocks = [
          { type: 'text', text: texto },
          ...imgs.map(img => ({
            type: 'image',
            mimeType: IMAGE_TYPES[extname(img).toLowerCase()] || 'image/png',
            data: readFileSync(img).toString('base64')
          }))
        ];

        turnCount++;
        onEvent({
          type: 'trama_event',
          event: { t: 'turn_start', at: Date.now() }
        });

        // 6. session/prompt (runs the autonomous agent loop!)
        let promptRes = await rpc.request('session/prompt', { sessionId, prompt: promptBlocks }, plazo);
        while(corrections.length){
          accumulatedText = '';
          const text=corrections.splice(0).join('\n');
          promptRes=await rpc.request('session/prompt',{sessionId,prompt:[{type:'text',text}]},0);
        }

        if(validateResponse && !validateResponse(accumulatedText)) {
          const primerTexto = accumulatedText;
          try {
            accumulatedText = '';
            promptRes = await rpc.request('session/prompt',{sessionId,prompt:[{type:'text',text:'IMPORTANTE: La interfaz de TRAMA Studio requiere el objeto JSON del guion para continuar. Devuelve un bloque ```json con el objeto { "idea": {...}, "guion": {...}, "opciones": [...] } según el esquema original.\n'+DIRECCION_IA}]},0);
            if (!validateResponse(accumulatedText)) {
              // Si el segundo turno no devolvió el JSON pero el primero tenía el guion en texto o viceversa, conservamos el contenido más rico
              if (!accumulatedText.trim() || (primerTexto.length > accumulatedText.length && !accumulatedText.includes('{'))) {
                accumulatedText = primerTexto + '\n\n' + accumulatedText;
              }
            }
          } catch (_) {
            if (primerTexto) accumulatedText = primerTexto;
          }
        }

        if (quotaError && (!accumulatedText || /usage limit reached|quota reached|quota_exhausted|resource_exhausted|error 429/i.test(accumulatedText))) {
          const resetMatch = quotaError.match(/resets? in ([^.,\n]+)/i);
          const resetMsg = resetMatch ? ` (se restablece en ${resetMatch[1].trim()})` : '';
          throw new Error(`Cuota de Antigravity agotada para tu cuenta de Google (Error 429 RESOURCE_EXHAUSTED)${resetMsg}. Puedes ingresar una Gemini API Key en Ajustes → Google AI Studio para continuar de inmediato.`);
        }

        const usage = promptRes?._meta?.usage;
        if (Number.isFinite(usage?.inputTokens) && Number.isFinite(usage?.outputTokens)) {
          tokens = {
            in: usage.inputTokens,
            out: usage.outputTokens,
            total: usage.inputTokens + usage.outputTokens
          };
        }

        return {
          sessionId,
          toolSteps: toolStepCount,
          thinking: accumulatedThinking,
          chatText: accumulatedText,
          tokens,
          stopReason: promptRes?.stopReason || 'end_turn'
        };
        };

        // Una sesión retomada ya tiene las instrucciones de TRAMA y lo trabajado: solo recibe lo que falta.
        const primero = reanudada
          ? { ...await turno(reanudar.texto ?? userPrompt, reanudar.imagenes ?? images, promptTimeoutMs), reanudada: true }
          : await turno(fullPromptText, images, promptTimeoutMs);
        if (!keepOpen) {
          isEnded = true;
          cleanup();
          resolvePromise(primero);
          return;
        }
        const cerrar = () => { if (!isEnded) { isEnded = true; cleanup(); } };
        resolvePromise({
          ...primero,
          cerrar,
          continuar: async ({ userPrompt: texto, images: imgs = [], promptTimeoutMs: plazo = promptTimeoutMs }) => {
            if (isEnded) throw Object.assign(new Error('La sesión ACP ya terminó.'), { code: 'SESION_CERRADA' });
            try { return await turno(texto, imgs, plazo); }
            catch (err) { cerrar(); throw signal?.aborted ? new Error('Turno cancelado por el usuario') : err; }
          }
        });
      } catch (err) {
        isEnded = true;
        cleanup();
        rejectPromise(err);
      }
    })();
  });
}
