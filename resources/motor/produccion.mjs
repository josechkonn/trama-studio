import fs from 'node:fs/promises';
import {existsSync, createReadStream} from 'node:fs';
import {join, resolve, extname, isAbsolute} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {alignScenes, masterVideo, findTranscriptionPython} from './medicion.mjs';
import {LAYOUTS, heuristicPlan, sanitizePlan} from './visual.mjs';
import {enrichScenesWithAssets, resolveCharacterAssets} from './recursos.mjs';
const executeFile = promisify(execFile);
const exec = async (...args) => {try{return await executeFile(...args);}catch(error){error.message += `\n${String(error.stdout||'').slice(-6000)}`;throw error;}};
const failure = (message, status=400) => Object.assign(new Error(message), {status});
const hash = value => createHash('sha256').update(value).digest('hex').slice(0,20);
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const safeText = (value, max=12000) => String(value ?? '').slice(0,max);
export async function probeMedia(path) {
 const {stdout} = await exec(existsSync('/opt/homebrew/bin/ffprobe')?'/opt/homebrew/bin/ffprobe':'ffprobe',['-v','error','-show_streams','-show_format','-of','json',path],{maxBuffer:4*1024*1024});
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
const compositionSource = `import React from 'react';
import {AbsoluteFill,Audio,Video,Img,Sequence,Composition,registerRoot,staticFile,useCurrentFrame,interpolate} from 'remotion';
import manifest from '../manifest.json';
const vertical=manifest.format==='vertical';
const Media=({scene,style={}})=>scene.media?.type==='image'?<Img src={staticFile(scene.media.path)} style={{width:'100%',height:'100%',objectFit:'cover',...style}}/>:scene.media?.type==='video'?<Video src={staticFile(scene.media.path)} loop muted style={{width:'100%',height:'100%',objectFit:'cover',...style}}/>:null;
const AbstractDiagram=({frame,accent,words})=>{const size=vertical?300:350;return <AbsoluteFill style={{alignItems:'center',justifyContent:'center',paddingBottom:vertical?360:140,perspective:1100}}><div style={{width:size,height:size,position:'relative',transformStyle:'preserve-3d',transform:'rotateX('+(-20+Math.sin(frame/55)*12)+'deg) rotateY('+(frame*.65)+'deg)'}}>{[0,1,2,3,4,5].map(face=><div key={face} style={{position:'absolute',width:size,height:size,border:'3px solid '+accent,background:face%2?'rgba(12,22,42,.88)':'rgba(20,44,68,.75)',boxShadow:'inset 0 0 70px '+accent+'22',transform:face<4?'rotateY('+(face*90)+'deg) translateZ('+size/2+'px)':'rotateX('+(face===4?90:-90)+'deg) translateZ('+size/2+'px)',display:'flex',alignItems:'center',justifyContent:'center',backfaceVisibility:'hidden'}}><div style={{width:'60%',height:'60%',border:'1px solid '+accent,transform:'rotate(45deg)'}}/></div>)}</div><div style={{position:'absolute',top:vertical?'17%':'22%',left:'8%',right:'8%',display:'flex',justifyContent:'space-between',gap:20}}>{words.map((word,i)=><div key={i} style={{maxWidth:'30%',background:'#081321',borderLeft:'4px solid '+accent,padding:'16px 22px',fontSize:vertical?25:31,color:'#fff',transform:'translateY('+Math.sin(frame/32+i)*8+'px)'}}>{word}</div>)}</div></AbsoluteFill>};
const Scene=({scene,frames,index})=>{
 const frame=useCurrentFrame();const accent=manifest.theme.accent;
 const words=scene.text.split(/\\s+/).filter(Boolean);
 const chunks=Array.from({length:Math.max(1,Math.ceil(words.length/14))},(_,i)=>words.slice(i*14,(i+1)*14).join(' '));
 const caption=chunks[Math.min(chunks.length-1,Math.floor(frame/frames*chunks.length))];
 const keywords=[...new Set(words.map(w=>w.replace(/[.,;:!?¡¿()"']/g,'')).filter(w=>w.length>5))].slice(0,3);
 const fade=interpolate(frame,[0,Math.min(10,frames/3),Math.max(frames-10,frames*2/3),frames],[0,1,1,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
 const style=manifest.style;const documentary=style==='documental-ev1';const collage=style==='reel-collage';const news=style==='el-diff';const diagram=style==='explicativo-3d';
 const enter=interpolate(frame,[0,18],[75,0],{extrapolateRight:'clamp'});
 return <AbsoluteFill style={{backgroundColor:scene.color||manifest.theme.background,color:manifest.theme.foreground,opacity:scene.transition==='none'?1:fade,fontFamily:'Arial,sans-serif',overflow:'hidden'}}>
  {!collage&&scene.media?<AbsoluteFill style={{transform:'scale('+(1+frame/Math.max(1,frames)*.055)+')'}}><Media scene={scene} style={documentary?{filter:'grayscale(1) contrast(1.25)'}:{}}/></AbsoluteFill>:null}
  {!scene.media&&diagram?<AbstractDiagram frame={frame} accent={accent} words={keywords}/>:null}
  {!scene.media&&!diagram?<AbsoluteFill style={{background:collage?'radial-gradient(ellipse at 30% 30%,'+accent+'55,transparent 65%)':documentary?'radial-gradient(ellipse at 75% 35%,#31575977,transparent 65%)':'linear-gradient(125deg,transparent 45%,'+accent+'22 45%,'+accent+'22 46%,transparent 46%)'}}/>:null}
  {collage?<><AbsoluteFill style={{backgroundImage:'repeating-linear-gradient(0deg,transparent,transparent 79px,#ffffff0b 80px),repeating-linear-gradient(90deg,transparent,transparent 79px,#ffffff0b 80px)'}}/><div style={{position:'absolute',left:vertical?'10%':'38%',top:vertical?'22%':'9%',width:vertical?'80%':'54%',height:vertical?'43%':'62%',border:'16px solid #F4EEE5',background:accent,boxShadow:'18px 24px 0 #0008',transform:'rotate('+(-4+Math.sin(frame/55)*1.5)+'deg) scale('+interpolate(frame,[0,16],[.86,1],{extrapolateRight:'clamp'})+')',overflow:'hidden'}}>{scene.media?<Media scene={scene}/>:<div style={{height:'100%',display:'flex',alignItems:'center',justifyContent:'center',padding:40,color:'#15151B',fontSize:vertical?70:100,fontWeight:900,textTransform:'uppercase',textAlign:'center',lineHeight:1.05}}>{scene.title}</div>}</div></>:null}
  {news?<><div style={{position:'absolute',top:vertical?90:60,left:vertical?65:80,right:vertical?65:80,display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:'2px solid '+accent,paddingBottom:24}}><div style={{fontSize:vertical?27:31,fontWeight:800,letterSpacing:5}}>FOCAL / {String(index+1).padStart(2,'0')}</div><div style={{fontSize:22,color:accent}}>EL DIFF</div></div><div style={{position:'absolute',bottom:0,left:0,right:0,height:vertical?70:58,background:accent,color:'#10131B',display:'flex',alignItems:'center',paddingLeft:70,fontWeight:800,fontSize:vertical?23:25,whiteSpace:'nowrap'}}>{manifest.title}</div></>:null}
  {documentary?<><AbsoluteFill style={{backgroundImage:'repeating-linear-gradient(0deg,#ffffff07 0px,#ffffff07 1px,transparent 1px,transparent 4px)',opacity:.25+Math.sin(frame*1.7)*.1}}/><div style={{position:'absolute',top:vertical?100:70,left:vertical?65:90,fontFamily:'monospace',fontSize:22,letterSpacing:4,borderLeft:'8px solid '+accent,paddingLeft:20}}>FOCAL / {String(index+1).padStart(2,'0')}</div><div style={{position:'absolute',left:vertical?50:65,top:vertical?'20%':'20%',fontSize:vertical?115:180,fontWeight:900,lineHeight:.9,letterSpacing:-6,color:accent,opacity:scene.media?.2:.5,transform:'translateX('+enter+'px)',maxWidth:'90%',overflowWrap:'anywhere'}}>{keywords[0]?.toUpperCase()||scene.title.toUpperCase().slice(0,20)}</div></>:null}
  <AbsoluteFill style={{background:scene.media&&!collage?'linear-gradient(transparent 20%,rgba(0,0,0,.94))':'none',justifyContent:'flex-end',transform:'translate('+((scene.x||0)+(scene.transition==='slide'?enter:0))+'px,'+(scene.y||0)+'px) scale('+(scene.scale||1)+')',padding:vertical?'80px 65px 135px':'70px 90px 110px'}}>
   {!news?<div style={{fontSize:vertical?23:25,color:accent,marginBottom:20,fontWeight:700,letterSpacing:3}}>{manifest.title}</div>:null}
   <div style={{fontSize:vertical?64:76,fontWeight:900,lineHeight:1.05,marginBottom:26,maxWidth:collage&&!vertical?'65%':'100%',textTransform:news||documentary?'uppercase':'none',textShadow:scene.media?'0 3px 25px #000':undefined}}>{scene.title}</div>
   <div style={{fontSize:scene.textSize||(vertical?38:40),lineHeight:1.4,maxWidth:vertical?'100%':1450,background:collage?'#F4EEE5':news?'#0B1020dd':undefined,color:collage?'#17171D':undefined,padding:collage||news?'18px 25px':0,borderLeft:news?'6px solid '+accent:undefined}}>{caption}</div>
  </AbsoluteFill>
 </AbsoluteFill>;
};
const VideoProject=()=>{let start=0;return <AbsoluteFill style={{backgroundColor:manifest.theme.background}}>{manifest.scenes.map((scene,index)=>{const duration=Math.max(1,Math.round(scene.duration*manifest.fps));const from=start;start+=duration;return <Sequence key={scene.id} name={scene.title} from={from} durationInFrames={duration}><Scene scene={scene} frames={duration} index={index}/></Sequence>})}<Audio src={staticFile(manifest.audio.path)}/>{manifest.music?<Audio src={staticFile(manifest.music.path)} volume={manifest.music.volume} loop/>:null}</AbsoluteFill>};
const Root=()=> <Composition id="FocalVideo" component={VideoProject} durationInFrames={manifest.scenes.reduce((sum,s)=>sum+Math.max(1,Math.round(s.duration*manifest.fps)),0)} fps={manifest.fps} width={manifest.width} height={manifest.height}/>;
registerRoot(Root);
`;
export function registrarProduccion(app,{workspaceRoot,runtimeRoot,motorDir}) {
 const locks = new Set(); let rendering = null;
 const rootFor = workspace => resolve(workspace || workspaceRoot());
 const dirFor = (id,workspace) => {
  if (typeof id!=='string' || !id || id.length>200) throw failure('ID de proyecto inválido.');
  return join(rootFor(workspace),'video-projects',hash(id));
 };
 const resolvedMotorDir = motorDir ? resolve(motorDir) : resolve('resources/motor');
 const procesosDir = resolve(resolvedMotorDir, '..', 'python', 'procesos');
 const templateFile = join(resolvedMotorDir, 'plantilla-video.tsx');
 const resolveValidRuntime = () => {
  const candidates = [
   resolve(typeof runtimeRoot === 'function' ? runtimeRoot() : runtimeRoot),
   '/Volumes/Externo/Proyectos/focal-studio/resources/video-runtime',
   join(os.homedir(), 'Library', 'Application Support', 'FOCAL Studio', 'video-runtime'),
   resolve('resources/video-runtime')
  ];
  for (const c of candidates) {
   if (existsSync(join(c, 'node_modules', 'remotion', 'package.json'))) return c;
  }
  return candidates[0];
 };
 const getCompositionSource = async () => {
  try {
   if (existsSync(templateFile)) return await fs.readFile(templateFile, 'utf8');
  } catch {}
  return compositionSource;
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
  else {source=resolve(dir,'public',media.path);const base=resolve(dir,'public')+'/';if(!source.startsWith(base))throw failure('La ruta multimedia sale del proyecto.');}
  source=await fs.realpath(source);const publicRoot=await fs.realpath(join(dir,'public'));
  const stat=await fs.stat(source);if(!stat.isFile())throw failure('La ruta multimedia no es un archivo.');
  const extension=extname(source).toLowerCase();
  if(!allowed.includes(extension))throw failure('Formato multimedia no admitido.');
  if(source.startsWith(join(publicRoot,'assets')+'/'))return {...media,path:'assets/'+source.slice((join(publicRoot,'assets')+'/').length)};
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
   if(Array.isArray(item.items))scene.items=item.items.map(s=>safeText(s,100)).filter(Boolean).slice(0,10);
   if(item.stat&&typeof item.stat==='object')scene.stat={value:safeText(item.stat.value,30),label:safeText(item.stat.label,150)};
   if(item.quote)scene.quote=safeText(item.quote,300);
   if(item.model3d&&typeof item.model3d==='object')scene.model3d=item.model3d;
   if(typeof item.logo==='string')scene.logo=safeText(item.logo,200);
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
  await atomic(join(dir,'manifest.json'),manifest);
 }
 async function prepare(body = {}) {const dir=dirFor(body.projectId,body.workspace||body.customWorkspacePath);
  return locked(dir,async()=>{
   if(typeof body.audioPath!=='string'||!isAbsolute(body.audioPath))throw failure('Se requiere la ruta absoluta de la locución aprobada.');
   const runtime=resolveValidRuntime();for(const pkg of ['remotion','@remotion/renderer','@remotion/bundler','react'])if(!existsSync(join(runtime,'node_modules',pkg,'package.json')))throw failure('El runtime de video no está instalado completamente.',503);
   const audio=await probeMedia(body.audioPath);if(!audio.data.streams?.some(s=>s.codec_type==='audio'))throw failure('La locución no contiene audio.');
   const sourceSignature=createHash('sha256').update(JSON.stringify({pipelineVersion:3,template:await digestFile(templateFile),audio:await digestFile(body.audioPath),guionEscenas:body.guionEscenas??null,guionMd:body.guionMd??null,format:body.format,style:body.style,title:body.title})).digest('hex');
   let prior=null;
   if(existsSync(join(dir,'manifest.json'))){prior=await read(dir);if(!body.regenerate){if(prior.sourceSignature!==sourceSignature)throw failure('La voz o el guion aprobados cambiaron. Regenera la composición para conservar la versión anterior en el historial.',409);return result(prior);}}

   let input=Array.isArray(body.guionEscenas)?body.guionEscenas:[];
   if(!input.length&&String(body.guionMd||'').trim())input=String(body.guionMd).split(/\n\s*\n/).filter(Boolean).map((text,i)=>({nombre:i===0?body.title:`Escena ${i+1}`,locucion:text}));
   if(!input.length)throw failure('El guion aprobado no contiene escenas.');
   if(input.length>100)throw failure('El guion supera 100 escenas.');
   if(input.some(scene=>String(scene.locucion||scene.text||'').length>12000))throw failure('Hay una escena de más de 12.000 caracteres. Divide el guion en escenas más breves.');
   await fs.mkdir(join(dir,'public','assets'),{recursive:true});await fs.mkdir(join(dir,'src'),{recursive:true});
   const audioName=`voz-${sourceSignature.slice(0,20)}.wav`;await fs.copyFile(body.audioPath,join(dir,'public',audioName));
   const deps=join(runtime,'node_modules');if(!existsSync(join(dir,'node_modules')))await fs.symlink(deps,join(dir,'node_modules'),'dir');
   await fs.writeFile(join(dir,'package.json'),JSON.stringify({name:'focal-video-project',private:true,type:'module'}));
   const format=body.format==='vertical'?'vertical':'horizontal';
   const accents={'el-diff':'#F59E0B','explicativo-3d':'#38BDF8','reel-collage':'#F472B6','documental-ev1':'#EF4444'};
   const styles=['el-diff','explicativo-3d','reel-collage','documental-ev1'];
   const scriptsDir = join(dir,'scripts');
   await fs.mkdir(scriptsDir,{recursive:true});
   await fs.mkdir(join(dir,'src','datos'),{recursive:true});
   const skillsDir = resolve(resolvedMotorDir,'..','skills');
   for (const name of ['alinear.py','acelerar.py']) {
    const source=await fs.readFile(join(skillsDir,'video-explicativo','plantilla','scripts',name),'utf8');
    const adapted=source.replaceAll('str(BASE / "masterizar.mjs")',JSON.stringify(join(resolvedMotorDir,'masterizar.mjs'))).replaceAll('str(voz)], check=True)', 'str(voz), "--lufs", "-16", "--pico", "-1.5"], check=True)');
    await fs.writeFile(join(scriptsDir,name),adapted);
   }
   await fs.writeFile(join(dir,'subtitulos.txt'),input.map(s=>safeText(s.locucion||s.text,12000)).join('\n'));
   const python = process.env.FOCAL_PYTHON_BIN || findTranscriptionPython()[0] || 'python3';
   const options = {cwd:dir,env:{...process.env,SLOTH_SKILLS:skillsDir,FOCAL_PROCESOS:procesosDir},maxBuffer:16*1024*1024};
   await exec(python,['-B',join(scriptsDir,'alinear.py'),body.audioPath],options);
   const slowVoice = join(dir,'fuentes','voz','lenta.wav');
   await fs.copyFile(join(dir,'public','voz.wav'),slowVoice);
   await exec(python,['-B',join(scriptsDir,'acelerar.py'),slowVoice,join(dir,'fuentes','voz','voz-lenta.json'),'--tempo','1.12','--pausa','0.30'],options);
   const voiceData = JSON.parse(await fs.readFile(join(dir,'src','datos','voz.json'),'utf8'));
   const words = voiceData.palabras?.map(p=>({text:p.w,start:p.s,end:p.e}));
   if(!words?.length || words.some(p=>!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<p.start))throw failure('WhisperX no produjo tiempos de palabra válidos.',422);
   const measured = await probeMedia(join(dir,'public','voz.wav'));
   audio.duration = measured.duration;
   voiceData.duracion=measured.duration;voiceData.fps=30;voiceData.frames=Math.ceil(measured.duration*30);
   await atomic(join(dir,'src','datos','voz.json'),voiceData);
   await fs.copyFile(join(dir,'public','voz.wav'),join(dir,'public',audioName));
   const aligned = alignScenes(input.map(s=>safeText(s.locucion||s.text,12000)),words,audio.duration);
   if(aligned?.durations?.length!==input.length)throw failure('No se pudo alinear el guion con la voz.',422);
   const sceneDurations = aligned.durations;
   const timing = 'phonetic-alignment-accelerated';
   const scenes = input.map((s, i) => {
     const duration = sceneDurations[i];
     const sceneData = {
       id: randomUUID(),
       title: safeText(s.nombre || s.title || `Escena ${i+1}`, 200),
       text: safeText(s.locucion || s.text, 12000),
       visual: safeText(s.direccionVisual || s.visual, 4000),
       duration
     };
     const plan = heuristicPlan(sceneData, i, input.length, body.style);
     return {
       ...sceneData,
       layout: plan.layout,
       emphasis: plan.emphasis,
       stat: plan.stat,
       items: plan.items,
       quote: plan.quote
     };
   });
   let finalScenes = scenes;
   let character = null;
   try {
     const charQuery = body.characterQuery || body.character?.name || body.character?.query || (body.title || '').match(/\b(bity|gato|perro|mascota|rex)\b/i)?.[0] || 'bity';
     const charHint = body.characterPath || body.character?.sourcePath;
     character = await resolveCharacterAssets(join(dir, 'public'), charQuery, charHint);
     finalScenes = await enrichScenesWithAssets(scenes, {
       publicDir: join(dir, 'public'),
       style: body.style,
       format,
       character,
       characterQuery: charQuery,
       characterHint: charHint
     });
   } catch (e) { throw new Error(`Recursos del personaje: ${e.message}`); }
   const manifest={schema:1,sourceSignature,style:styles.includes(body.style)?body.style:'el-diff',projectId:body.projectId,revision:(prior?.revision||0)+1,projectDir:dir,title:safeText(body.title||'Video FOCAL',200),format,fps:30,width:format==='vertical'?1080:1920,height:format==='vertical'?1920:1080,audio:{path:audioName,duration:audio.duration},timing,words:words||[],scenes:finalScenes,character:character||undefined,theme:{background:'#070A14',foreground:'#FFFFFF',accent:accents[body.style]||'#F59E0B'}};
   const frames=manifest.scenes.reduce((sum,scene)=>sum+Math.max(1,Math.round(scene.duration*manifest.fps)),0);const missing=Math.ceil(audio.duration*manifest.fps)-frames;if(missing>0)manifest.scenes[manifest.scenes.length-1].duration+=missing/manifest.fps;
   if(prior?.render)manifest.render=prior.render;
   if(prior){await fs.mkdir(join(dir,'history'),{recursive:true});await atomic(join(dir,'history',`manifest-r${prior.revision}-${Date.now()}.json`),prior);}
   await writeProject(dir,manifest);return result(manifest);
  });
 }
 app.post('/api/video/projects/prepare',route(async(req,res)=>res.json(await prepare(req.body))));
 app.get('/api/video/projects/:id',route(async(req,res)=>{const dir=dirFor(req.params.id,req.query.workspace);try{res.json(result(await read(dir)));}catch(e){if(e.code==='ENOENT')throw failure('Todavía no hay una composición preparada.',404);throw e;}}));
 app.put('/api/video/projects/:id',route(async(req,res)=>{
  const body=req.body||{};const dir=dirFor(req.params.id,body.workspace);
  await locked(dir,async()=>{const manifest=await read(dir);if(body.revision!==manifest.revision)throw failure('La composición cambió. Recarga antes de guardar.',409);
   const scenes=await validateScenes(dir,body.scenes);
   const totalFrames=scenes.reduce((sum,scene)=>sum+Math.max(1,Math.round(scene.duration*manifest.fps)),0);
   if(totalFrames<Math.ceil(manifest.audio.duration*manifest.fps))throw failure('Las escenas deben cubrir la locución completa. Amplía su duración para evitar cortar la voz.');
   manifest.scenes=scenes.map(scene=>{const prior=manifest.scenes.find(s=>s.id===scene.id);return {...scene,...(prior?.character?{character:prior.character,pose:prior.pose}:{})};});
   if(body.theme){if(!['background','foreground','accent'].every(k=>color(body.theme[k])))throw failure('Colores de tema inválidos.');manifest.theme={background:body.theme.background,foreground:body.theme.foreground,accent:body.theme.accent};}
   if(body.music){const volume=Number(body.music.volume??.15);if(!Number.isFinite(volume)||volume<0||volume>1)throw failure('Volumen de música inválido.');manifest.music=await copyMedia(dir,{path:body.music.path,volume},['.wav','.mp3','.m4a','.aac','.ogg']);}else if(body.music===null)delete manifest.music;
   manifest.revision++;await writeProject(dir,manifest);res.json(result(manifest));
  });
 }));
 app.post('/api/video/projects/:id/cancel',route(async(req,res)=>{const dir=dirFor(req.params.id,req.body?.workspace);if(rendering?.dir===dir){if(rendering.committing){res.json({success:true,cancelled:false,tooLate:true});return;}rendering.cancelled=true;rendering.cancel?.();res.json({success:true,cancelled:true});}else res.json({success:true,cancelled:false});}));
 const render = route(async(req,res)=>{
  const dir=dirFor(req.params.id,req.body?.workspace);if(rendering)throw failure('Ya hay un render en curso.',409);
  if(locks.has(dir))throw failure('El proyecto está ocupado.',409);
  locks.add(dir);const job={dir,cancelled:false,cancel:null,controller:new AbortController()};rendering=job;
  const run=(bin,args,options={})=>exec(bin,args,{...options,signal:job.controller.signal});
  let temp;
  const send=data=>{if(!res.destroyed)res.write(`data: ${JSON.stringify(data)}\n\n`);};
  res.on('close',()=>{if(!res.writableEnded&&!job.committing){job.cancelled=true;job.cancel?.();}});
  try {
   const manifest=await read(dir);
   const runtime=resolveValidRuntime();
   const require=createRequire(join(runtime,'package.json'));
   const {bundle}=require('@remotion/bundler');const {renderMedia,selectComposition,makeCancelSignal,renderStill}=require('@remotion/renderer');
   const {cancel,cancelSignal}=makeCancelSignal();job.cancel=()=>{cancel();job.controller.abort();};
   const browserExecutable=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
   if(!browserExecutable)throw failure('Se requiere Google Chrome instalado para renderizar.',503);
   const chromiumOptions = { gl: 'angle' };
   if(!res.headersSent){res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}
   temp=join(dir,`.render-${randomUUID()}`);await fs.mkdir(temp);
   send({type:'progress',stage:'bundle',progress:0});
   const serveUrl=await bundle({entryPoint:join(dir,'src','index.tsx'),rootDir:dir,publicDir:join(dir,'public'),outDir:join(temp,'bundle'),onProgress:value=>send({type:'progress',stage:'bundle',progress:value/100})});
   if(job.cancelled)throw new Error('Render cancelado.');
   const composition=await selectComposition({serveUrl,id:'FocalVideo',browserExecutable,chromiumOptions});
   if(job.cancelled)throw new Error('Render cancelado.');
   const videoPath=join(temp,'video.mp4');
   let last=0;
   const concurrency=Math.max(2,Math.min(os.cpus().length,8));
   const totalFrames = composition.durationInFrames;
   const requestedChunk=Number(process.env.FOCAL_RENDER_CHUNK_FRAMES||730);
   if(!Number.isInteger(requestedChunk)||requestedChunk<1||requestedChunk>730)throw new Error('FOCAL_RENDER_CHUNK_FRAMES debe estar entre 1 y 730.');
   const chunkSize = Math.min(requestedChunk,totalFrames);
   const parts = [];
   for(let start=0;start<totalFrames;start+=chunkSize){
    if(job.cancelled)throw new Error('Render cancelado.');
    const end=Math.min(totalFrames-1,start+chunkSize-1);
    const part=join(temp,`part-${parts.length}.mp4`);
    await renderMedia({serveUrl,composition,browserExecutable,codec:'h264',crf:16,
     pixelFormat:'yuv420p',colorSpace:'bt709',x264Preset:'medium',muted:true,
     outputLocation:part,concurrency,chromiumOptions,cancelSignal,frameRange:[start,end],
     onProgress:({progress})=>{if(Date.now()-last>200){last=Date.now();send({type:'progress',stage:'render',progress:(start+progress*(end-start+1))/totalFrames});}}
    });
    parts.push(part);
   }
   const list=join(temp,'chunks.txt');
   await fs.writeFile(list,parts.map(p=>`file '${p.replaceAll("'", "'\\''")}'`).join('\n'));
   const silent=join(temp,'silent.mp4');
   await run('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','0','-i',list,'-c','copy',silent]);
   // Encode the full audio once: AAC padding must not accumulate at chunk boundaries.
   const {renderMedia:renderAudio}=require('@remotion/renderer');
   const audioMix=join(temp,'mix.wav');
   await renderAudio({serveUrl,composition,browserExecutable,codec:'wav',outputLocation:audioMix,chromiumOptions,cancelSignal});
   await run('ffmpeg',['-nostdin','-v','error','-y','-i',silent,'-i',audioMix,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-movflags','+faststart',videoPath]);
   const media=await probeMedia(videoPath);const video=media.data.streams.find(s=>s.codec_type==='video');if(!video||!media.data.streams.some(s=>s.codec_type==='audio'))throw new Error('El render no produjo video y audio.');
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'progress',stage:'master',progress:0.88});
   let masteredLoudness=null;
   const rawVideoPath=join(temp,'video-raw.mp4');
   await fs.rename(videoPath,rawVideoPath);
   masteredLoudness=await masterVideo(rawVideoPath,videoPath,{lufs:-16,peak:-1.5,signal:job.controller.signal});
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'progress',stage:'cover',progress:0.92});
   const coverTemp=join(temp,'portada.png');
   await renderStill({
    serveUrl,
    composition,
    browserExecutable,
    output:coverTemp,
    imageFormat:'png',
    frame:Math.min(composition.durationInFrames-1,Math.floor(composition.fps*.5)),
    chromiumOptions,
    cancelSignal
   });
   if(job.cancelled)throw new Error('Render cancelado.');
   await run(process.execPath,[join(resolvedMotorDir,'portada.mjs'),videoPath,coverTemp,'--sin-recodificar']);
   if(job.cancelled)throw new Error('Render cancelado.');
   send({type:'progress',stage:'audit',progress:0.96});
   const auditScript=resolve(resolvedMotorDir,'..','skills','video-base','scripts','comprobar.mjs');
   const audit=await run(process.execPath,[auditScript,videoPath,'--duracion',String((composition.durationInFrames+1)/manifest.fps),'--fps',String(manifest.fps),'--tamano',`${manifest.width}x${manifest.height}`,'--lufs','-16','--pico','-1.5']);
   const finalProbe=await probeMedia(videoPath);
   const finalStream=finalProbe.data.streams.find(s=>s.codec_type==='video');
   if(finalStream.profile!=='High'||finalStream.color_space!=='bt709')throw new Error('La auditoría requiere H.264 High y bt709.');
   const dynamics=await run(process.env.FOCAL_PYTHON_BIN||findTranscriptionPython()[0]||'python3',[resolve(resolvedMotorDir,'..','..','scripts','medir.py'),videoPath]);
   const auditData={technical:{passed:true,report:audit.stdout},dynamics:{passed:!dynamics.stdout.includes('✘'),report:dynamics.stdout}};
   const hojaTemp=join(temp,'hoja.png');
   let hasHoja=false;
   try {
    await run(process.execPath,[join(resolvedMotorDir,'hoja.mjs'),videoPath,hojaTemp,'--n','8']);
    hasHoja=existsSync(hojaTemp);
   } catch(hojaErr) {
    console.warn('Aviso: generación de hoja de contactos falló:', hojaErr.message);
   }
   if(job.cancelled)throw new Error('Render cancelado.');
   job.committing=true;
   const output=join(dir,`render-r${manifest.revision}-${Date.now()}`);await fs.mkdir(output);
   const finalVideo=join(output,'video.mp4'),cover=join(output,'portada.png');
   await fs.rename(videoPath,finalVideo);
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
    fps:measuredFps,
    width:video.width,
    height:video.height,
    sizeBytes,
    revision:manifest.revision,
    exportedAt:new Date().toISOString(),
    loudness:masteredLoudness||undefined
   };
   manifest.render=data;await atomic(join(dir,'manifest.json'),manifest);send({type:'done',...data});res.end();
  }catch(e){if(temp&&existsSync(join(temp,'video.mp4'))){const failed=join(dir,`render-failed-${Date.now()}`);await fs.mkdir(failed);await fs.copyFile(join(temp,'video.mp4'),join(failed,'video.mp4'));await fs.writeFile(join(failed,'error.txt'),e.message);}
   if(res.headersSent){send({type:'error',message:e.message,cancelled:job.cancelled});res.end();}else throw e;}
  finally{if(temp)await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});locks.delete(dir);if(rendering===job)rendering=null;}
 });
 app.post('/api/video/projects/:id/render',render);
 return {projectDirectory:dirFor,prepare,render,cancel(projectId,workspace){
  if(rendering?.dir===dirFor(projectId,workspace)&&!rendering.committing){rendering.cancelled=true;rendering.cancel?.();return true;}return false;
 }};
}
