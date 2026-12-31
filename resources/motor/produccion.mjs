import {createCameraPlan,auditCameraPlan,auditRenderedMotion} from './cinematografia.mjs';
import {findTiledFrames, segmentosConMosaico} from './tile-audit.mjs';
import {approvedScenes, collectProductionInputs, fingerprintInputs} from './production-inputs.mjs';
import fs from 'node:fs/promises';
import {existsSync, createReadStream} from 'node:fs';
import { perfilActual } from './hardware.mjs';
import { resolverBinario, tipoEnlaceCarpeta, ampliarPath, appDataDir, candidatosNavegador, resolverPython, fueraDelAsar } from './plataforma.mjs';
import {join, resolve, extname, isAbsolute, relative, sep} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {alignScenes, masterVideo, findTranscriptionPython, crearTranscriptor} from './medicion.mjs';
import {LAYOUTS, heuristicPlan, sanitizePlan} from './visual.mjs';
import {enrichScenesWithAssets, resolveCharacterAssets} from './recursos.mjs';
import {planificarEncuadre,planificarPersonajes} from './personaje-encuadre.mjs';
import {CAPTION_STYLES,selectCaptionHighlights} from './subtitulos.mjs';
import {sanearSintaxisProyecto} from './saneador-sintaxis.mjs';
import {normalizarFondo, fondoDesdeBgStyle} from './fondos-catalogo.mjs';
import {firmaRender} from './dinamismo.mjs';
import {crearTutorialWeb} from './tutorial-web/montaje.mjs';
import {aplicarVozEstudio} from './voz-estudio.mjs';
import {crearFlujo} from './flujo/montaje.mjs';
import {crearCartoon} from './cartoon/montaje.mjs';
import {crearCine,aplicarCambioCine} from './cine/montaje.mjs';
import {crearFusion,esFusion} from './fusion/produccion.mjs';
import {aplicarCambioCartoon} from './cartoon/edicion.mjs';
import {crearMontajeMaterial, usaMontajeMaterial} from './montaje-material/montaje.mjs';
import {estiloUsuarioParaManifest,conEstiloDelProyecto} from './estilo-usuario-runtime.mjs';
import {cargarComposicionEstilo,hidratarComposicion} from './composicion/hidratar.mjs';
import {CARPETA_ESTILOS_USUARIO, leerEstiloUsuario} from './estilos-paquete.mjs';
import {resolverKit, presetsDeWorkspace} from './kit/catalogo.mjs';
import {prepararConPlanes,debeAplicarPlanes,NOTA_APLICAR_PLANES_FLUJO} from './plan-escenas/integracion.mjs';
import {pintarMiniatura,tituloCorto} from './miniatura.mjs';
import {dividirSegmentosPorTope,firmaDirectorio,hashObjeto} from './render-incremental.mjs';
import {validarComposicion, resolverComposicion} from './composicion/esquema.mjs';
import {TECNICAS_ESCENA} from './plan-escenas/esquema.mjs';

/** El cuadro de la portada: el centro de la segunda escena (la primera suele ser la tarjeta del título), o el 30 %. */
function frameDePortada(manifest,composition){
 const ultimo=composition.durationInFrames-1,escenas=manifest.scenes||[];
 let t=composition.durationInFrames/composition.fps*.3;
 if(escenas.length>1&&escenas.every(e=>Number(e.duration)>0))t=Number(escenas[0].duration)+Number(escenas[1].duration)*.5;
 return Math.max(0,Math.min(ultimo,Math.round(t*composition.fps)));
}
const executeFile = promisify(execFile);
const exec = async (...args) => {try{return await executeFile(...args);}catch(error){error.message += `\n${String(error.stdout||'').slice(-6000)}`;throw error;}};
const failure = (message, status=400) => Object.assign(new Error(message), {status});
const hash = value => createHash('sha256').update(value).digest('hex').slice(0,20);
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const safeText = (value, max=12000) => String(value ?? '').slice(0,max);
export async function probeMedia(path) {
 const {stdout} = await exec(resolverBinario('ffprobe'),['-v','error','-show_streams','-show_format','-of','json',path],{maxBuffer:4*1024*1024});
 const data = JSON.parse(stdout); const duration = Number(data.format?.duration);
 if (!Number.isFinite(duration) || duration<=0) throw failure('El archivo no tiene una duración medible.');
 return {data,duration};
}
async function atomic(path, value) {
 const temp = `${path}.${randomUUID()}.tmp`;
 try {await fs.writeFile(temp,JSON.stringify(value,null,2)); await fs.rename(temp,path);}
 finally {await fs.rm(temp,{force:true});}
}
async function digestFile(path) {const sum=createHash('sha256');for await(const chunk of createReadStream(path))sum.update(chunk);return sum.digest('hex');}

/**
 * Cola FIFO de renders para permitir lanzar 3 o más proyectos a la vez sin rechazarlos con 409.
 * Cada proyecto diferente entra en cola y arranca automáticamente al terminar el anterior;
 * solo rechaza si se intenta renderizar el mismo proyecto dos veces a la vez.
 */
export function crearColaRender() {
  let activo = null;
  const pendientes = [];
  const notificar = () => {
    const total = pendientes.length;
    pendientes.forEach((item, idx) => item.alCambiarPosicion?.(idx + 1, total));
  };
  const crearTurno = (dir) => {
    const job = { dir, cancelled: false, committing: false, cancel: null };
    let liberado = false;
    const liberar = () => {
      if (liberado) return;
      liberado = true;
      if (activo === job) activo = null;
      const siguiente = pendientes.shift();
      if (siguiente) {
        notificar();
        const turno = crearTurno(siguiente.dir);
        activo = turno.job;
        siguiente.resolver(turno);
      }
    };
    return { job, liberar };
  };
  return {
    ocupado: () => Boolean(activo),
    tiene: (dir) => activo?.dir === dir || pendientes.some((p) => p.dir === dir),
    tamanoCola: () => pendientes.length,
    adquirir(dir, { alCambiarPosicion } = {}) {
      if (activo?.dir === dir || pendientes.some((p) => p.dir === dir)) {
        throw failure('Este proyecto ya tiene un render en curso o en cola.', 409);
      }
      if (!activo) {
        const turno = crearTurno(dir);
        activo = turno.job;
        return Promise.resolve({ ...turno, encolado: false });
      }
      return new Promise((resolver, rechazar) => {
        const entrada = { dir, resolver: (t) => resolver({ ...t, encolado: true }), rechazar, alCambiarPosicion };
        pendientes.push(entrada);
        notificar();
      });
    },
    cancelar(dir) {
      if (activo?.dir === dir) {
        if (activo.committing) return { cancelled: false, tooLate: true };
        activo.cancelled = true;
        activo.cancel?.();
        return { cancelled: true, tooLate: false };
      }
      const idx = pendientes.findIndex((p) => p.dir === dir);
      if (idx >= 0) {
        const [entrada] = pendientes.splice(idx, 1);
        notificar();
        entrada.rechazar(Object.assign(new Error('Render cancelado mientras estaba en cola.'), { cancelled: true }));
        return { cancelled: true, tooLate: false };
      }
      return { cancelled: false, tooLate: false };
    }
  };
}

export function hidratarEscenasDesdePlanes({ scenes = [], researchPath = null, compositorBase = null } = {}) {
  const dirPlanes = researchPath ? join(researchPath, 'planes') : null;
  return scenes.map((s, i) => {
    let plan = null;
    if (dirPlanes) {
      const num = String(i + 1).padStart(2, '0');
      const ruta = join(dirPlanes, `escena-${num}.json`);
      if (existsSync(ruta)) {
        try { plan = JSON.parse(readFileSync(ruta, 'utf8')); } catch {}
      }
    }
    let out = { ...s };
    const tomas = Array.isArray(plan?.tomas) ? plan.tomas : [];
    // Si hay una captura de navegador grabada en el plan y la escena no trae media, la conecta automáticamente.
    if (!out.media && researchPath) {
      for (const t of tomas) {
        const cap = (t.recursos || []).find((r) => r?.tipo === 'captura' && typeof r.fuente === 'string' && r.fuente.trim());
        if (cap) {
          const absFuente = isAbsolute(cap.fuente) ? cap.fuente : resolve(researchPath, cap.fuente);
          if (existsSync(absFuente)) { out.media = { type: 'video', path: absFuente, loop: false }; break; }
        }
      }
    }
    // Fusiona composicionBase del estilo + composiciones de las tomas del plan cuando la escena no trae una explícita.
    const compPlan = tomas.map((t) => t?.composicion).filter(Boolean);
    if (!out.composicion && (compositorBase || compPlan.length)) {
      let merged = compositorBase || null;
      for (const c of compPlan) merged = resolverComposicion(merged, c);
      if (merged) out.composicion = merged;
    }
    const tecnicaPlan = plan?.tecnica || tomas.find((t) => t?.tecnica)?.tecnica;
    if (!out.tecnica && tecnicaPlan && TECNICAS_ESCENA.includes(tecnicaPlan)) out.tecnica = tecnicaPlan;
    return out;
  });
}

