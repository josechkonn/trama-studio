import http from 'node:http';
import fs from 'node:fs';
import { appDataDir } from './plataforma.mjs';
import path from 'node:path';
import os from 'node:os';
import { RpcLineas, asegurarAgyAcp, esperaArranqueAcp, lanzarAgyAcp, listarModelosAntigravity, sesionCliAntigravity } from './acp-engine.mjs';

const SCOPES_DEFAULT = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/aicode'
];

/** «2h 30m», «3 hours», «45 minutes», «1 day» → milisegundos; sin dato, 5 horas. */
export function duracionReset(texto) {
  const t = String(texto || '').toLowerCase();
  let ms = 0;
  for (const [, n, u] of t.matchAll(/(\d+(?:\.\d+)?)\s*(d|day|days|día|días|h|hr|hrs|hour|hours|hora|horas|m|min|mins|minute|minutes|minuto|minutos|s|sec|secs|second|seconds)\b/g)) {
    const v = Number(n);
    if (/^d/.test(u)) ms += v * 864e5; else if (/^h/.test(u)) ms += v * 36e5; else if (/^m/.test(u)) ms += v * 6e4; else ms += v * 1e3;
  }
  return ms > 0 ? ms : 5 * 36e5;
}

// The plan's model list changes over time (new models, plan upgrades): a cached catalog is served at once and
// re-read in the background once it is older than this.
export const CATALOGO_TTL_MS = 30 * 60 * 1000;
const catalogoVigente = (cat) => Number.isFinite(cat?.actualizado) && Date.now() - cat.actualizado < CATALOGO_TTL_MS;

export class GestorCuentasAntigravity {
  constructor(appSupportDir = path.join(appDataDir()), opciones = {}) {
    this.appSupportDir = appSupportDir;
    this.datosAgyDir = path.join(appSupportDir, 'data', 'antigravity');
    this.tokenDir = path.join(this.datosAgyDir, 'antigravity-acp');
    this.tokenFile = path.join(this.tokenDir, 'acp_token.json');
    this.cuentasFile = path.join(this.datosAgyDir, 'cuentas.json');
    this.servidorOAuth = null;
    this.loginAcpActivo = null;
    this.catalogoMem = null;
    this.promesaCatalogo = null;
    this._lanzarAcp = opciones.lanzarAcp || lanzarAgyAcp;
    this._asegurarAcp = opciones.asegurarAcp || asegurarAgyAcp;
    this._sesionCli = opciones.sesionCli || sesionCliAntigravity;
    this.sesionCli = false;
    this.sinRespuestaHasta = 0;
    this._listarModelos = opciones.listarModelos || listarModelosAntigravity;
    this._resolverCredencialesCustom = opciones.resolverCredenciales || null;
    this._obtenerUserInfoCustom = opciones.obtenerUserInfo || null;
    this.estadoInstalacionAcp = null;
    this.loginAuthUrl = null;
    fs.mkdirSync(this.tokenDir, { recursive: true });
  }

  async obtenerCatalogo(email, forzar = false) {
    const cuenta = String(email || '').toLowerCase();
    if (!cuenta || !fs.existsSync(this.tokenFile)) {
      return { email: cuenta, models: [], tier: null };
    }
    if (!forzar && this.catalogoMem && this.catalogoMem.email === cuenta && this.catalogoMem.models?.length) {
      return this.catalogoMem;
    }
    if (!forzar) {
      const guardado = this.cargarCuentasData().catalogo;
      if (guardado && String(guardado.email || '').toLowerCase() === cuenta && guardado.models?.length) {
        this.catalogoMem = guardado;
        return guardado;
      }
    }
    if (!this.promesaCatalogo) {
      this.promesaCatalogo = this._listarModelos({ baseAppSupport: this.appSupportDir })
        .then(cat => {
          if (cat?.models?.length) {
            this.catalogoMem = { email: cuenta, models: cat.models, tier: cat.tier || null, actualizado: Date.now() };
            const d = this.cargarCuentasData();
            d.catalogo = this.catalogoMem;
            this.guardarCuentasData(d);
          }
          return this.catalogoMem;
        })
        .catch(err => {
          console.warn('No se pudo leer el catálogo dinámico de Antigravity:', err.message);
          return this.cargarCuentasData().catalogo || { email: cuenta, models: [], tier: null };
        })
        .finally(() => { this.promesaCatalogo = null; });
    }
    return (await this.promesaCatalogo) || { email: cuenta, models: [], tier: null };
  }

