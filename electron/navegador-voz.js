/**
 * FOCAL Studio — Navegador Integrado Oculto para Google AI Studio TTS
 * (Arquitectura idéntica a `electron/navegador.ts` + `electron/relevo.ts` de Sloth)
 *
 * Ejecuta `aistudio.google.com/generate-speech` en un `WebContentsView` oculto real de Electron
 * (`partition: "persist:voz"`, sin `--headless=new` ni marca `HeadlessChrome`) para evitar el
 * bloqueo HTTP 403 de BotGuard/reCAPTCHA al pulsar "Run" y capturar la descarga `.wav` nativa.
 */

import { app, session, WebContentsView } from 'electron';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const requireCjs = createRequire(import.meta.url);
const { wsServer: WebSocketServer } = requireCjs('playwright-core/lib/utilsBundle');

const PARTICION_VOZ = 'persist:voz';
const CONTEXTO = 'focal';
const SESION_PAGINA = 'focal-pagina';
const SIN_EFECTO = new Set([
  'Target.setDiscoverTargets',
  'Browser.grantPermissions',
  'Browser.resetPermissions',
  'Browser.cancelDownload'
]);
const ANUNCIO = Symbol('anuncio');
const OCIOSA_MS = 20 * 60_000;

const esComando = (v) =>
  typeof v === 'object' && v !== null && typeof v.id === 'number' && typeof v.method === 'string';

function guardarAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}`;
  writeFileSync(tmp, contenido, 'utf8');
  copyFileSync(tmp, ruta);
  rmSync(tmp, { force: true });
}

function crearRelevo(pagina, escribir) {
  const mandar = (m) => escribir(JSON.stringify(m));
  let unida = false;
  const sesiones = new Map([[SESION_PAGINA, 'pagina']]);
  let n = 0;

  const nueva = (tipo) => {
    const id = `focal-${tipo}-${++n}`;
    sesiones.set(id, tipo);
    return id;
  };

  const info = async () => ({
    targetId: await pagina.id(),
    type: 'page',
    title: pagina.titulo(),
    url: pagina.url(),
    attached: true,
    canAccessOpener: false,
    browserContextId: CONTEXTO
  });

  async function delNavegador(c) {
    if (SIN_EFECTO.has(c.method)) return {};
    switch (c.method) {
      case 'Browser.setDownloadBehavior': {
        const carpeta = c.params?.downloadPath;
        pagina.descargas(c.params?.behavior !== 'deny' && typeof carpeta === 'string' ? carpeta : null);
        const { browserContextId: _, ...params } = c.params ?? {};
        return pagina.enviar('Browser.setDownloadBehavior', params);
      }
      case 'Browser.getVersion':
        return {
          protocolVersion: '1.3',
          product: 'Electron',
          revision: '',
          userAgent: pagina.agente(),
          jsVersion: ''
        };
      case 'Storage.getCookies':
        return pagina.enviar('Network.getAllCookies', {});
      case 'Storage.setCookies':
        return pagina.enviar('Network.setCookies', { cookies: c.params?.cookies ?? [] });
      case 'Storage.clearCookies':
        return pagina.enviar('Network.clearBrowserCookies', {});
      case 'Target.getTargetInfo':
        return {
          targetInfo: {
            targetId: 'navegador',
            type: 'browser',
            title: '',
            url: '',
            attached: true,
            canAccessOpener: false
          }
        };
      case 'Target.getBrowserContexts':
        return { browserContextIds: [] };
      case 'Target.getTargets':
        return { targetInfos: [await info()] };
      case 'Target.attachToBrowserTarget':
        return { sessionId: nueva('navegador') };
      case 'Target.attachToTarget':
        if (c.params?.targetId !== (await pagina.id())) {
          throw new Error('Este navegador integrado solo tiene la página de voz.');
        }
        return { sessionId: nueva('pagina') };
      case 'Target.detachFromTarget': {
        const id = c.params?.sessionId;
        if (typeof id === 'string' && id !== SESION_PAGINA) sesiones.delete(id);
        return {};
      }
      case 'Target.setAutoAttach':
        if (unida) return {};
        unida = true;
        return {
          [ANUNCIO]: {
            method: 'Target.attachedToTarget',
            params: {
              sessionId: SESION_PAGINA,
              targetInfo: await info(),
              waitingForDebugger: false
            }
          }
        };
      default:
        throw new Error(`Comando CDP no soportado en relevo integrado: ${c.method}`);
    }
  }

  function deLaPagina(c) {
    const hija = sesiones.get(c.sessionId) === 'pagina' ? undefined : c.sessionId;
    if (c.method === 'Runtime.runIfWaitingForDebugger' && hija === undefined) {
      return Promise.resolve({});
    }
    return pagina.enviar(c.method, c.params ?? {}, hija);
  }

  return {
    recibir(texto) {
      let c;
      try {
        c = JSON.parse(texto);
      } catch {
        return;
      }
      if (!esComando(c)) return;
      const ruta = c.sessionId === undefined ? {} : { sessionId: c.sessionId };
      const resultado =
        c.sessionId === undefined || sesiones.get(c.sessionId) === 'navegador'
          ? delNavegador(c)
          : deLaPagina(c);

      resultado.then(
        (valor) => {
          const anuncio =
            typeof valor === 'object' && valor !== null && ANUNCIO in valor ? valor[ANUNCIO] : undefined;
          mandar({ id: c.id, result: anuncio ? {} : (valor ?? {}), ...ruta });
          if (anuncio) mandar(anuncio);
        },
        (error) =>
          mandar({
            id: c.id,
            error: {
              code: -32000,
              message: error instanceof Error ? error.message : String(error)
            },
            ...ruta
          })
      );
    },
    evento(metodo, params, sesion) {
      if (!unida) return;
      if (metodo.startsWith('Browser.download')) return mandar({ method: metodo, params });
      if (sesion) return mandar({ method: metodo, params, sessionId: sesion });
      for (const [id, tipo] of sesiones) {
        if (tipo === 'pagina') mandar({ method: metodo, params, sessionId: id });
      }
    }
  };
}

const hojas = new Map();
let ventanaPrincipal = null;

function prepararPerfilVoz(perfil) {
  const uaLimpio = perfil
    .getUserAgent()
    .replace(/ Electron\/\S+/g, '')
    .replace(new RegExp(` ${app.getName().replace(/\W/g, '\\$&')}/\\S+`, 'gi'), '');
  perfil.setUserAgent(uaLimpio);

  const permitidos = new Set(['clipboard-sanitized-write', 'fullscreen']);
  perfil.setPermissionRequestHandler((_wc, permiso, responder) => responder(permitidos.has(permiso)));
  perfil.setPermissionCheckHandler((_wc, permiso) => permitidos.has(permiso));

  perfil.on('will-download', (_e, item, wc) => {
    const h = [...hojas.values()].find((x) => x.vista.webContents === wc);
    if (h?.descargas) {
      const nombreSeguro = (item.getFilename() || 'audio.wav').replace(/[^\w.-]+/g, '-');
      item.setSavePath(join(h.descargas, h.guid ?? `${Date.now()}-${nombreSeguro}`));
    }
    if (h) h.guid = null;
  });
}

function abrirHoja(hilo) {
  const v = new WebContentsView({
    webPreferences: {
      partition: PARTICION_VOZ,
      sandbox: true,
      backgroundThrottling: true
    }
  });
  v.setBackgroundColor('#07090E');
  v.setVisible(false);
  v.setBounds({ x: 0, y: 0, width: 1280, height: 800 });

  const wc = v.webContents;
  wc.setAudioMuted(true);

  const lista = new Promise((r) => {
    wc.once('did-navigate', () => r());
    wc.once('did-stop-loading', () => r());
  });

  const h = {
    hilo,
    vista: v,
    conexiones: new Map(),
    usada: Date.now(),
    descargas: null,
    guid: null,
    id: undefined,
    lista
  };
  hojas.set(hilo, h);

  void wc.loadURL('about:blank');

  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void wc.loadURL(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  wc.on('will-prevent-unload', (e) => e.preventDefault());

  wc.debugger.on('message', (_e, metodo, params, sesion) => {
    if (metodo === 'Browser.downloadWillBegin') {
      h.guid = typeof params?.guid === 'string' ? params.guid : null;
    }
    for (const relevo of h.conexiones.values()) {
      relevo.evento(metodo, params, sesion || undefined);
    }
  });

  wc.debugger.on('detach', () => {
    for (const ws of h.conexiones.keys()) ws.close();
  });

  wc.once('destroyed', () => {
    if (hojas.get(hilo) !== h) return;
    hojas.delete(hilo);
    for (const ws of h.conexiones.keys()) ws.close();
    try {
      ventanaPrincipal?.contentView?.removeChildView(v);
    } catch {}
  });

  try {
    ventanaPrincipal?.contentView?.addChildView(v);
  } catch {}

  return h;
}

function cerrarHoja(h) {
  hojas.delete(h.hilo);
  for (const ws of h.conexiones.keys()) ws.close();
  try {
    ventanaPrincipal?.contentView?.removeChildView(h.vista);
  } catch {}
  try {
    h.vista.webContents.close();
  } catch {}
}

async function conectarClienteCDP(ws, hilo) {
  const colaInicial = [];
  const guardarMensaje = (d) => colaInicial.push(String(d));
  ws.on('message', guardarMensaje);

  const h = hojas.get(hilo) ?? abrirHoja(hilo);
  const wc = h.vista.webContents;
  await h.lista;
  ws.off('message', guardarMensaje);

  if (ws.readyState !== ws.OPEN || wc.isDestroyed()) return ws.close();

  try {
    if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
  } catch (e) {
    console.error('No se pudo adjuntar depurador CDP de voz:', e instanceof Error ? e.message : e);
    return ws.close(1011);
  }

  h.id ??= wc.debugger.sendCommand('Target.getTargetInfo').then((r) => r.targetInfo.targetId);

  const relevo = crearRelevo(
    {
      enviar: (metodo, params, sesion) => {
        if (metodo === 'Page.close' && !sesion) {
          return wc.loadURL('about:blank').then(
            () => ({}),
            () => ({})
          );
        }
        return wc.debugger.sendCommand(metodo, params, sesion);
      },
      id: () => h.id,
      url: () => wc.getURL(),
      titulo: () => wc.getTitle(),
      agente: () => wc.getUserAgent(),
      descargas: (carpeta) => {
        h.descargas = carpeta;
      }
    },
    (texto) => {
      if (ws.readyState === ws.OPEN) ws.send(texto);
    }
  );

  // Keep automation responsive only while a voice client is connected.
  wc.setBackgroundThrottling(false);
  h.conexiones.set(ws, relevo);
  for (const d of colaInicial) relevo.recibir(d);
  ws.on('message', (d) => relevo.recibir(String(d)));
  ws.on('close', () => {
    h.conexiones.delete(ws);
    h.usada = Date.now();
    if (h.conexiones.size || wc.isDestroyed()) return;
    wc.setBackgroundThrottling(true);
    try {
      wc.debugger.detach();
    } catch {}
    h.id = undefined;
  });
}

export function vincularVentanaNavegadorVoz(win) {
  ventanaPrincipal = win;
  for (const h of hojas.values()) {
    try {
      win.contentView.addChildView(h.vista);
    } catch {}
  }
  win.on('closed', () => {
    if (ventanaPrincipal === win) ventanaPrincipal = null;
  });
}

export async function iniciarNavegadorVoz(appSupportDir) {
  prepararPerfilVoz(session.fromPartition(PARTICION_VOZ));

  setInterval(() => {
    for (const h of hojas.values()) {
      if (!h.conexiones.size && Date.now() - h.usada > OCIOSA_MS) {
        cerrarHoja(h);
      }
    }
  }, 60_000).unref();

  const archivoIntegrado = join(appSupportDir, 'data', 'navegador-integrado.json');
  mkdirSync(dirname(archivoIntegrado), { recursive: true });

  let previo = {};
  try {
    previo = JSON.parse(readFileSync(archivoIntegrado, 'utf8'));
  } catch {}

  const secreto =
    typeof previo.secreto === 'string' && previo.secreto
      ? previo.secreto
      : randomBytes(18).toString('hex');

  const servidorHttp = createServer((_req, res) => res.writeHead(404).end());
  const wss = new WebSocketServer({ server: servidorHttp, maxPayload: 64 * 1024 * 1024 });

  wss.on('connection', (ws, req) => {
    const [, s, hilo] = new URL(req.url ?? '/', 'http://x').pathname.split('/');
    if (s !== secreto || !hilo || req.headers.origin) return ws.close(1008);
    void conectarClienteCDP(ws, decodeURIComponent(hilo));
  });

  let puerto = typeof previo.puerto === 'number' ? previo.puerto : 0;

  await new Promise((resolveReady) => {
    servidorHttp.on('error', (e) => {
      if (e.code === 'EADDRINUSE' && puerto) {
        puerto = 0;
        servidorHttp.listen(0, '127.0.0.1');
      } else {
        console.error('Error iniciando relevo CDP integrado de voz:', e.message);
        resolveReady();
      }
    });

    servidorHttp.listen(puerto, '127.0.0.1', () => {
      const addr = servidorHttp.address();
      const puertoFinal = typeof addr === 'object' && addr ? addr.port : puerto;
      guardarAtomico(
        archivoIntegrado,
        JSON.stringify({
          puerto: puertoFinal,
          secreto,
          pid: process.pid,
          voz: true
        })
      );
      resolveReady();
    });
  });
}
