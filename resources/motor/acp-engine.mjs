import { spawn, spawnSync, execFile } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync, chmodSync } from 'node:fs';
import { appDataDir, carpetasHerramientas, nombreEjecutable, fueraDelAsar } from './plataforma.mjs';
import { rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { dirname, join, extname, resolve } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { rootCertificates } from 'node:tls';
import { promisify } from 'node:util';
import { DIRECCION_IA } from './direccion-ia.mjs';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

export const ANTIGRAVITY_ACP_VERSION = '1.4.1';

export const ANTIGRAVITY_ACP_RELEASES = {
  'darwin-arm64': { url: 'macos/agy-acp-server-1.4.1-darwin-arm64.zip', sha256: 'f9bdd68291ae78c38d2141e63bc86b84e6cc7b9f60f71652c68435a7943deb17' },
  'darwin-x64': { url: 'macos/agy-acp-server-1.4.1-darwin-x86_64.zip', sha256: '27e31f096874704f14167b07ef9e84cc77134615ee41d024f7b1c957add85307' },
  'linux-x64': { url: 'linux/agy-acp-server-1.4.1-linux-x86_64.zip', sha256: '2e37012ceb2a5c7fc7309b6e6596234fb637ee3c62a5199f65d4cbe777871384' },
  'linux-arm64': { url: 'linux/agy-acp-server-1.4.1-linux-arm64.zip', sha256: '609336a1c97545487e3ddd55dbd153dc0f40f4e6534486cc1c5f4c0ebb85c2da' },
  'win32-x64': { url: 'windows/agy-acp-server-1.4.1-windows-x86_64.zip', sha256: '5f5b7d0328df17c128b2be338d4567b0d24e56ace8196e88794fec37d1372554' },
  'win32-arm64': { url: 'windows/agy-acp-server-1.4.1-windows-arm64.zip', sha256: '24c52bbc12aae20f55eb53d373669412d95a9c44fd59be4ea4e355918b91fbf7' }
};

/** How long the connector may take to say hello: on Windows it unpacks and the antivirus scans it (42 s measured). */
export const esperaArranqueAcp = (platform = process.platform) => (platform === 'win32' ? 120_000 : 30_000);

export function nombreBinarioAcp(platform = process.platform) {
  return platform === 'win32' ? 'agy_acp_server.exe' : 'agy_acp_server.par';
}

export function nombreHarnessAcp(platform = process.platform) {
  return platform === 'win32' ? 'localharness_external.exe' : 'localharness_external';
}

const descargasAcpActivas = new Map();

/**
 * Descarga e instala el servidor oficial Antigravity ACP desde dl.google.com
 * en `<baseAppSupport>/piezas/agentes/antigravity/1.4.1/` si todavía no existe.
 */
export async function asegurarAgyAcp({
  baseAppSupport = appDataDir(),
  platform = process.platform,
  arch = process.arch,
  fetchImpl = fetch,
  onProgreso = () => {}
} = {}) {
  const dir = join(baseAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION);
  const exePath = join(dir, nombreBinarioAcp(platform));
  if (existsSync(exePath)) return exePath;

  const key = `${dir}|${platform}-${arch}`;
  if (descargasAcpActivas.has(key)) return descargasAcpActivas.get(key);

  const tarea = (async () => {
    const plat = `${platform}-${arch}`;
    const meta = ANTIGRAVITY_ACP_RELEASES[plat];
    if (!meta) {
      throw new Error(`Antigravity ACP no tiene binario oficial para esta plataforma (${plat}).`);
    }

    mkdirSync(dir, { recursive: true });
    onProgreso({ fase: 'descargando', porcentaje: 0, mensaje: 'Descargando Antigravity ACP oficial de Google…' });

    const url = `https://dl.google.com/agy-extensions/releases/${meta.url}`;
    const res = await fetchImpl(url);
    if (!res.ok) {
      throw new Error(`Google respondió ${res.status} al descargar Antigravity ACP.`);
    }

    const total = Number(res.headers?.get?.('content-length') || 0);
    const hash = createHash('sha256');
    const chunks = [];
    let descargados = 0;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      let ultimoPct = -1;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        chunks.push(buf);
        hash.update(buf);
        descargados += buf.length;
        if (total > 0) {
          const pct = Math.min(99, Math.round((descargados / total) * 100));
          if (pct !== ultimoPct) {
            ultimoPct = pct;
            onProgreso({ fase: 'descargando', porcentaje: pct, bytes: descargados, total, mensaje: `Descargando Antigravity ACP… ${pct}%` });
          }
        }
      }
    } else {
      const buf = Buffer.from(await res.arrayBuffer());
      chunks.push(buf);
      hash.update(buf);
      descargados = buf.length;
    }

    const digest = hash.digest('hex');
    if (digest !== meta.sha256) {
      throw new Error('El archivo descargado de Antigravity no coincide con el SHA-256 que publica Google. Vuelve a intentarlo.');
    }

    onProgreso({ fase: 'extrayendo', porcentaje: 100, mensaje: 'Instalando Antigravity ACP…' });
    const zipPath = join(dir, 'antigravity-acp.zip');
    writeFileSync(zipPath, Buffer.concat(chunks));
    try {
      if (platform === 'win32') {
        const tarWin = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
        await execFileAsync(tarWin, ['-xf', zipPath, '-C', dir], { windowsHide: true });
      } else if (platform === 'linux') {
        await execFileAsync('unzip', ['-o', '-q', zipPath, '-d', dir]);
      } else {
        await execFileAsync('tar', ['-xf', zipPath, '-C', dir]);
      }
    } finally {
      try { rmSync(zipPath, { force: true }); } catch {}
    }

    if (platform !== 'win32') {
      for (const f of readdirSync(dir)) {
        try { chmodSync(join(dir, f), 0o755); } catch {}
      }
    }

    if (!existsSync(exePath)) {
      throw new Error(`Se extrajo Antigravity ACP pero no apareció ${nombreBinarioAcp(platform)}.`);
    }

    onProgreso({ fase: 'listo', porcentaje: 100, mensaje: 'Antigravity ACP listo.' });
    return exePath;
  })();

  descargasAcpActivas.set(key, tarea);
  try {
    return await tarea;
  } finally {
    descargasAcpActivas.delete(key);
  }
}

