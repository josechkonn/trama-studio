import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import { ampliarPath, appDataDir, candidatosNavegador, resolverPython, fueraDelAsar } from './plataforma.mjs';
import {join} from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {generateModelPreviews} from './vistas-modelos.mjs';
import {auditarEscena} from './auditoria-escena.mjs';
import {auditarDinamismo,manifestConCamara,visualsHash,firmaRender,leerCache,guardarCache,borrarCache} from './dinamismo.mjs';
import {compilarConAutoCorreccion, sanearSintaxisProyecto} from './saneador-sintaxis.mjs';
import {reglasEficiencia} from './eficiencia.mjs';
const execFileAsync=promisify(execFile);

function resolveUnpackedPath(relativeUrl) {
 return fueraDelAsar(fileURLToPath(new URL(relativeUrl, import.meta.url)));
}

const AUDITOR_PIXELES=resolveUnpackedPath('../python/procesos/auditar_render_3d.py');
const LIMITE_AUDITORIA_MS=15*60*1000;

/** Runs the pixel audit. A failure says what Python said: execFile's own message starts with the whole command line
 * (every image path), which the UI cuts before the reason. */
export async function auditarPixeles({pythonBin,imagenes,script=AUDITOR_PIXELES,timeout=LIMITE_AUDITORIA_MS}) {
 try {
  const {stdout}=await execFileAsync(pythonBin,[script,...imagenes],{maxBuffer:4*1024*1024,env:{...process.env,PATH:ampliarPath(process.env.PATH)},timeout});
  return JSON.parse(stdout);
 } catch(error) {
  const motivo=error.killed&&error.code!=='ERR_CHILD_PROCESS_STDIO_MAXBUFFER'?`tardó más de ${Math.max(1,Math.round(timeout/60000))} min y se detuvo.`
   :String(error.stderr||'').trim().slice(-1500)||(typeof error.code==='number'?`Python terminó con el código ${error.code}.`:error.message);
  throw new Error(`Falló la auditoría visual del render 3D: ${motivo}`,{cause:error});
 }
}

/** Fails in seconds, not after the whole render, when Python or the audit script cannot run. It runs the script with no
 * images instead of looking for the file: inside app.asar Electron sees it, but Python cannot open it. */
export const comprobarAuditoria=({pythonBin,script})=>auditarPixeles({pythonBin,script,imagenes:[],timeout:60*1000});

function visualPlanEntries(plan) {
 const raw=Array.isArray(plan)?plan:plan?.scenes||plan?.escenas||plan;
 return Array.isArray(raw)?raw:typeof raw==='object'&&raw!==null?Object.entries(raw).map(([id,value])=>({id,...(value&&typeof value==='object'?value:{})})):[];
}

function missingVisualScenes(entries,required) {
 const ids=new Set(entries.map(entry=>String(entry?.id??entry?.sceneId??'')));
 return required.filter(scene=>!ids.has(String(scene.id)));
}

async function renderVisualAudit({dir,manifest,round,runId,pythonBin}) {
 const require=createRequire(join(dir,'package.json'));
 const {bundle}=require('@remotion/bundler');
 const {selectComposition,renderStill,openBrowser}=require('@remotion/renderer');
 const auditDir=join(dir,'visual-audit',`run-${runId}`,`round-${round}`);
 await fs.mkdir(auditDir,{recursive:true});
 const serveUrl=await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(dir,'.visual-audit-bundle',`run-${runId}`,`round-${round}`)});
 const browserExecutable=candidatosNavegador().find(existsSync);
 if(!browserExecutable)throw new Error('Hace falta Google Chrome para revisar el render de los modelos 3D.');
 const chromiumOptions={gl:'angle'};
 const browser=await openBrowser('chrome',{browserExecutable,chromiumOptions,logLevel:'error'});
 try {
  const inputProps=await manifestConCamara(dir,manifest);
  // Si la IA ya midió los fondos de este mismo código (comprobar-fondos), se reutiliza esa medición.
  const claveFondos=await firmaRender(dir,manifest,{tipo:'fondos',gl:'angle'});
  const fondosPrevios=(await leerCache(dir,'fondos',claveFondos))?.resultado||null;
  if(!fondosPrevios)await borrarCache(dir,'fondos');
  const composition=await selectComposition({serveUrl,id:'TramaVideo',inputProps,browserExecutable,chromiumOptions,puppeteerInstance:browser});
  let offset=0;const frames=[];const geometry=[];const blancos=[];const especFondos=[];
  const nombre=(id,sufijo)=>join(auditDir,`${String(id).replace(/[^a-z0-9_-]/gi,'_')}${sufijo}.png`);
  const still=(frame,output,modo,extra={})=>renderStill({serveUrl,composition,inputProps:modo?{...inputProps,auditoria:{modo}}:inputProps,browserExecutable,chromiumOptions,puppeteerInstance:browser,frame,output,imageFormat:'png',...extra});
  for(const scene of manifest.scenes) {
   const count=Math.max(1,Math.round(scene.duration*manifest.fps));
   const frame=Math.min(offset+count-1,offset+Math.floor(count*.5));
   const frame2=Math.min(offset+count-1,frame+manifest.fps);
   const path=nombre(scene.id,'');
   if(scene.model3d) {
    const reports=[];const floors=new Set();
    await still(frame,path,null,{
     onBrowserLog:log=>{
      const text=String(log.text||'');
      for(const marker of ['TRAMA_GEOMETRY ','TRAMA_FLOOR ']){
       if(!text.includes(marker))continue;
       try{const data=JSON.parse(text.slice(text.indexOf(marker)+marker.length));if(marker==='TRAMA_GEOMETRY ')reports.push(data);for(const name of data.removed||data.floorsRemoved||[])floors.add(name);}catch{}
      }
     }
    });
    const own=reports.filter(item=>item.scene===scene.id);
    geometry.push({scene:scene.id,passed:own.some(item=>item.passed),meshes:Math.max(0,...own.map(item=>item.meshes||0)),floorsRemoved:[...floors]});
   } else {
    await still(frame,path,null);
   }
   frames.push({scene:scene.id,path,model3d:!!scene.model3d});
   // Motor de fondos: el mismo cuadro con el fondo solo, 1 s después, y el 3D sobre blanco/negro (máscara exacta).
   const e={scene:scene.id,claro:scene.fondo?.claro,movimiento:scene.fondo?.movimiento??.5,solo_fondo:nombre(scene.id,'.fondo'),real:path};
   if(!fondosPrevios){
    await still(frame,e.solo_fondo,'solo-fondo');
    if(frame2>frame){e.solo_fondo2=nombre(scene.id,'.fondo-1s');await still(frame2,e.solo_fondo2,'solo-fondo');}
   }
   if(scene.model3d){
    e.escena=nombre(scene.id,'.escena');e.blanco=nombre(scene.id,'.blanco');e.negro=nombre(scene.id,'.negro');
    if(!fondosPrevios){await still(frame,e.escena,'escena');await still(frame,e.negro,'negro');}
    await still(frame,e.blanco,'blanco'); // la auditoría de pisos/píxeles la necesita siempre
    blancos.push(e.blanco);
   }
   especFondos.push(e);
   offset+=count;
  }
  // El análisis en Python solo lee los PNG ya escritos: se devuelve como promesa para que corra mientras se renderiza el dinamismo.
  const analisis=(async()=>{
   // Los pisos se buscan sobre el render 3D en blanco: un fondo (horizonte, ciudad, planeta) no es un piso.
   const envPy={...process.env,PATH:ampliarPath(process.env.PATH)};
   const pixelsP=blancos.length?auditarPixeles({pythonBin,imagenes:blancos}):Promise.resolve({frames:[]});
   const fondosP=(async()=>{
    if(fondosPrevios)return fondosPrevios;
    try {
     const spec=join(auditDir,'fondos-spec.json');
     await fs.writeFile(spec,JSON.stringify({scenes:especFondos}));
     const r=await execFileAsync(pythonBin,[resolveUnpackedPath('../python/procesos/fondos.py'),spec],{maxBuffer:8*1024*1024,env:envPy,timeout:15*60*1000});
     const resultado=JSON.parse(r.stdout);
     for(const sc of resultado.scenes||[])sc.imagen=especFondos.find(e=>e.scene===sc.scene)?.real;
     await guardarCache(dir,'fondos',claveFondos,auditDir,resultado);
     return resultado;
    } catch(error) { console.warn('[autor-visual] No se pudieron comprobar los fondos:',error.message); return null; }
   })();
   const [pixels,fondos]=await Promise.all([pixelsP,fondosP]);
   return {pixels,fondos};
  })();
  analisis.catch(()=>{}); // se espera en auditar(); evita un rechazo sin manejar mientras tanto
  return {dir:auditDir,serveUrl,frames,geometry,analisis};
 } finally { await browser.close({silent:true}).catch(()=>{}); }
}

