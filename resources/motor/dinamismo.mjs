// Auditoría de dinamismo de las escenas 3D de un proyecto TRAMA (Remotion + React Three Fiber).
// Renderiza muestras reales de cada escena con telemetría de piezas y las analiza con python/procesos/dinamismo.py.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createCameraPlan} from './cinematografia.mjs';
import {planificarPersonajes} from './personaje-encuadre.mjs';
const execFileAsync=promisify(execFile);

/** Manifest con el plan de cámara propuesto por la IA (camera-plan.json) aplicado a cada escena 3D. */
export async function manifestConCamara(dir,manifest){
 let propuestas={};
 try{propuestas=JSON.parse(await fs.readFile(join(dir,'camera-plan.json'),'utf8'));}catch{}
 const scenes=manifest.scenes.map((scene,index)=>{
  if(!scene.model3d)return scene;
  try{return {...scene,cameraPlan:createCameraPlan(scene,index,propuestas[scene.id])};}catch{return scene;}
 });
 // El personaje se recoloca con la cámara real de cada escena (lo mismo que hace la producción).
 return {...manifest,scenes:planificarPersonajes({...manifest,scenes})};
}

/** Huella de todo lo que cambia el render: src/, recursos públicos (assets, modelos, personaje, fondos) y plan de cámara. */
export async function visualsHash(dir){
 const hash=createHash('sha256');
 async function visit(folder){
  if(!existsSync(folder))return;
  for(const entry of (await fs.readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
   const path=join(folder,entry.name);
   if(entry.isDirectory())await visit(path);
   else if(entry.isFile()){hash.update(path);hash.update(await fs.readFile(path));}
  }
 }
 for(const carpeta of ['src','public/assets','public/modelos','public/character','public/fondos'])await visit(join(dir,carpeta));
 const plan=join(dir,'camera-plan.json');if(existsSync(plan)){hash.update(plan);hash.update(await fs.readFile(plan));}
 return hash.digest('hex');
}

/** Clave de una medición: mismo código, mismo manifiesto y mismos parámetros dan exactamente las mismas imágenes. */
export async function firmaRender(dir,manifest,parametros){
 const {production,updatedAt,render,...resto}=manifest;
 return createHash('sha256').update(await visualsHash(dir)).update(JSON.stringify(resto)).update(JSON.stringify(parametros)).digest('hex');
}
const cachePath=(dir,tipo)=>join(dir,'visual-audit',`cache-${tipo}.json`);
// La IA ejecuta los comprobadores y el motor mide justo después: con el código sin cambios, la medición se reutiliza.
export async function leerCache(dir,tipo,clave){
 try{const c=JSON.parse(await fs.readFile(cachePath(dir,tipo),'utf8'));if(c.clave===clave&&existsSync(c.carpeta))return c;}catch{}
 return null;
}
export async function borrarCache(dir,tipo){await fs.rm(cachePath(dir,tipo),{force:true});}
export async function guardarCache(dir,tipo,clave,carpeta,resultado){
 await fs.mkdir(join(dir,'visual-audit'),{recursive:true});
 await fs.writeFile(cachePath(dir,tipo),JSON.stringify({clave,carpeta,resultado}));
}

const unpacked=rel=>fileURLToPath(new URL(rel,import.meta.url)).replace(/app\.asar(?=\/|$)/,'app.asar.unpacked');
export const DINAMISMO_PY=unpacked('../python/procesos/dinamismo.py');

export function resolvePythonBin(){
 const candidates=[process.env.TRAMA_PYTHON_BIN,join(os.homedir(),'.venv','bin','python3'),join(os.homedir(),'Library','Application Support','TRAMA Studio','python','venv','bin','python3'),'/opt/homebrew/bin/python3','/usr/local/bin/python3','/usr/bin/python3'];
 return candidates.find(p=>p&&existsSync(p))||'python3';
}
const ENV={...process.env,PATH:`/opt/homebrew/bin:/usr/local/bin:${process.env.PATH||''}`};

async function py(args){
 try{
  const {stdout}=await execFileAsync(resolvePythonBin(),[DINAMISMO_PY,...args],{maxBuffer:16*1024*1024,env:ENV});
  return JSON.parse(stdout);
 }catch(error){
  // dinamismo.py sale con código 1 cuando la comprobación no pasa, pero igual imprime el JSON.
  if(error.stdout){try{return JSON.parse(error.stdout);}catch{}}
  throw error;
 }
}

export function browserExecutable(){
 return [process.env.TRAMA_CHROME,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(p=>p&&existsSync(p));
}

/**
 * Renderiza ~muestrasPorSeg fotogramas por segundo de cada escena 3D y mide su dinamismo.
 * Devuelve {passed, scenes:[{scene, tira, frames, pixeles, piezas, passed, issues}]}.
 */
export async function auditarDinamismo({dir,manifest,outDir,muestrasPorSeg=4,scale=.5,serveUrl,gl='angle',onProgress=()=>{}}){
 const require=createRequire(join(dir,'package.json'));
 const {bundle}=require('@remotion/bundler');
 const {selectComposition,renderFrames,openBrowser}=require('@remotion/renderer');
 const exe=browserExecutable();
 if(!exe)throw new Error('Hace falta Google Chrome para medir el dinamismo de las escenas 3D.');
 const clave=await firmaRender(dir,manifest,{tipo:'dinamismo',muestrasPorSeg,scale,gl});
 const previa=await leerCache(dir,'dinamismo',clave);
 if(previa){
  if(resolve(previa.carpeta)!==resolve(outDir)){await fs.rm(outDir,{recursive:true,force:true});await fs.cp(previa.carpeta,outDir,{recursive:true});}
  const esc=p=>JSON.stringify(p).slice(1,-1);
  return JSON.parse(JSON.stringify(previa.resultado).replaceAll(esc(previa.carpeta),esc(outDir)));
 }
 await borrarCache(dir,'dinamismo'); // la carpeta de la medición anterior se va a sobrescribir
 await fs.mkdir(outDir,{recursive:true});
 serveUrl=serveUrl||await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(outDir,'.bundle')});
 const chromiumOptions={gl};
 manifest=await manifestConCamara(dir,manifest);
 const inputProps={...manifest,telemetria:true};
 const browser=await openBrowser('chrome',{browserExecutable:exe,chromiumOptions,logLevel:'error'});
 const scenes=[];
 try{
  let composition;
  try{composition=await selectComposition({serveUrl,id:'TramaVideo',inputProps,browserExecutable:exe,chromiumOptions,puppeteerInstance:browser});}
  catch{composition=await selectComposition({serveUrl,id:'FocalVideo',inputProps,browserExecutable:exe,chromiumOptions,puppeteerInstance:browser});}
  const fps=manifest.fps;
  const paso=Math.max(1,Math.round(fps/muestrasPorSeg));
  const real=fps/paso;
  let offset=0;
  for(const scene of manifest.scenes){
   const count=Math.max(1,Math.round(scene.duration*fps));
   if(scene.model3d){
    const sid=String(scene.id).replace(/[^a-z0-9_-]/gi,'_');
    const sceneDir=join(outDir,sid);
    await fs.rm(sceneDir,{recursive:true,force:true});await fs.mkdir(sceneDir,{recursive:true});
    const telemetria=[];
    onProgress({scene:scene.id});
    await renderFrames({serveUrl,composition,inputProps,outputDir:sceneDir,imageFormat:'png',scale,concurrency:1,
     frameRange:[offset,offset+count-1],everyNthFrame:paso,browserExecutable:exe,chromiumOptions,puppeteerInstance:browser,
     onStart:()=>{},onFrameUpdate:()=>{},
     onBrowserLog:log=>{const text=String(log.text||'');const i=text.indexOf('TRAMA_MOTION ');if(i>=0)telemetria.push(text.slice(i+13));}});
    const frames=(await fs.readdir(sceneDir)).filter(f=>f.endsWith('.png')).sort().map(f=>join(sceneDir,f));
    const jsonl=join(sceneDir,'telemetria.jsonl');
    await fs.writeFile(jsonl,telemetria.join('\n'));
    const pixeles=frames.length>=3?await py(['fotogramas',...frames,'--fps',String(real)]):{passed:false,issues:['muy pocos fotogramas para medir']};
    const piezasRes=telemetria.length?await py(['telemetria',jsonl]):{passed:false,scenes:[{issues:['sin telemetría de piezas (¿world.tsx desactualizado?)']}]};
    const piezas=piezasRes.scenes?.find(s=>s.scene===scene.id)||piezasRes.scenes?.[0]||{passed:false,issues:['sin telemetría']};
    const elegidos=Array.from({length:Math.min(6,frames.length)},(_,k)=>frames[Math.round(k*(frames.length-1)/Math.max(1,Math.min(6,frames.length)-1))]);
    const tira=join(outDir,`${sid}-tira.png`);
    if(elegidos.length)await py(['tira',tira,...elegidos,'--alto','300']);
    const issues=[...(pixeles.issues||[]),...(piezas.issues||[])];
    scenes.push({scene:scene.id,tira:elegidos.length?tira:null,muestras:frames.length,pixeles,piezas,passed:!issues.length,issues});
   }
   offset+=count;
  }
 } finally {await browser.close({silent:true}).catch(()=>{});}
 const resultado={passed:scenes.every(s=>s.passed),scenes};
 await fs.writeFile(join(outDir,'dinamismo.json'),JSON.stringify(resultado,null,2));
 await guardarCache(dir,'dinamismo',clave,outDir,resultado);
 return resultado;
}
