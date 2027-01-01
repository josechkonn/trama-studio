import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { carpetasAplicacionesMac } from './plataforma.mjs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import { createInterface } from 'node:readline';
import { errorSinIA } from './falta-ia.mjs';

export const isCodexModel = model => typeof model === 'string' && model.startsWith('codex:');
export function findCodexBinary({ platform = process.platform, arch = process.arch, env = process.env, existe = existsSync } = {}) {
  if (env.TRAMA_CODEX_BIN) return env.TRAMA_CODEX_BIN;
  const windows = platform === 'win32';
  const { join, delimiter } = windows ? win32 : posix;
  const carpetas = (env.PATH || env.Path || '').split(delimiter);
  const paths = carpetas.map(dir => join(dir, windows ? 'codex.exe' : 'codex'));
  if (windows) {
    // npm leaves a codex.cmd in the PATH, which cannot be started without a shell: the program is inside its package.
    const interno = join('node_modules', '@openai', `codex-win32-${arch}`, 'vendor', `${arch === 'arm64' ? 'aarch64' : 'x86_64'}-pc-windows-msvc`, 'bin', 'codex.exe');
    for (const dir of [...carpetas, ...(env.APPDATA ? [join(env.APPDATA, 'npm')] : [])].filter(Boolean)) paths.push(join(dir, 'node_modules', '@openai', 'codex', interno), join(dir, interno));
  }
  if (platform === 'darwin') {
    for (const root of carpetasAplicacionesMac()) {
      for (const app of ['Codex', 'ChatGPT']) {
        paths.push(join(root, `${app}.app`, 'Contents/Resources/codex'));
        paths.push(join(root, `${app}.app`, 'Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'));
      }
    }
  }
  return paths.find(path => existe(path)) || null;
}