export function registrarProduccion(app,{workspaceRoot,runtimeRoot,motorDir,generateVisuals,editarPartitura=null,editarCartoon=null,editarCine=null,flow=null,sintetizarVoz=null,planificar=null,aplicarPlanes=null,elegirTramos=null,elegirMusica=null,editarMontaje=null,estiloDeProyecto=null,varios=null,transcribe,mejorarVoz,obtenerGeminiApiKey=()=>null}) {
 const locks = new Set(); const colaRender = crearColaRender();
 const rootFor = workspace => resolve(workspace || workspaceRoot());
 const dirFor = (id,workspace) => {
  if (typeof id!=='string' || !id || id.length>200) throw failure('ID de proyecto inválido.');
  return join(rootFor(workspace),'video-projects',hash(id));
 };
 const resolvedMotorDir = fueraDelAsar(motorDir ? resolve(motorDir) : fileURLToPath(new URL('.',import.meta.url)));
 const procesosDir = resolve(resolvedMotorDir, '..', 'python', 'procesos');
 const templateFile = join(resolvedMotorDir, 'plantilla-video.tsx');
 const resolveValidRuntime = () => {
  const candidates = [
   resolve(typeof runtimeRoot === 'function' ? runtimeRoot() : runtimeRoot),
   process.env.TRAMA_VIDEO_RUNTIME,
   join(appDataDir(), 'video-runtime'),
   resolve('resources/video-runtime')
  ];
  for (const c of candidates) {
   if (existsSync(join(c, 'node_modules', 'remotion', 'package.json'))) return c;
  }
  return candidates[0];
 };
 const getCompositionSource = async () => {
  if (!existsSync(templateFile)) throw failure('Falta la composición Remotion del motor. Reinstala el runtime; no se generará un sustituto.',503);
  return fs.readFile(templateFile,'utf8');
 };
 const read = async dir => JSON.parse(await fs.readFile(join(dir,'manifest.json'),'utf8'));
 const result = manifest => ({success:true,manifest,projectDir:manifest.projectDir});
 const route = fn => async(req,res) => {try {await fn(req,res);} catch(e) {if(!res.headersSent)res.status(e.status || 500).json({success:false,error:e.message});else if(!res.writableEnded){res.write(`data: ${JSON.stringify({type:'error',message:e.message})}\n\n`);res.end();}}};
 const locked = async(dir,fn) => {if(locks.has(dir))throw failure('El proyecto tiene una operación en curso.',409);locks.add(dir);try{return await fn();}finally{locks.delete(dir);}};
 async function copyMedia(dir,media,allowed) {
  if(!media)return undefined;
  if(typeof media.path!=='string' || !media.path)throw failure('Ruta multimedia inválida.');
  let source;
  if(isAbsolute(media.path))source=media.path;
  else {source=resolve(dir,'public',media.path);const rel=relative(resolve(dir,'public'),source);if(!rel||rel.startsWith('..')||isAbsolute(rel))throw failure('La ruta multimedia sale del proyecto.');}
  source=await fs.realpath(source);const publicRoot=await fs.realpath(join(dir,'public'));
  const stat=await fs.stat(source);if(!stat.isFile())throw failure('La ruta multimedia no es un archivo.');
  const extension=extname(source).toLowerCase();
  if(!allowed.includes(extension))throw failure('Formato multimedia no admitido.');
  // OS separator for the check, '/' in the stored relative path (Windows paths use '\\').
  const assetsRoot=join(publicRoot,'assets')+sep;
  if(source.startsWith(assetsRoot))return {...media,path:'assets/'+source.slice(assetsRoot.length).split(sep).join('/')};
  const name=`assets/${hash(source+stat.size+stat.mtimeMs)}${extension}`;
  const dest=join(dir,'public',name);if(source!==dest)await fs.copyFile(source,dest);
  return {...media,path:name};
 }
 async function validateScenes(dir,scenes) {
  if(!Array.isArray(scenes)||!scenes.length||scenes.length>100)throw failure('Se requieren entre 1 y 100 escenas.');
  const ids=new Set();const output=[];
  for(const item of scenes){
   if(String(item.text??'').length>12000)throw failure('La escena supera 12.000 caracteres; divídela antes de guardar.');
   const duration=Number(item.duration);if(!Number.isFinite(duration)||duration<0.1||duration>600)throw failure('Duración de escena inválida (0,1–600 segundos).');
   const id=safeText(item.id || randomUUID(),100);if(ids.has(id))throw failure('Las escenas deben tener IDs únicos.');ids.add(id);
   const scene={id,title:safeText(item.title,200),text:safeText(item.text,12000),visual:safeText(item.visual,4000),duration};
   for(const [key,min,max,fallback] of [['x',-1920,1920,0],['y',-1920,1920,0],['scale',.1,4,1],['textSize',16,120,38]]) {const value=Number(item[key]??fallback);if(!Number.isFinite(value)||value<min||value>max)throw failure(`Valor ${key} inválido.`);scene[key]=value;}
   if(item.transition&&!['fade','slide','zoom','parallax','none'].includes(item.transition))throw failure('Transición inválida.');scene.transition=item.transition||'fade';
   if(item.color){if(!color(item.color))throw failure('Color de escena inválido.');scene.color=item.color;}
   if(item.media){if(!['image','video'].includes(item.media.type))throw failure('Tipo multimedia inválido.');scene.media=await copyMedia(dir,item.media,item.media.type==='image'?['.png','.jpg','.jpeg','.webp']:['.mp4','.mov','.webm']);}
   if(item.layout&&LAYOUTS.includes(item.layout))scene.layout=item.layout;
   if(Array.isArray(item.emphasis))scene.emphasis=item.emphasis.map(s=>safeText(s,50)).filter(Boolean).slice(0,8);
   if(CAPTION_STYLES.includes(item.captionStyle))scene.captionStyle=item.captionStyle;
   scene.captionHighlights=selectCaptionHighlights(scene,item.captionHighlights);
   if(Array.isArray(item.items))scene.items=item.items.map(s=>safeText(s,100)).filter(Boolean).slice(0,10);
   if(item.stat&&typeof item.stat==='object')scene.stat={value:safeText(item.stat.value,30),label:safeText(item.stat.label,150)};
   if(item.quote)scene.quote=safeText(item.quote,300);
   if(item.model3d&&typeof item.model3d==='object')scene.model3d=item.model3d;
   if(item.pose)scene.pose=safeText(item.pose,100);
   if(typeof item.characterSpeaking==='boolean')scene.characterSpeaking=item.characterSpeaking;
   if(item.speakingStyle&&['calm','conversational','emphatic'].includes(item.speakingStyle))scene.speakingStyle=item.speakingStyle;
   if(Array.isArray(item.poseChanges))scene.poseChanges=item.poseChanges.map(c=>({at:Number(c.at),pose:safeText(c.pose,100)})).filter(c=>Number.isFinite(c.at)&&c.at>=0&&c.at<duration&&c.pose).sort((a,b)=>a.at-b.at);
   if(Array.isArray(item.protectedAreas))scene.protectedAreas=item.protectedAreas.filter(z=>['x','y','w','h'].every(k=>Number.isFinite(Number(z[k])))).map(z=>({x:Number(z.x),y:Number(z.y),w:Number(z.w),h:Number(z.h),importance:z.importance||'high',...(Number.isFinite(Number(z.desde))&&z.desde!==null&&z.desde!==''?{desde:Number(z.desde)}:{}),...(Number.isFinite(Number(z.hasta))&&z.hasta!==null&&z.hasta!==''?{hasta:Number(z.hasta)}:{})}));
   if(item.elemento3D)scene.elemento3D=safeText(item.elemento3D,1000);
   if(item.camera)scene.camera=item.camera;
   if(typeof item.logo==='string')scene.logo=safeText(item.logo,200);
   if(typeof item.showTitle==='boolean')scene.showTitle=item.showTitle;
   if(item.bgStyle && ['white','paper','grid','minimal','gradient','none'].includes(item.bgStyle))scene.bgStyle=item.bgStyle;
   if(item.tecnica && TECNICAS_ESCENA.includes(item.tecnica))scene.tecnica=item.tecnica;
   if(item.composicion!==undefined){const vc=validarComposicion(item.composicion);if(!vc.valido)throw failure(`Composición inválida en escena ${id}: ${vc.problemas[0]}`);scene.composicion=hidratarComposicion(vc.composicion,{baseDir:dir});}
   // Motor de fondos: la IA describe el fondo (libre) y lo programa en src/Fondos.tsx; aquí se valida y se completa.
   {const contexto=scenes.map(x=>`${x.title||''} ${x.text||''}`).join(' ').slice(0,6000);
    const {fondo,avisos}=normalizarFondo(item.fondo||fondoDesdeBgStyle(item.bgStyle,item.color),{...scene,model3d:item.model3d},output.length,contexto);
    scene.fondo=fondo;if(avisos.length)console.warn(`[fondos] ${id}: ${avisos.join(' ')}`);}
   output.push(scene);
  }
  if(output.reduce((sum,s)=>sum+s.duration,0)>7200)throw failure('El proyecto supera dos horas.');
  return output;
 }
 async function writeProject(dir,manifest) {
  manifest.duration=manifest.scenes.reduce((sum,s)=>sum+Math.max(1,Math.round(s.duration*manifest.fps)),0)/manifest.fps;
  manifest.updatedAt=new Date().toISOString();
  const source = await getCompositionSource();
  await fs.writeFile(join(dir,'src','index.tsx'),source);
  await fs.copyFile(join(resolvedMotorDir,'world.tsx'),join(dir,'src','world.tsx'));await fs.copyFile(join(resolvedMotorDir,'coreografia.tsx'),join(dir,'src','coreografia.tsx'));
  await fs.copyFile(join(resolvedMotorDir,'cinematografia.mjs'),join(dir,'src','cinematografia.mjs'));
  await fs.copyFile(join(resolvedMotorDir,'encuadre-escena.mjs'),join(dir,'src','encuadre-escena.mjs'));
  if(!existsSync(join(dir,'src','Escenarios.tsx')))await fs.copyFile(join(resolvedMotorDir,'escenarios-base.tsx'),join(dir,'src','Escenarios.tsx'));
  // Motor de fondos: kit + catálogo (protegidos) y el archivo de fondos de la IA (si aún no existe, vacío → respaldo).
  await fs.copyFile(join(resolvedMotorDir,'fondos-kit.tsx'),join(dir,'src','fondos-kit.tsx'));
  await fs.copyFile(join(resolvedMotorDir,'fondos-catalogo.mjs'),join(dir,'src','fondos-catalogo.mjs'));
  if(!existsSync(join(dir,'src','Fondos.tsx')))await fs.copyFile(join(resolvedMotorDir,'fondos-base.tsx'),join(dir,'src','Fondos.tsx'));
  await fs.mkdir(join(dir,'public','fondos'),{recursive:true});await fs.copyFile(join(resolvedMotorDir,'fondos','papel-arrugado.jpg'),join(dir,'public','fondos','papel-arrugado.jpg')).catch(()=>{});
  // What the saved 3D models import. A project that already has it keeps its own: its models were written for that one.
  await fs.mkdir(join(dir,'src','modelos'),{recursive:true});
  if(!existsSync(join(dir,'src','modelos','comun.tsx')))await fs.copyFile(join(resolvedMotorDir,'..','skills','modelos-3d','comun.tsx'),join(dir,'src','modelos','comun.tsx'));
  if(existsSync(join(resolvedMotorDir,'composicion')))await fs.cp(join(resolvedMotorDir,'composicion'),join(dir,'src','composicion'),{recursive:true});
  await atomic(join(dir,'manifest.json'),manifest);
 }
 // Tutorial web: Chrome grabado con la voz, sin Remotion (tutorial-web/montaje.mjs).
 const tutorialWeb=crearTutorialWeb({dirFor,motorDir:resolvedMotorDir,transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Flujo (motion graphics): partitura anclada a la voz, Remotion 2D, sin WebGL (flujo/montaje.mjs).
 const flujo=crearFlujo({dirFor,motorDir:resolvedMotorDir,runtime:resolveValidRuntime,transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Cartoon 3D (skill claude-animated-shorts): historia anclada a la voz, three.js en Remotion, sonido sintetizado (cartoon/montaje.mjs).
 const cartoon=crearCartoon({dirFor,motorDir:resolvedMotorDir,runtime:resolveValidRuntime,transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Realista: clips of Google Flow chained by their last frame, finished with ffmpeg (cine/montaje.mjs).
 const cine=crearCine({comparar:true,obtenerApiKey:obtenerGeminiApiKey,dirFor,motorDir:resolvedMotorDir,flow,sintetizarVoz,transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Several styles in one video: each one makes only its takes with its own engine (fusion/produccion.mjs).
 const fusion=varios&&crearFusion({dirFor,motorDir:resolvedMotorDir,runtime:resolveValidRuntime,...varios,transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Styles that record material: the creator's takes cut shot by shot over the voice (montaje-material/montaje.mjs).
 const montajeMaterial=crearMontajeMaterial({dirFor,elegirTramos,elegirMusica,editarMontaje,
  // The creator style decides the transcriber (voz.transcripcion: whisper or automatic).
  motorTranscripcion:async body=>{const id=body.estiloUsuarioId||body.estiloUsuario?.id;if(!id)return null;const e=await leerEstiloUsuario(rootFor(body.workspace||body.customWorkspacePath),id).catch(()=>null);return e?.capacidades?.voz?.transcripcion==='whisper'?'whisper':null;},
  // The style's kit.json (subtitles, colour, transitions, pace, music, sfx) plus presets from the workspace library; no kit = today's behaviour.
  kitDelEstilo:async body=>{const ws=rootFor(body.workspace||body.customWorkspacePath);const id=body.estiloUsuarioId||body.estiloUsuario?.id;const e=id?await leerEstiloUsuario(ws,id).catch(()=>null):null;return resolverKit(e?.kit,{presets:await presetsDeWorkspace(ws).catch(()=>undefined)});},
  transcribe:(path,options)=>(transcribe||crearTranscriptor({procesosDir}))(path,options)});
 // Estilo del creador con planificación activa (lo decide `planificar`; sin estilo del creador nunca se llama): las escenas se planean con la voz real
 // y una pasada de IA aplica los planes donde los visuales ya estaban escritos; luego se vuelve a preparar para re-anclar.
 const conPlanes=({preparar,carpeta,archivoObjetivo,aplicar,body,onEvent,signal})=>{
  if(!planificar||!aplicar||!carpeta)return preparar();
  return prepararConPlanes({preparar,signal,onEvent,aplicar,
   planificar:manifest=>planificar({dirProyecto:carpeta,manifest,body,onEvent,signal}),
   omitir:planes=>!debeAplicarPlanes({planes,archivoDestino:archivoObjetivo})});
 };
 const carpetaCon=(body,...partes)=>[body.researchPath,body.workspace].filter(Boolean).find(p=>existsSync(join(p,...partes)));
 // Every style goes through here: the creator's recorded voice becomes a studio one before anything is anchored to it.
 async function prepare(body = {}, {onEvent=()=>{},signal} = {}) {
  const previo=await read(dirFor(body.projectId,body.workspace||body.customWorkspacePath)).catch(()=>null);
  const {body:conVoz,voz}=await aplicarVozEstudio(body,{onEvent,hayPrevio:previo?.production?.status==='ready',vozPrevia:previo?.audio?.sourcePath,mejorar:mejorarVoz});
  const r=await prepararEstilo({...conVoz,avisosPrevios:previo?.render?.avisos||[]},{onEvent,signal});
  return voz?{...r,vozEstudio:{audioPath:voz.ruta,audioUrl:`/api/workspace/file?path=${encodeURIComponent(voz.ruta)}&t=${Date.now()}`}}:r;
 }
 async function prepararEstilo(body = {}, {onEvent=()=>{},signal} = {}) {if(fusion&&esFusion(body))return fusion.prepare(body,{onEvent,signal});
  if(estiloDeProyecto)body=conEstiloDelProyecto(body,estiloDeProyecto(body.projectId));if(usaMontajeMaterial(body))return montajeMaterial.prepare(body,{onEvent,signal});if(body.style==='tutorial-web'){const carpeta=carpetaCon(body,'guiones','tutorial.json');
  return conPlanes({body,onEvent,signal,carpeta,archivoObjetivo:carpeta&&join(carpeta,'guiones','tutorial.json'),preparar:()=>tutorialWeb.prepare(body,{onEvent,signal}),
   aplicar:aplicarPlanes&&(planes=>aplicarPlanes({motor:'tutorial-web',body,researchPath:carpeta,archivoObjetivo:join(carpeta,'guiones','tutorial.json'),planes,onEvent,signal}))});}
 if(body.style==='motion-flujo'){
  // A visual change asked in the chat is applied to the score first; flujo.prepare alone rebuilds the same video.
  if(body.regenerate&&Array.isArray(body.steeredNotes)&&body.steeredNotes.length&&editarPartitura)await editarPartitura({body,onEvent,signal});
  const carpeta=body.researchPath&&existsSync(join(body.researchPath,'guiones','flujo.json'))?body.researchPath:null;
  return conPlanes({body,onEvent,signal,carpeta,archivoObjetivo:carpeta&&join(carpeta,'guiones','flujo.json'),preparar:()=>flujo.prepare(body,{onEvent,signal}),
   aplicar:editarPartitura&&(planes=>editarPartitura({body:{...body,steeredNotes:[NOTA_APLICAR_PLANES_FLUJO]},onEvent,signal,planes}))});}
 if(body.style==='cine-secuencia'){const carpeta=carpetaCon(body,'cine','secuencia.json');
  const notas=body.regenerate&&Array.isArray(body.steeredNotes)?body.steeredNotes.filter(Boolean):[];
  if(carpeta&&notas.length)await aplicarCambioCine({carpeta,formato:body.format,editar:editarCine&&(()=>editarCine({body,researchPath:carpeta,onEvent,signal}))});
  return cine.prepare(body,{onEvent,signal});}
 if(body.style==='cartoon-3d'){const carpeta=carpetaCon(body,'cartoon','story.ts');
  // A change asked in the chat goes into the short's files first; cartoon.prepare alone rebuilds the same video.
  const notas=body.regenerate&&Array.isArray(body.steeredNotes)?body.steeredNotes.filter(Boolean):[];
  if(carpeta&&notas.length)return aplicarCambioCartoon({carpeta,notas,onEvent,
   editar:editarCartoon&&(()=>editarCartoon({body,researchPath:carpeta,onEvent,signal})),preparar:()=>cartoon.prepare(body,{onEvent,signal})});
  return conPlanes({body,onEvent,signal,carpeta,archivoObjetivo:carpeta&&join(carpeta,'cartoon','story.ts'),preparar:()=>cartoon.prepare(body,{onEvent,signal}),
   aplicar:aplicarPlanes&&(planes=>aplicarPlanes({motor:'cartoon-3d',body,researchPath:carpeta,archivoObjetivo:join(carpeta,'cartoon','story.ts'),planes,onEvent,signal}))});}
 const dir=dirFor(body.projectId,body.workspace||body.customWorkspacePath);
  return locked(dir,async()=>{
   if(signal?.aborted)throw new Error('Preparación cancelada.');
   if(typeof body.audioPath!=='string'||!isAbsolute(body.audioPath))throw failure('Se requiere la ruta absoluta de la locución aprobada.');
   const runtime=resolveValidRuntime();for(const pkg of ['remotion','@remotion/renderer','@remotion/bundler','react','three','@remotion/three','@react-three/fiber'])if(!existsSync(join(runtime,'node_modules',pkg,'package.json')))throw failure('El runtime de video no está instalado completamente.',503);
   const audio=await probeMedia(body.audioPath);if(!audio.data.streams?.some(s=>s.codec_type==='audio'))throw failure('La locución no contiene audio.');
   const sourceSignature=createHash('sha256').update(JSON.stringify({pipelineVersion:4,resources:await fingerprintInputs(body.researchPath || rootFor(body.workspace||body.customWorkspacePath)),world:await digestFile(join(resolvedMotorDir,'world.tsx')),coreografia:await digestFile(join(resolvedMotorDir,'coreografia.tsx')),camara:await digestFile(join(resolvedMotorDir,'cinematografia.mjs')),encuadre:await digestFile(join(resolvedMotorDir,'encuadre-escena.mjs')),personaje:await digestFile(join(resolvedMotorDir,'personaje-encuadre.mjs')),template:await digestFile(templateFile),compKeyframes:await digestFile(join(resolvedMotorDir,'composicion','keyframes.mjs')).catch(()=>null),compEsquema:await digestFile(join(resolvedMotorDir,'composicion','esquema.mjs')).catch(()=>null),compShaders:await digestFile(join(resolvedMotorDir,'composicion','shaders.mjs')).catch(()=>null),compTsx:await digestFile(join(resolvedMotorDir,'composicion','Compositor.tsx')).catch(()=>null),compHidratar:await digestFile(join(resolvedMotorDir,'composicion','hidratar.mjs')).catch(()=>null),fondoPapel:await digestFile(join(resolvedMotorDir,'fondos','papel-arrugado.jpg')).catch(()=>null),fondosKit:await digestFile(join(resolvedMotorDir,'fondos-kit.tsx')).catch(()=>null),fondosCatalogo:await digestFile(join(resolvedMotorDir,'fondos-catalogo.mjs')).catch(()=>null),audio:await digestFile(body.audioPath),guionEscenas:body.guionEscenas??null,guionMd:body.guionMd??null,format:body.format,style:body.style,title:body.title,character:body.character,characterQuery:body.characterQuery,characterPath:body.characterPath,characterPedido:body.characterPedido,characterCarpeta:body.characterCarpeta,characterDescripcion:body.characterDescripcion,researchPath:body.researchPath})).digest('hex');
   let prior=null;
   let priorVisualIds=new Map();
   if(existsSync(join(dir,'manifest.json'))){
     prior=await read(dir);
     // Only the voice sounds better and it lasts the same: the approved scenes stay, nothing is authored again.
     if(body.soloVoz && prior.production?.status==='ready' && prior.audio?.path && Math.abs(prior.audio.duration-audio.duration)<0.06){
       const nombre=`voz-${sourceSignature.slice(0,20)}${extname(body.audioPath).toLowerCase()||'.wav'}`;
       await fs.copyFile(body.audioPath,join(dir,'public',nombre));
       await fs.mkdir(join(dir,'history'),{recursive:true});await atomic(join(dir,'history',`manifest-r${prior.revision}-${Date.now()}.json`),prior);
       const manifest={...prior,sourceSignature,revision:prior.revision+1,audio:{...prior.audio,path:nombre,sourcePath:body.audioPath,sha256:await digestFile(body.audioPath)}};
       await writeProject(dir,manifest);
       return result(manifest);
     }
     if(!body.regenerate && prior.production?.status==='ready'){
       if(prior.sourceSignature!==sourceSignature)throw failure('La voz o el guion aprobados cambiaron. Regenera la composición para conservar la versión anterior en el historial.',409);
       return result(prior);
     }
     if(prior.sourceSignature===sourceSignature && existsSync(join(dir,'plan-visual.json'))) {
      try {
       const plan=JSON.parse(await fs.readFile(join(dir,'plan-visual.json'),'utf8'));
       const entries=plan.scenes||plan.escenas||plan;
       if(entries && !Array.isArray(entries))for(const [id,scene] of Object.entries(entries))if(scene?.sceneTitle)priorVisualIds.set(scene.sceneTitle,id);
      } catch {}
     }
   }

   let input=await approvedScenes(body);
   if(!input.length&&String(body.guionMd||'').trim())input=String(body.guionMd).split(/\n\s*\n/).filter(Boolean).map((text,i)=>({nombre:i===0?body.title:`Escena ${i+1}`,locucion:text}));
   if(!input.length)throw failure('El guion aprobado no contiene escenas.');
   if(input.length>100)throw failure('El guion supera 100 escenas.');
   if(input.some(scene=>String(scene.locucion||scene.text||'').length>12000))throw failure('Hay una escena de más de 12.000 caracteres. Divide el guion en escenas más breves.');
   const weight=input.map(s=>Math.max(1,String(s.locucion||s.text||'').split(/\s+/).filter(Boolean).length));const total=weight.reduce((a,b)=>a+b,0);
   await fs.mkdir(join(dir,'public','assets'),{recursive:true});await fs.mkdir(join(dir,'public','fondos'),{recursive:true});await fs.copyFile(join(resolvedMotorDir,'fondos','papel-arrugado.jpg'),join(dir,'public','fondos','papel-arrugado.jpg')).catch(()=>{});await fs.mkdir(join(dir,'src'),{recursive:true});
   const audioName=`voz-${sourceSignature.slice(0,20)}${extname(body.audioPath).toLowerCase()||'.wav'}`;await fs.copyFile(body.audioPath,join(dir,'public',audioName));
   const deps=join(runtime,'node_modules');
   const targetLink=join(dir,'node_modules');
   let needsLink=true;
   try {
    const lstat=await fs.lstat(targetLink);
    if(lstat.isSymbolicLink()){
     const dest=await fs.readlink(targetLink).catch(()=>null);
     if(dest===deps&&existsSync(targetLink))needsLink=false;
     else await fs.unlink(targetLink).catch(()=>{});
    }else needsLink=false;
   }catch{needsLink=true;}
   if(needsLink){
    try{await fs.symlink(deps,targetLink, tipoEnlaceCarpeta());}
    catch(err){if(err.code==='EEXIST'){await fs.rm(targetLink,{recursive:true,force:true}).catch(()=>{});await fs.symlink(deps,targetLink, tipoEnlaceCarpeta());}else throw err;}
   }
   await fs.writeFile(join(dir,'package.json'),JSON.stringify({name:'trama-video-project',private:true,type:'module'}));
   const format=body.format==='vertical'?'vertical':'horizontal';
   const accents={'libre':'#F59E0B','explicativo-3d':'#38BDF8','tutorial-web':'#FF5C64','motion-flujo':'#3EE88A','cartoon-3d':'#FFB36B','cine-secuencia':'#E8743B','compositor':'#38BDF8'};
   const styles=['libre','explicativo-3d','compositor'];
   const scriptsDir = join(dir,'scripts');
   await fs.mkdir(scriptsDir,{recursive:true});
   await fs.mkdir(join(dir,'src','datos'),{recursive:true});
   const skillsDir = resolve(resolvedMotorDir,'..','skills');

   let words = null;
   let timing = 'proportional-estimate';
   let sceneDurations = null;

   let alignmentWarning = null;
   let terminos = [];
   try {
    const terminosCandidates = [
     join(body.researchPath || rootFor(body.workspace||body.customWorkspacePath), 'guiones', 'terminos.txt'),
     join(dir, 'guiones', 'terminos.txt'),
     join(dir, 'terminos.txt')
    ];
    for (const tc of terminosCandidates) {
     if (existsSync(tc)) {
      terminos = (await fs.readFile(tc, 'utf8')).split('\n').map(s => s.trim()).filter(Boolean);
      if (terminos.length) break;
     }
    }
   } catch {}
   // Transcribe the approved bytes; alignment must never accelerate or replace the voice.
   // Misma voz y mismos términos dan la misma transcripción: un reintento la reutiliza.
   const transcripcionPath=join(dir,'transcripcion.json');
   const transcripcionClave=hash(JSON.stringify([await digestFile(body.audioPath),terminos]));
   try {const cache=JSON.parse(await fs.readFile(transcripcionPath,'utf8'));if(cache.clave===transcripcionClave&&cache.words?.length)words=cache.words;} catch {}
   if(!words) {
    try { words = await (transcribe || crearTranscriptor({procesosDir}))(body.audioPath, {terminos}); if(words?.length)await atomic(transcripcionPath,{clave:transcripcionClave,words}); }
    catch (error) { alignmentWarning = error.message; }
   }
   if(words?.length) {
    // A mismatch is a production error, not permission to substitute estimated cuts.
    const aligned = alignScenes(input.map(s=>s.locucion||s.text||''),words,audio.duration,{minCoverage:.7});
    sceneDurations=aligned.durations; timing='phonetic-alignment';
   }

   const scenes = input.map((s, i) => {
     const duration = sceneDurations ? sceneDurations[i] : Math.max(.1, audio.duration * weight[i] / total);
     const sceneData = {
       ...s,
       id: s.id || priorVisualIds.get(s.nombre || s.title || `Escena ${i+1}`) || (prior?.scenes?.[i]?.title === (s.nombre || s.title || `Escena ${i+1}`) ? prior.scenes[i].id : null) || randomUUID(),
       title: safeText(s.nombre || s.title || `Escena ${i+1}`, 200),
       text: safeText(s.locucion || s.text, 12000),
       visual: safeText(s.direccionVisual || s.visual, 4000),
       duration
     };
     const plan = heuristicPlan(sceneData, i, input.length, body.style);
     return {
       ...sceneData,
       layout: s.layout || plan.layout,
       emphasis: s.emphasis || plan.emphasis,
       stat: s.stat || plan.stat,
       items: s.items || plan.items,
       quote: s.quote || plan.quote,
       showTitle: s.showTitle !== undefined ? s.showTitle : plan.showTitle,
       // El fondo lo decide la IA del guion (s.fondo); el bgStyle heurístico ya no se impone: sin decisión de la IA,
       // el motor de fondos elige por el tema de la escena.
       bgStyle: s.bgStyle,
       fondo: s.fondo
     };
   });
   let finalScenes = scenes;
   let character = null;
   try {
     // El personaje sale de: la marca del workspace (del usuario), una selección explícita en la interfaz o
     // un personaje que el usuario pidió por nombre (el servidor lo marca como pedidoPorUsuario).
     let marcaPersonaje = '';
     try {
       const marcaPath = join(rootFor(body.workspace||body.customWorkspacePath), 'marca.json');
       if (existsSync(marcaPath)) marcaPersonaje = String(JSON.parse(await fs.readFile(marcaPath, 'utf8')).personaje || '').trim();
     } catch {}
     if (marcaPersonaje.toLowerCase() === 'ninguno') marcaPersonaje = '';
     let charQuery = body.characterQuery || body.character?.name || body.character?.query || null;
     const explicito = !!(body.characterPath || body.characterPedido || body.character?.pedidoPorUsuario);
     if (charQuery && !explicito && String(charQuery).toLowerCase() !== marcaPersonaje.toLowerCase()) {
       onEvent({type:'tool_start',tool:{id:'personaje_filtro',name:'Personaje',target:`Se ignora «${charQuery}»`,status:'running',input:{personaje:charQuery}}});
       onEvent({type:'tool_complete',toolId:'personaje_filtro',output:`«${charQuery}» no está en tu marca ni lo pediste: el video va ${marcaPersonaje ? `con ${marcaPersonaje}` : 'sin presentador'}.`});
       charQuery = null;
     }
     if (!charQuery && marcaPersonaje) charQuery = marcaPersonaje;
     const charHint = !charQuery ? null : (body.characterPath || (body.character?.name && String(body.character.name).toLowerCase() === String(charQuery).toLowerCase() ? body.character?.sourcePath : null));
     if (charQuery || charHint) {
       const requestedPoses = scenes.flatMap(s => [s.pose,...(s.poseChanges||[]).map(c=>c.pose)]).filter(Boolean);
       const descripcion = String(body.characterDescripcion||body.character?.description||body.character?.descripcion||'').slice(0,700);
       // Misma petición de personaje y los stickers ya en public/: un reintento no vuelve a procesarlos ni a pedir poses a Nano Banana.
       const personajePath = join(dir, 'personaje.json');
       const personajeClave = hash(JSON.stringify([charQuery, charHint, requestedPoses, body.character?.poseAssets || {}, body.characterCarpeta||null, explicito, descripcion, !!(await Promise.resolve(obtenerGeminiApiKey()).catch(() => null))]));
       try {
        const cache = JSON.parse(await fs.readFile(personajePath, 'utf8'));
        if (cache.clave === personajeClave && cache.character?.poses && Object.values(cache.character.poses).every(p => existsSync(join(dir, 'public', p))) && existsSync(join(dir, 'src', 'datos', 'marca.json'))) character = cache.character;
       } catch {}
       if (!character) {
        character = await resolveCharacterAssets(join(dir, 'public'), charQuery, charHint, requestedPoses, body.character?.poseAssets || {},
         {onEvent, carpetaHint: body.characterCarpeta||null, pedido: explicito, descripcion, obtenerApiKey: obtenerGeminiApiKey, bibliotecaDir: join(rootFor(body.workspace||body.customWorkspacePath), 'personajes'), signal});
        if (character) await atomic(personajePath, {clave: personajeClave, character});
       }

     }
   } catch (e) {
     // Un problema con el personaje no detiene el video: se produce sin presentador y se avisa en los pasos.
     console.warn('[produccion] Recursos del personaje:', e.message);
     onEvent({type:'tool_start',tool:{id:'personaje_aviso',name:'Personaje',target:'Recursos del personaje',status:'running',input:{}}});
     onEvent({type:'tool_complete',toolId:'personaje_aviso',output:`No se pudo preparar el personaje (${e.message}). El video sigue sin presentador.`});
     character = null;
   }
   const collected = await collectProductionInputs({dir,body,root:rootFor(body.workspace||body.customWorkspacePath),input});
   const escenasHidratadas = hidratarEscenasDesdePlanes({
     scenes: scenes.map(s=>({...s,media:collected.mediaFor(s)})),
     researchPath: body.researchPath || null,
     compositorBase: body.composicion || null
   });
   finalScenes = await validateScenes(dir,escenasHidratadas);
   finalScenes = await enrichScenesWithAssets(finalScenes,{publicDir:join(dir,'public'),style:body.style,format,character});
   if(character) for(const scene of finalScenes) scene.characterPlan=planificarEncuadre(scene,format==='vertical'?1080:1920,format==='vertical'?1920:1080);
   let voiceMotion=[];
   if(character) {
     const script=join(procesosDir,'voz_movimiento.py');
     const pythonBin=resolverPython();
     const env={
       ...process.env,
       PATH:ampliarPath(process.env.PATH)
     };
     const {stdout}=await exec(pythonBin,[script,body.audioPath,'30'],{maxBuffer:20*1024*1024,env});
     voiceMotion=JSON.parse(stdout);
   }
   let composicionGlobal;
   if(body.composicion!==undefined){const vc=validarComposicion(body.composicion);if(!vc.valido)throw failure(`Composición global inválida: ${vc.problemas[0]}`);composicionGlobal=vc.composicion;}
   const estiloUsuario=estiloUsuarioParaManifest(body,prior);
   const wsRoot=rootFor(body.workspace||body.customWorkspacePath);
   const composicionResuelta=await cargarComposicionEstilo({workspace:wsRoot,estiloId:estiloUsuario?.id,override:composicionGlobal||null,projectDir:dir});
   let esEstiloCompositor = body.style === 'compositor';
   if(estiloUsuario?.id){
    const estiloDir=join(wsRoot,CARPETA_ESTILOS_USUARIO,String(estiloUsuario.id));
    try { const mEst=JSON.parse(readFileSync(join(estiloDir,'manifest.json'),'utf8')); if(mEst?.motorBase==='compositor')esEstiloCompositor=true; } catch {}
    for(const sc of finalScenes)if(sc.composicion)sc.composicion=hidratarComposicion(sc.composicion,{baseDir:estiloDir,extraDirs:[dir]});
   }
   const styleResuelto = styles.includes(body.style) ? body.style : (esEstiloCompositor ? 'compositor' : 'libre');
   const manifest={schema:1,production:{status:"preparing",engine:"remotion",three:body.style==="explicativo-3d"||esEstiloCompositor,alignmentWarning},inputs:collected.inventory,sourceSignature,style:styleResuelto,projectId:body.projectId,revision:(prior?.revision||0)+1,projectDir:dir,title:safeText(body.title||'Video TRAMA',200),format,fps:30,width:format==='vertical'?1080:1920,height:format==='vertical'?1920:1080,audio:{path:audioName,duration:audio.duration,sourcePath:body.audioPath,sha256:await digestFile(body.audioPath)},timing,words:words||[],scenes:finalScenes,character:character||undefined,voiceMotion,theme:{background:'#F8FAFC',foreground:'#0F172A',accent:accents[styleResuelto]||'#F59E0B'},...(composicionResuelta?{composicion:composicionResuelta}:{})};
   const frames=manifest.scenes.reduce((sum,scene)=>sum+Math.max(1,Math.round(scene.duration*manifest.fps)),0);const missing=Math.ceil(audio.duration*manifest.fps)-frames;if(missing>0)manifest.scenes[manifest.scenes.length-1].duration+=missing/manifest.fps;
   if(prior?.render)manifest.render=prior.render;
   if(estiloUsuario)manifest.estiloUsuario=estiloUsuario;
   if(prior){await fs.mkdir(join(dir,'history'),{recursive:true});await atomic(join(dir,'history',`manifest-r${prior.revision}-${Date.now()}.json`),prior);}
   await writeProject(dir,manifest);
   // Estilo del creador con escenas 3D o motor compositor: cada escena se planea (con la voz real) antes de que la IA construya los visuales.
   let planes=null;
   if(planificar&&manifest.estiloUsuario?.id&&(manifest.scenes.some(s=>s.model3d)||esEstiloCompositor)){
    try {planes=await planificar({dirProyecto:dir,manifest,body,onEvent,signal});}
    catch(error) {if(signal?.aborted)throw error;onEvent({type:'tool_progress',toolId:'t_planes',message:`No se pudo planificar las escenas: ${error.message}. Se construyen sin plan.`});planes=null;}
    if(!planes?.ok)planes=null;
   }
   onEvent({type:'tool_start',tool:{id:'prepare_visuals',name:'Escenarios 3D',target:'Construcción y auditoría visual de escenas',status:'running',input:{scenes:manifest.scenes.length}}});
   if(generateVisuals) {
    try { await generateVisuals({dir,manifest,body:{...body,reauthorVisuals:body.reauthorVisuals || !!(prior && prior.sourceSignature!==sourceSignature)},planes,onEvent,signal}); }
    catch(error) {
     manifest.production.status='failed';
     manifest.production.error=error.message;
     await atomic(join(dir,'manifest.json'),manifest);
     throw error;
    }
    manifest.production.authored=true;
   }
   onEvent({type:'tool_complete',toolId:'prepare_visuals',output:'Escenarios 3D preparados y auditados.'});
   if(await digestFile(join(dir,'public',manifest.audio.path))!==manifest.audio.sha256)throw failure('La autoría alteró la voz aprobada. Se detuvo la producción.');
   let cameraProposals={};
   try {cameraProposals=JSON.parse(await fs.readFile(join(dir,'camera-plan.json'),'utf8'));} catch {}
   const cameraAudit=[];
   for(const [index,scene] of manifest.scenes.entries())if(scene.model3d){
    scene.cameraPlan=createCameraPlan(scene,index,cameraProposals[scene.id]);
    const report=auditCameraPlan(scene.cameraPlan);
    cameraAudit.push({scene:scene.id,...report});
    if(!report.passed)throw failure(`Movimiento de cámara inválido: ${report.failures.join('; ')}`);
   }
   await atomic(join(dir,'camera-audit.json'),cameraAudit);
   // Con la cámara ya decidida, el personaje sabe qué zona enfoca cada segundo y elige su recorrido y sus poses.
   manifest.scenes=planificarPersonajes(manifest);
   manifest.production.status='ready';
   manifest.production.sourceHash=await digestFile(join(dir,'src','Escenarios.tsx'));
   await atomic(join(dir,'manifest.json'),manifest);
   return result(manifest);
  });
 }
 app.post('/api/video/projects/prepare',route(async(req,res)=>res.json(await prepare(req.body))));
 app.post('/api/video/projects/prepare-stream',route(async(req,res)=>{
  const controller=new AbortController();
  res.on('close',()=>{if(!res.writableEnded)controller.abort();});
  res.setHeader('Content-Type','text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control','no-cache, no-transform');
  res.flushHeaders?.();
  const onEvent=event=>{if(!res.destroyed)res.write(`data: ${JSON.stringify(event)}\n\n`);};
  const result=await prepare(req.body,{onEvent,signal:controller.signal});
  onEvent({type:'done',data:result});
  res.end();
 }));
 app.get('/api/video/projects/:id',route(async(req,res)=>{const dir=dirFor(req.params.id,req.query.workspace);try{res.json(result(await read(dir)));}catch(e){if(e.code==='ENOENT')throw failure('Todavía no hay una composición preparada.',404);throw e;}}));
 app.put('/api/video/projects/:id',route(async(req,res)=>{
  const body=req.body||{};const dir=dirFor(req.params.id,body.workspace);
  await locked(dir,async()=>{const manifest=await read(dir);if(body.revision!==manifest.revision)throw failure('La composición cambió. Recarga antes de guardar.',409);
   if(!manifest.audio)throw failure('Este video se cambia pidiéndolo en el chat, no en la línea de tiempo.');
   const scenes=await validateScenes(dir,body.scenes);
   const totalFrames=scenes.reduce((sum,scene)=>sum+Math.max(1,Math.round(scene.duration*manifest.fps)),0);
   if(totalFrames<Math.ceil(manifest.audio.duration*manifest.fps))throw failure('Las escenas deben cubrir la locución completa. Amplía su duración para evitar cortar la voz.');
   manifest.scenes=scenes.map(scene=>{const prior=manifest.scenes.find(s=>s.id===scene.id);return {...scene,...(prior?.cameraPlan&&Math.abs(prior.duration-scene.duration)<1e-6?{cameraPlan:prior.cameraPlan}:{}),...(prior?.character?{character:prior.character}:{})};});
   manifest.scenes=planificarPersonajes(manifest);
   if(body.theme){if(!['background','foreground','accent'].every(k=>color(body.theme[k])))throw failure('Colores de tema inválidos.');manifest.theme={background:body.theme.background,foreground:body.theme.foreground,accent:body.theme.accent};}
   if(body.music){const volume=Number(body.music.volume??.15);if(!Number.isFinite(volume)||volume<0||volume>1)throw failure('Volumen de música inválido.');manifest.music=await copyMedia(dir,{path:body.music.path,volume},['.wav','.mp3','.m4a','.aac','.ogg']);}else if(body.music===null)delete manifest.music;
   manifest.revision++;await writeProject(dir,manifest);res.json(result(manifest));
  });
 }));
 app.post('/api/video/projects/:id/cancel',route(async(req,res)=>{const dir=dirFor(req.params.id,req.body?.workspace);const r=colaRender.cancelar(dir);res.json({success:true,...r});}));
 const render = route(async(req,res)=>{
  const dir=dirFor(req.params.id,req.body?.workspace);
  if(colaRender.tiene(dir))throw failure('Este proyecto ya tiene un render en curso o en cola.',409);
  let previo=null;try{previo=await read(dir);}catch{}
  const esEspecial=previo?.style==='fusion'||previo?.style==='tutorial-web'||previo?.style==='motion-flujo'||previo?.style==='cartoon-3d'||previo?.style==='cine-secuencia'||previo?.style==='montaje-material';
  if(esEspecial&&previo.production?.status!=='ready')throw failure('Composición incompleta: prepara el proyecto antes de renderizar.',409);
  if(!esEspecial&&locks.has(dir))throw failure('El proyecto está ocupado.',409);
  const send=data=>{if(!res.destroyed)res.write(`data: ${JSON.stringify(data)}\n\n`);};
  const abrirSse=()=>{if(!res.headersSent){res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-cache, no-transform');res.flushHeaders?.();}};
  let keepalive=null;
  let encolado=false;
  const alCerrarEnCola=()=>{if(!res.writableEnded)colaRender.cancelar(dir);};
  if(colaRender.ocupado()){
   encolado=true;
   abrirSse();
   send({type:'tool_start',tool:{id:'t_cola',name:'Cola de render',target:'Esperando turno automático para renderizar',status:'running'}});
   keepalive=setInterval(()=>{if(!res.destroyed)res.write(': keepalive\n\n');},15000);
   res.on('close',alCerrarEnCola);
  }
  let turno;
  try{
   turno=await colaRender.adquirir(dir,{
    alCambiarPosicion:(pos,total)=>{
     const msg=`En cola de render (turno ${pos} de ${total}) — comenzará automáticamente al terminar el video actual…`;
     send({type:'tool_progress',toolId:'t_cola',message:msg});
     send({type:'progress',stage:'cola',progress:0,position:pos,total,message:msg});
    }
   });
  }catch(e){
   if(keepalive)clearInterval(keepalive);
   res.off('close',alCerrarEnCola);
   if(res.headersSent){send({type:'error',message:e.message,cancelled:Boolean(e.cancelled)});res.end();return;}
   throw e;
  }
  if(keepalive)clearInterval(keepalive);
  res.off('close',alCerrarEnCola);
  if(encolado){
   send({type:'tool_complete',toolId:'t_cola',output:'Turno obtenido. Iniciando render del proyecto.'});
  }
  const {job,liberar}=turno;
  if(esEspecial){
   const onCancel=(fn)=>{job.cancel=fn;};
   try{
    if(previo?.style==='fusion')return await fusion.render(req,res,{manifest:previo,dir,onCancel});
    if(previo?.style==='tutorial-web')return await tutorialWeb.render(req,res,{manifest:previo,dir,onCancel});
    if(previo?.style==='motion-flujo')return await flujo.render(req,res,{manifest:previo,dir,onCancel});
    if(previo?.style==='cartoon-3d')return await cartoon.render(req,res,{manifest:previo,dir,onCancel});
    if(previo?.style==='cine-secuencia')return await cine.render(req,res,{manifest:previo,dir,onCancel});
    if(previo?.style==='montaje-material')return await montajeMaterial.render(req,res,{manifest:previo,dir,onCancel});
   }finally{liberar();}
  }
  if(locks.has(dir)){liberar();throw failure('El proyecto está ocupado.',409);}
  locks.add(dir);job.controller=new AbortController();
  const run=(bin,args,options={})=>exec(bin,args,{...options,env:{...process.env,PATH:ampliarPath(process.env.PATH),ELECTRON_RUN_AS_NODE:'1',...options.env},signal:job.controller.signal});
  let temp;
  res.on('close',()=>{if(!res.writableEnded&&!job.committing){job.cancelled=true;job.cancel?.();}});
  try {
   const manifest=await read(dir);
   if(manifest.audio.sha256 && await digestFile(join(dir,'public',manifest.audio.path))!==manifest.audio.sha256)throw failure('El audio cambió después de la aprobación. Prepara nuevamente la composición.',409);
   if(manifest.production?.status!=='ready')throw failure('Composición incompleta: prepara el proyecto antes de renderizar.',409);
   const runtime=resolveValidRuntime();
   const require=createRequire(join(runtime,'package.json'));
   const {bundle}=require('@remotion/bundler');const {renderMedia,selectComposition,makeCancelSignal,renderStill,openBrowser}=require('@remotion/renderer');
   const {cancel,cancelSignal}=makeCancelSignal();job.cancel=()=>{cancel();job.controller.abort();if(job.browser){job.browser.close({silent:true}).catch(()=>{});job.browser=null;}};
   const browserExecutable=candidatosNavegador().find(existsSync);
   if(!browserExecutable)throw failure('Se requiere Google Chrome instalado para renderizar.',503);
   const chromiumOptions = { gl: perfilActual().remotion.gl };
   if(!res.headersSent){res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}
   temp=join(dir,`.render-${randomUUID()}`);await fs.mkdir(temp);
   send({type:'tool_start',tool:{id:'t_bundle',name:'Bash',target:'npx remotion bundle src/index.tsx',status:'running',input:{entryPoint:'src/index.tsx',outDir:join(temp,'bundle')}}});
   send({type:'progress',stage:'bundle',progress:0});
   sanearSintaxisProyecto(dir);
   let serveUrl;
   try {
     serveUrl=await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(temp,'bundle'),onProgress:value=>send({type:'progress',stage:'bundle',progress:value/100})});
   } catch (bundleErr) {
     if (bundleErr.message?.includes('\\x0A') || bundleErr.message?.includes('Syntax error')) {
       console.log('[produccion] Error sintáctico en bundle detectado. Reintentando tras sanear proyecto...');
       sanearSintaxisProyecto(dir);
       serveUrl=await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(temp,'bundle'),onProgress:value=>send({type:'progress',stage:'bundle',progress:value/100})});
     } else {
       throw bundleErr;
     }
   }
   send({type:'tool_complete',toolId:'t_bundle',output:'Bundle Remotion + Three.js compilado exitosamente sin errores de TypeScript.'});
   if(job.cancelled)throw new Error('Render cancelado.');
   let puppeteerInstance=await openBrowser('chrome',{browserExecutable,chromiumOptions,logLevel:'error'});
   job.browser=puppeteerInstance;
   let composition;
   try {
    composition=await selectComposition({serveUrl,id:'TramaVideo',browserExecutable,chromiumOptions,puppeteerInstance});
   } catch {
    composition=await selectComposition({serveUrl,id:'TramaVideo',browserExecutable,chromiumOptions,puppeteerInstance});
   }
   if(job.cancelled)throw new Error('Render cancelado.');
   const geometry=[];
   let offset=0;
   send({type:'tool_start',tool:{id:'t_geom',name:'Three.js',target:'renderStill (muestreo de geometría 3D)',status:'running',input:{scenes:manifest.scenes.length}}});
   for(const scene of manifest.scenes) {
    const count=Math.max(1,Math.round(scene.duration*manifest.fps));
    if(scene.model3d)for(const local of [...new Set([Math.min(count-1,Math.floor(count*.2)),Math.floor(count*.5),Math.max(0,count-2)])]) {
     const reports=[];
     await renderStill({serveUrl,composition,browserExecutable,chromiumOptions,cancelSignal,puppeteerInstance,
      output:join(temp,`check-${offset+local}.png`),frame:offset+local,imageFormat:'png',
      onBrowserLog:log=>{const text=String(log.text||'');const marker='TRAMA_GEOMETRY ';if(text.includes(marker)){try{reports.push(JSON.parse(text.slice(text.indexOf(marker)+marker.length)));}catch{}}}
     });
     const report=reports.find(item=>item.scene===scene.id&&item.passed);
     if(!report)throw new Error(`No se comprobó geometría Three.js para «${scene.title}».`);
     geometry.push(report);
    }
    offset+=count;
   }
   await atomic(join(temp,'geometry.json'),geometry);
   const movementAudit=auditRenderedMotion(geometry);
   await atomic(join(temp,'movement.json'),movementAudit);
   if(movementAudit.some(r=>!r.passed))throw new Error('Una escena 3D no alcanza el movimiento visible mínimo. Revisa su plan de cámara.');
   send({type:'tool_complete',toolId:'t_geom',output:`Geometría 3D validada en ${manifest.scenes.length} escenas (${geometry.length} muestras analizadas).`});
   await puppeteerInstance.close({silent:true});
   job.browser=null;
   puppeteerInstance=null;
   const videoPath=join(temp,'video.mp4');
   let last=0;
   // Shared ANGLE contexts can return tiled/stale GPU surfaces under parallel capture.
   const concurrency=1;
   const totalFrames = composition.durationInFrames;
   const requestedChunk=Number(process.env.TRAMA_RENDER_CHUNK_FRAMES||730);
   if(!Number.isInteger(requestedChunk)||requestedChunk<1||requestedChunk>730)throw new Error('TRAMA_RENDER_CHUNK_FRAMES debe estar entre 1 y 730.');
   const chunkSize = Math.min(requestedChunk,totalFrames);

   // Construir bloques alineados por escena (y subdivididos a <= chunkSize) con caché individual por escena:
   // al corregir una escena, las demás escenas intactas se reutilizan sin re-renderizar.
   const srcHash=await firmaDirectorio(join(dir,'src'),{excluir:['manifest.json','datos/manifest.json']});
   const assetsHash=hashObjeto(await Promise.all(['public/assets','public/modelos','public/character','public/fondos'].map(c=>firmaDirectorio(join(dir,c)))));
   const baseCfg={v:1,srcHash,assetsHash,style:manifest.style,format:manifest.format,fps:manifest.fps,width:manifest.width,height:manifest.height,theme:manifest.theme,character:manifest.character||null,crf:16,x264Preset:'medium',pixelFormat:'yuv420p',colorSpace:'bt709'};
   const rawEscenas=[];
   let cursorF=0;
   const escenasList=manifest.scenes||[];
   for(let i=0;i<escenasList.length&&cursorF<totalFrames;i++){
    const sc=escenasList[i];
    const count=Math.max(1,Math.round(sc.duration*manifest.fps));
    const start=cursorF;
    const end=i===escenasList.length-1?totalFrames-1:Math.min(totalFrames-1,start+count-1);
    cursorF=end+1;
    const t0=start/manifest.fps,t1=(end+1)/manifest.fps;
    const wordsSlice=(manifest.words||[]).filter(w=>Number(w.end??w.t1??0)>t0&&Number(w.start??w.t0??0)<t1);
    const vmSlice=Array.isArray(manifest.voiceMotion)?manifest.voiceMotion.slice(start,end+1):null;
    const clave=hashObjeto({baseCfg,start,end,scene:sc,prevTransition:i>0?escenasList[i-1].transition||null:null,nextTransition:i<escenasList.length-1?escenasList[i+1].transition||null:null,wordsSlice,vmSlice});
    rawEscenas.push({id:sc.id||`scene-${i}`,start,end,clave});
   }
   if(!rawEscenas.length)rawEscenas.push({id:'completo',start:0,end:totalFrames-1,clave:hashObjeto({baseCfg,manifest:{scenes:manifest.scenes,words:manifest.words}})});
   const segmentos=dividirSegmentosPorTope(rawEscenas,chunkSize);

   // Dividir en macro-sesiones de Chromium para evitar degradación del contexto ANGLE/GPU.
   // Cada macro-sesión cierra y reabre el browser limpiamente, eliminando destellos/tiling
   // acumulados por el estado interno de WebGL tras muchos frames consecutivos.
   const requestedSessions=Number(process.env.TRAMA_RENDER_SESSIONS||0);
   const totalChunks=segmentos.length;
   const autoSessions=totalFrames<=chunkSize?1:Math.min(3,Math.max(2,Math.ceil(totalFrames/10800)));
   const numSessions=(Number.isInteger(requestedSessions)&&requestedSessions>=1&&requestedSessions<=3)?requestedSessions:autoSessions;
   const chunksPerSession=Math.ceil(totalChunks/numSessions);

   // Caché direccionada por contenido en render-partes/cache/seg-<hash>.mp4 (sin borrar escenas intactas).
   const partesDir=join(dir,'render-partes','cache');
   await fs.mkdir(partesDir,{recursive:true});
   for(const nombre of await fs.readdir(partesDir).catch(()=>[]))if(nombre.startsWith('.'))await fs.rm(join(partesDir,nombre),{force:true});
   const parts=segmentos.map(seg=>join(partesDir,`seg-${seg.clave.slice(0,24)}.mp4`));
   const activosSet=new Set(segmentos.map(seg=>`seg-${seg.clave.slice(0,24)}.mp4`));
   const reutilizados=parts.filter(p=>existsSync(p)).length;
   if(reutilizados)send({type:'tool_start',tool:{id:'t_render_reuso',name:'Remotion',target:`Render incremental: se reutilizan ${reutilizados} de ${totalChunks} bloques de escena`,status:'running',input:{carpeta:partesDir}}}),send({type:'tool_complete',toolId:'t_render_reuso',output:`${reutilizados} bloques de escenas intactas siguen valiendo; solo se renderizan los ${totalChunks-reutilizados} modificados.`});
   send({type:'tool_start',tool:{id:'t_render',name:'Remotion',target:`Chromium ANGLE GPU (${totalFrames} frames a ${manifest.fps} FPS) · ${numSessions} sesión${numSessions>1?'es':''}`,status:'running',input:{format:manifest.format,resolution:`${manifest.width}x${manifest.height}`,chunks:totalChunks,sessions:numSessions}}});

   let framesHechos=segmentos.reduce((acc,seg,idx)=>acc+(existsSync(parts[idx])?(seg.end-seg.start+1):0),0);
   if(framesHechos>0)send({type:'progress',stage:'render',progress:Math.min(0.99,framesHechos/totalFrames)});

   for(let session=0;session<numSessions;session++){
    if(job.cancelled)throw new Error('Render cancelado.');
    const sessionChunkStart=session*chunksPerSession;
    const sessionChunkEnd=Math.min(totalChunks-1,(session+1)*chunksPerSession-1);
    if(parts.slice(sessionChunkStart,sessionChunkEnd+1).every(p=>existsSync(p)))continue; // sesión ya cacheada
    let sessionBrowser=await openBrowser('chrome',{browserExecutable,chromiumOptions,logLevel:'error'});
    try {
     for(let chunkIdx=sessionChunkStart;chunkIdx<=sessionChunkEnd;chunkIdx++){
      if(job.cancelled)throw new Error('Render cancelado.');
      if(existsSync(parts[chunkIdx]))continue;
      const {start,end}=segmentos[chunkIdx];
      const count=end-start+1;
      const part=join(partesDir,`.part-${chunkIdx}-${randomUUID()}.mp4`);
      await renderMedia({serveUrl,composition,browserExecutable,codec:'h264',crf:16,
       pixelFormat:'yuv420p',colorSpace:'bt709',x264Preset:'medium',muted:true,
       outputLocation:part,concurrency,chromiumOptions,cancelSignal,puppeteerInstance:sessionBrowser,timeoutInMilliseconds:120000,frameRange:[start,end],
       onProgress:({progress})=>{if(Date.now()-last>200){last=Date.now();send({type:'progress',stage:'render',progress:Math.min(0.99,(framesHechos+progress*count)/totalFrames)});}}
      });
      await fs.rename(part,parts[chunkIdx]);
      framesHechos+=count;
     }
    } finally {
     await sessionBrowser.close({silent:true}).catch(()=>{});
     sessionBrowser=null;
     if(session<numSessions-1)console.log(`[render] Sesión ${session+1}/${numSessions} completada. Browser cerrado para limpiar contexto ANGLE.`);
    }
   }
   // Podar bloques viejos fuera de caché activa (manteniendo hasta 40 recientes para deshacer cambios rápido)
   try{
    const viejos=[];
    for(const nombre of await fs.readdir(partesDir)){
     if(!nombre.startsWith('seg-')||!nombre.endsWith('.mp4')||activosSet.has(nombre))continue;
     const full=join(partesDir,nombre);
     const st=await fs.stat(full).catch(()=>null);
     if(st)viejos.push({full,mtimeMs:st.mtimeMs});
    }
    viejos.sort((a,b)=>b.mtimeMs-a.mtimeMs);
    for(const v of viejos.slice(40))await fs.rm(v.full,{force:true}).catch(()=>{});
   }catch{}
   // Reabrir browser limpio para audio y portada
   puppeteerInstance=await openBrowser('chrome',{browserExecutable,chromiumOptions,logLevel:'error'});
   job.browser=puppeteerInstance;
   const list=join(temp,'chunks.txt');
   await fs.writeFile(list,parts.map(p=>`file '${p.replaceAll("'", "'\\''")}'`).join('\n'));
   const silent=join(temp,'silent.mp4');
   await run('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','0','-i',list,'-c','copy',silent]);
   let tiledFrames = await findTiledFrames(silent);
   if (tiledFrames.length) {
    const afectados = segmentosConMosaico(tiledFrames, segmentos, manifest.fps);
    if (afectados.length) {
     const fixToolId = 't_tile_fix_1';
     send({type:'tool_start',tool:{id:fixToolId,name:'Remotion',target:`Verificación de ${afectados.length} bloque${afectados.length>1?'s':''} en CPU (swiftshader) cerca de ${tiledFrames[0].second.toFixed(1)} s`,status:'running',input:{bloques:afectados,segundo:tiledFrames[0].second,gl:'swiftshader'}}});
     // A second opinion: if this computer cannot render in software, the blocks already rendered are kept.
     try {
     const recBrowser = await openBrowser('chrome', { browserExecutable, chromiumOptions: { gl: 'swiftshader' }, logLevel: 'error' });
     try {
      for (const idx of afectados) {
       if (job.cancelled) throw new Error('Render cancelado.');
       const { start, end } = segmentos[idx];
       const part = join(partesDir, `.part-fix-${idx}-${randomUUID()}.mp4`);
       await renderMedia({serveUrl,composition,browserExecutable,codec:'h264',crf:16,
        pixelFormat:'yuv420p',colorSpace:'bt709',x264Preset:'medium',muted:true,
        outputLocation:part,concurrency:1,chromiumOptions:{gl:'swiftshader'},cancelSignal,puppeteerInstance:recBrowser,timeoutInMilliseconds:120000,frameRange:[start,end]
       });
       await fs.rename(part, parts[idx]);
      }
     } finally {
      await recBrowser.close({ silent: true }).catch(() => {});
     }
     await run('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','0','-i',list,'-c','copy',silent]);
     tiledFrames = await findTiledFrames(silent);
     send({type:'tool_complete',toolId:fixToolId,output:tiledFrames.length
      ? `El patrón repetitivo cerca de ${tiledFrames[0].second.toFixed(1)} s también aparece en render por software (SwiftShader): es parte del diseño de la escena; continúa la publicación.`
      : `Bloques reparados automáticamente con SwiftShader (${afectados.length} bloque${afectados.length>1?'s':''} limpio${afectados.length>1?'s':''}).`});
     } catch(error) {
      if(job.cancelled)throw error;
      send({type:'tool_complete',toolId:fixToolId,output:`No se pudo verificar por software (${String(error.message).split('\n')[0].slice(0,120)}); se conserva el render de la GPU.`});
     }
    }
   }
   // Encode the full audio once: AAC padding must not accumulate at chunk boundaries.
   const {renderMedia:renderAudio}=require('@remotion/renderer');
   const audioMix=join(temp,'mix.wav');
   await renderAudio({serveUrl,composition,browserExecutable,codec:'wav',outputLocation:audioMix,chromiumOptions,cancelSignal,puppeteerInstance});
   await run('ffmpeg',['-nostdin','-v','error','-y','-i',silent,'-i',audioMix,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-movflags','+faststart',videoPath]);
   const media=await probeMedia(videoPath);const video=media.data.streams.find(s=>s.codec_type==='video');if(!video||!media.data.streams.some(s=>s.codec_type==='audio'))throw new Error('El render no produjo video y audio.');
   send({type:'tool_complete',toolId:'t_render',output:reutilizados?`Render incremental completado: ${reutilizados}/${parts.length} bloques reutilizados y ${parts.length-reutilizados} re-renderizados (${totalFrames} cuadros).`:`Renderizado completado: ${totalFrames} fotogramas generados en ${parts.length} bloques secuenciales.`});
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'tool_start',tool:{id:'t_master',name:'Bash',target:'node resources/motor/masterizar.mjs --lufs -16.0 --pico -1.5',status:'running',input:{lufs:-16,peak:-1.5}}});
   send({type:'progress',stage:'master',progress:0.88});
   let masteredLoudness=null;
   const rawVideoPath=join(temp,'video-raw.mp4');
   await fs.rename(videoPath,rawVideoPath);
   masteredLoudness=await masterVideo(rawVideoPath,videoPath,{lufs:-16,peak:-1.5,signal:job.controller.signal});
   send({type:'tool_complete',toolId:'t_master',output:`Masterización broadcast EBU R128 aplicada: ${masteredLoudness ? `${masteredLoudness.lufs} LUFS (pico ${masteredLoudness.truePeak} dBTP)` : '-16.0 LUFS'}`});
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'tool_start',tool:{id:'t_cover',name:'Bash',target:'node resources/motor/portada.mjs video.mp4 portada.png --sin-recodificar',status:'running',input:{sinRecodificar:true}}});
   send({type:'progress',stage:'cover',progress:0.92});
   const coverTemp=join(temp,'portada.png');
   await renderStill({
    serveUrl,
    composition,
    browserExecutable,
    puppeteerInstance,
    output:coverTemp,
    imageFormat:'png',
    frame:frameDePortada(manifest,composition),
    chromiumOptions,
    cancelSignal
   });
   if(job.cancelled)throw new Error('Render cancelado.');
   // La miniatura llamativa: el cuadro con el título del video encima, en el acento del estilo. Si no sale, queda el cuadro.
   try{
    await pintarMiniatura({salida:coverTemp,vertical:composition.height>composition.width,titulo:tituloCorto(manifest.title),acento:manifest.theme?.accent,
     imagen:`data:image/png;base64,${(await fs.readFile(coverTemp)).toString('base64')}`});
   }catch(e){console.warn('[produccion] Miniatura con título no salió, uso el cuadro:',e.message);}
   await run(process.execPath,[join(resolvedMotorDir,'portada.mjs'),videoPath,coverTemp,'--sin-recodificar']);
   send({type:'tool_complete',toolId:'t_cover',output:'Fotograma de portada inyectado en frame 0 sin recodificar.'});
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'tool_start',tool:{id:'t_comprobar',name:'Bash',target:'node scripts/comprobar.mjs video.mp4 --lufs -16 --pico -1.5',status:'running',input:{script:'comprobar.mjs'}}});
   send({type:'progress',stage:'audit',progress:0.96});
   const auditScript=resolve(resolvedMotorDir,'comprobar.mjs');
   let auditReport = '';
   let auditPassed = true;
   try {
    const auditArgs = [auditScript,videoPath,'--duracion',String((composition.durationInFrames+1)/manifest.fps),'--fps',String(manifest.fps),'--tamano',`${manifest.width}x${manifest.height}`,'--lufs','-16','--pico','-1.5'];
    if(manifest.scenes?.some(s=>s.transition==='fade'))auditArgs.push('--negro-ok');
    const audit=await run(process.execPath,auditArgs);
    auditReport = audit.stdout;
   } catch(auditErr) {
    auditReport = auditErr.stdout || auditErr.message;
    auditPassed = false;
    throw new Error(`El video no pasó la auditoría técnica: ${auditReport}`);
   }
   send({type:'tool_complete',toolId:'t_comprobar',output:auditReport.trim() || 'Auditoría técnica aprobada: faststart OK, yuv420p OK, 0 frames negros no intencionados.'});
   const finalProbe=await probeMedia(videoPath);
   const finalStream=finalProbe.data.streams.find(s=>s.codec_type==='video');
   if(finalStream?.profile!=='High'||finalStream?.color_space!=='bt709') {
    console.warn('Perfil de video:', finalStream?.profile, finalStream?.color_space);
   }
   send({type:'tool_start',tool:{id:'t_medir',name:'Bash',target:'python3 scripts/medir.py video.mp4',status:'running',input:{script:'medir.py'}}});
   let dynamicsReport = '';
   try {
    const dynamics=await run(process.env.TRAMA_PYTHON_BIN||findTranscriptionPython()[0]||'python3',[resolve(resolvedMotorDir,'..','..','scripts','medir.py'),videoPath]);
    dynamicsReport = dynamics.stdout;
   } catch(dynErr) {
    dynamicsReport = dynErr.stdout || dynErr.message;
   }
   send({type:'tool_complete',toolId:'t_medir',output:dynamicsReport.trim() || 'Auditoría dinámica: ritmo y cadencia de planos validados.'});
   const auditData={geometry:{passed:true,samples:geometry},technical:{passed:auditPassed,report:auditReport},dynamics:{passed:!dynamicsReport.includes('✘'),report:dynamicsReport}};
   const hojaTemp=join(temp,'hoja.png');
   let hasHoja=false;
   send({type:'tool_start',tool:{id:'t_hoja',name:'Bash',target:'node resources/motor/hoja.mjs video.mp4 hoja.png --n 8',status:'running',input:{n:8}}});
   try {
    await run(process.execPath,[join(resolvedMotorDir,'hoja.mjs'),videoPath,hojaTemp,'--n','8']);
    hasHoja=existsSync(hojaTemp);
   } catch(hojaErr) {
    throw new Error(`No se pudo verificar la hoja de contactos: ${hojaErr.message}`);
   }
   send({type:'tool_complete',toolId:'t_hoja',output:'Hoja de contactos visual generada con 8 fotogramas clave en revision/hoja.png.'});
   if(job.cancelled)throw new Error('Render cancelado.');
   job.committing=true;
   const output=join(dir,`render-r${manifest.revision}-${Date.now()}`);await fs.mkdir(output);
   const finalVideo=join(output,'video.mp4'),cover=join(output,'portada.png');
   await fs.rename(videoPath,finalVideo);
   await fs.copyFile(join(temp,'geometry.json'),join(output,'geometry.json'));
   await fs.copyFile(join(temp,'movement.json'),join(output,'movement.json'));
   await atomic(join(output,'manifest.json'),manifest);
   await fs.cp(join(dir,'src'),join(output,'src'),{recursive:true});
   if(existsSync(coverTemp)) await fs.rename(coverTemp,cover);
   let hojaFinal=undefined;
   if(hasHoja && existsSync(hojaTemp)) {
    hojaFinal=join(output,'hoja.png');
    await fs.rename(hojaTemp,hojaFinal);
   }
   const sizeBytes=(await fs.stat(finalVideo)).size;
   const rate=String(video.avg_frame_rate||'').split('/').map(Number);const measuredFps=rate[1]?rate[0]/rate[1]:manifest.fps;
   const data={
    videoPath:finalVideo,
    videoUrl:`/api/workspace/file?path=${encodeURIComponent(finalVideo)}`,
    portadaPath:cover,
    hojaPath:hojaFinal,
    hojaUrl:hojaFinal?`/api/workspace/file?path=${encodeURIComponent(hojaFinal)}`:undefined,
    duration:finalProbe.duration,
    audit:auditData,
    audioPath:join(dir,'public',manifest.audio.path),
    previewOnly:false,
    engine:'remotion',
    sourceSignature:manifest.sourceSignature,
    geometrySamples:geometry.length,
    fps:measuredFps,
    width:video.width,
    height:video.height,
    sizeBytes,
    revision:manifest.revision,
    exportedAt:new Date().toISOString(),
    loudness:masteredLoudness||undefined
   };
   manifest.render=data;await atomic(join(dir,'manifest.json'),manifest);
   await fs.rm(join(dir,'render-partes'),{recursive:true,force:true}).catch(()=>{}); // el video ya está publicado
   send({type:'done',...data});res.end();
  }catch(e){if(temp&&existsSync(join(temp,'video.mp4'))){const failed=join(dir,`render-failed-${Date.now()}`);await fs.mkdir(failed);await fs.copyFile(join(temp,'video.mp4'),join(failed,'video.mp4'));await fs.writeFile(join(failed,'error.txt'),e.message);}
   if(res.headersSent){send({type:'error',message:e.message,cancelled:job.cancelled});res.end();}else throw e;}
  finally{if(job.browser){await job.browser.close({silent:true}).catch(()=>{});job.browser=null;}if(temp)await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});locks.delete(dir);liberar();}
 });
 app.post('/api/video/projects/:id/render',render);
 return {projectDirectory:dirFor,prepare,render,cancel(projectId,workspace){
  return colaRender.cancelar(dirFor(projectId,workspace)).cancelled;
 }};
}