const EVALUACIONES_IA=3;
const PUNTUACION_MINIMA=8;
const MALLAS_MINIMAS=12;
const VERSION_APROBACION=3;

/** Lo que las auditorías automáticas exigen, sin depender de la opinión de la IA. */
function defectosAutomaticos(audit) {
 const out=[];
 if(!audit)return ['no hay render auditado'];
 for(const frame of audit.pixels?.frames||[])for(const issue of frame.issues||[])out.push(`${String(frame.image).split('/').pop()}: ${issue}`);
 for(const item of audit.geometry||[]) {
  if(!item.passed)out.push(`${item.scene}: la comprobación geométrica Box3/proyección no pasó`);
  if(item.floorsRemoved?.length)out.push(`${item.scene}: tiene pisos/planos de base (${item.floorsRemoved.join(', ')}); el motor los ocultó, elimínalos del código`);
  if(item.meshes&&item.meshes<MALLAS_MINIMAS)out.push(`${item.scene}: solo ${item.meshes} mallas; el mínimo para un protagonista detallado es ${MALLAS_MINIMAS}`);
 }
 return out;
}

async function leerEvaluacion(dir,ronda) {
 const path=join(dir,'visual-audit',`evaluacion-ronda-${ronda}.json`);
 if(!existsSync(path))return null;
 try{return JSON.parse(await fs.readFile(path,'utf8'));}catch{return {invalida:true};}
}

/** Puntuaciones por debajo del mínimo en la evaluación escrita por la IA. */
function puntuacionesBajas(evaluacion) {
 if(!evaluacion||evaluacion.invalida||!Array.isArray(evaluacion.escenas))return [];
 const bajas=[];
 for(const escena of evaluacion.escenas)for(const clave of ['reconocible','detalle','materiales','encuadre','limpieza','dinamismo','fondo']){
  const valor=Number(escena?.[clave]);
  if(Number.isFinite(valor)&&valor<PUNTUACION_MINIMA)bajas.push(`${escena.id}.${clave}=${valor}`);
 }
 return bajas;
}