// Only the official CLI owns credentials; no tokens cross the HTTP/UI boundary.
export class CodexRpc {
  constructor(binary = findCodexBinary()) {
    if (!binary) throw errorSinIA('codex', 'Instala Codex CLI o configura TRAMA_CODEX_BIN para conectar ChatGPT.');
    this.pending = new Map();
    this.listeners = new Set();
    this.sequence = 0;
    this.closed = false;
    this.child = spawn(binary, ['app-server', '-c', 'model_provider="openai"'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child.stderr.resume();
    // A process that dies breaks the pipe first; its exit, right after, says it better.
    this.child.stdin.on('error', error => { setTimeout(() => this.fail(error), 1000).unref(); });
    this.child.on('error', error => this.fail(error));
    this.child.on('exit', () => this.fail(new Error('La conexión con Codex se cerró. Vuelve a conectar.')));
    this.lines = createInterface({ input: this.child.stdout });
    this.lines.on('line', line => {
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.method) {
        if (message.id !== undefined) {
          // Never silently grant permission requests from local tools or plugins.
          const result = message.method.endsWith('/requestApproval') ? { decision: 'decline' } : null;
          this.write(result ? { id: message.id, result } : { id: message.id, error: { code: -32601, message: 'Esta solicitud requiere interacción no disponible en TRAMA.' } });
        } else {
          for (const listener of this.listeners) listener(message.method, message.params || {});
        }
      } else {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error(message.error.message || 'Error de Codex'));
        else pending.resolve(message.result);
      }
    });
    this.ready = this.request('initialize', { clientInfo: { name: 'trama_studio', title: 'TRAMA Studio', version: '1.0.0' } })
      .then(() => this.write({ method: 'initialized', params: {} }));
  }
  write(message) { if (!this.closed) this.child.stdin.write(JSON.stringify(message) + '\n'); }
  request(method, params = {}) {
    if (this.closed) return Promise.reject(new Error('Codex está desconectado.'));
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Codex no respondió a ${method}.`)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.write({ id, method, params });
    });
  }
  fail(error) {
    if (this.closed) return;
    this.closed = true;
    for (const pending of this.pending.values()) { clearTimeout(pending.timer); pending.reject(error); }
    this.pending.clear();
    for (const listener of this.listeners) listener('connection/closed', { error: error.message });
  }
  close() { this.fail(new Error('Conexión cerrada')); this.lines.close(); this.child.kill(); }
}

export async function listCodexModels(rpc) {
  const models = [];
  let cursor;
  do {
    const page = await rpc.request('model/list', { limit: 100, includeHidden: false, ...(cursor ? { cursor } : {}) });
    models.push(...(page.data || []).filter(model => !model.hidden).map(model => ({
      id: `codex:${model.model}`, model: model.model, name: model.displayName || model.model,
      description: model.description || '', isDefault: !!model.isDefault,
      defaultEffort: model.defaultReasoningEffort,
      efforts: (model.supportedReasoningEfforts || []).map(option => ({ id: option.reasoningEffort, description: option.description })),
      inputModalities: model.inputModalities || []
    })));
    cursor = page.nextCursor;
  } while (cursor);
  return models;
}

export function registerCodexRoutes(app, { createRpc = () => new CodexRpc() } = {}) {
  let rpc;
  let login = null;
  let loginError = null;
  const connect = async () => {
    if (!rpc || rpc.closed) {
      rpc = createRpc();
      rpc.listeners.add((method, params) => {
        if (method === 'account/login/completed') { login = null; loginError = params.success ? null : params.error || 'No se completó el inicio de sesión.'; }
      });
    }
    await rpc.ready;
    return rpc;
  };
  const route = handler => async (req, res) => {
    try { res.json({ success: true, ...await handler(req) }); }
    catch (error) { res.status(503).json({ success: false, error: error.message }); }
  };
  app.get('/api/codex/status', route(async () => {
    const client = await connect();
    const { account } = await client.request('account/read', { refreshToken: false });
    if (account?.type !== 'chatgpt') return { account: null, models: [], limits: null, login, loginError, message: account ? 'La sesión actual usa una API key. Inicia sesión con ChatGPT para usar tu plan.' : null };
    const [models, quota] = await Promise.all([listCodexModels(client), client.request('account/rateLimits/read').then(value => ({ value }), error => ({ error: error.message }))]);
    return { account, models, limits: quota.value || null, limitsError: quota.error || null, login, loginError };
  }));
  app.post('/api/codex/login', route(async () => {
    const client = await connect();
    if (login?.loginId) await client.request('account/login/cancel', { loginId: login.loginId });
    loginError = null;
    login = await client.request('account/login/start', { type: 'chatgpt' });
    return { login };
  }));
  app.post('/api/codex/login/cancel', route(async () => {
    if (login?.loginId) await (await connect()).request('account/login/cancel', { loginId: login.loginId });
    login = null;
    return {};
  }));
  // Login shares the user's local Codex account; do not expose global logout in TRAMA.
  return { close: () => rpc?.close() };
}

export async function runCodexSession({ cwd, model, effort, userPrompt, images = [], instructions = '', onEvent = () => {}, signal, onReady, validateResponse, mcpExtra = [], promptTimeoutMs = 0, maxTurns = null, createRpc = () => new CodexRpc() }) {
  if (signal?.aborted) throw new Error('Turno cancelado');
  const rpc = createRpc();
  let threadId, turnId, tokens, thinking = '', toolSteps = 0, wrapUpSent = false, hardStopSent = false;
  let settle;
  let failure;
  const messages = new Map();
  const complete = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  // Startup can fail before awaiting completion.
  complete.catch(() => {});
  const abort = () => {
    if (threadId && turnId) void rpc.request('turn/interrupt', { threadId, turnId }).catch(() => {});
    settle.reject(new Error('Turno cancelado por el usuario'));
    rpc.close();
  };
  const timer = setTimeout(() => { settle.reject(new Error('Codex superó el tiempo máximo del turno.')); rpc.close(); }, Math.max(20 * 60 * 1000, promptTimeoutMs || 0));
  signal?.addEventListener('abort', abort, { once: true });
  rpc.listeners.add((method, params) => {
    if (method === 'connection/closed') { settle.reject(new Error(params.error)); return; }
    if (params.threadId !== threadId) return;
    if (method === 'turn/started') turnId = params.turn.id;
    if (method === 'item/agentMessage/delta') {
      messages.set(params.itemId, (messages.get(params.itemId) || '') + params.delta);
      onEvent({ type: 'text_delta', delta: params.delta });
    }
    if (method === 'item/reasoning/summaryTextDelta') {
      thinking += params.delta;
      onEvent({ type: 'thinking_delta', delta: params.delta });
    }
    if (method === 'thread/tokenUsage/updated') {
      const usage = params.tokenUsage?.total;
      if (Number.isFinite(usage?.inputTokens) && Number.isFinite(usage?.outputTokens)) tokens = { in: usage.inputTokens, out: usage.outputTokens, total: usage.totalTokens };
      const context = params.tokenUsage;
      if (context?.modelContextWindow > 0 && Number.isFinite(context.last?.totalTokens)) onEvent({ type: 'trama_event', event: { t: 'context', used: context.last.totalTokens, max: context.modelContextWindow } });
    }
    const item = params.item;
    if (method === 'item/completed' && item?.type === 'agentMessage') messages.set(item.id, item.text);
    if (item && ['commandExecution', 'fileChange', 'mcpToolCall', 'webSearch'].includes(item.type)) {
      if (method === 'item/started') {
        toolSteps++;
        if (Number.isInteger(maxTurns) && maxTurns > 0 && threadId && turnId) {
          if (!wrapUpSent && toolSteps >= maxTurns) {
            wrapUpSent = true;
            void rpc.request('turn/steer', {
              threadId, expectedTurnId: turnId,
              input: [{ type: 'text', text: `Has alcanzado el límite de pasos (${maxTurns}). No hagas más pruebas ni ediciones innecesarias: asegúrate de dejar la entrega final lista y responde ahora en el formato pedido.`, text_elements: [] }]
            }).catch(() => {});
          } else if (wrapUpSent && !hardStopSent && toolSteps >= maxTurns + 10) {
            hardStopSent = true;
            void rpc.request('turn/interrupt', { threadId, turnId }).catch(() => {});
          }
        }
        const filePath = item.changes?.[0]?.path || item.changes?.[0]?.filePath || '';
        const name = item.type === 'commandExecution' ? 'Bash' : item.type === 'fileChange' ? 'Edit' : item.type === 'webSearch' ? 'WebSearch' : item.tool || item.type;
        const operation = item.type === 'commandExecution' ? 'exec' : item.type === 'fileChange' ? 'edit' : 'other';
        onEvent({ type: 'tool_start', tool: { id: item.id, name, operation, target: item.command || filePath || item.query || '', input: item.arguments || (filePath ? {file_path:filePath} : {}) } });
      }
      if (method === 'item/completed') onEvent({ type: 'tool_complete', toolId: item.id, output: item.aggregatedOutput || JSON.stringify(item.result || item.error || item.changes || item.action || item.query || '') });
    }
    if (method === 'error' && !params.willRetry) failure = params.error?.message || 'Error de Codex';
    if (method === 'turn/completed') {
      if (params.turn.status !== 'completed') settle.reject(new Error(params.turn.error?.message || failure || 'Codex interrumpió el turno.'));
      else settle.resolve();
    }
  });
  try {
    await rpc.ready;
    const { account } = await rpc.request('account/read', { refreshToken: false });
    if (account?.type !== 'chatgpt') throw errorSinIA('codex', 'Conecta tu cuenta de ChatGPT en Opciones → Codex / ChatGPT.');
    const models = await listCodexModels(rpc);
    const selected = models.find(entry => entry.id === model);
    if (!selected) throw new Error('Este modelo no está disponible en el catálogo de tu cuenta. Actualiza los modelos en Ajustes.');
    if (images.length && selected.inputModalities.length && !selected.inputModalities.includes('image')) throw new Error('El modelo seleccionado no admite imágenes. Selecciona otro modelo.');
    const reasoning = selected.efforts.some(option => option.id === effort) ? effort : selected.defaultEffort;
    // MCP extra propios de TRAMA (creador-trama, voz-trama, sonido-trama, navegador-trama):
    // sus herramientas locales se pre-aprueban explícitamente en la sesión para que approvalPolicy='never' no las rechace.
    const mcp = Object.fromEntries(mcpExtra.map(m => [m.name, {
      command: m.command,
      args: m.args || [],
      env: m.env || {},
      startup_timeout_sec: 40,
      tool_timeout_sec: 900,
      default_tools_approval_mode: 'approve'
    }]));
    // Habilita red en workspace-write (servidor local de voz/assets) y búsqueda web en vivo (como Antigravity).
    const config = {
      web_search: 'live',
      sandbox_workspace_write: { network_access: true },
      ...(mcpExtra.length ? { mcp_servers: mcp } : {})
    };
    const result = await rpc.request('thread/start', { cwd, model: selected.model, modelProvider: 'openai', sandbox: 'workspace-write', approvalPolicy: 'never', developerInstructions: instructions, config });
    threadId = result.thread.id;
    const turn = await rpc.request('turn/start', { threadId, ...(reasoning ? { effort: reasoning } : {}), input: [{ type: 'text', text: userPrompt, text_elements: [] }, ...images.map(path => ({ type: 'localImage', path }))] });
    turnId = turn.turn.id;
    onReady?.({ sessionId: threadId, steer: text => rpc.request('turn/steer', { threadId, expectedTurnId: turnId, input: [{ type: 'text', text, text_elements: [] }] }) });
    await complete;
    let chatText = [...messages.values()].join('\n\n');
    if (validateResponse && !validateResponse(chatText)) {
      if (signal?.aborted) throw new Error('Turno cancelado por el usuario');
      messages.clear();
      failure = undefined;
      // A repair is a new turn, not another wait on the completed first turn.
      const correction = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      correction.catch(() => {});
      const retry = await rpc.request('turn/start', {
        threadId, ...(reasoning ? { effort: reasoning } : {}),
        input: [{ type: 'text', text: 'La respuesta anterior no cumple el formato requerido por TRAMA Studio. Devuelve el resultado ya elaborado con el esquema y los campos exactos solicitados en la petición original, sin comentarios adicionales. Corrige únicamente el formato: no repitas herramientas, cambios de archivos ni pasos de producción.', text_elements: [] }]
      });
      turnId = retry.turn.id;
      await correction;
      chatText = [...messages.values()].join('\n\n');
      if (!validateResponse(chatText)) throw new Error('Codex no devolvió el formato requerido. Reintenta la generación.');
    }
    return { sessionId: threadId, chatText, thinking, tokens, toolSteps, stopReason: 'end_turn' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    rpc.close();
  }
}