const ENV_ACP_EXCLUIR = /^(GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_CLOUD_.*|GOOGLE_GENAI_USE_VERTEXAI|GCLOUD_PROJECT|CLOUDSDK_CORE_PROJECT|AGY_ACP_.*|GEMINI_HOME|ANTIGRAVITY_HARNESS_PATH|ELECTRON_RUN_AS_NODE)$/i;

/** MCP `archivos-pc`: la IA busca y trae al proyecto archivos del computador del usuario (personajes, logos, fotos). */
function mcpArchivosPc(cwd) {
  try {
    const script = fueraDelAsar(fileURLToPath(new URL('./archivos-mcp.mjs', import.meta.url)));
    if (!existsSync(script)) return [];
    return [{
      name: 'archivos-pc',
      command: process.execPath,
      args: [script],
      env: [{ name: 'ELECTRON_RUN_AS_NODE', value: '1' }, { name: 'TRAMA_PROYECTO', value: String(cwd) }]
    }];
  } catch { return []; }
}

/** MCP `compositor-trama`: control atómico de capas, keyframes, cámara, color grading y shaders GLSL. */
function mcpCompositor(cwd) {
  try {
    const script = fueraDelAsar(fileURLToPath(new URL('./composicion-mcp.mjs', import.meta.url)));
    if (!existsSync(script)) return [];
    return [{
      name: 'compositor-trama',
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
    // A process that dies while starting breaks the pipe first; its exit, right after, says why.
    this.proc.stdin.on('error', (e) => { setTimeout(() => this.finalizar(e), 1000).unref(); });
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
const CAPA_CAPACIDAD_RE = /no capacity available|model_capacity_exhausted|capacity exhausted|insufficient capacity/i;

/** Detecta errores temporales de capacidad en los servidores del modelo (ej. "No capacity available for model ... on the server"). */
export function esErrorCapacidadModelo(errorOrText) {
  if (!errorOrText) return false;
  if (typeof errorOrText === 'object' && errorOrText.code === 'MODEL_CAPACITY_EXHAUSTED') return true;
  const texto = typeof errorOrText === 'string' ? errorOrText : String(errorOrText.message || '');
  return CAPA_CAPACIDAD_RE.test(texto);
}

/** Construye candidatos de respaldo (otros modelos del plan y luego otros niveles de esfuerzo) cuando un modelo se queda sin capacidad en el servidor. */
export function candidatosRespaldoCapacidad(configs = [], modeloActual = '', esfuerzoActual = 'medium') {
  const normBase = (v) => String(v || '').trim().replace(/-(low|medium|high|xhigh)$/, '');
  const modelOpt = configs.find(c => c.category === 'model' || c.id === 'model');
  const effortOpt = configs.find(c => c.category === 'thought_level' || c.id === 'thinking_level');
  const actualModel = normBase(modeloActual || modelOpt?.currentValue || '');
  const actualEffort = String(esfuerzoActual || effortOpt?.currentValue || 'medium').trim().toLowerCase();

  const modelosDisponibles = [...new Set(
    (modelOpt?.options || []).map(o => normBase(o.value)).filter(Boolean)
  )];
  const esfuerzosDisponibles = [...new Set(
    (effortOpt?.options || []).map(o => String(o.value || '').trim().toLowerCase()).filter(Boolean)
  )];

  const candidatos = [];
  const vistos = new Set([`${actualModel}|${actualEffort}`]);
  const agregar = (m, e) => {
    const key = `${m}|${e}`;
    if (!m || !e || vistos.has(key)) return;
    vistos.add(key);
    candidatos.push({ model: m, effort: e });
  };

  // 1. Otros modelos disponibles en el catálogo activo
  const esfuerzoOtroModelo = esfuerzosDisponibles.includes(actualEffort)
    ? actualEffort
    : (effortOpt?.currentValue || esfuerzosDisponibles[0] || actualEffort);
  for (const m of modelosDisponibles) {
    if (m !== actualModel) agregar(m, esfuerzoOtroModelo);
  }

  // 2. Otros niveles de esfuerzo del mismo modelo (priorizando el default del servidor, luego high/low/medium/xhigh)
  if (actualModel && esfuerzosDisponibles.length > 1) {
    const preferencia = [
      String(effortOpt?.currentValue || '').toLowerCase(),
      'high',
      'low',
      'medium',
      'xhigh',
      ...esfuerzosDisponibles
    ].filter((v, idx, arr) => v && esfuerzosDisponibles.includes(v) && arr.indexOf(v) === idx);
    for (const e of preferencia) {
      if (e !== actualEffort) agregar(actualModel, e);
    }
  }

  return candidatos;
}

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
    }, esperaArranqueAcp());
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
    const geminiBin = join(homedir(), '.gemini', 'bin');
    const winDirs = platform === 'win32'
      ? [
          geminiBin,
          join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'npm'),
          join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Microsoft', 'WinGet', 'Links')
        ]
      : [geminiBin];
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
export function lanzarAgyAcp(baseAppSupport = appDataDir(), binary = process.env.TRAMA_ACP_BIN, fallbackAppSupport = appDataDir(), platform = process.platform, { buscarCli = buscarCliAntigravity } = {}) {
  const binName = nombreBinarioAcp();
  const harnessName = nombreHarnessAcp();
  const exeCandidates = [...new Set([
    ...(binary ? [binary] : []),
    join(baseAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION, binName),
    ...(fallbackAppSupport && fallbackAppSupport !== baseAppSupport
      ? [join(fallbackAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION, binName)]
      : []),
    ...(process.resourcesPath ? [join(process.resourcesPath, binName)] : [])
  ])];

  let exe = (binary && existsSync(binary) ? binary : null) || exeCandidates.find(p => existsSync(p));
  let args = [];
  // `agy` keeps its session in the system keychain and never in acp_token.json: it serves who signed in there and has
  // no account in TRAMA. A login folder (base different from the app's) always needs the official connector.
  const sinCuenta = baseAppSupport === fallbackAppSupport && ![
    join(baseAppSupport, 'data', 'antigravity', 'antigravity-acp', 'acp_token.json'),
    join(homedir(), '.gemini', 'jetski-standalone-oauth-token')
  ].some((ruta) => existsSync(ruta));
  let cli = false;
  const oficial = join(baseAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION, binName);
  if (!exe || (sinCuenta && exe === oficial && exe !== process.env.TRAMA_ACP_BIN)) {
    const agy = buscarCli();
    if (agy) {
      exe = agy;
      args = ['acp'];
      cli = true;
    }
  }
  if (!exe) {
    throw new Error('No se encontró el servidor Antigravity ACP en este equipo.');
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
    join(dirname(exe), harnessName),
    join(baseAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION, harnessName),
    ...(fallbackAppSupport && fallbackAppSupport !== baseAppSupport
      ? [join(fallbackAppSupport, 'piezas', 'agentes', 'antigravity', ANTIGRAVITY_ACP_VERSION, harnessName)]
      : [])
  ])];
  const harness = harnessCandidates.find(p => existsSync(p)) || harnessName;

  const envBase = Object.fromEntries(Object.entries(process.env).filter(([k]) => !ENV_ACP_EXCLUIR.test(k)));
  const env = {
    ...envBase,
    GEMINI_HOME: datosAgy,
    AGY_ACP_FORCE_FILE_STORAGE: '1',
    PYTHONUNBUFFERED: '1',
    ANTIGRAVITY_HARNESS_PATH: harness
  };

  // The connector is a Python program: on Windows it only trusts the root certificates already in the system store, and a
  // fresh Windows has not downloaded Google's yet, so every request failed with CERTIFICATE_VERIFY_FAILED. Node's list
  // (Mozilla's) is added to the system one; certificates are still checked.
  if (platform === 'win32' && !env.SSL_CERT_FILE && rootCertificates.length) {
    const raices = join(datosAgy, 'certificados-raiz.pem');
    const pem = `${rootCertificates.join('\n')}\n`;
    if (!existsSync(raices) || readFileSync(raices, 'utf8') !== pem) writeFileSync(raices, pem);
    env.SSL_CERT_FILE = raices;
  }

  if (process.platform === 'linux' && args.length === 0) {
    args = ['--uid='];
  }

  return { command: exe, args, env, cli };
}

