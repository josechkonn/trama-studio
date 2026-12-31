import { existsSync, readFileSync, realpathSync, watch } from 'node:fs';
import { extname, resolve, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { estaDentroDe } from './almacenamiento.mjs';
import { paginaDeArchivo, portadaDeVideo, videoEnsamblado } from './vista-archivo.mjs';
import { sanearSintaxisProyecto } from './saneador-sintaxis.mjs';
import { compilarVistaPrevia } from './vista-previa.mjs';

const PAGINA_ESPERA = `<!doctype html><html lang="es"><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#0B0B0D;color:#F4F1EC;font:500 15px system-ui,sans-serif}body{display:grid;place-items:center;text-align:center}</style><body><p>Preparando las escenas…</p></body></html>`;

/** The production starts with a placeholder of the 3D scenes that throws; until the AI replaces it there is nothing to show. */
function escenasPendientes(folder, motorDir) {
  try {
    if (JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')).production?.status !== 'preparing') return false;
    return readFileSync(join(folder, 'src', 'Escenarios.tsx'), 'utf8') === readFileSync(join(motorDir, 'escenarios-base.tsx'), 'utf8');
  } catch { return false; }
}

// The preview compiles the selected project's actual Composition and dependencies.
export function registrarMotor(app, motorDir, workspaceRoot) {
  const sessions = new Map();
  const discard = id => {
    for (const watcher of sessions.get(id)?.watchers || []) watcher.close();
    sessions.delete(id);
  };
  // Bound memory: reopening a project replaces its prior preview.
  const abrirSesion = (session) => {
    const id = randomUUID();
    for (const [key, value] of sessions) if (value.projectId === session.projectId) discard(key);
    if (sessions.size >= 6) discard(sessions.keys().next().value);
    try {
      const watcher = watch(session.folder,(_event,file)=>{if(file==='manifest.json')session.changed=true;});
      watcher.on('error',()=>{}); watcher.unref(); session.watchers.push(watcher);
    } catch {}
    sessions.set(id, session);
    return `/api/video/preview/${id}/`;
  };
  app.post('/api/video/preview', async (req, res) => {
    try {
      const folder = resolve(String(req.body.folder || ''));
      if (!req.body.folder || !req.body.projectId) return res.status(400).json({ error: 'Selecciona la carpeta de composición de este proyecto.' });
      // Se importa código (esbuild) de la carpeta: solo proyectos dentro de la carpeta de trabajo.
      let real = '', raiz = '';
      try { real = realpathSync(folder); raiz = realpathSync(workspaceRoot()); } catch {}
      if (!raiz || !real.startsWith(raiz + sep)) return res.status(403).json({ error: 'La carpeta debe estar dentro de la carpeta de trabajo.' });
      const entry = ['src/index.ts', 'src/index.tsx', 'src/index.js', 'src/index.jsx'].map(p => join(folder, p)).find(existsSync);
      const ensamblado = entry ? null : videoEnsamblado(folder);
      if (ensamblado) {
        if (!ensamblado.video) return res.json({ url: '', folder, archivo: true, aviso: 'Este video se arma al exportarlo. Pulsa «Exportar Video» para verlo aquí.' });
        return res.json({ url: abrirSesion({ folder, projectId: req.body.projectId, html: paginaDeArchivo(ensamblado), changed: false, watchers: [] }), folder, archivo: true });
      }
      if (!entry) return res.status(422).json({ error: 'La carpeta no contiene una entrada Remotion src/index.ts(x) o src/index.js(x).' });
      const vigilarCarpetas = session => {
        for (const directory of ['src','public']) {
          if (!existsSync(join(folder,directory))) continue;
          try {
            const watcher = watch(join(folder,directory),{recursive:true},()=>{
              sanearSintaxisProyecto(folder);
              session.changed=true;
            });
            watcher.on('error',()=>{session.changed=true;}); watcher.unref(); session.watchers.push(watcher);
          } catch { /* Manual reload remains available on hosts without file watching. */ }
        }
        return session;
      };
      if (escenasPendientes(folder, motorDir)) {
        return res.json({ url: abrirSesion(vigilarCarpetas({ folder, projectId: req.body.projectId, html: PAGINA_ESPERA, changed: false, watchers: [] })), folder });
      }
      const esbuildPath = join(folder, 'node_modules/esbuild/lib/main.js');
      for (const dependency of ['esbuild', 'remotion', '@remotion/player', 'react', 'react-dom']) {
        if (!existsSync(join(folder, 'node_modules', dependency))) return res.status(422).json({ error: `Falta ${dependency} en el proyecto de video. Instala sus dependencias antes de abrirlo.` });
      }
      const esbuild = await import(pathToFileURL(esbuildPath).href);
      const bridge = `export * from 'remotion';
export const registerRoot = r => { globalThis.__tramaRaiz = r };
export const Composition = p => { (globalThis.__tramaComposiciones ??= []).push(p); return null };
export const Still = p => { (globalThis.__tramaComposiciones ??= []).push({...p, durationInFrames:1, fps:30, still:true}); return null };
export const Folder = ({children}) => children;
// Remotion forbids getInputProps() inside a <Player>; a composition that asks for render options gets none here.
export const getInputProps = () => ({});`;
      const result = await compilarVistaPrevia(esbuild, {
        stdin: { contents: readFileSync(join(motorDir, 'motor-pagina.jsx'), 'utf8'), resolveDir: folder, loader: 'jsx' },
        absWorkingDir: folder, bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic',
        define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent',
        loader: Object.fromEntries(['.png','.jpg','.jpeg','.webp','.gif','.svg','.woff','.woff2','.ttf','.otf'].map(x => [x,'dataurl'])),
        plugins: [{ name:'focal-composition', setup(b) {
          b.onResolve({filter:/^trama:raiz$/}, () => ({path:entry}));
          b.onResolve({filter:/^remotion$/}, a => a.namespace === 'focal' || /[\\/]node_modules[\\/]/.test(a.importer) ? undefined : {path:'remotion',namespace:'focal'});
          b.onLoad({filter:/.*/,namespace:'focal'}, () => ({contents:bridge,resolveDir:folder,loader:'js'}));
        }}],
      }, folder);
      const session = vigilarCarpetas({ folder, projectId:req.body.projectId, js:result.outputFiles[0].text, changed:false, watchers:[] });
      res.json({ url: abrirSesion(session), folder });
    } catch (error) { res.status(422).json({error:error.message}); }
  });
  // Cover for the videos that were delivered without one: a frame of the video itself.
  app.get('/api/video/portada', async (req, res) => {
    const pedido = String(req.query.path || '');
    if (!['.mp4', '.mov', '.webm', '.m4v'].includes(extname(pedido).toLowerCase())) return res.status(400).json({ error: 'La ruta no es un video.' });
    let video = '', raiz = '';
    try { video = realpathSync(pedido); raiz = realpathSync(workspaceRoot()); } catch { return res.sendStatus(404); }
    if (!estaDentroDe(raiz, video)) return res.sendStatus(403);
    try { res.set('Cache-Control', 'no-cache').type('jpeg').send(readFileSync(await portadaDeVideo(video))); }
    catch (error) { res.status(422).json({ error: error.message }); }
  });
  app.get('/api/video/preview/:id/status', (req,res) => {
    const session=sessions.get(req.params.id);
    res.set('Cache-Control','no-store');
    if(!session)return res.sendStatus(404);
    res.json({changed:session.changed});
  });
  app.get('/api/video/preview/:id/motor.js', (req,res) => {
    const s=sessions.get(req.params.id);
    if (!s) return res.sendStatus(404);
    res.set('Cache-Control','no-store').type('js').send(s.js);
  });
  app.get('/api/video/preview/:id/public/*file', (req,res) => {
    const s=sessions.get(req.params.id);
    if (!s) return res.sendStatus(404);
    const root=resolve(s.folder,'public');
    const file=resolve(root,...req.params.file);
    if (!file.startsWith(root+sep)) return res.sendStatus(403);
    res.sendFile(file);
  });
  app.get('/api/video/preview/:id/', (req,res) => {
    if (!sessions.has(req.params.id)) return res.sendStatus(404);
    const { html } = sessions.get(req.params.id);
    if (html) return res.set('Cache-Control','no-store').type('html').send(html);
    const base=`/api/video/preview/${req.params.id}`;
    res.set('Cache-Control','no-store').type('html').send(`<!doctype html><html><meta charset="utf-8"><style>html,body,#raiz{margin:0;height:100%;background:#F8FAFC;overflow:hidden}</style><div id="raiz"></div><script>window.remotion_staticBase=${JSON.stringify(base+'/public')};const report=e=>parent.postMessage({vivo:'error',mensaje:String(e?.message??e).slice(0,400)},'*');addEventListener('error',e=>report(e.error??e.message));addEventListener('unhandledrejection',e=>report(e.reason));</script><script src="${base}/motor.js"></script></html>`);
  });
}
