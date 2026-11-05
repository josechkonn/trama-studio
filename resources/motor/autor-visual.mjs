import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {generateModelPreviews} from './vistas-modelos.mjs';
import {compilarConAutoCorreccion, sanearSintaxisProyecto} from './saneador-sintaxis.mjs';
const execFileAsync=promisify(execFile);

function resolveUnpackedPath(relativeUrl) {
 return fileURLToPath(new URL(relativeUrl, import.meta.url)).replace(/app\.asar(?=\/|$)/, 'app.asar.unpacked');
}

function resolvePythonBin() {
 const candidates = [
  process.env.FOCAL_PYTHON_BIN,
  join(os.homedir(), '.venv', 'bin', 'python3'),
  join(os.homedir(), 'Library', 'Application Support', 'FOCAL Studio', 'python', 'venv', 'bin', 'python3'),
  '/usr/bin/python3',
  'python3'
 ];
 return candidates.find(p => p && existsSync(p)) || 'python3';
}

async function visualsHash(dir) {
 const hash=createHash('sha256');
 async function visit(folder) {
  if(!existsSync(folder))return;
  for(const entry of await fs.readdir(folder,{withFileTypes:true})) {
   const path=join(folder,entry.name);
   if(entry.isDirectory())await visit(path);
   else if(entry.isFile()){hash.update(path);hash.update(await fs.readFile(path));}
  }
 }
 await visit(join(dir,'src'));
 await visit(join(dir,'public','assets'));
 await visit(join(dir,'public','modelos'));
 return hash.digest('hex');
}

function visualPlanEntries(plan) {
 const raw=Array.isArray(plan)?plan:plan?.scenes||plan?.escenas||plan;
 return Array.isArray(raw)?raw:typeof raw==='object'&&raw!==null?Object.entries(raw).map(([id,value])=>({id,...(value&&typeof value==='object'?value:{})})):[];
}

function missingVisualScenes(entries,required) {
 const ids=new Set(entries.map(entry=>String(entry?.id??entry?.sceneId??'')));
 return required.filter(scene=>!ids.has(String(scene.id)));
}

async function renderVisualAudit({dir,manifest,round,runId}) {
 const require=createRequire(join(dir,'package.json'));
 const {bundle}=require('@remotion/bundler');
 const {selectComposition,renderStill,openBrowser}=require('@remotion/renderer');
 const auditDir=join(dir,'visual-audit',`run-${runId}`,`round-${round}`);
 await fs.mkdir(auditDir,{recursive:true});
 const serveUrl=await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(dir,'.visual-audit-bundle',`run-${runId}`,`round-${round}`)});
 const browserExecutable=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
 if(!browserExecutable)throw new Error('Hace falta Google Chrome para revisar el render de los modelos 3D.');
 const chromiumOptions={gl:'angle'};
 const browser=await openBrowser('chrome',{browserExecutable,chromiumOptions,logLevel:'error'});
 try {
  const composition=await selectComposition({serveUrl,id:'FocalVideo',browserExecutable,chromiumOptions,puppeteerInstance:browser});
  let offset=0;const frames=[];const geometry=[];
  for(const scene of manifest.scenes) {
   const count=Math.max(1,Math.round(scene.duration*manifest.fps));
   if(scene.model3d) {
    const frame=Math.min(offset+count-1,offset+Math.floor(count*.5));
    const path=join(auditDir,`${String(scene.id).replace(/[^a-z0-9_-]/gi,'_')}.png`);
    const reports=[];
    await renderStill({serveUrl,composition,browserExecutable,chromiumOptions,puppeteerInstance:browser,frame,output:path,imageFormat:'png',
     onBrowserLog:log=>{const text=String(log.text||''),marker='FOCAL_GEOMETRY ';if(text.includes(marker)){try{reports.push(JSON.parse(text.slice(text.indexOf(marker)+marker.length)));}catch{}}}
    });
    geometry.push({scene:scene.id,passed:reports.some(item=>item.scene===scene.id&&item.passed)});
    frames.push({scene:scene.id,path});
   }
   offset+=count;
  }
  const auditScript=resolveUnpackedPath('../python/procesos/auditar_render_3d.py');
  const pythonBin=resolvePythonBin();
  const {stdout}=await execFileAsync(pythonBin,[auditScript,...frames.map(item=>item.path)],{
   maxBuffer:4*1024*1024,
   env:{
    ...process.env,
    PATH:`/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin:${process.env.PATH||''}`
   }
  });
  return {dir:auditDir,frames,geometry,pixels:JSON.parse(stdout)};
 } finally { await browser.close({silent:true}).catch(()=>{}); }
}