/**
 * Whether `agy` has a session open: true, false, or null when it did not answer. It never asks to authenticate, so no
 * browser opens.
 */
export async function sesionCliAntigravity({ lanzar = () => {
  const agy = buscarCliAntigravity();
  return agy ? { ...lanzarAgyAcp(undefined, agy), args: ['acp'] } : null;
} } = {}) {
  const launch = lanzar();
  if (!launch) return false;
  const rpc = new RpcLineas('Antigravity', launch.command, launch.args, { env: launch.env, cwd: tmpdir() });
  try {
    await rpc.request('initialize', {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
      clientInfo: { name: 'zed', version: '0.0.0' }
    }, esperaArranqueAcp());
    const s = await rpc.request('session/new', { cwd: tmpdir(), mcpServers: [] }, 30000);
    return Boolean(s?.sessionId);
  } catch (error) {
    return /auth/i.test(error.message) ? false : null;
  } finally {
    try { rpc.close(false); } catch {}
  }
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
  mcpExtra = [],
  maxTurns = null,
  capacityRetryDelayMs = 2000
}) {
  if(signal?.aborted)throw new Error('Turno cancelado');
  const { command, args, env } = lanzarAgyAcp(undefined,binary);

  return new Promise((resolvePromise, rejectPromise) => {
    let rpc = null;
    let sessionId = null;
    let turnCount = 0;
    let toolStepCount = 0;
    let wrapUpSent = false;
    let hardStopSent = false;
    let accumulatedThinking = '';
    let accumulatedText = '';
    let tokens;
    let isEnded = false;
    let quotaError = null;
    let capacityError = null;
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
              if (Number.isInteger(maxTurns) && maxTurns > 0 && sessionId) {
                if (!wrapUpSent && toolStepCount >= maxTurns) {
                  wrapUpSent = true;
                  corrections.push(
                    `Has alcanzado el límite de pasos (${maxTurns}). No hagas más pruebas ni ediciones innecesarias: asegúrate de dejar la entrega final lista y responde ahora en el formato pedido.`
                  );
                  rpc?.notify('session/cancel', { sessionId });
                } else if (wrapUpSent && !hardStopSent && toolStepCount >= maxTurns + 10) {
                  hardStopSent = true;
                  rpc?.notify('session/cancel', { sessionId });
                }
              }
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
                if (out && esErrorCapacidadModelo(out)) {
                  capacityError = out;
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
                if (esErrorCapacidadModelo(accumulatedText)) {
                  capacityError = accumulatedText;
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
            sessionRes = await rpc.request('session/load', { sessionId: reanudar.sessionId, cwd, mcpServers: [...(mcpExtra.some(m => m.name === 'archivos-pc') ? [] : mcpArchivosPc(cwd)), ...mcpCompositor(cwd), ...mcpAcp(mcpExtra)] }, 180000);
            reanudada = true;
          } catch (error) {
            console.warn(`[ACP] No se pudo retomar la sesión ${reanudar.sessionId}; se abre una nueva:`, error.message);
          }
        }
        if (!sessionRes) sessionRes = await rpc.request('session/new', { cwd, mcpServers: [...(mcpExtra.some(m => m.name === 'archivos-pc') ? [] : mcpArchivosPc(cwd)), ...mcpCompositor(cwd), ...mcpAcp(mcpExtra)] }, 120000);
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
        const modeloSetOk = await setConfig('model', model);
        const esfuerzoSetOk = await setConfig('thinking_level', effort);
        let modeloActivo = modeloSetOk
          ? String(model || '').trim().replace(/-(low|medium|high|xhigh)$/, '')
          : String(configs.find(c => c.category === 'model' || c.id === 'model')?.currentValue || model || '').trim().replace(/-(low|medium|high|xhigh)$/, '');
        let esfuerzoActivo = esfuerzoSetOk
          ? String(effort || 'medium').trim().toLowerCase()
          : String(configs.find(c => c.category === 'thought_level' || c.id === 'thinking_level')?.currentValue || effort || 'medium').trim().toLowerCase();

        const esperarPausa = (ms) => new Promise((resolve) => {
          if (!ms || ms <= 0) { resolve(); return; }
          const t = setTimeout(resolve, ms);
          signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
        });

        const ejecutarPromptConRespaldo = async (blocks, plazo) => {
          const intentar = async () => {
            accumulatedText = '';
            capacityError = null;
            const res = await rpc.request('session/prompt', { sessionId, prompt: blocks }, plazo);
            if (capacityError && (!accumulatedText || esErrorCapacidadModelo(accumulatedText))) {
              throw Object.assign(new Error(capacityError), { code: 'MODEL_CAPACITY_EXHAUSTED' });
            }
            return res;
          };

          let ultimoErrorCapacidad = null;
          try {
            return await intentar();
          } catch (err) {
            if (signal?.aborted || !esErrorCapacidadModelo(err)) throw err;
            ultimoErrorCapacidad = err;
          }

          // 1. Reintento rápido con el mismo modelo/esfuerzo ante pico momentáneo de capacidad
          onEvent({ type: 'thinking_delta', delta: `\n⚡ Sin capacidad temporal en el servidor para ${modeloActivo} (${esfuerzoActivo}); reintentando…\n` });
          await esperarPausa(capacityRetryDelayMs);
          if (signal?.aborted) throw new Error('Turno cancelado por el usuario');
          try {
            return await intentar();
          } catch (err) {
            if (signal?.aborted || !esErrorCapacidadModelo(err)) throw err;
            ultimoErrorCapacidad = err;
          }

          // 2. Respaldo automático: otros modelos del catálogo activo y luego otros niveles de esfuerzo
          const candidatos = candidatosRespaldoCapacidad(configs, modeloActivo, esfuerzoActivo).slice(0, 2);
          for (const cand of candidatos) {
            if (signal?.aborted) throw new Error('Turno cancelado por el usuario');
            const prev = `${modeloActivo} (${esfuerzoActivo})`;
            try {
              if (cand.model !== modeloActivo) await setConfig('model', cand.model);
              if (cand.effort !== esfuerzoActivo) await setConfig('thinking_level', cand.effort);
              modeloActivo = cand.model;
              esfuerzoActivo = cand.effort;
            } catch {
              continue;
            }
            onEvent({ type: 'thinking_delta', delta: `\n⚡ Sin capacidad en el servidor para ${prev}; cambiando a ${modeloActivo} (${esfuerzoActivo})…\n` });
            await esperarPausa(capacityRetryDelayMs);
            if (signal?.aborted) throw new Error('Turno cancelado por el usuario');
            try {
              return await intentar();
            } catch (err) {
              if (signal?.aborted || !esErrorCapacidadModelo(err)) throw err;
              ultimoErrorCapacidad = err;
            }
          }

          const finalErr = ultimoErrorCapacidad instanceof Error ? ultimoErrorCapacidad : new Error(String(ultimoErrorCapacidad || 'No capacity available on the server'));
          finalErr.code = 'MODEL_CAPACITY_EXHAUSTED';
          throw finalErr;
        };

        // 5. Build prompt with skill instructions and user text
        const fullPromptText = instructions
          ? `<trama>\n${instructions}\n</trama>\n\n${userPrompt}`
          : userPrompt;

        // Un turno sobre la sesión abierta; con keepOpen se repite sobre el mismo contexto (lo ya leído no se vuelve a leer).
        const turno = async (texto, imgs, plazo) => {
        accumulatedText = ''; accumulatedThinking = ''; quotaError = null; capacityError = null; toolStepCount = 0; wrapUpSent = false; hardStopSent = false; tokens = undefined;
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
        let promptRes = await ejecutarPromptConRespaldo(promptBlocks, plazo);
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