/** Acepta las formas habituales de nombrar el grupo: name="focal", name={'focal'}, name: "focal", etc. */
export function tieneGrupoFocal(source) {
 return /\bname\s*(=\s*\{?\s*|:\s*)(["'`])focal\2/.test(source);
}

/** El grupo focal puede estar en Escenarios.tsx o dentro de un modelo de src/modelos/: world.tsx lo busca por nombre en el árbol. */
async function proyectoTieneFocal(dir) {
 const archivos=[join(dir,'src','Escenarios.tsx')];
 const modelos=join(dir,'src','modelos');
 if(existsSync(modelos))for(const f of await fs.readdir(modelos))if(/\.(tsx|ts|jsx|js)$/.test(f))archivos.push(join(modelos,f));
 for(const f of archivos)if(tieneGrupoFocal(await fs.readFile(f,'utf8').catch(()=>'')))return true;
 return false;
}

export async function authorVisuals({dir,manifest,body,run,estiloSeccion='',pythonBin=resolverPython()}) {
 const required=manifest.scenes.filter(s=>s.model3d);
 if(!required.length)return;
 const planPath=join(dir,'plan-visual.json');
 const escenariosPath=join(dir,'src','Escenarios.tsx');
 let alreadyValid=false;
 if(!body?.reauthorVisuals && existsSync(join(dir,'visual-audit','approved.json')) && existsSync(planPath) && existsSync(escenariosPath)) {
  try {
   // Aprobaciones anteriores a la regla anti-piso y a las 3 evaluaciones no valen: se rehace.
   const aprobado=JSON.parse(await fs.readFile(join(dir,'visual-audit','approved.json'),'utf8'));
   if((aprobado.version||1)<VERSION_APROBACION)throw new Error('aprobación antigua');
   const plan=JSON.parse(await fs.readFile(planPath,'utf8'));
   const entries=visualPlanEntries(plan);
   const source=await fs.readFile(escenariosPath,'utf8');
   if(!missingVisualScenes(entries,required).length && !source.includes('Vuelve a preparar la composición') && source.includes('SceneObjects')) {
    // Un grupo focal ausente no invalida la aprobación: se repara abajo sin rehacer los escenarios.
    alreadyValid=true;
   }
  } catch {}
 }
 if(!alreadyValid) {
  await comprobarAuditoria({pythonBin});
  const protectedFiles=['manifest.json','src/index.tsx','src/world.tsx','src/cinematografia.mjs','src/encuadre-escena.mjs','src/coreografia.tsx','src/fondos-kit.tsx','src/fondos-catalogo.mjs'];
  const originals=await Promise.all(protectedFiles.map(file=>fs.readFile(join(dir,file))));
  const hash=b=>createHash('sha256').update(b).digest('hex');
 const modelosScript=resolveUnpackedPath('../skills/modelos-3d/scripts/modelos.py');
 const skillDetalle=resolveUnpackedPath('../skills/modelado-threejs-detallado/SKILL.md');
 const skillBiblioteca=resolveUnpackedPath('../skills/modelos-3d/SKILL.md');
 const modeloReferencia=resolveUnpackedPath('../skills/modelos-3d/modelos/reloj-despertador/reloj-despertador.tsx');
 const skillCoreografia=resolveUnpackedPath('../skills/coreografia-3d-dinamica/SKILL.md');
 const comprobador=resolveUnpackedPath('./comprobar-dinamismo.mjs');
 const comprobadorEscena=resolveUnpackedPath('./comprobar-escena.mjs');
 const skillFondos=resolveUnpackedPath('../skills/fondos-de-escena/SKILL.md');
 const comprobadorFondos=resolveUnpackedPath('./comprobar-fondos.mjs');
 // Resumen del manifiesto para la IA: todo lo que decide el escenario, sin la envolvente de voz (voiceMotion)
 // ni las palabras globales, que van repartidas por escena con su segundo dentro de la escena.
 const escenasIa=join(dir,'escenas-ia.json');
 {
  const {voiceMotion,words=[],inputs,scenes,...resto}=manifest;
  let offset=0;
  const escenas=scenes.map(scene=>{
   const inicio=offset/manifest.fps;offset+=Math.max(1,Math.round(scene.duration*manifest.fps));const fin=offset/manifest.fps;
   return {...scene,inicio,palabras:words.filter(w=>w.start>=inicio&&w.start<fin).map(w=>({t:+(w.start-inicio).toFixed(2),palabra:w.text}))};
  });
  await fs.writeFile(escenasIa,JSON.stringify({...resto,scenes:escenas},null,1));
 }
 // Cada preparación copia sus recursos en inputs/<marca de tiempo>; las anteriores son de intentos viejos.
 const entradas=existsSync(join(dir,'inputs'))?(await fs.readdir(join(dir,'inputs'))).filter(n=>/^\d+$/.test(n)).sort((a,b)=>Number(a)-Number(b)).pop():null;
 const entradasDir=entradas?join(dir,'inputs',entradas):join(dir,'inputs');
 const eficiencia=await reglasEficiencia({model:body?.model,rol:'visual3d'});
 const reglasDuras=`REGLAS DURAS DEL MOTOR (se verifican automáticamente en cada render):
- CERO PISOS: no crees suelos, pisos, losas, tarimas, pedestales anchos, planeGeometry horizontales, gridHelper ni cajas planas grandes debajo del objeto, de ningún color (y menos negros). El motor ya pone una sombra de contacto transparente y la luz principal; tú solo pon castShadow en las piezas. Un piso detectado invalida la ronda.
- El FONDO no va en la escena 3D: nada de <color attach="background">, cúpulas, esferas de cielo ni paredes detrás en Escenarios.tsx. El fondo se programa aparte en src/Fondos.tsx (motor de fondos) y se dibuja detrás del lienzo 3D transparente.
- FONDO DE CADA ESCENA: el objeto se despega del fondo (contraste ΔE/ΔL medido en su contorno), el fondo detrás del objeto y en la franja de subtítulos no está cargado, su luminancia coincide con la declarada (claro/oscuro decide el color de los textos) y se mueve sin robar atención. Se mide en cada render.
- Cada protagonista: mínimo ${MALLAS_MINIMAS} mallas, 3 materiales distintos, biseles visibles y al menos una superficie con información (CanvasTexture, pantalla, etiqueta). Nada de negro puro en superficies grandes.
- DINAMISMO: algo cambia de forma visible al menos cada 0.5-1 s, sincronizado con las palabras (momento(scene,'palabra')). Ningún tramo quieto de más de 1.5 s. Las PIEZAS se mueven (giran, se separan, salen, se rompen, se cortan), no solo la cámara. Usa src/coreografia.tsx (Fractura, Tornillo, Explosionado, CorteTransversal, FlujoParticulas, Chispas, Etiqueta3D, claves/anim/tramo). Pon name a cada pieza que se mueva o a la que apunte la cámara.`;
 // El estilo del creador (si lo hay) va primero: dirige el aspecto; las reglas duras de abajo quedan como restricciones técnicas.
 const frenteEstilo=String(estiloSeccion||'').trim()?`${String(estiloSeccion).trim()}\n\n`:'';
 const prompt=`${frenteEstilo}Construye los escenarios REALES de este episodio en Remotion + React Three Fiber.
Carpeta de trabajo: ${dir}.
ANTES DE ESCRIBIR CÓDIGO lee completas, con read_file, estas skills y aplícalas al pie de la letra:
1. ${skillDetalle} (cómo modelar con detalle, materiales, prohibición de pisos y protocolo de evaluación).
2. ${skillCoreografia} (coreografía dinámica: roturas, desarmado, vistas explosionadas, cortes, flujos, ritmo por palabra y cámara por golpes).
3. ${skillBiblioteca} (biblioteca reutilizable de modelos).
4. ${modeloReferencia} (modelo de referencia: ese es el nivel mínimo de detalle esperado).
5. ${join(dir,'src','coreografia.tsx')} (la API de coreografía que ya está en el proyecto; impórtala desde './coreografia').
6. ${skillFondos} (motor de fondos: cómo decidir y programar el fondo de cada escena) y ${join(dir,'src','fondos-kit.tsx')} (piezas de fondo disponibles).
${reglasDuras}
Lee después ${escenasIa} (el manifest.json resumido para ti: escenas, fondos, personaje y las palabras de cada escena con su segundo en scene.palabras; no leas manifest.json, pesa mucho por la envolvente de la voz) y ${entradasDir} (investigación, capturas, medios y guion aprobado de ESTA preparación; ignora las demás carpetas de inputs/, son intentos anteriores).
${eficiencia}
NO redactes otro guion, NO sintetices voz, NO cambies manifest.json, src/index.tsx, src/world.tsx, src/coreografia.tsx, src/cinematografia.mjs, src/fondos-kit.tsx ni src/fondos-catalogo.mjs.
El guion y audio de manifest.json son los aprobados. No uses guiones de otros proyectos ni datos de memoria.
Implementa src/Escenarios.tsx exportando SceneObjects({scene,frame,fps}). Debe devolver objetos React Three Fiber (mesh/group), nunca HTML/CSS. Hay Three.js, @react-three/fiber y @remotion/three instalados.
Cada escena con model3d debe tener un escenario específico que materialice su direccion visual (scene.visual y scene.elemento3D), con geometría reconocible, materiales, luces cuando proceda y animación calculada a partir de frame/fps. Sin Math.random, relojes, requestAnimationFrame ni useFrame acumulativo.
Antes de crear cada objeto, busca en la biblioteca con ${pythonBin} -B ${modelosScript} buscar <objeto> <sinónimos> <función>. Si existe uno adecuado, usa ${pythonBin} -B ${modelosScript} usar <id> desde la carpeta de este proyecto y adapta sus props. Si casi sirve, mejóralo; crea uno nuevo solo si falta. Lee la ficha y mira la vista del modelo antes de elegirlo.
Si creas o mejoras un modelo reutilizable, sigue la skill modelos-3d: escribe su ficha, su componente Muestra y guárdalo con ${pythonBin} -B ${modelosScript} guardar. Mira la vista que genera para confirmar que se reconoce antes de entregar el escenario. Si esa biblioteca no está disponible en el entorno, deja constancia en plan-visual.json y conserva el modelo funcional en src/modelos/.
Calidad visual mínima por escena: el objeto principal se reconoce por silueta a tamaño de móvil; incluye los 5-10 detalles físicos que lo distinguen (puertos, tornillos, rejillas, juntas, botones, etiquetas, cables), bordes biselados (RoundedBoxGeometry, ExtrudeGeometry con bevel, LatheGeometry para perfiles torneados), jerarquía entre primer plano y contexto, materiales physical/standard con rugosidad y metalicidad coherentes y al menos una superficie con detalle real (CanvasTexture, pantalla, etiqueta o piezas modeladas). No resuelvas el protagonista como una sola caja, esfera, cilindro, moneda genérica o malla de alambre. Evita luz emisiva intensa en toda la superficie: conserva volumen, textura y contraste.
Envuelve el protagonista y sus piezas esenciales en un grupo React Three Fiber con name="focal" dentro de SceneObjects. El decorado secundario (objetos con forma, nunca planos de piso ni de fondo) va fuera de ese grupo. La pose inicial debe mostrar su forma más reconocible (3/4 frontal, ligeramente desde arriba).
Puedes crear módulos en src/modelos/ y usar comun si corresponde. Puedes cargar GLB, imágenes y texturas de los recursos recolectados: copia los archivos necesarios de inputs/ a public/assets/ con nombres únicos, carga mediante staticFile y useLoader/Suspense. Si la escena ya incluye un GLB solicitado expresamente, úsalo como objeto protagonista con useLoader(GLTFLoader, staticFile('assets/...')) y <primitive object={gltf.scene} />. No inventes marcas, cifras o fuentes.
La cámara y la comprobación geométrica Box3/proyección están en world.tsx; el origen y las dimensiones deben ser finitos. No importes World desde Escenarios. Tu componente recibe la escena aprobada; selecciona combinando scene.id y palabras clave de scene.title (ej. scene.id === "..." || scene.title?.toLowerCase().includes("...")), y define siempre un escenario por defecto como fallback en lugar de lanzar un error con throw si el ID cambia al actualizar el guion.
No hagas una moneda genérica para todas las escenas. Construye el lugar, ambiente y los objetos que se describen. No sustituyas recursos reales por formas abstractas vacías. Diseña con variedad cinematográfica: iluminación dramática o ambiental según el tema, superficies texturizadas y coloca capturas, interfaces y logos recolectados sobre pantallas, paneles o elementos del escenario. Evita composiciones monótonas o genéricas.
Escribe también camera-plan.json: un objeto cuyas claves sean scene.id y valores {"moves":[{"type":"macro","target":"conector","duration":1.2},{"type":"reveal","duration":1},{"type":"whip","duration":.3},{"type":"vuelta","duration":1.6}]}. Cada movimiento es un golpe de ritmo de 0.3 a 2.5 s alineado con la locución (usa los tiempos de scene.palabras). Tipos: push-in, pull-out, truck, orbit, rise, tilt, macro (primerísimo plano, EXIGE "target" = name de una pieza), reveal (aleja y muestra todo), whip (barrido rápido, 0.25-0.4 s, para cambiar de idea), dolly-through (la cámara entra en el objeto; solo como ÚLTIMO golpe de la escena, antes del corte), vuelta (órbita amplia de ~90°). El motor ejecuta la cámara: no la muevas tú. ENFOQUE: en cada golpe "target" es lo importante en ese momento (la pieza de la que habla la voz en ese segundo); el motor garantiza que ese target se vea entero y aleja la cámara si el zoom lo recortaría. Sin target, lo importante es el objeto completo y también se verá entero. Por eso: pon target en todo push-in/macro que hable de una pieza concreta, usa exactamente el name de una pieza existente (un name inexistente se informa como error) y no encadenes zooms sin motivo. RÓTULOS: usa <Etiqueta3D> solo para nombrar piezas visibles; el motor los separa si se montan y los aparta del personaje y los subtítulos, pero no pongas más de 3-4 a la vez. No simules dinamismo pulsando la escala del protagonista; el dinamismo lo dan las piezas que se mueven y los cambios de estado. Compón al menos dos planos de profundidad para que haya paralaje. En plan-visual.json lista, por escena, la secuencia de golpes: segundo, palabra, qué pieza hace qué y qué movimiento de cámara la acompaña.
FONDOS: programa en src/Fondos.tsx (export const fondos = {'<scene.id>': Componente}) el fondo de CADA escena del video, no solo las 3D. Parte de scene.fondo en escenas-ia.json (descripcion, paleta, movimiento, foco, claro, sombra: lo decidió el guion) y hazlo realidad con tu propio criterio: puedes combinar piezas de './fondos-kit' o dibujar lo que la escena pida con SVG/CSS (el espacio si habla de un satélite, el fondo marino si habla de un cable submarino, una textura o un plano liso si la escena es abstracta). Elige los colores del fondo pensando en los del objeto 3D que construiste: debe despegarse (halo o contraluz detrás del objeto si hace falta) y dejar despejadas la zona del objeto y la franja de subtítulos. Mantén claro/oscuro tal como está declarado en scene.fondo.claro (de eso depende el color de los textos). Todo depende de frame; sin Math.random. Si una escena queda fuera, el motor dibuja un respaldo genérico.
Escenas del video y su fondo decidido: ${JSON.stringify(manifest.scenes.map(s=>({id:s.id,title:s.title,model3d:!!s.model3d,fondo:s.fondo&&{descripcion:s.fondo.descripcion,paleta:s.fondo.paleta,movimiento:s.fondo.movimiento,claro:s.fondo.claro,sombra:s.fondo.sombra,motivo:s.fondo.motivo}})))}.
Para medir tus fondos antes de entregar ejecuta node ${comprobadorFondos} ${dir} (renderiza cada escena con y sin fondo y mide contraste, ruido, legibilidad y movimiento).
Escribe plan-visual.json con una entrada por scene.id: dirección, objeto focal, detalles que lo hacen reconocible, materiales, recursos utilizados y por qué, dimensiones en metros y modelo de biblioteca buscado o reutilizado. Señala recursos faltantes y falla si son imprescindibles, sin inventarlos.
Comprueba que compila con el esbuild local. Si quieres medir tú mismo el ritmo antes de entregar, ejecuta node ${comprobador} ${dir} (renderiza muestras y mide dinamismo de píxeles y piezas). Para la composición ejecuta node ${comprobadorEscena} ${dir} (o --estatico para solo revisar planes): mide si lo enfocado se ve entero, si los rótulos 3D se montan, si el personaje tapa el foco y si el fondo deja barras en los bordes. El sistema renderizará muestras reales y te las devolverá para revisión visual iterativa; no simules capturas ni declares aprobada una escena que no hayas visto.
No hay objetivo de velocidad; completa todas las escenas. Al terminar responde únicamente con un resumen de los archivos escritos.
Escenas requeridas: ${JSON.stringify(required.map(s=>({id:s.id,title:s.title,visual:s.visual,elemento3D:s.elemento3D})))}`;
 const runId=randomUUID();
 const require=createRequire(join(dir,'package.json'));
 const restaurarProtegidos=async()=>{
  const modifiedFiles=[];
  for(const [i,file] of protectedFiles.entries())if(hash(await fs.readFile(join(dir,file)))!==hash(originals[i])){
   await fs.writeFile(join(dir,file),originals[i]);modifiedFiles.push(file);
  }
  if(modifiedFiles.length)console.warn(`[autor-visual] El agente modificó archivos protegidos (${modifiedFiles.join(', ')}); se restauraron automáticamente.`);
 };
 const compilar=()=>compilarConAutoCorreccion(require('esbuild'), {entryPoints:[join(dir,'src','index.tsx')],bundle:true,write:false,platform:'browser',format:'esm',loader:{'.png':'dataurl','.jpg':'dataurl','.svg':'dataurl'}}, dir);
 // Lo que determina el render auditado: el código visual y las escenas (tiempos, personaje, fondos).
 const firmaAuditada=async()=>hash(Buffer.from(await visualsHash(dir)+JSON.stringify(manifest.scenes)));
 const auditar=async round=>{
  const hashAuditado=await firmaAuditada();
  const {analisis,...audit}=await renderVisualAudit({dir,manifest,round,runId,pythonBin});
  const [resultado,dinamismo]=await Promise.all([
   analisis,
   auditarDinamismo({dir,manifest,outDir:join(audit.dir,'dinamismo'),serveUrl:audit.serveUrl}).catch(error=>{console.warn('[autor-visual] No se pudo medir el dinamismo:',error.message);return null;})
  ]);
  Object.assign(audit,resultado,{hash:hashAuditado});
  audit.defectos=defectosAutomaticos(audit);
  audit.dinamismo=dinamismo;
  audit.dinamismoIssues=(dinamismo?.scenes||[]).flatMap(sc=>sc.issues.map(issue=>`${sc.scene}: ${issue}`));
  audit.fondoIssues=(audit.fondos?.scenes||[]).flatMap(sc=>sc.issues.map(issue=>`${sc.scene}: fondo: ${issue}`));
  // Composición: zoom que esconde lo importante, rótulos montados, barras en los bordes, personaje encima del foco.
  audit.escena=await auditarEscena({dir,manifest,outDir:join(audit.dir,'escena'),serveUrl:audit.serveUrl}).catch(error=>{console.warn('[autor-visual] No se pudo comprobar la composición:',error.message);return null;});
  // Personaje y poses los coloca el motor: se informan, pero solo bloquea lo que la IA puede corregir.
  audit.escenaIssues=(audit.escena?.scenes||[]).flatMap(sc=>sc.issues.filter(i=>!/^(personaje|poses):/.test(i)).map(issue=>`${sc.scene}: ${issue}`));
  await fs.writeFile(join(audit.dir,'audit.json'),JSON.stringify(audit,null,2));
  return audit;
 };

 // Progreso por ronda: un reintento retoma la última ronda terminada en vez de reconstruir desde cero.
 await fs.mkdir(join(dir,'visual-audit'),{recursive:true});
 const progresoPath=join(dir,'visual-audit','progreso.json');
 const guardarProgreso=(ronda,historial,audit)=>fs.writeFile(progresoPath,JSON.stringify({firma:manifest.sourceSignature,ronda,historial,audit:join(audit.dir,'audit.json')},null,2));
 const escenariosPrevios=existsSync(escenariosPath)&&(s=>s.includes('SceneObjects')&&!s.includes('Vuelve a preparar la composición'))(await fs.readFile(escenariosPath,'utf8'));
 let progreso=null;
 if(body?.reauthorVisuals)await fs.rm(progresoPath,{force:true});
 else if(escenariosPrevios&&existsSync(progresoPath)) {
  try {const p=JSON.parse(await fs.readFile(progresoPath,'utf8'));if(p.firma===manifest.sourceSignature&&Number.isInteger(p.ronda))progreso=p;} catch {}
 }
 let lastAudit=null;
 if(progreso) {
  try {
   // La auditoría guardada solo vale si describe exactamente el código actual y sus imágenes siguen ahí.
   const previa=JSON.parse(await fs.readFile(progreso.audit,'utf8'));
   const imagenes=[...previa.frames.map(f=>f.path),...(previa.dinamismo?.scenes||[]).map(sc=>sc.tira).filter(Boolean)];
   if(previa.hash===await firmaAuditada()&&imagenes.every(path=>existsSync(path)))lastAudit=previa;
  } catch {}
  await restaurarProtegidos();
  if(!lastAudit){await compilar();lastAudit=await auditar(progreso.ronda);}
  console.log(`[autor-visual] Se retoma la revisión visual tras la ronda ${progreso.ronda}.`);
 } else {
  // Ronda 0: construcción de los escenarios (completando lo que un intento cortado ya dejó escrito).
  const continuar=escenariosPrevios&&!body?.reauthorVisuals?`\nYA HAY TRABAJO DE UN INTENTO ANTERIOR INTERRUMPIDO en src/Escenarios.tsx, src/Fondos.tsx, src/modelos/, camera-plan.json y plan-visual.json. Léelo primero: conserva lo que ya cumple todo lo anterior, corrige lo que no y completa lo que falte, en lugar de empezar de cero.`:'';
  await run({dir,prompt:prompt+continuar,body,images:[],etapa:'construccion'});
  await restaurarProtegidos();
  await compilar();
  lastAudit=await auditar(0);
  await guardarProgreso(0,[],lastAudit);
 }

 // Rondas 1..3: la IA MIRA el render real, puntúa, corrige; cada corrección se vuelve a renderizar
 // para que la siguiente ronda evalúe el resultado nuevo (nunca se aprueba código que nadie ha visto).
 const historial=progreso?.historial||[];
 let accepted=false,acceptedRound=0,aprobadoPor='';
 for(let ronda=(progreso?.ronda||0)+1;ronda<=EVALUACIONES_IA;ronda++) {
  await fs.rm(join(dir,'visual-audit',`evaluacion-ronda-${ronda}.json`),{force:true}).catch(()=>{});
  const defectos=lastAudit.defectos;
  const ultima=ronda===EVALUACIONES_IA;
  const feedback=`RONDA DE EVALUACIÓN VISUAL ${ronda} de ${EVALUACIONES_IA}.
Antes de nada vuelve a leer ${skillDetalle} (sección 3, protocolo de evaluación) si no la tienes presente. Las escenas están en ${escenasIa}.
${reglasDuras}
${eficiencia}
Se adjuntan los fotogramas del render REAL actual (fondo + 3D + textos + personaje), en este orden de escenas: ${JSON.stringify(lastAudit.frames.map(item=>item.scene))}.
Escenas pedidas: ${JSON.stringify(required.map(s=>({id:s.id,title:s.title,visual:s.visual,elemento3D:s.elemento3D})))}.
Auditoría de píxeles: ${JSON.stringify(lastAudit.pixels)}.
Auditoría geométrica (mallas por escena y pisos detectados): ${JSON.stringify(lastAudit.geometry)}.
Defectos automáticos que BLOQUEAN la aprobación: ${defectos.length?JSON.stringify(defectos):'ninguno'}.
Dinamismo medido (4 muestras/s, píxeles + telemetría de piezas): ${JSON.stringify((lastAudit.dinamismo?.scenes||[]).map(sc=>({scene:sc.scene,actividad:sc.pixeles?.actividadMedia,tramoMuertoMax:sc.pixeles?.tramoMuertoMax,golpesPorSegundo:sc.pixeles?.golpesPorSegundo,piezasMoviles:sc.piezas?.piezasMoviles,piezas:sc.piezas?.piezas,giroMax:sc.piezas?.giroMaxGrados,separacionMax:sc.piezas?.separacionMaxRadios,camara:sc.piezas?.tiposCamara})))}.
Fondos medidos por escena (contraste del objeto ΔE/ΔL y % de contorno fundido, ruido detrás del objeto vs detalle del objeto, ruido/varianza en la franja de subtítulos, luminancia L*, movimiento en 1 s): ${JSON.stringify((lastAudit.fondos?.scenes||[]).map(sc=>({scene:sc.scene,...sc.metricas,avisos:sc.warnings})))}.
Problemas de FONDO que BLOQUEAN el PASS (se corrigen en src/Fondos.tsx): ${lastAudit.fondoIssues?.length?JSON.stringify(lastAudit.fondoIssues):'ninguno'}.
Problemas de dinamismo que BLOQUEAN el PASS: ${lastAudit.dinamismoIssues?.length?JSON.stringify(lastAudit.dinamismoIssues):'ninguno'}.
Problemas de COMPOSICIÓN que BLOQUEAN el PASS (cámara → camera-plan.json y names de piezas; rótulos → posiciones/cantidad de Etiqueta3D en src/Escenarios.tsx; bordes → src/Fondos.tsx no debe desplazar su capa base sin cubrir todo el cuadro): ${lastAudit.escenaIssues?.length?JSON.stringify(lastAudit.escenaIssues):'ninguno'}.
Personaje y poses (los coloca el motor; solo informativo): ${JSON.stringify((lastAudit.escena?.scenes||[]).filter(sc=>sc.personaje||sc.poses).map(sc=>({scene:sc.scene,recorrido:sc.personaje?.recorrido,poses:sc.poses?.poses})))}.
Además de un fotograma por escena se adjuntan tiras de contacto (6 momentos de cada escena, de izquierda a derecha) en este orden: ${JSON.stringify((lastAudit.dinamismo?.scenes||[]).filter(sc=>sc.tira).map(sc=>sc.scene))}. Úsalas para juzgar el movimiento.
Historial de rondas anteriores (no repitas errores ni deshagas mejoras): ${historial.length?JSON.stringify(historial):'esta es la primera evaluación'}.
Tareas:
1. Mira cada imagen y puntúa cada escena de 0 a 10 en reconocible, detalle, materiales, encuadre, limpieza (sin pisos/planos de base, sin fondo añadido, sin artefactos) dinamismo (golpes visibles al ritmo de la voz, piezas que giran/se separan/salen, cámara variada; mira las tiras) y fondo (cuenta el lugar o la idea de la escena, el objeto se despega de él, no estorba los textos, se mueve con sentido).
2. Escribe ${join(dir,'visual-audit',`evaluacion-ronda-${ronda}.json`)} con {"ronda":${ronda},"escenas":[{"id","reconocible","detalle","materiales","encuadre","limpieza","dinamismo","fondo","defectos":[],"cambios":[]}],"veredicto":"PASS"|"RETRY"}.
3. Si alguna puntuación es menor que ${PUNTUACION_MINIMA}, hay defectos automáticos, problemas de fondo o de dinamismo: corrige src/Escenarios.tsx, src/modelos/*, src/Fondos.tsx y camera-plan.json (elimina cualquier piso; añade piezas distintivas, biseles, texturas, materiales; añade golpes de coreografía donde haya tramos muertos), compila y termina con VISUAL_QA: RETRY.${ultima?' Es la última ronda: haz las correcciones completas; el motor volverá a renderizar y solo aceptará el resultado si las auditorías automáticas pasan.':''}
4. Solo si todas las puntuaciones son ≥ ${PUNTUACION_MINIMA} y no hay defectos automáticos ni problemas de fondo ni de dinamismo: no toques ningún archivo de código y termina exactamente con VISUAL_QA: PASS.
No marques PASS por compilar ni sobre una imagen que no hayas mirado.`;
  const antes=await visualsHash(dir);
  const imagenes=[...lastAudit.frames.map(item=>item.path),...(lastAudit.dinamismo?.scenes||[]).map(sc=>sc.tira).filter(Boolean)];
  const result=await run({dir,prompt:feedback,body,images:imagenes,etapa:`ronda-${ronda}`});
  await restaurarProtegidos();
  const cambioCodigo=antes!==await visualsHash(dir);
  const evaluacion=await leerEvaluacion(dir,ronda);
  const bajas=puntuacionesBajas(evaluacion);
  const dijoPass=/VISUAL_QA\s*:\s*PASS/i.test(result?.chatText||'');
  historial.push({ronda,veredicto:dijoPass?'PASS':'RETRY',cambioCodigo,puntuacionesBajas:bajas,defectosAutomaticos:defectos,dinamismo:lastAudit.dinamismoIssues||[],fondos:lastAudit.fondoIssues||[],composicion:lastAudit.escenaIssues||[],
   escenas:(evaluacion?.escenas||[]).map(e=>({id:e.id,defectos:e.defectos,cambios:e.cambios})),
   resumen:String(result?.chatText||'').slice(-1200)});
  const dinamismoPendiente=lastAudit.dinamismoIssues||[];
  const fondoPendiente=[...(lastAudit.fondoIssues||[]),...(lastAudit.escenaIssues||[])];
  if(dijoPass&&!cambioCodigo&&!defectos.length&&!bajas.length&&!dinamismoPendiente.length&&!fondoPendiente.length) {accepted=true;acceptedRound=ronda;aprobadoPor='ia+auditorias';break;}
  if(dijoPass&&(defectos.length||bajas.length||dinamismoPendiente.length||fondoPendiente.length))console.warn(`[autor-visual] Ronda ${ronda}: la IA dijo PASS pero hay defectos (${[...defectos,...bajas,...dinamismoPendiente,...fondoPendiente].join('; ')}). Se exige otra corrección.`);
  if(cambioCodigo) {
   await compilar();
   lastAudit=await auditar(ronda);
  }
  await guardarProgreso(ronda,historial,lastAudit);
 }
 // Tras la 3.ª corrección no queda ronda de IA: se acepta solo si el render nuevo supera las auditorías automáticas.
 if(!accepted&&!lastAudit.defectos.length) {
  accepted=true;acceptedRound=EVALUACIONES_IA;aprobadoPor='auditorias-tras-3-evaluaciones';
  console.warn(`[autor-visual] Las 3 evaluaciones de IA no dieron PASS explícito; el render final supera las auditorías de geometría/píxeles y se acepta con observaciones${lastAudit.dinamismoIssues?.length?` (dinamismo pendiente: ${lastAudit.dinamismoIssues.join(' | ')})`:''}${lastAudit.fondoIssues?.length?` (fondos pendientes: ${lastAudit.fondoIssues.join(' | ')})`:''}.`);
 }
 await fs.writeFile(join(dir,'visual-audit','historial.json'),JSON.stringify(historial,null,2));
 // Sin aprobación tras las 3 rondas, reintentar desde aquí repetiría el mismo fallo: el siguiente intento reconstruye.
 if(!accepted)await fs.rm(progresoPath,{force:true});
 if(!accepted)throw new Error(`La revisión visual 3D no aprobó las escenas tras ${EVALUACIONES_IA} evaluaciones de IA. Defectos pendientes: ${lastAudit.defectos.join(' | ')}. Evidencia: ${join(lastAudit.dir,'audit.json')}`);
 await fs.writeFile(join(dir,'visual-audit','approved.json'),JSON.stringify({approved:true,version:VERSION_APROBACION,iterations:acceptedRound,aprobadoPor,historial,audit:lastAudit},null,2));
 }
 let plan=JSON.parse(await fs.readFile(planPath,'utf8'));
 let entries=visualPlanEntries(plan);
 let missing=missingVisualScenes(entries,required);
 // Auto reparar solo el plan cuando los escenarios y su revisión ya están listos.
 // No repetimos renders: el problema es de cobertura documental, no visual.
 for(let attempt=0;missing.length&&attempt<2;attempt++) {
  const requested=missing.map(scene=>({id:scene.id,title:scene.title,visual:scene.visual,elemento3D:scene.elemento3D}));
  const repairPrompt=`Corrige exclusivamente el archivo plan-visual.json de esta producción. La generación y revisión visual de los escenarios ya terminó. El plan actual no cubre estas escenas aprobadas: ${JSON.stringify(requested)}. Lee ${existsSync(join(dir,'escenas-ia.json'))?'escenas-ia.json':'manifest.json'} y src/Escenarios.tsx para describirlas fielmente (si ya los leíste en esta conversación, usa lo que sabes). Conserva todas las entradas existentes y agrega una entrada por cada ID faltante, usando exactamente la propiedad "id" (no cambies ni normalices el ID). Cada entrada debe incluir dirección visual, objeto focal, detalles reconocibles, materiales, recursos usados y motivo, dimensiones aproximadas en metros y modelo de biblioteca buscado/reutilizado. No modifiques ningún otro archivo ni regeneres escenarios. Al terminar, responde solo con un resumen breve.`;
  await run({dir,prompt:repairPrompt,body,images:[],etapa:`plan-${attempt}`});
  plan=JSON.parse(await fs.readFile(planPath,'utf8'));
  entries=visualPlanEntries(plan);
  missing=missingVisualScenes(entries,required);
 }
 if(missing.length)throw new Error(`El plan visual no cubre todas las escenas aprobadas. IDs faltantes: ${missing.map(scene=>scene.id).join(', ')}. Se intentó completar el plan automáticamente dos veces; revisa ${planPath}.`);
 const source=await fs.readFile(join(dir,'src','Escenarios.tsx'),'utf8');
 if(source.includes('Vuelve a preparar la composición')||!source.includes('SceneObjects'))throw new Error('No se construyeron los escenarios del episodio.');
 // Sin grupo focal world.tsx encuadra la escena completa; se intenta reparar con la IA y, si no lo logra, se sigue con aviso.
 if(!await proyectoTieneFocal(dir)) {
  for(let attempt=0;attempt<2&&!await proyectoTieneFocal(dir);attempt++) {
   const antes=await fs.readFile(escenariosPath,'utf8');
   const focalPrompt=`Corrige exclusivamente src/Escenarios.tsx de esta producción; los escenarios ya fueron aprobados visualmente. Falta el grupo focal: en cada escenario que devuelve SceneObjects, envuelve el objeto protagonista y sus piezas esenciales en <group name="focal">…</group> (escrito literalmente así, con comillas dobles). El grupo no lleva position, rotation ni scale, para que la imagen no cambie. El decorado secundario queda fuera. No cambies nada más (ni geometría, ni animación, ni otros archivos). Comprueba que compila con el esbuild local y responde solo con un resumen del cambio.`;
   try {await run({dir,prompt:focalPrompt,body,images:[],etapa:`focal-${attempt}`});}
   catch(error) {console.warn('[autor-visual] La reparación del grupo focal falló:',error.message);}
   const despues=await fs.readFile(escenariosPath,'utf8');
   if(despues.includes('Vuelve a preparar la composición')||!despues.includes('SceneObjects')) {await fs.writeFile(escenariosPath,antes);break;}
  }
  if(!await proyectoTieneFocal(dir))console.warn('[autor-visual] Escenarios.tsx sigue sin grupo focal; el encuadre usará la escena completa (ya aprobada por la revisión visual).');
 }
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
  if(result.failed.length)console.warn('[TRAMA] Vistas 3D pendientes:',result.failed);
 } catch(error) {console.warn('[TRAMA] No se pudieron generar vistas 3D:',error.message);}
}