export async function authorVisuals({dir,manifest,body,run}) {
 const required=manifest.scenes.filter(s=>s.model3d);
 if(!required.length)return;
 const planPath=join(dir,'plan-visual.json');
 const escenariosPath=join(dir,'src','Escenarios.tsx');
 let alreadyValid=false;
 if(!body?.reauthorVisuals && existsSync(join(dir,'visual-audit','approved.json')) && existsSync(planPath) && existsSync(escenariosPath)) {
  try {
   const plan=JSON.parse(await fs.readFile(planPath,'utf8'));
   const entries=visualPlanEntries(plan);
   const source=await fs.readFile(escenariosPath,'utf8');
   if(!missingVisualScenes(entries,required).length && !source.includes('Vuelve a preparar la composición') && source.includes('SceneObjects') && (source.includes('name="focal"')||source.includes("name='focal'"))) {
    alreadyValid=true;
   }
  } catch {}
 }
 if(!alreadyValid) {
  const protectedFiles=['manifest.json','src/index.tsx','src/world.tsx','src/cinematografia.mjs'];
  const originals=await Promise.all(protectedFiles.map(file=>fs.readFile(join(dir,file))));
  const hash=b=>createHash('sha256').update(b).digest('hex');
 const modelosScript=resolveUnpackedPath('../skills/modelos-3d/scripts/modelos.py');
 const pythonBin=resolvePythonBin();
 const prompt=`Construye los escenarios REALES de este episodio en Remotion + React Three Fiber.
Carpeta de trabajo: ${dir}. Lee primero manifest.json e inputs/ (investigación, capturas, medios y guion aprobado).
NO redactes otro guion, NO sintetices voz, NO cambies manifest.json, src/index.tsx ni src/world.tsx.
El guion y audio de manifest.json son los aprobados. No uses guiones de otros proyectos ni datos de memoria.
Implementa src/Escenarios.tsx exportando SceneObjects({scene,frame,fps}). Debe devolver objetos React Three Fiber (mesh/group), nunca HTML/CSS. Hay Three.js, @react-three/fiber y @remotion/three instalados.
Cada escena con model3d debe tener un escenario específico que materialice su direccion visual (scene.visual y scene.elemento3D), con geometría reconocible, materiales, luces cuando proceda y animación calculada a partir de frame/fps. Sin Math.random, relojes, requestAnimationFrame ni useFrame acumulativo.
Antes de crear cada objeto, busca en la biblioteca con ${pythonBin} -B ${modelosScript} buscar <objeto> <sinónimos> <función>. Si existe uno adecuado, usa ${pythonBin} -B ${modelosScript} usar <id> desde la carpeta de este proyecto y adapta sus props. Si casi sirve, mejóralo; crea uno nuevo solo si falta. Lee la ficha y mira la vista del modelo antes de elegirlo.
Si creas o mejoras un modelo reutilizable, sigue la skill modelos-3d: escribe su ficha, su componente Muestra y guárdalo con ${pythonBin} -B ${modelosScript} guardar. Mira la vista que genera para confirmar que se reconoce antes de entregar el escenario. Si esa biblioteca no está disponible en el entorno, deja constancia en plan-visual.json y conserva el modelo funcional en src/modelos/.
Calidad visual mínima por escena: el objeto principal se reconoce por silueta a tamaño de móvil; incluye los detalles físicos que lo distinguen, bordes biselados donde corresponda, jerarquía entre primer plano y fondo, materiales con rugosidad y metalicidad coherentes, sombras de contacto y al menos una superficie con detalle real (textura, pantalla, etiqueta o piezas modeladas). No resuelvas el protagonista como una sola caja, esfera, cilindro, moneda genérica o malla de alambre. Evita luz emisiva intensa en toda la superficie: conserva volumen, textura y contraste.
Envuelve el protagonista y sus piezas esenciales en un grupo React Three Fiber con name="focal" dentro de SceneObjects. Mantén decorado y suelo fuera de ese grupo: la cámara encuadra el protagonista, permitiendo que el entorno llene el fondo sin achicarlo. La pose inicial debe mostrar su forma más reconocible.
Puedes crear módulos en src/modelos/ y usar comun si corresponde. Puedes cargar GLB, imágenes y texturas de los recursos recolectados: copia los archivos necesarios de inputs/ a public/assets/ con nombres únicos, carga mediante staticFile y useLoader/Suspense. Si la escena ya incluye un GLB solicitado expresamente, úsalo como objeto protagonista con useLoader(GLTFLoader, staticFile('assets/...')) y <primitive object={gltf.scene} />. No inventes marcas, cifras o fuentes.
La cámara y la comprobación geométrica Box3/proyección están en world.tsx; el origen y las dimensiones deben ser finitos. No importes World desde Escenarios. Tu componente recibe la escena aprobada; selecciona combinando scene.id y palabras clave de scene.title (ej. scene.id === "..." || scene.title?.toLowerCase().includes("...")), y define siempre un escenario por defecto como fallback en lugar de lanzar un error con throw si el ID cambia al actualizar el guion.
No hagas una moneda genérica para todas las escenas. Construye el lugar, ambiente y los objetos que se describen. No sustituyas recursos reales por formas abstractas vacías. Diseña con variedad cinematográfica: iluminación dramática o ambiental según el tema, superficies texturizadas y coloca capturas, interfaces y logos recolectados sobre pantallas, paneles o elementos del escenario. Evita composiciones monótonas o genéricas.
Escribe también camera-plan.json: un objeto cuyas claves sean scene.id y valores {"moves":[{"type":"push-in"},{"type":"truck"},{"type":"pull-out"}]}. Propón aproximadamente un movimiento cada 4 segundos, en orden narrativo; tipos permitidos: push-in, pull-out, truck, orbit, rise. Alterna detalle, desplazamiento y revelación según la locución. No alternes acercamiento/alejamiento consecutivos. El motor validará y ejecutará estos movimientos, no muevas la cámara por tu cuenta. Mantén el objeto focal de tamaño constante; anima piezas secundarias, desplazamientos con propósito y cambios de estado. No simules dinamismo pulsando la escala del modelo. Compón al menos dos planos de profundidad para que el movimiento de cámara produzca paralaje. En plan-visual.json explica qué elemento se mueve, cuándo y qué frase ilustra.
Escribe plan-visual.json con una entrada por scene.id: dirección, objeto focal, detalles que lo hacen reconocible, materiales, recursos utilizados y por qué, dimensiones en metros y modelo de biblioteca buscado o reutilizado. Señala recursos faltantes y falla si son imprescindibles, sin inventarlos.
Comprueba que compila con el esbuild local. El sistema renderizará muestras reales y te las devolverá para revisión visual iterativa; no simules capturas ni declares aprobada una escena que no hayas visto.
No hay objetivo de velocidad; completa todas las escenas. Al terminar responde únicamente con un resumen de los archivos escritos.
Escenas requeridas: ${JSON.stringify(required.map(s=>({id:s.id,title:s.title,visual:s.visual,elemento3D:s.elemento3D})))}`;
 const runId=randomUUID();
 let feedback=prompt,images=[],accepted=false,lastAudit,acceptedRound=0;
 for(let round=1;round<=3;round++) {
  const sourceBeforeReview=round>1?await visualsHash(dir):null;
  const result=await run({dir,prompt:feedback,body,images});
  let modified=false;const modifiedFiles=[];
  for(const [i,file] of protectedFiles.entries())if(hash(await fs.readFile(join(dir,file)))!==hash(originals[i])){
   await fs.writeFile(join(dir,file),originals[i]);modified=true;modifiedFiles.push(file);
  }
  if(modified)console.warn(`[autor-visual] Advertencia: el agente modificó archivos protegidos (${modifiedFiles.join(', ')}); se restauraron automáticamente. Continuando producción.`);
  const require=createRequire(join(dir,'package.json'));
  await compilarConAutoCorreccion(require('esbuild'), {entryPoints:[join(dir,'src','index.tsx')],bundle:true,write:false,platform:'browser',format:'esm',loader:{'.png':'dataurl','.jpg':'dataurl','.svg':'dataurl'}}, dir);
  lastAudit=await renderVisualAudit({dir,manifest,round,runId});
  await fs.writeFile(join(lastAudit.dir,'audit.json'),JSON.stringify(lastAudit,null,2));
  const reviewerChangedCode=sourceBeforeReview!==null&&sourceBeforeReview!==await visualsHash(dir);
  if(round>1&&!reviewerChangedCode&&/VISUAL_QA\s*:\s*PASS/i.test(result?.chatText||'')&&lastAudit.pixels.passed&&lastAudit.geometry.every(item=>item.passed)) {accepted=true;acceptedRound=round;break;}
  if(round<3) {
   images=lastAudit.frames.map(item=>item.path);
   feedback=`Revisa con visión los fotogramas adjuntos del render real. El orden corresponde a estas escenas: ${JSON.stringify(lastAudit.frames.map(item=>item.scene))}. Auditoría matemática de píxeles: ${JSON.stringify(lastAudit.pixels)}. Auditoría geométrica Box3/proyección: ${JSON.stringify(lastAudit.geometry)}. Compara cada render con el objeto pedido en manifest.json: decide si se reconoce, muestra sus piezas distintivas y tiene buena escala, encuadre, luz y materiales; busca recortes, superficies vacías y artefactos. Si hay cualquier defecto, corrige src/Escenarios.tsx y los módulos necesarios, compila y responde VISUAL_QA: RETRY con los cambios. Si todos los objetos se reconocen claramente y ambas auditorías pasan, no cambies archivos y responde exactamente VISUAL_QA: PASS. No marques PASS por cumplir solo la compilación.`;
  }
 }
 if(!accepted)throw new Error(`La revisión visual 3D no aprobó todas las escenas después de tres renders iterativos. Evidencia: ${join(lastAudit.dir,'audit.json')}`);
 await fs.writeFile(join(dir,'visual-audit','approved.json'),JSON.stringify({approved:true,iterations:acceptedRound,audit:lastAudit},null,2));
 }
 let plan=JSON.parse(await fs.readFile(planPath,'utf8'));
 let entries=visualPlanEntries(plan);
 let missing=missingVisualScenes(entries,required);
 // Auto reparar solo el plan cuando los escenarios y su revisión ya están listos.
 // No repetimos renders: el problema es de cobertura documental, no visual.
 for(let attempt=0;missing.length&&attempt<2;attempt++) {
  const requested=missing.map(scene=>({id:scene.id,title:scene.title,visual:scene.visual,elemento3D:scene.elemento3D}));
  const repairPrompt=`Corrige exclusivamente el archivo plan-visual.json de esta producción. La generación y revisión visual de los escenarios ya terminó. El plan actual no cubre estas escenas aprobadas: ${JSON.stringify(requested)}. Lee manifest.json y src/Escenarios.tsx para describirlas fielmente. Conserva todas las entradas existentes y agrega una entrada por cada ID faltante, usando exactamente la propiedad "id" (no cambies ni normalices el ID). Cada entrada debe incluir dirección visual, objeto focal, detalles reconocibles, materiales, recursos usados y motivo, dimensiones aproximadas en metros y modelo de biblioteca buscado/reutilizado. No modifiques ningún otro archivo ni regeneres escenarios. Al terminar, responde solo con un resumen breve.`;
  await run({dir,prompt:repairPrompt,body,images:[]});
  plan=JSON.parse(await fs.readFile(planPath,'utf8'));
  entries=visualPlanEntries(plan);
  missing=missingVisualScenes(entries,required);
 }
 if(missing.length)throw new Error(`El plan visual no cubre todas las escenas aprobadas. IDs faltantes: ${missing.map(scene=>scene.id).join(', ')}. Se intentó completar el plan automáticamente dos veces; revisa ${planPath}.`);
 const source=await fs.readFile(join(dir,'src','Escenarios.tsx'),'utf8');
 if(source.includes('Vuelve a preparar la composición')||!source.includes('SceneObjects'))throw new Error('No se construyeron los escenarios del episodio.');
 if(!source.includes('name="focal"')&&!source.includes("name='focal'"))throw new Error('Falta el grupo focal del protagonista en Escenarios.tsx; no se puede garantizar un encuadre legible.');
 const require=createRequire(join(dir,'package.json'));
 await compilarConAutoCorreccion(require('esbuild'), {entryPoints:[join(dir,'src','index.tsx')],bundle:true,write:false,platform:'browser',format:'esm',loader:{'.png':'dataurl','.jpg':'dataurl','.svg':'dataurl'}}, dir);

 // Sincronizar modelos Three.js generados directamente a la biblioteca modelos-3d del workspace
 try {
  const srcModelosDir = join(dir, 'src', 'modelos');
  const wsModelosDir = join(dir, '..', '..', 'modelos-3d');
  if (existsSync(srcModelosDir)) {
   await fs.mkdir(wsModelosDir, {recursive: true});
   const mFiles = await fs.readdir(srcModelosDir);
   for (const mf of mFiles) {
    if (mf.endsWith('.tsx') && !mf.includes('comun')) {
     await fs.copyFile(join(srcModelosDir, mf), join(wsModelosDir, mf)).catch(() => {});
    }
   }
  }
 } catch (error) {console.warn('No se pudieron copiar modelos al workspace:',error.message);}
 try {
  const runtimeRoot=join(await fs.realpath(join(dir,'node_modules')),'..');
  const result=await generateModelPreviews({projectDir:dir,workspaceRoot:join(dir,'..','..'),runtimeRoot});
  if(result.failed.length)console.warn('[FOCAL] Vistas 3D pendientes:',result.failed);
 } catch(error) {console.warn('[FOCAL] No se pudieron generar vistas 3D:',error.message);}
}