  cargarCuentasData() {
    try {
      if (fs.existsSync(this.cuentasFile)) {
        return JSON.parse(fs.readFileSync(this.cuentasFile, 'utf8'));
      }
    } catch (e) {
      console.warn('Error leyendo cuentas.json:', e);
    }
    return { activa: null, cuentas: [], configOAuth: {} };
  }

  guardarCuentasData(data) {
    try {
      fs.writeFileSync(this.cuentasFile, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
      console.error('Error guardando cuentas.json:', e);
    }
  }

  /**
   * Resuelve dinámicamente client_id y client_secret sin valores quemados (hardcodeados)
   */
  resolverCredenciales(token = null) {
    if (this._resolverCredencialesCustom) {
      return this._resolverCredencialesCustom(token);
    }
    const data = this.cargarCuentasData();
    const config = data.configOAuth || {};

    // 1. Del propio token si los tiene
    let clientId = token?.client_id;
    let clientSecret = token?.client_secret;

    // 2. De la configuración personalizada guardada por el usuario
    if (!clientId && config.clientId) clientId = config.clientId;
    if (!clientSecret && config.clientSecret) clientSecret = config.clientSecret;

    // 3. De variables de entorno del sistema
    if (!clientId) clientId = process.env.TRAMA_GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    if (!clientSecret) clientSecret = process.env.TRAMA_GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;

    // 4. De tokens locales existentes en el sistema (descubrimiento dinámico)
    if (!clientId || !clientSecret) {
      const candidates = [
        this.tokenFile,
        path.join(os.homedir(), '.gemini', 'antigravity-acp', 'acp_token.json')
      ];
      for (const p of candidates) {
        if (fs.existsSync(p)) {
          try {
            const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
            if (!clientId && raw.client_id) clientId = raw.client_id;
            if (!clientSecret && raw.client_secret) clientSecret = raw.client_secret;
            if (clientId && clientSecret) break;
          } catch {}
        }
      }
    }

    return {
      clientId: clientId || null,
      clientSecret: clientSecret || null
    };
  }

  guardarConfigOAuth({ clientId, clientSecret }) {
    const data = this.cargarCuentasData();
    data.configOAuth = {
      ...(data.configOAuth || {}),
      ...(clientId !== undefined ? { clientId: String(clientId).trim() } : {}),
      ...(clientSecret !== undefined ? { clientSecret: String(clientSecret).trim() } : {})
    };
    this.guardarCuentasData(data);
    return {
      success: true,
      clientId: data.configOAuth.clientId,
      tieneClientSecret: Boolean(data.configOAuth.clientSecret)
    };
  }

  async obtenerUserInfo(token) {
    if (this._obtenerUserInfoCustom) {
      return this._obtenerUserInfoCustom(token);
    }
    try {
      const { clientId, clientSecret } = this.resolverCredenciales(token);
      if (!clientId || !clientSecret || !token?.refresh_token) {
        return null;
      }

      const bodyParams = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: token.refresh_token,
        grant_type: 'refresh_token'
      });

      const resp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: bodyParams.toString()
      });

      if (!resp.ok) return null;
      const tData = await resp.json();
      const accessToken = tData.access_token;

      const userResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (!userResp.ok) return null;
      return await userResp.json();
    } catch (err) {
      console.warn('Error obteniendo userinfo:', err.message);
      return null;
    }
  }

  /**
   * Whether Antigravity can answer: an account in TRAMA or a session open in `agy`. When `agy` does not answer it
   * counts as connected, because only the turn itself can tell, and for five minutes it is not asked again: each
   * question can take over 30 s. `denuevo` asks anyway.
   */
  async conectada({ denuevo = false } = {}) {
    if (this.cargarCuentasData().cuentas.length || (await this.sincronizarCuentasLocales()).cuentas.length) return true;
    if (this.sesionCli || (!denuevo && Date.now() < this.sinRespuestaHasta)) return true;
    this.comprobandoCli ||= Promise.resolve(this._sesionCli()).finally(() => { this.comprobandoCli = null; });
    const sesion = await this.comprobandoCli;
    this.sesionCli = sesion === true;
    this.sinRespuestaHasta = sesion === null ? Date.now() + 5 * 60_000 : 0;
    return sesion !== false;
  }

  async sincronizarCuentasLocales() {
    const data = this.cargarCuentasData();
    let modificado = false;

    const { clientId, clientSecret } = this.resolverCredenciales();

    // 1. Detectar cuenta del IDE Antigravity (~/.gemini/jetski-standalone-oauth-token)
    const idePath = path.join(os.homedir(), '.gemini', 'jetski-standalone-oauth-token');
    if (fs.existsSync(idePath) && clientId && clientSecret) {
      try {
        const ideRaw = JSON.parse(fs.readFileSync(idePath, 'utf8'));
        const rf = ideRaw.token?.refresh_token;
        if (rf) {
          const yaRegistrada = data.cuentas.find(c => c.token?.refresh_token === rf);
          if (!yaRegistrada) {
            const ideToken = {
              client_id: clientId,
              client_secret: clientSecret,
              refresh_token: rf,
              token_uri: 'https://oauth2.googleapis.com/token',
              scopes: SCOPES_DEFAULT,
              project_id: 'aicode-consumers'
            };
            const info = await this.obtenerUserInfo(ideToken);
            const email = info?.email || '';
            const nombre = info?.name || 'Cuenta Google (IDE)';
            const picture = info?.picture || null;

            const existe = data.cuentas.find(c => c.email.toLowerCase() === email.toLowerCase());
            if (!existe) {
              data.cuentas.push({
                id: email.replace(/[^a-zA-Z0-9]/g, '_'),
                email,
                nombre,
                picture,
                origen: 'ide-antigravity',
                token: ideToken,
                estadoCuota: {
                  disponible: true,
                  mensaje: 'Cuota activa y disponible',
                  resetsIn: null,
                  verificadoAt: Date.now()
                }
              });
              modificado = true;
            } else {
              existe.token = ideToken;
              if (info?.name) existe.nombre = info.name;
              if (info?.picture) existe.picture = info.picture;
              existe.origen = 'ide-antigravity';
            }

            if (!data.activa) {
              data.activa = email;
              modificado = true;
            }
          } else if (!data.activa) {
            data.activa = yaRegistrada.email;
            modificado = true;
          }
        }
      } catch (e) {
        console.warn('Error leyendo token de IDE:', e);
      }
    }

    // 3. Sincronizar archivo acp_token.json con la cuenta activa
    if (data.activa) {
      const cuentaActiva = data.cuentas.find(c => c.email.toLowerCase() === data.activa.toLowerCase());
      if (cuentaActiva) {
        fs.writeFileSync(this.tokenFile, JSON.stringify(cuentaActiva.token, null, 2), 'utf8');
      }
    } else if (data.cuentas.length > 0) {
      data.activa = data.cuentas[0].email;
      fs.writeFileSync(this.tokenFile, JSON.stringify(data.cuentas[0].token, null, 2), 'utf8');
      modificado = true;
    }

    if (modificado) {
      this.guardarCuentasData(data);
    }

    return data;
  }

  async listarCuentas({ refrescar = false } = {}) {
    const data = await this.sincronizarCuentasLocales();
    const { clientId, clientSecret } = this.resolverCredenciales();
    let cat = { email: String(data.activa || '').toLowerCase(), models: [], tier: null };
    let actualizando = false;
    if (data.activa) {
      const cuentaActiva = String(data.activa).toLowerCase();
      if (refrescar) {
        cat = await this.obtenerCatalogo(data.activa, true);
      } else if (this.catalogoMem?.email === cuentaActiva && this.catalogoMem.models?.length) {
        cat = this.catalogoMem;
      } else if (data.catalogo && String(data.catalogo.email || '').toLowerCase() === cuentaActiva && data.catalogo.models?.length) {
        this.catalogoMem = data.catalogo;
        cat = data.catalogo;
      } else if (this.promesaCatalogo || Date.now() - (this.ultimoIntentoCatalogo || 0) > 60000) {
        // Cargar catálogo en segundo plano para no bloquear el listado de cuentas en la UI (sin conexión: una vez por minuto)
        this.ultimoIntentoCatalogo = Date.now();
        void this.obtenerCatalogo(data.activa, false).catch(() => {});
        actualizando = true;
      }
      // One background re-read at a time, and at most once a minute when it keeps failing (offline).
      if (!refrescar && !actualizando && cat.models?.length && !catalogoVigente(cat) && (this.promesaCatalogo || Date.now() - (this.ultimoIntentoCatalogo || 0) > 60000)) {
        this.ultimoIntentoCatalogo = Date.now();
        void this.obtenerCatalogo(data.activa, true).catch(() => {});
        actualizando = true;
      }
    }
    return {
      sesionCli: this.sesionCli && !data.cuentas.length,
      activa: data.activa,
      models: cat.models || [],
      tier: cat.tier || null,
      actualizando,
      instalacionAcp: this.estadoInstalacionAcp,
      configOAuth: {
        clientId: clientId || '',
        tieneClientSecret: Boolean(clientSecret)
      },
      cuentas: data.cuentas.map(c => ({
        id: c.id,
        email: c.email,
        nombre: c.nombre,
        picture: c.picture,
        origen: c.origen,
        esActiva: c.email.toLowerCase() === (data.activa || '').toLowerCase(),
        estadoCuota: c.estadoCuota || { disponible: true, mensaje: 'Sin verificar', resetsIn: null }
      }))
    };
  }

  async seleccionarCuenta(email) {
    const data = this.cargarCuentasData();
    const elegida = data.cuentas.find(c => c.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!elegida) {
      throw new Error(`Cuenta no encontrada: ${email}`);
    }

    data.activa = elegida.email;
    fs.writeFileSync(this.tokenFile, JSON.stringify(elegida.token, null, 2), 'utf8');
    this.guardarCuentasData(data);
    const cat = await this.obtenerCatalogo(elegida.email, true);

    console.log(`[TRAMA Studio] Cuenta activa de Antigravity cambiada a: ${elegida.email}`);
    return {
      success: true,
      activa: elegida.email,
      cuenta: elegida,
      models: cat.models || [],
      tier: cat.tier || null
    };
  }

  async comprobarCuota(email) {
    const data = this.cargarCuentasData();
    const c = data.cuentas.find(acc => acc.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!c) throw new Error('Cuenta no encontrada');

    console.log(`[TRAMA Studio] Comprobando cuota para ${c.email}...`);
    const userInfo = await this.obtenerUserInfo(c.token);
    if (!userInfo) {
      c.estadoCuota = {
        disponible: false,
        mensaje: 'Error de autenticación o token revocado',
        resetsIn: null,
        verificadoAt: Date.now()
      };
      this.guardarCuentasData(data);
      return c.estadoCuota;
    }

    // Probar ejecución de ACP con ese token en un entorno aislado
    const tempDir = path.join(os.tmpdir(), `trama_check_${Date.now()}`);
    const tokenDir = path.join(tempDir, 'data', 'antigravity', 'antigravity-acp');
    fs.mkdirSync(tokenDir, { recursive: true });
    fs.writeFileSync(path.join(tokenDir, 'acp_token.json'), JSON.stringify(c.token, null, 2));
    fs.writeFileSync(path.join(tokenDir, 'settings.json'), JSON.stringify({ auth: { type: 'oauth-personal' } }));

    let disponible = true;
    let mensaje = 'Cuota disponible para generar';
    let resetsIn = null;

    try {
      const { command, args, env } = this._lanzarAcp(tempDir, undefined, this.appSupportDir);
      const rpc = new RpcLineas('ACP-Ping', command, args, { env });
      
      await rpc.request('initialize', {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
        clientInfo: { name: 'trama-check', version: '1.0' }
      }, esperaArranqueAcp());

      await rpc.request('authenticate', { methodId: 'oauth-personal' }, 30000);
      const s = await rpc.request('session/new', { cwd: tempDir, mcpServers: [] }, 30000);

      let textOutput = '';
      rpc.eventos.alAvisar = (method, params) => {
        if (method === 'session/update') {
          const u = params.update || {};
          if (u.sessionUpdate === 'agent_message_chunk' && u.content?.text) {
            textOutput += u.content.text;
          }
        }
      };

      await rpc.request('session/prompt', {
        sessionId: s.sessionId,
        prompt: [{ type: 'text', text: 'Responde solamente OK.' }]
      }, 25000);

      try { rpc.close(false); } catch {}

      if (/usage limit reached|quota reached|quota_exhausted|resource_exhausted|error 429/i.test(textOutput)) {
        disponible = false;
        mensaje = 'Límite individual alcanzado (Error 429)';
        const resetMatch = textOutput.match(/resets? in ([^.,\n]+)/i);
        resetsIn = resetMatch ? resetMatch[1].trim() : 'aprox. 2 días';
      }
    } catch (err) {
      const errStr = err.message || '';
      if (/429|quota|resource_exhausted|limit reached/i.test(errStr)) {
        disponible = false;
        mensaje = 'Límite alcanzado en Google Cloud Code (Error 429)';
        const resetMatch = errStr.match(/resets? in ([^.,\n]+)/i);
        resetsIn = resetMatch ? resetMatch[1].trim() : 'aprox. 2 días';
      } else {
        mensaje = `Comprobación: ${errStr.slice(0, 60)}`;
      }
    } finally {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    }

    c.estadoCuota = {
      disponible,
      mensaje,
      resetsIn,
      verificadoAt: Date.now()
    };
    this.guardarCuentasData(data);
    return c.estadoCuota;
  }

  /** Marca la cuenta como agotada hasta que Google la libere («resets in 3h 20m» → esa hora; sin dato, 5 horas). */
  marcarAgotada(email, mensaje = '') {
    const data = this.cargarCuentasData();
    const c = data.cuentas.find(acc => acc.email.toLowerCase() === String(email || '').toLowerCase());
    if (!c) return null;
    const resetsIn = (String(mensaje).match(/(?:resets? in|restablece en) ([^).,\n]+)/i) || [])[1]?.trim() || null;
    c.estadoCuota = {
      disponible: false,
      mensaje: 'Límite alcanzado (429): se usa la siguiente cuenta',
      resetsIn,
      agotadaHasta: Date.now() + duracionReset(resetsIn),
      verificadoAt: Date.now()
    };
    this.guardarCuentasData(data);
    return c.estadoCuota;
  }

  /** La siguiente cuenta que no esté agotada (las que ya pasaron su hora de liberación vuelven a contar). */
  siguienteDisponible(excepto = []) {
    const data = this.cargarCuentasData();
    const fuera = new Set(excepto.map(e => String(e).toLowerCase()));
    const libre = c => c.estadoCuota?.disponible !== false || (c.estadoCuota?.agotadaHasta && c.estadoCuota.agotadaHasta <= Date.now());
    const orden = [...data.cuentas];
    const i = orden.findIndex(c => c.email.toLowerCase() === String(data.activa || '').toLowerCase());
    const rotadas = i >= 0 ? [...orden.slice(i + 1), ...orden.slice(0, i + 1)] : orden;
    return rotadas.find(c => !fuera.has(c.email.toLowerCase()) && libre(c) && c.token) || null;
  }

  /** La primera hora en que alguna cuenta se libera (para el mensaje cuando todas están agotadas). */
  proximaLiberacion() {
    const horas = this.cargarCuentasData().cuentas.map(c => c.estadoCuota?.agotadaHasta).filter(Boolean);
    return horas.length ? Math.min(...horas) : null;
  }

  registrarCuentaDesdeToken(token, info, origen = 'oauth-login') {
    const email = info?.email || `cuenta_${Date.now()}@google.com`;
    const nombre = info?.name || 'Cuenta Google';
    const picture = info?.picture || null;

    const data = this.cargarCuentasData();
    const existe = data.cuentas.find(c => c.email.toLowerCase() === email.toLowerCase());
    if (!existe) {
      data.cuentas.push({
        id: email.replace(/[^a-zA-Z0-9]/g, '_'),
        email,
        nombre,
        picture,
        origen,
        token,
        estadoCuota: {
          disponible: true,
          mensaje: 'Cuota activa y disponible',
          resetsIn: null,
          verificadoAt: Date.now()
        }
      });
    } else {
      if (token.refresh_token) existe.token = token;
      existe.nombre = nombre;
      existe.picture = picture;
      existe.origen = origen;
    }

    data.activa = email;
    if (token.refresh_token) {
      fs.writeFileSync(this.tokenFile, JSON.stringify(token, null, 2), 'utf8');
    }
    this.guardarCuentasData(data);
    console.log(`[TRAMA Studio] Cuenta conectada con éxito: ${email} (${origen})`);
    return email;
  }

  async iniciarLoginAcpNativo({ onAuthUrl } = {}) {
    if (this.loginAcpActivo) {
      try { this.loginAcpActivo.close(false); } catch {}
      this.loginAcpActivo = null;
    }
    this.loginAuthUrl = null;

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trama_agy_login_'));
    const tokenDir = path.join(tempDir, 'data', 'antigravity', 'antigravity-acp');
    fs.mkdirSync(tokenDir, { recursive: true });
    fs.writeFileSync(path.join(tokenDir, 'settings.json'), JSON.stringify({ auth: { type: 'oauth-personal' } }, null, 2));

    let launch;
    try {
      launch = this._lanzarAcp(tempDir, undefined, this.appSupportDir);
      if (launch.cli) throw new Error('agy');
    } catch {
      this.estadoInstalacionAcp = {
        fase: 'preparando',
        porcentaje: 0,
        bytes: 0,
        total: 0,
        mensaje: 'Preparando servidor oficial de Antigravity…'
      };
      try {
        await this._asegurarAcp({
          baseAppSupport: this.appSupportDir,
          onProgreso: (p) => { this.estadoInstalacionAcp = p; }
        });
        launch = this._lanzarAcp(tempDir, undefined, this.appSupportDir);
      } catch (err) {
        try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
        throw new Error(
          err?.message && /Google|SHA-256|plataforma/i.test(err.message)
            ? err.message
            : 'No se pudo preparar el servidor oficial de Antigravity. Revisa tu conexión a internet o configura credenciales OAuth en Opciones avanzadas.'
        );
      } finally {
        this.estadoInstalacionAcp = null;
      }
    }

    const cleanEnv = {
      ...launch.env,
      GEMINI_HOME: path.join(tempDir, 'data', 'antigravity'),
      AGY_ACP_FORCE_FILE_STORAGE: '1'
    };

    let authUrlDetectada = null;
    let resolverUrl = null;
    const esperaUrl = new Promise((resolve) => {
      resolverUrl = resolve;
    });

    const rpc = new RpcLineas('ACP-Login', launch.command, launch.args, { env: cleanEnv }, {
      alTexto: (linea) => {
        const txt = String(linea || '');
        const match =
          txt.match(/Open the following link to authenticate the ACP server:\s*(\S+)/i)?.[1] ||
          txt.match(/https:\/\/accounts\.google\.com\/[^\s"'<>]+/)?.[0];
        if (match && !authUrlDetectada) {
          authUrlDetectada = match;
          this.loginAuthUrl = match;
          try { onAuthUrl?.(match); } catch {}
          resolverUrl?.(authUrlDetectada);
        }
      }
    });
    this.loginAcpActivo = rpc;

    const completado = (async () => {
      try {
        await rpc.request('initialize', {
          protocolVersion: 1,
          clientCapabilities: { fs: { readTextFile: true, writeTextFile: false }, terminal: false },
          clientInfo: { name: 'zed', version: '0.0.0' }
        }, Math.max(60_000, esperaArranqueAcp()));

        await rpc.request('authenticate', { methodId: 'oauth-personal' }, 180000);

        const candidatosToken = [
          path.join(tokenDir, 'acp_token.json'),
          path.join(tempDir, 'antigravity-acp', 'acp_token.json')
        ];
        const tokenPath = candidatosToken.find((p) => fs.existsSync(p));
        if (!tokenPath) {
          throw new Error('Antigravity completó el acceso pero no guardó el token local.');
        }

        const token = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
        const info = await this.obtenerUserInfo(token);
        return this.registrarCuentaDesdeToken(token, info, 'acp-oauth');
      } finally {
        if (this.loginAcpActivo === rpc) {
          this.loginAcpActivo = null;
          this.loginAuthUrl = null;
        }
        try { rpc.close(false); } catch {}
        try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
      }
    })();

    let timerId;
    const timeoutUrl = new Promise((resolve) => {
      timerId = setTimeout(() => resolve({ ok: true, authUrl: null }), 45000);
      timerId.unref?.();
    });
    // Si falla durante el arranque (antes de abrir OAuth), propagamos el error al caller;
    // si falla más tarde en segundo plano, evitamos unhandled rejection.
    let observado = false;
    completado.catch((err) => {
      if (observado) {
        console.warn('[TRAMA Studio] Login ACP nativo no completado:', err.message);
      }
    });
    const inicio = await Promise.race([
      esperaUrl.then((url) => ({ ok: true, authUrl: url })),
      completado.then(
        () => ({ ok: true, authUrl: authUrlDetectada }),
        (err) => ({ ok: false, error: err })
      ),
      timeoutUrl
    ]);
    clearTimeout(timerId);
    observado = true;

    if (!inicio.ok) {
      throw inicio.error;
    }

    return { authUrl: inicio.authUrl || null, port: null, modo: 'acp-nativo', completado };
  }

  async iniciarLoginOAuth(opciones = {}) {
    const { clientId, clientSecret } = this.resolverCredenciales();
    if (!clientId || !clientSecret) {
      return this.iniciarLoginAcpNativo(opciones);
    }

    if (this.servidorOAuth) {
      try { this.servidorOAuth.close(); } catch {}
      this.servidorOAuth = null;
    }

    return new Promise((resolve, reject) => {
      let redirectUri = '';
      const server = http.createServer(async (req, res) => {
        try {
          const reqUrl = new URL(req.url, `http://${req.headers.host}`);
          const code = reqUrl.searchParams.get('code');
          const error = reqUrl.searchParams.get('error');

          if (error) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<html><body style="background:#07090e;color:#fff;font-family:sans-serif;text-align:center;padding:40px;"><h2>Error al autorizar: ${error.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)}</h2><p>Puedes cerrar esta ventana.</p></body></html>`);
            try { server.close(); } catch {}
            return;
          }

          if (code) {
            // Canjear code por refresh token usando redirectUri antes de cerrar el servidor
            const bodyParams = new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              code,
              grant_type: 'authorization_code',
              redirect_uri: redirectUri
            });

            let tokenResult = null;
            let tokenExchangeError = null;
            try {
              const resp = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: bodyParams.toString()
              });

              if (!resp.ok) {
                tokenExchangeError = await resp.text();
                console.error('Error canjeando código de autorización Google:', tokenExchangeError);
              } else {
                tokenResult = await resp.json();
              }
            } catch (err) {
              tokenExchangeError = err.message;
              console.error('Error en petición a oauth2.googleapis.com:', err);
            }

            if (!tokenResult || (!tokenResult.refresh_token && !tokenResult.access_token)) {
              res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(`<html><body style="background:#07090e;color:#fff;font-family:sans-serif;text-align:center;padding:60px;">
                <h1 style="color:#ef4444;">⚠️ No se pudo vincular la cuenta</h1>
                <p style="color:#94a3b8;font-size:16px;">Google no devolvió las credenciales requeridas.</p>
                <p style="color:#64748b;font-size:13px;">${tokenExchangeError ? `Detalle: ${tokenExchangeError}` : ''}</p>
                <p style="color:#64748b;font-size:14px;">Puedes cerrar esta pestaña y reintentar en TRAMA Studio.</p>
              </body></html>`);
              try { server.close(); } catch {}
              return;
            }

            // Obtener información del usuario con el access_token recién obtenido
            let info = null;
            if (tokenResult.access_token) {
              try {
                const userResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                  headers: { Authorization: `Bearer ${tokenResult.access_token}` }
                });
                if (userResp.ok) info = await userResp.json();
              } catch (e) {
                console.warn('No se pudo leer userinfo con access_token inicial:', e.message);
              }
            }

            const token = {
              client_id: clientId,
              client_secret: clientSecret,
              refresh_token: tokenResult.refresh_token || '',
              token_uri: 'https://oauth2.googleapis.com/token',
              scopes: SCOPES_DEFAULT,
              project_id: 'aicode-consumers'
            };

            if (!info && token.refresh_token) {
              info = await this.obtenerUserInfo(token);
            }

            const email = info?.email || `cuenta_${Date.now()}@google.com`;
            const nombre = info?.name || 'Cuenta Google';
            const picture = info?.picture || null;

            const data = this.cargarCuentasData();
            const existe = data.cuentas.find(c => c.email.toLowerCase() === email.toLowerCase());
            if (!existe) {
              data.cuentas.push({
                id: email.replace(/[^a-zA-Z0-9]/g, '_'),
                email,
                nombre,
                picture,
                origen: 'oauth-login',
                token,
                estadoCuota: {
                  disponible: true,
                  mensaje: 'Cuota activa y disponible',
                  resetsIn: null,
                  verificadoAt: Date.now()
                }
              });
            } else {
              if (token.refresh_token) existe.token = token;
              existe.nombre = nombre;
              existe.picture = picture;
              existe.origen = 'oauth-login';
            }

            data.activa = email;
            if (token.refresh_token) {
              fs.writeFileSync(this.tokenFile, JSON.stringify(token, null, 2), 'utf8');
            }
            this.guardarCuentasData(data);
            console.log(`[TRAMA Studio] Nueva cuenta conectada con éxito: ${email}`);

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<html><body style="background:#07090e;color:#fff;font-family:sans-serif;text-align:center;padding:60px;">
              <h1 style="color:#10b981;">✅ ¡Cuenta de Google Conectada!</h1>
              <p style="color:#94a3b8;font-size:16px;">La cuenta <strong>${email}</strong> ha sido vinculada con éxito a <strong>TRAMA Studio</strong>.</p>
              <p style="color:#64748b;font-size:14px;">Ya puedes cerrar esta pestaña y regresar a la aplicación.</p>
            </body></html>`);
            try { server.close(); } catch {}
          }
        } catch (e) {
          console.error('Error procesando callback OAuth:', e);
          try { server.close(); } catch {}
        }
      });

      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        this.servidorOAuth = server;
        redirectUri = `http://localhost:${port}`;
        const params = new URLSearchParams({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: SCOPES_DEFAULT.join(' '),
          access_type: 'offline',
          prompt: 'consent'
        });
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
        resolve({ authUrl, port });
      });

      server.on('error', reject);
    });
  }

  eliminarCuenta(email) {
    const data = this.cargarCuentasData();
    data.cuentas = data.cuentas.filter(c => c.email.toLowerCase() !== String(email).trim().toLowerCase());
    if (data.activa && data.activa.toLowerCase() === String(email).trim().toLowerCase()) {
      data.activa = data.cuentas[0]?.email || null;
      if (data.cuentas[0]) {
        fs.writeFileSync(this.tokenFile, JSON.stringify(data.cuentas[0].token, null, 2), 'utf8');
      }
    }
    this.guardarCuentasData(data);
    return { success: true, activa: data.activa };
  }
}
