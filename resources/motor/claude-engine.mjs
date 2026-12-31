import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, delimiter, extname } from 'node:path';
import { promisify } from 'node:util';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { crearCacheEstados } from './cache-estados.mjs';
import { crearActualizadorClaude } from './claude-actualizador.mjs';
import { appDataDir, prepararAtajosAgente, fueraDelAsar } from './plataforma.mjs';
import { leerModeloExterno, proveedoresIA } from './proveedores-ia.mjs';
import { errorSinIA } from './falta-ia.mjs';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
export const isClaudeCodeModel = model => typeof model === 'string' && model.startsWith('claude-code:');

const PAQUETE_CLAUDE = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`;
const versionIncluida = () => {
  try { return JSON.parse(readFileSync(fueraDelAsar(require.resolve(`${PAQUETE_CLAUDE}/package.json`)), 'utf8')).version; } catch { return null; }
};
let alActivarClaude = () => {};
const actualizador = crearActualizadorClaude({
  dir: join(appDataDir(), 'claude'), paquete: PAQUETE_CLAUDE, versionIncluida: versionIncluida(),
  fijado: () => !!process.env.TRAMA_CLAUDE_BIN || !versionIncluida(),
  probar: binary => probarClaude(binary), alActivar: () => alActivarClaude()
});
/** A new binary is used only if it starts and, with an account connected, lists its models. */
async function probarClaude(binary) {
  const { stdout } = await execFileAsync(binary, ['--version'], { timeout: 60000 });
  if (!/^\d+\.\d+\.\d+/.test(stdout.trim())) throw new Error('no respondió con su versión.');
  if (!(await readAuthStatus(binary)).loggedIn) return;
  if (!(await withControlSession(binary, session => session.supportedModels())).length) throw new Error('no devolvió modelos.');
}

// The official CLI owns credentials (keychain / ~/.claude); TRAMA never reads or forwards tokens.
export function findClaudeBinary() {
  if (process.env.TRAMA_CLAUDE_BIN) return process.env.TRAMA_CLAUDE_BIN;
  const descargado = actualizador.activa();
  if (descargado) return descargado.binario;
  const executable = process.platform === 'win32' ? 'claude.exe' : 'claude';
  try {
    const bundled = fueraDelAsar(require.resolve(`${PAQUETE_CLAUDE}/${executable}`));
    if (existsSync(bundled)) return bundled;
  } catch {}
  return (process.env.PATH || '').split(delimiter).map(dir => join(dir, executable)).find(path => existsSync(path)) || null;
}
const requireBinary = () => {
  const binary = findClaudeBinary();
  if (!binary) throw errorSinIA('claude', 'No se encontró Claude Code. Reinstala las dependencias o configura TRAMA_CLAUDE_BIN.');
  return binary;
};

const LIMIT_LABELS = {
  five_hour: 'Sesión (5 h)', seven_day: 'Semanal · todos los modelos', seven_day_opus: 'Semanal · Opus',
  seven_day_sonnet: 'Semanal · Sonnet', seven_day_oauth_apps: 'Semanal · apps conectadas'
};
// Only values Anthropic reports; anything missing stays missing.
export function normalizeUsage(rateLimits) {
  if (!rateLimits) return { rows: [], extra: null };
  const rows = [];
  if (Array.isArray(rateLimits.limits)) {
    rateLimits.limits.forEach((row, index) => {
      if (!Number.isFinite(row?.percent)) return;
      const scope = row.scope?.model?.display_name || row.scope?.surface?.display_name;
      rows.push({ id: `${row.kind}-${index}`, label: [LIMIT_LABELS[row.kind] || row.group || row.kind, scope].filter(Boolean).join(' · '), usedPercent: row.percent, resetsAt: row.resets_at || null });
    });
  } else {
    for (const [key, label] of Object.entries(LIMIT_LABELS)) {
      const value = rateLimits[key];
      if (Number.isFinite(value?.utilization)) rows.push({ id: key, label, usedPercent: value.utilization, resetsAt: value.resets_at || null });
    }
    for (const value of rateLimits.model_scoped || []) {
      if (Number.isFinite(value?.utilization)) rows.push({ id: `model-${value.display_name}`, label: `Semanal · ${value.display_name}`, usedPercent: value.utilization, resetsAt: value.resets_at || null });
    }
  }
  const extra = rateLimits.extra_usage;
  return { rows, extra: extra ? { enabled: !!extra.is_enabled, monthlyLimit: extra.monthly_limit ?? null, usedCredits: extra.used_credits ?? null, usedPercent: extra.utilization ?? null, currency: extra.currency || null } : null };
}

export const toClaudeModel = model => ({
  id: `claude-code:${model.value}`, model: model.value, resolvedModel: model.resolvedModel || null,
  name: model.displayName || model.value, description: model.description || '', isDefault: model.value === 'default',
  defaultEffort: '', efforts: (model.supportedEffortLevels || []).map(id => ({ id, description: '' }))
});

// A control-only session: no prompt is ever sent, so asking for the catalog costs nothing.
async function withControlSession(binary, fn) {
  let release;
  const idle = { async *[Symbol.asyncIterator]() { await new Promise(resolve => { release = resolve; }); } };
  const session = query({ prompt: idle, options: { pathToClaudeCodeExecutable: binary, cwd: process.cwd(), settingSources: [], strictMcpConfig: true } });
  const timer = setTimeout(() => session.close(), 45000);
  try { return await fn(session); }
  finally { clearTimeout(timer); release?.(); session.close(); }
}

export async function readAuthStatus(binary = requireBinary()) {
  // Exits 1 when logged out but still prints the JSON status.
  const stdout = await execFileAsync(binary, ['auth', 'status'], { timeout: 20000 }).then(result => result.stdout, error => error.stdout);
  try { return JSON.parse(stdout); }
  catch { throw new Error('Claude Code no pudo informar el estado de la sesión.'); }
}

export function registerClaudeCodeRoutes(app) {
  let login = null;
  let loginError = null;
  // Real rate-limit notices emitted by Claude Code while generating; kept only in memory.
  const liveLimits = new Map();
  const stopLogin = () => { login?.child.kill(); login = null; };
  const route = handler => async (req, res) => {
    try { res.json({ success: true, ...await handler(req) }); }
    catch (error) { res.status(503).json({ success: false, error: error.message }); }
  };
  const loginState = () => login ? { authUrl: login.authUrl } : null;

  // Reading the account spawns the CLI twice (auth status + a control session): seconds. The last answer is served
  // at once and re-read in the background; login changes drop it. Live limits and login state are always current.
  const estado = crearCacheEstados({ cuenta: () => leerCuenta() }, { ttlMs: 60000 });
  const leerCuenta = async () => {
    const binary = requireBinary();
    const auth = await readAuthStatus(binary);
    if (!auth.loggedIn) return { account: null, models: [], usage: null };
    return withControlSession(binary, async session => {
      const [account, models, usage] = await Promise.all([
        session.accountInfo(),
        session.supportedModels(),
        session.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }).then(value => ({ value }), error => ({ error: error.message }))
      ]);
      const plan = usage.value;
      return {
        account: {
          email: account.email || null, organization: account.organization || null,
          subscriptionType: account.subscriptionType || plan?.subscription_type || null,
          authMethod: auth.authMethod || null, apiProvider: account.apiProvider || auth.apiProvider || null,
          loginExpiresAt: auth.loginExpiresAt || null
        },
        models: models.map(toClaudeModel),
        usage: plan ? { available: !!plan.rate_limits_available, ...normalizeUsage(plan.rate_limits) } : null,
        usageError: usage.error || null
      };
    });
  };
  app.get('/api/claude-code/status', route(async req => {
    if (req.query?.refresh === '1') estado.invalidar('cuenta');
    const cuenta = await estado.leer('cuenta');
    return { ...cuenta, live: cuenta.account ? [...liveLimits.values()] : [], login: loginState(), loginError, version: actualizador.estado() };
  }));
  alActivarClaude = () => estado.invalidar('cuenta');
  app.get('/api/claude-code/version', route(async () => ({ version: actualizador.estado() })));
  // `aplicar: false` only looks. The download takes a while: it goes on in the background and /version tells how it is going.
  app.post('/api/claude-code/update', route(async req => {
    if (req.body?.aplicar === false) return { version: await actualizador.buscar() };
    actualizador.actualizar().catch(() => {});
    return { version: actualizador.estado() };
  }));
  if (!process.env.NODE_TEST_CONTEXT && process.env.TRAMA_CLAUDE_AUTO_UPDATE !== '0') actualizador.iniciar();

  app.post('/api/claude-code/login', route(async () => {
    stopLogin();
    loginError = null;
    const child = spawn(requireBinary(), ['auth', 'login', '--claudeai'], { stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.on('error', () => {}); // its exit reports the failure
    const current = { child, authUrl: null };
    login = current;
    let output = '';
    const authUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Claude Code no devolvió el enlace de acceso.')), 20000);
      const read = chunk => {
        output += chunk;
        const match = output.match(/https:\/\/\S+oauth\/authorize\S+/);
        if (match) { clearTimeout(timer); resolve(match[0]); }
      };
      child.stdout.on('data', read);
      child.stderr.on('data', read);
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('exit', () => { clearTimeout(timer); reject(new Error(output.trim() || 'El inicio de sesión terminó sin enlace.')); });
    }).catch(error => { if (login === current) stopLogin(); throw error; });
    current.authUrl = authUrl;
    child.on('exit', code => {
      estado.invalidar('cuenta');
      if (login !== current) return;
      login = null;
      if (code !== 0) loginError = output.split('\n').filter(Boolean).pop() || 'No se completó el inicio de sesión.';
    });
    return { login: loginState() };
  }));
  app.post('/api/claude-code/login/code', route(async req => {
    const code = String(req.body?.code || '').trim();
    if (!login || !code) throw new Error('No hay un inicio de sesión pendiente o falta el código.');
    login.child.stdin.write(code + '\n');
    return {};
  }));
  app.post('/api/claude-code/login/cancel', route(async () => { stopLogin(); return {}; }));
  // Logout is global to the user's Claude Code; TRAMA does not expose it.
  return {
    close: () => { actualizador.detener(); stopLogin(); },
    recordLimit: info => {
      if (!info?.rateLimitType) return;
      liveLimits.set(info.rateLimitType, {
        id: info.rateLimitType, label: LIMIT_LABELS[info.rateLimitType] || info.rateLimitType, status: info.status,
        // The event's utilization scale is undocumented; show status and reset only.
        usedPercent: null,
        resetsAt: info.resetsAt ? new Date(info.resetsAt * 1000).toISOString() : null, observedAt: new Date().toISOString()
      });
    }
  };
}

const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
function userMessage(text, images = []) {
  const content = [{ type: 'text', text }];
  for (const path of images) {
    const media_type = IMAGE_TYPES[extname(path).toLowerCase()];
    if (!media_type) throw new Error(`Formato de imagen no admitido: ${path}`);
    content.push({ type: 'image', source: { type: 'base64', media_type, data: readFileSync(path).toString('base64') } });
  }
  return { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: '' };
}
function inputQueue() {
  const items = [];
  let wake = null, done = false;
  return {
    push(item) { items.push(item); wake?.(); },
    end() { done = true; wake?.(); },
    async *[Symbol.asyncIterator]() {
      while (true) {
        if (items.length) { yield items.shift(); continue; }
        if (done) return;
        await new Promise(resolve => { wake = resolve; });
        wake = null;
      }
    }
  };
}
const TOOL_OPERATIONS = { Bash: 'exec', Edit: 'edit', Write: 'edit', MultiEdit: 'edit', NotebookEdit: 'edit' };

/** SDK isolation options: never inherit global user settings, hooks, or MCP servers into TRAMA runs. */
export function buildClaudeQueryOptions({ cwd, modelId, binary, effort, controller, instructions = '', mcpExtra = [], maxTurns = null, plataforma = process.platform, env = null }) {
  const sinSandbox = plataforma === 'win32';
  return {
    cwd, model: modelId, pathToClaudeCodeExecutable: binary,
    settingSources: [],
    strictMcpConfig: true,
    ...(env ? { env } : {}),
    ...(['low', 'medium', 'high', 'xhigh', 'max'].includes(effort) ? { effort } : {}),
    ...(Number.isInteger(maxTurns) && maxTurns > 0 ? { maxTurns } : {}),
    abortController: controller, includePartialMessages: true,
    systemPrompt: { type: 'preset', preset: 'claude_code', append: instructions },
    // Mirrors the Codex setup: edits inside the workspace, sandboxed commands, never wait on a human.
    // Windows has no Claude Code sandbox yet: there commands run with the user's permissions, as with Antigravity.
    permissionMode: 'acceptEdits',
    sandbox: sinSandbox ? { enabled: false } : { enabled: true, autoAllowBashIfSandboxed: true, allowUnsandboxedCommands: false },
    // MCP extra del estilo (p. ej. navegador-trama): sus herramientas quedan permitidas sin preguntar.
    ...(mcpExtra.length ? {
      mcpServers: Object.fromEntries(mcpExtra.map(m => [m.name, { type: 'stdio', command: m.command, args: m.args || [], env: m.env || {} }]))
    } : {}),
    // Live web, as Codex already has: acceptEdits does not cover it, so canUseTool would refuse every search.
    allowedTools: ['WebSearch', 'WebFetch', ...mcpExtra.map(m => `mcp__${m.name}`)],
    canUseTool: sinSandbox
      ? async (_tool, input) => ({ behavior: 'allow', updatedInput: input })
      : async () => ({ behavior: 'deny', message: 'Esta solicitud requiere interacción no disponible en TRAMA.' })
  };
}

export async function runClaudeCodeSession({ cwd, model, effort, userPrompt, images = [], instructions = '', onEvent = () => {}, signal, onReady, validateResponse, onRateLimit = () => {}, mcpExtra = [], promptTimeoutMs = 0, maxTurns = null }) {
  if (signal?.aborted) throw new Error('Turno cancelado');
  const binary = requireBinary();
  // Another provider brings its own key: the user's Claude account is neither needed nor touched.
  const externo = leerModeloExterno(model);
  const env = externo ? proveedoresIA.entorno(model) : null;
  if (!externo && !(await readAuthStatus(binary)).loggedIn) throw errorSinIA('claude', 'Conecta tu cuenta de Claude en Opciones → Claude Code.');
  const input = inputQueue();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, Math.max(20 * 60 * 1000, promptTimeoutMs || 0));
  const modelId = externo ? externo.modelo : String(model || '').slice('claude-code:'.length);
  // Refreshed per turn: TRAMA's own Python may have been installed since startup.
  try { prepararAtajosAgente(); } catch {}
  const session = query({
    prompt: input,
    options: buildClaudeQueryOptions({ cwd, modelId, binary, effort, controller, instructions, mcpExtra, maxTurns, env })
  });
  let sessionId, thinking = '', toolSteps = 0, tokens, costoUsd = null, result, lastContext = null;
  const texts = [];
  try {
    if (!externo && !(await session.supportedModels()).some(entry => toClaudeModel(entry).id === model)) throw new Error('Este modelo no está disponible para tu cuenta de Claude. Actualiza los modelos en Ajustes.');
    input.push(userMessage(userPrompt, images));
    for await (const message of session) {
      if (!sessionId && message.session_id) {
        sessionId = message.session_id;
        onReady?.({ sessionId, steer: async text => input.push({ ...userMessage(text), priority: 'next' }) });
      }
      if (message.type === 'stream_event' && !message.parent_tool_use_id) {
        const delta = message.event?.delta;
        if (delta?.type === 'text_delta') onEvent({ type: 'text_delta', delta: delta.text });
        if (delta?.type === 'thinking_delta') { thinking += delta.thinking; onEvent({ type: 'thinking_delta', delta: delta.thinking }); }
      }
      if (message.type === 'assistant') {
        for (const block of message.message.content || []) {
          if (block.type === 'text' && !message.parent_tool_use_id) texts.push(block.text);
          if (block.type === 'tool_use') {
            toolSteps++;
            const target = block.input?.command || block.input?.file_path || block.input?.pattern || block.input?.query || block.input?.url || '';
            onEvent({ type: 'tool_start', tool: { id: block.id, name: block.name, operation: TOOL_OPERATIONS[block.name] || 'other', target, input: block.input || {} } });
          }
        }
      }
      if (message.type === 'assistant' && !message.parent_tool_use_id && message.message.usage) {
        const usage = message.message.usage;
        lastContext = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
      }
      if (message.type === 'user' && Array.isArray(message.message?.content)) {
        for (const block of message.message.content) {
          if (block.type === 'tool_result') onEvent({ type: 'tool_complete', toolId: block.tool_use_id, output: typeof block.content === 'string' ? block.content : JSON.stringify(block.content || '') });
        }
      }
      if (message.type === 'rate_limit_event') onRateLimit(message.rate_limit_info);
      if (message.type === 'result') {
        result = message;
        const usage = Object.values(message.modelUsage || {});
        if (usage.length) {
          const input = usage.reduce((sum, entry) => sum + entry.inputTokens + entry.cacheReadInputTokens + entry.cacheCreationInputTokens, 0);
          const out = usage.reduce((sum, entry) => sum + entry.outputTokens, 0);
          tokens = { in: input, out, total: input + out };
          // The SDK always counts with the prices of Claude.
          const cache = usage.reduce((sum, entry) => sum + entry.cacheReadInputTokens, 0);
          costoUsd = externo ? proveedoresIA.costo(model, { entrada: input - cache, cache, salida: out }) : message.total_cost_usd ?? null;
          const window = Math.max(...usage.map(entry => entry.contextWindow || 0));
          if (window > 0 && lastContext) onEvent({ type: 'trama_event', event: { t: 'context', used: lastContext, max: window } });
        }
        input.end();
      }
    }
    if (signal?.aborted) throw new Error('Turno cancelado por el usuario');
    if (!result) throw new Error(controller.signal.aborted ? 'Claude Code superó el tiempo máximo del turno.' : 'Claude Code cerró la sesión sin respuesta.');
    if (result.is_error) throw new Error(result.errors?.join(' ') || result.result || `Claude Code interrumpió el turno (${result.subtype}).`);
    const chatText = result.result || texts.join('\n\n');
    if (validateResponse && !validateResponse(chatText)) throw new Error('Claude no devolvió el formato requerido. Reintenta la generación.');
    return { sessionId, chatText, thinking, tokens, costoUsd, toolSteps, stopReason: result.stop_reason || 'end_turn' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    input.end();
    session.close();
  }
}
