#!/usr/bin/env node
// Aplica únicamente la alineación del backend sobre la versión inspeccionada.
// Uso: node aplicar_alineacion.mjs [--check] [ruta-del-repositorio]
// Es idempotente; comprueba SHA-256, conserva copias y revierte si falla una escritura.
// No modifica la interfaz React de src/.
import fs from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const patches = [
  {
    "file": "server.mjs",
    "before": "37f9568f22240791b80cbbfdd7b395e0ecb65eacf7fb1348e90c98c0f643dc43",
    "after": "808aa41efcd29479a1accb18545e1be82034495f2dc665b25c96121241d8e10c",
    "edits": [
      {
        "start": 1,
        "end": 1,
        "text": "import { runAcpSession } from './resources/motor/acp-engine.mjs';\n"
      },
      {
        "start": 3,
        "end": 5,
        "text": ""
      },
      {
        "start": 9,
        "end": 10,
        "text": ""
      },
      {
        "start": 18,
        "end": 19,
        "text": ""
      },
      {
        "start": 20,
        "end": 23,
        "text": "const FOCAL_ACP_BIN = process.env.FOCAL_ACP_BIN || join(FOCAL_APP_SUPPORT, 'piezas', 'agentes', 'antigravity', '1.4.1', 'agy_acp_server.par');\n"
      },
      {
        "start": 59,
        "end": 60,
        "text": ""
      },
      {
        "start": 116,
        "end": 117,
        "text": "const produccion = registrarProduccion(app, {\n"
      },
      {
        "start": 324,
        "end": 325,
        "text": "    const workspaceRoot = req.body.workspace || req.body.customWorkspacePath || workspaceConfig.rootPath || process.env.FOCAL_WORKSPACE_PATH || join(os.homedir(), 'Movies', 'FOCAL Studio');\n"
      },
      {
        "start": 401,
        "end": 402,
        "text": "    const workspaceRoot = req.body.workspace || req.body.customWorkspacePath || workspaceConfig.rootPath || process.env.FOCAL_WORKSPACE_PATH || join(os.homedir(), 'Movies', 'FOCAL Studio');\n"
      },
      {
        "start": 415,
        "end": 423,
        "text": ""
      },
      {
        "start": 491,
        "end": 505,
        "text": "    const compositionData = await produccion.prepare({\n      ...req.body,projectId,title:projectTitle,format:videoFormat,\n      style:req.body.style || activeProject.estilo || 'el-diff',audioPath:audioOut,\n      guionEscenas:guionEscenas || activeProject.guionData?.escenas,\n      guionMd:guionMd || activeProject.guionData?.textoCompletoMd,workspace:workspaceRoot\n"
      },
      {
        "start": 506,
        "end": 588,
        "text": "    if(runState.aborted)return res.end();\n    activeProject.videoProjectPath=compositionData.projectDir;\n    activeProject.videoRevision=compositionData.manifest.revision;\n    activeProject.audioLocucionUrl=`/api/workspace/file?path=${encodeURIComponent(join(compositionData.projectDir,'public',compositionData.manifest.audio.path))}`;\n    req.params={...req.params,id:projectId};\n    req.body={...req.body,workspace:workspaceRoot};\n    runState.cancelRender=()=>produccion.cancel(projectId,workspaceRoot);\n    await produccion.render(req,res);\n    if(!res.writableEnded)res.end();\n"
      },
      {
        "start": 1171,
        "end": 1184,
        "text": "async function ejecutarAcp(body,onEvent=()=>{},res=null) {\n  const projectId=body.projectId || 'default';\n  if(activeRuns.has(projectId))throw Object.assign(new Error('El proyecto tiene un turno activo. Usa steer.'),{status:409});\n  const cwd=body.customWorkspacePath || workspaceConfig.rootPath;\n  const controller=new AbortController();\n  const run={projectId,controller,steeredMessages:[],sendEvent:onEvent,aborted:false};\n  activeRuns.set(projectId,run);\n  const disconnect=()=>{if(!res?.writableEnded)controller.abort();};\n  res?.on('close',disconnect);\n  try {\n    await fs.mkdir(cwd,{recursive:true});\n    return await runAcpSession({cwd,binary:FOCAL_ACP_BIN,model:body.model,effort:body.effort,\n      userPrompt:body.text,instructions:FOCAL_INSTRUCCIONES,images:body.images||[],signal:controller.signal,\n      onEvent,onReady:session=>Object.assign(run,{rpc:session.rpc,acpSessionId:session.sessionId,steer:session.steer})});\n  } finally {\n    res?.off('close',disconnect);\n    if(activeRuns.get(projectId)===run)activeRuns.delete(projectId);\n  }\n}\napp.post('/api/chat',async(req,res)=>{\n  try {\n    const body=req.body||{};\n    if(typeof body.text!=='string'||!body.text.trim())return res.status(400).json({success:false,error:'Mensaje vacío'});\n    const run=activeRuns.get(body.projectId||'default');\n    if(run){\n      if(!run.steer)return res.status(409).json({success:false,error:'La sesión todavía no admite correcciones.'});\n      run.steer(body.text);return res.json({success:true,mode:'steered'});\n    }\n    const result=await ejecutarAcp(body,()=>{},res);\n    res.json({success:true,reply:result.chatText,thinking:result.thinking,tokens:result.tokens,sessionId:result.sessionId});\n  }catch(e){if(!res.destroyed)res.status(e.status||500).json({success:false,error:e.message});}\n"
      },
      {
        "start": 1185,
        "end": 1191,
        "text": "app.post('/api/render',async(req,res)=>{\n  req.params={...req.params,id:req.body?.projectId||'default'};\n  req.body={...req.body,workspace:req.body?.workspace||req.body?.customWorkspacePath};\n  return produccion.render(req,res);\n"
      },
      {
        "start": 1196,
        "end": 1348,
        "text": ""
      },
      {
        "start": 1491,
        "end": 1492,
        "text": "  const run = activeRuns.get(projectId);\n"
      },
      {
        "start": 1495,
        "end": 1495,
        "text": "  if(!run.steer)return res.status(409).json({success:false,error:'No hay un turno ACP preparado para recibir correcciones.'});\n  run.steer(String(text).trim());\n"
      },
      {
        "start": 1525,
        "end": 1525,
        "text": "    run.controller?.abort();\n    run.cancelRender?.();\n"
      },
      {
        "start": 1771,
        "end": 1793,
        "text": "async function generarConAcp(req,res,stream) {\n  const body=req.body||{};\n  if(!String(body.topic||'').trim()&&!body.attachments?.length)return res.status(400).json({success:false,error:'Se requiere un tema.'});\n  const send=event=>{if(!res.destroyed&&!res.writableEnded)res.write(`data: ${JSON.stringify(event)}\\n\\n`);};\n  if(stream){res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}\n  try {\n    const cwd=body.customWorkspacePath||workspaceConfig.rootPath;\n    const images=[];\n    for(const [index,attachment] of (body.attachments||[]).entries()){\n      const match=typeof attachment==='string'&&attachment.match(/^data:image\\/(png|jpeg|webp);base64,(.+)$/s);\n      if(!match)throw new Error('El adjunto debe ser una imagen PNG, JPEG o WebP en base64.');\n      const folder=join(cwd,'fuentes','adjuntos');await fs.mkdir(folder,{recursive:true});\n      const path=join(folder,`adjunto-${Date.now()}-${index}.${match[1]}`);\n      await fs.writeFile(path,Buffer.from(match[2],'base64'));images.push(path);\n"
      },
      {
        "start": 1794,
        "end": 1807,
        "text": "    const {baseModel,validEffort}=resolveAgyModel(body.model,body.effort);\n    const prompt=buildFocalPrompt({topic:body.topic||'Analiza los adjuntos',style:body.style||'explicativo-3d',format:body.format||'horizontal',durationSeconds:body.durationSeconds||120,selectedVoice:body.selectedVoice||'Fola'});\n    const started=Date.now();\n    const output=await ejecutarAcp({...body,model:baseModel,effort:validEffort,text:prompt,images},stream?send:()=>{},res);\n    const data=extractJsonFromText(output.chatText);\n    if(!data?.guion||!data?.idea)throw new Error('ACP no devolvió un guion estructurado válido.');\n    await saveGeneratedArtifacts(cwd,data);\n    activeProject.guionData=data.guion;\n    activeProject.titulo=data.guion.titulo||data.idea.tema;\n    const {limpio,opciones}=parseFocalOpciones(data.chatText||output.chatText);\n    const result={success:true,source:'antigravity-acp',data,chatText:limpio,opciones:data.opciones||opciones,tokens:output.tokens,durationSeconds:(Date.now()-started)/1000};\n    if(stream){send({type:'done',...result});res.end();}else res.json(result);\n  }catch(e){\n    if(stream){send({type:'error',message:e.message,error:e.message});res.end();}\n    else if(!res.destroyed)res.status(e.status||500).json({success:false,error:e.message});\n"
      },
      {
        "start": 1808,
        "end": 2737,
        "text": "}\napp.post('/api/ai/generate-stream',(req,res)=>generarConAcp(req,res,true));\napp.post('/api/ai/generate',(req,res)=>generarConAcp(req,res,false));\n"
      },
      {
        "start": 2773,
        "end": 2774,
        "text": "    throw new Error(`No se pudieron guardar los artefactos: ${err.message}`);\n"
      },
      {
        "start": 2775,
        "end": 2871,
        "text": ""
      },
      {
        "start": 2886,
        "end": 2887,
        "text": "const server = process.env.FOCAL_NO_LISTEN === '1' ? null : app.listen(PORT, () => {\n"
      },
      {
        "start": 2889,
        "end": 2890,
        "text": "  console.log(`   · Antigravity ACP: ${FOCAL_ACP_BIN}`);\n"
      },
      {
        "start": 2891,
        "end": 2892,
        "text": "  console.log(`   · Render: Remotion por chunks + auditoría`);\n"
      }
    ]
  },
  {
    "file": "resources/motor/acp-engine.mjs",
    "before": "981857a9fed12f10cdfe19c776c48c0f0624f22f58e8cc954d689c0cf23dfa61",
    "after": "36807293b156fa1b27f8d64a20881a8386cfe8850a098a928c7a591baeacc46d",
    "edits": [
      {
        "start": 203,
        "end": 204,
        "text": "export function lanzarAgyAcp(baseAppSupport = join(homedir(), 'Library', 'Application Support', 'FOCAL Studio'), binary = process.env.FOCAL_ACP_BIN) {\n"
      },
      {
        "start": 205,
        "end": 205,
        "text": "    ...(binary ? [binary] : []),\n"
      },
      {
        "start": 210,
        "end": 211,
        "text": "  const exe = binary || exeCandidates.find(p => existsSync(p));\n"
      },
      {
        "start": 237,
        "end": 243,
        "text": "            const clientId = process.env.FOCAL_GOOGLE_OAUTH_CLIENT_ID;\n            const clientSecret = process.env.FOCAL_GOOGLE_OAUTH_CLIENT_SECRET;\n            if (clientId && clientSecret) {\n              writeFileSync(tokenFile, JSON.stringify({\n                client_id: clientId,\n                client_secret: clientSecret,\n                refresh_token: rf,\n                type: 'authorized_user'\n              }, null, 2), { mode: 0o600 });\n            }\n"
      },
      {
        "start": 277,
        "end": 279,
        "text": "  onEvent = () => {},\n  signal,\n  binary,\n  onReady\n"
      },
      {
        "start": 280,
        "end": 281,
        "text": "  if(signal?.aborted)throw new Error('Turno cancelado');\n  const { command, args, env } = lanzarAgyAcp(undefined,binary);\n"
      },
      {
        "start": 291,
        "end": 291,
        "text": "    const corrections = [];\n    let abortHandler;\n"
      },
      {
        "start": 293,
        "end": 293,
        "text": "      signal?.removeEventListener('abort',abortHandler);\n"
      },
      {
        "start": 300,
        "end": 301,
        "text": "      abortHandler = () => {\n"
      },
      {
        "start": 309,
        "end": 310,
        "text": "      };\n      signal.addEventListener('abort',abortHandler,{once:true});\n"
      },
      {
        "start": 321,
        "end": 322,
        "text": "            const elegida = ops.find(o => o.kind === 'allow_always') ?? ops.find(o => o.kind === 'allow_once') ;\n"
      },
      {
        "start": 330,
        "end": 331,
        "text": "              throw new Error(`No se pudo leer el archivo: ${err.message}`);\n"
      },
      {
        "start": 456,
        "end": 456,
        "text": "        onReady?.({rpc,sessionId,steer(text){\n          if(isEnded)throw new Error('La sesión ya terminó.');\n          corrections.push(text);\n          rpc.notify('session/cancel',{sessionId});\n        }});\n"
      },
      {
        "start": 464,
        "end": 465,
        "text": "              return true;\n            } catch (error) {\n              throw new Error(`ACP rechazó ${cat}=${val}: ${error.message}`);\n            }\n"
      },
      {
        "start": 466,
        "end": 466,
        "text": "          return false;\n"
      },
      {
        "start": 468,
        "end": 469,
        "text": "        if(!await setConfig('mode','yolo') && sessionRes.modes?.availableModes?.some(mode=>mode.id==='yolo')) {\n          await rpc.request('session/set_mode',{sessionId,modeId:'yolo'});\n        }\n"
      },
      {
        "start": 494,
        "end": 495,
        "text": "        let promptRes = await rpc.request('session/prompt', { sessionId, prompt: promptBlocks }, 0);\n        while(corrections.length){\n          accumulatedText = '';\n          const text=corrections.splice(0).join('\\n');\n          promptRes=await rpc.request('session/prompt',{sessionId,prompt:[{type:'text',text}]},0);\n        }\n"
      }
    ]
  },
  {
    "file": "resources/motor/recursos.mjs",
    "before": "0152422fb4bf6fdd520fddb9aff12c34de71487eeea45dbb700539a6134970f1",
    "after": "9868f0cdd6e051385245ccaee53b205dd47bc5bad54810ac9b8436aedb4695c3",
    "edits": [
      {
        "start": 6,
        "end": 7,
        "text": "import {join, basename, extname, dirname, resolve} from 'node:path';\nimport {fileURLToPath} from 'node:url';\nimport {randomUUID} from 'node:crypto';\n"
      },
      {
        "start": 353,
        "end": 353,
        "text": "    const skills = resolve(dirname(fileURLToPath(import.meta.url)),'..','skills');\n    const sticker = join(skills,'video-explicativo','plantilla','scripts','sticker.py');\n    const python = process.env.FOCAL_PYTHON_BIN || (existsSync(join(os.homedir(),'.venv','bin','python3')) ? join(os.homedir(),'.venv','bin','python3') : 'python3');\n"
      },
      {
        "start": 354,
        "end": 359,
        "text": "      const safePose=pose.replace(/[^a-z0-9_-]/g,'_');\n      const destFile=join(destDir,`${safePose}.png`);\n      const temp=join(destDir,`.${safePose}-${randomUUID()}.png`);\n      try {\n        await exec(python,['-B',sticker,info.fullPath,temp,'--lado','840'],{env:{...process.env,SLOTH_SKILLS:skills},maxBuffer:4*1024*1024});\n        await exec(python,['-B','-c',\n          'from PIL import Image, ImageOps; import sys; p=sys.argv[1]; im=Image.open(p).convert(\"RGBA\"); im=ImageOps.contain(im,(920,920)); out=Image.new(\"RGBA\",(960,960)); out.alpha_composite(im,((960-im.width)//2,(960-im.height)//2)); out.save(p)',temp]);\n        await fs.rename(temp,destFile);\n      } finally { await fs.rm(temp,{force:true}); }\n      resolvedPoses[pose]=`character/${safePose}.png`;\n"
      },
      {
        "start": 360,
        "end": 360,
        "text": "    await fs.writeFile(join(destDir,'poses.json'),JSON.stringify(resolvedPoses,null,2));\n    const dataDir=resolve(publicDir,'..','src','datos');\n    await fs.mkdir(dataDir,{recursive:true});\n    const brandFile=join(dataDir,'marca.json');\n    let brand={};\n    if(existsSync(brandFile))brand=JSON.parse(await fs.readFile(brandFile,'utf8'));\n    const temporary=`${brandFile}.${randomUUID()}.tmp`;\n    await fs.writeFile(temporary,JSON.stringify({...brand,personaje:{nombre:characterQuery,poses:resolvedPoses}},null,2));\n    await fs.rename(temporary,brandFile);\n"
      },
      {
        "start": 375,
        "end": 377,
        "text": "    throw new Error(`No se pudieron procesar los stickers: ${err.message}`);\n"
      }
    ]
  },
  {
    "file": "resources/motor/produccion.mjs",
    "before": "de38a89f058134a66aafc5bd147412beee14e71a355c61de62124c6ecc03e428",
    "after": "f148c121e03500ece246378e43be4bf7ae55ca0d60326c1e06b64396e957f0f0",
    "edits": [
      {
        "start": 10,
        "end": 11,
        "text": "import {alignScenes, masterVideo, findTranscriptionPython} from './medicion.mjs';\n"
      },
      {
        "start": 13,
        "end": 14,
        "text": "const executeFile = promisify(execFile);\nconst exec = async (...args) => {try{return await executeFile(...args);}catch(error){error.message += `\\n${String(error.stdout||'').slice(-6000)}`;throw error;}};\n"
      },
      {
        "start": 93,
        "end": 94,
        "text": " const route = fn => async(req,res) => {try {await fn(req,res);} catch(e) {if(!res.headersSent)res.status(e.status || 500).json({success:false,error:e.message});else if(!res.writableEnded){res.write(`data: ${JSON.stringify({type:'error',message:e.message})}\\n\\n`);res.end();}}};\n"
      },
      {
        "start": 141,
        "end": 144,
        "text": " async function prepare(body = {}) {const dir=dirFor(body.projectId,body.workspace||body.customWorkspacePath);\n  return locked(dir,async()=>{\n"
      },
      {
        "start": 147,
        "end": 148,
        "text": "   const sourceSignature=createHash('sha256').update(JSON.stringify({pipelineVersion:3,template:await digestFile(templateFile),audio:await digestFile(body.audioPath),guionEscenas:body.guionEscenas??null,guionMd:body.guionMd??null,format:body.format,style:body.style,title:body.title})).digest('hex');\n"
      },
      {
        "start": 149,
        "end": 150,
        "text": "   if(existsSync(join(dir,'manifest.json'))){prior=await read(dir);if(!body.regenerate){if(prior.sourceSignature!==sourceSignature)throw failure('La voz o el guion aprobados cambiaron. Regenera la composición para conservar la versión anterior en el historial.',409);return result(prior);}}\n"
      },
      {
        "start": 156,
        "end": 157,
        "text": ""
      },
      {
        "start": 158,
        "end": 159,
        "text": "   const audioName=`voz-${sourceSignature.slice(0,20)}.wav`;await fs.copyFile(body.audioPath,join(dir,'public',audioName));\n"
      },
      {
        "start": 164,
        "end": 182,
        "text": "   const scriptsDir = join(dir,'scripts');\n   await fs.mkdir(scriptsDir,{recursive:true});\n   await fs.mkdir(join(dir,'src','datos'),{recursive:true});\n   const skillsDir = resolve(resolvedMotorDir,'..','skills');\n   for (const name of ['alinear.py','acelerar.py']) {\n    const source=await fs.readFile(join(skillsDir,'video-explicativo','plantilla','scripts',name),'utf8');\n    const adapted=source.replaceAll('str(BASE / \"masterizar.mjs\")',JSON.stringify(join(resolvedMotorDir,'masterizar.mjs'))).replaceAll('str(voz)], check=True)', 'str(voz), \"--lufs\", \"-16\", \"--pico\", \"-1.5\"], check=True)');\n    await fs.writeFile(join(scriptsDir,name),adapted);\n"
      },
      {
        "start": 183,
        "end": 183,
        "text": "   await fs.writeFile(join(dir,'subtitulos.txt'),input.map(s=>safeText(s.locucion||s.text,12000)).join('\\n'));\n   const python = process.env.FOCAL_PYTHON_BIN || findTranscriptionPython()[0] || 'python3';\n   const options = {cwd:dir,env:{...process.env,SLOTH_SKILLS:skillsDir,FOCAL_PROCESOS:procesosDir},maxBuffer:16*1024*1024};\n   await exec(python,['-B',join(scriptsDir,'alinear.py'),body.audioPath],options);\n   const slowVoice = join(dir,'fuentes','voz','lenta.wav');\n   await fs.copyFile(join(dir,'public','voz.wav'),slowVoice);\n   await exec(python,['-B',join(scriptsDir,'acelerar.py'),slowVoice,join(dir,'fuentes','voz','voz-lenta.json'),'--tempo','1.12','--pausa','0.30'],options);\n   const voiceData = JSON.parse(await fs.readFile(join(dir,'src','datos','voz.json'),'utf8'));\n   const words = voiceData.palabras?.map(p=>({text:p.w,start:p.s,end:p.e}));\n   if(!words?.length || words.some(p=>!Number.isFinite(p.start)||!Number.isFinite(p.end)||p.end<p.start))throw failure('WhisperX no produjo tiempos de palabra válidos.',422);\n   const measured = await probeMedia(join(dir,'public','voz.wav'));\n   audio.duration = measured.duration;\n   voiceData.duracion=measured.duration;voiceData.fps=30;voiceData.frames=Math.ceil(measured.duration*30);\n   await atomic(join(dir,'src','datos','voz.json'),voiceData);\n   await fs.copyFile(join(dir,'public','voz.wav'),join(dir,'public',audioName));\n   const aligned = alignScenes(input.map(s=>safeText(s.locucion||s.text,12000)),words,audio.duration);\n   if(aligned?.durations?.length!==input.length)throw failure('No se pudo alinear el guion con la voz.',422);\n   const sceneDurations = aligned.durations;\n   const timing = 'phonetic-alignment-accelerated';\n"
      },
      {
        "start": 184,
        "end": 185,
        "text": "     const duration = sceneDurations[i];\n"
      },
      {
        "start": 216,
        "end": 219,
        "text": "   } catch (e) { throw new Error(`Recursos del personaje: ${e.message}`); }\n"
      },
      {
        "start": 223,
        "end": 224,
        "text": "   await writeProject(dir,manifest);return result(manifest);\n"
      },
      {
        "start": 225,
        "end": 226,
        "text": " }\n app.post('/api/video/projects/prepare',route(async(req,res)=>res.json(await prepare(req.body))));\n"
      },
      {
        "start": 233,
        "end": 234,
        "text": "   manifest.scenes=scenes.map(scene=>{const prior=manifest.scenes.find(s=>s.id===scene.id);return {...scene,...(prior?.character?{character:prior.character,pose:prior.pose}:{})};});\n"
      },
      {
        "start": 240,
        "end": 241,
        "text": " const render = route(async(req,res)=>{\n"
      },
      {
        "start": 243,
        "end": 244,
        "text": "  locks.add(dir);const job={dir,cancelled:false,cancel:null,controller:new AbortController()};rendering=job;\n  const run=(bin,args,options={})=>exec(bin,args,{...options,signal:job.controller.signal});\n"
      },
      {
        "start": 252,
        "end": 253,
        "text": "   const {cancel,cancelSignal}=makeCancelSignal();job.cancel=()=>{cancel();job.controller.abort();};\n"
      },
      {
        "start": 256,
        "end": 257,
        "text": "   if(!res.headersSent){res.setHeader('Content-Type','text/event-stream; charset=utf-8');res.setHeader('Cache-Control','no-cache');res.flushHeaders?.();}\n"
      },
      {
        "start": 266,
        "end": 285,
        "text": "   const totalFrames = composition.durationInFrames;\n   const requestedChunk=Number(process.env.FOCAL_RENDER_CHUNK_FRAMES||730);\n   if(!Number.isInteger(requestedChunk)||requestedChunk<1||requestedChunk>730)throw new Error('FOCAL_RENDER_CHUNK_FRAMES debe estar entre 1 y 730.');\n   const chunkSize = Math.min(requestedChunk,totalFrames);\n   const parts = [];\n   for(let start=0;start<totalFrames;start+=chunkSize){\n    if(job.cancelled)throw new Error('Render cancelado.');\n    const end=Math.min(totalFrames-1,start+chunkSize-1);\n    const part=join(temp,`part-${parts.length}.mp4`);\n    await renderMedia({serveUrl,composition,browserExecutable,codec:'h264',crf:16,\n     pixelFormat:'yuv420p',colorSpace:'bt709',x264Preset:'medium',muted:true,\n     outputLocation:part,concurrency,chromiumOptions,cancelSignal,frameRange:[start,end],\n     onProgress:({progress})=>{if(Date.now()-last>200){last=Date.now();send({type:'progress',stage:'render',progress:(start+progress*(end-start+1))/totalFrames});}}\n    });\n    parts.push(part);\n   }\n   const list=join(temp,'chunks.txt');\n   await fs.writeFile(list,parts.map(p=>`file '${p.replaceAll(\"'\", \"'\\\\''\")}'`).join('\\n'));\n   const silent=join(temp,'silent.mp4');\n   await run('ffmpeg',['-nostdin','-v','error','-y','-f','concat','-safe','0','-i',list,'-c','copy',silent]);\n   // Encode the full audio once: AAC padding must not accumulate at chunk boundaries.\n   const {renderMedia:renderAudio}=require('@remotion/renderer');\n   const audioMix=join(temp,'mix.wav');\n   await renderAudio({serveUrl,composition,browserExecutable,codec:'wav',outputLocation:audioMix,chromiumOptions,cancelSignal});\n   await run('ffmpeg',['-nostdin','-v','error','-y','-i',silent,'-i',audioMix,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-ar','48000','-ac','2','-movflags','+faststart',videoPath]);\n"
      },
      {
        "start": 290,
        "end": 296,
        "text": "   await fs.rename(videoPath,rawVideoPath);\n   masteredLoudness=await masterVideo(rawVideoPath,videoPath,{lufs:-16,peak:-1.5,signal:job.controller.signal});\n"
      },
      {
        "start": 310,
        "end": 317,
        "text": "   await run(process.execPath,[join(resolvedMotorDir,'portada.mjs'),videoPath,coverTemp,'--sin-recodificar']);\n"
      },
      {
        "start": 319,
        "end": 319,
        "text": "   const auditScript=resolve(resolvedMotorDir,'..','skills','video-base','scripts','comprobar.mjs');\n   const audit=await run(process.execPath,[auditScript,videoPath,'--duracion',String((composition.durationInFrames+1)/manifest.fps),'--fps',String(manifest.fps),'--tamano',`${manifest.width}x${manifest.height}`,'--lufs','-16','--pico','-1.5']);\n   const finalProbe=await probeMedia(videoPath);\n   const finalStream=finalProbe.data.streams.find(s=>s.codec_type==='video');\n   if(finalStream.profile!=='High'||finalStream.color_space!=='bt709')throw new Error('La auditoría requiere H.264 High y bt709.');\n   const dynamics=await run(process.env.FOCAL_PYTHON_BIN||findTranscriptionPython()[0]||'python3',[resolve(resolvedMotorDir,'..','..','scripts','medir.py'),videoPath]);\n   const auditData={technical:{passed:true,report:audit.stdout},dynamics:{passed:!dynamics.stdout.includes('✘'),report:dynamics.stdout}};\n"
      },
      {
        "start": 322,
        "end": 323,
        "text": "    await run(process.execPath,[join(resolvedMotorDir,'hoja.mjs'),videoPath,hojaTemp,'--n','8']);\n"
      },
      {
        "start": 346,
        "end": 347,
        "text": "    duration:finalProbe.duration,\n    audit:auditData,\n    audioPath:join(dir,'public',manifest.audio.path),\n    previewOnly:false,\n"
      },
      {
        "start": 356,
        "end": 357,
        "text": "  }catch(e){if(temp&&existsSync(join(temp,'video.mp4'))){const failed=join(dir,`render-failed-${Date.now()}`);await fs.mkdir(failed);await fs.copyFile(join(temp,'video.mp4'),join(failed,'video.mp4'));await fs.writeFile(join(failed,'error.txt'),e.message);}\n   if(res.headersSent){send({type:'error',message:e.message,cancelled:job.cancelled});res.end();}else throw e;}\n"
      },
      {
        "start": 358,
        "end": 360,
        "text": " });\n app.post('/api/video/projects/:id/render',render);\n return {projectDirectory:dirFor,prepare,render,cancel(projectId,workspace){\n  if(rendering?.dir===dirFor(projectId,workspace)&&!rendering.committing){rendering.cancelled=true;rendering.cancel?.();return true;}return false;\n }};\n"
      }
    ]
  },
  {
    "file": "resources/motor/portada.mjs",
    "before": "a45d611ffa01faaf514103c73a63d830ea8adfcb9fec52a7e94649dde770e408",
    "after": "77b2998a234f2fe7f6af303eca52bcc76864eb19f0edc858ff7985c99c8726a3",
    "edits": [
      {
        "start": 133,
        "end": 133,
        "text": "    if(o['sin-recodificar'])throw e;\n"
      },
      {
        "start": 135,
        "end": 135,
        "text": "  if (!ok && o['sin-recodificar']) throw new Error('No se puede inyectar la portada sin recodificar este H.264.');\n"
      }
    ]
  },
  {
    "file": "resources/motor/plantilla-video.tsx",
    "before": "c94fe542cd1ebbb854777be9665f30d42ebde49125b789115b1b3870fc9d5201",
    "after": "82491dc3ea452b426365e03fe0decbfcc38936f86f74c9925c7ee394f0c1b3f3",
    "edits": [
      {
        "start": 306,
        "end": 307,
        "text": "  const fade = scene.transition === 'none' ? 1 : interpolate(frame, [0, edge, Math.max(frames - edge, edge + 1), frames], [index === 0 ? 1 : 0, 1, 1, index === p.scenes.length - 1 ? 1 : 0], clamp);\n"
      }
    ]
  },
  {
    "file": "resources/skills/video-explicativo/plantilla/scripts/alinear.py",
    "before": "e1579f8ea1fc5d990789239f8572825fa604bd8cb0f3a59f93b01519fe11975e",
    "after": "2f2623a9891fadace0f73f089cdefd5b1108a84efea754cc385be071c4650037",
    "edits": [
      {
        "start": 147,
        "end": 149,
        "text": "    if not len(nivel):\n        return 0.0\n    desde = min(max(0.0, desde), (len(nivel) - 1) * paso)\n    hasta = min(max(desde + paso, hasta), len(nivel) * paso)\n    i, j = int(desde / paso), min(len(nivel), max(int(desde / paso) + 1, int(hasta / paso)))\n"
      },
      {
        "start": 277,
        "end": 277,
        "text": "    if not palabras:\n        raise RuntimeError(\"El alineador no reconoció palabras en la voz.\")\n"
      }
    ]
  },
  {
    "file": "scratch/verificar-alineacion.mjs",
    "before": null,
    "after": "0fd270430701fa4420145b44e9c0b4f7cbe52ed226b9637b367343f0f99f3d1f",
    "edits": [
      {
        "start": 0,
        "end": 0,
        "text": "import express from 'express';\nimport assert from 'node:assert/strict';\nimport {resolve} from 'node:path';\nimport {registrarProduccion,probeMedia} from '../resources/motor/produccion.mjs';\nconst workspace=process.env.FOCAL_TEST_WORKSPACE||'/tmp/focal-validation';\nconst app=express();app.use(express.json());\nregistrarProduccion(app,{workspaceRoot:()=>workspace,runtimeRoot:()=>resolve('resources/video-runtime'),motorDir:resolve('resources/motor')});\nconst server=app.listen(0,'127.0.0.1');\nawait new Promise(r=>server.once('listening',r));\nconst base=`http://127.0.0.1:${server.address().port}`;\ntry {\n const response=process.env.FOCAL_TEST_REUSE ? await fetch(base+'/api/video/projects/alineacion-real') : await fetch(base+'/api/video/projects/prepare',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({projectId:'alineacion-real',audioPath:workspace+'/voz.wav',guionMd:'Este video demuestra el motor de producción. La cámara recorre la escena y muestra cada palabra.',title:'Motor de producción',style:'explicativo-3d',format:'horizontal',characterPath:resolve('public/character'),regenerate:true})});\n const prepared=await response.json();assert.equal(response.status,200,prepared.error);\n assert.ok(['phonetic-alignment-accelerated','whisperx-accelerated'].includes(prepared.manifest.timing));assert.ok(prepared.manifest.words.length>0);\n console.log('Alineación:',prepared.manifest.words.length,'palabras;',prepared.manifest.duration,'segundos');\n const rendered=await fetch(base+'/api/video/projects/alineacion-real/render',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});\n let buffer='',done;\n for await(const bytes of rendered.body){buffer+=new TextDecoder().decode(bytes);let end;while((end=buffer.indexOf('\\n\\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+2);if(!line.startsWith('data: '))continue;const event=JSON.parse(line.slice(6));if(event.type==='error')throw new Error(event.message);if(event.type==='done')done=event;else console.log(event.stage,Math.round(event.progress*100));}}\n assert.ok(done,'No se recibió done');const probe=await probeMedia(done.videoPath);const video=probe.data.streams.find(s=>s.codec_type==='video');assert.equal(video.codec_name,'h264');assert.equal(video.profile,'High');assert.equal(video.pix_fmt,'yuv420p');assert.equal(video.color_space,'bt709');assert.equal(video.width,1920);assert.equal(video.height,1080);assert.equal(Number(video.nb_frames),Math.round(prepared.manifest.duration*30)+1);\n console.log('Render auditado:',done.videoPath,done.audit);\n}finally{server.close();}\n"
      }
    ]
  }
];
const hash=text=>createHash('sha256').update(text).digest('hex');
const args=process.argv.slice(2);
const check=args.includes('--check');
const paths=args.filter(arg=>!arg.startsWith('--'));
if(paths.length>1||args.some(arg=>arg.startsWith('--')&&arg!=='--check'))throw new Error('Uso: node aplicar_alineacion.mjs [--check] [repositorio]');
const root=resolve(paths[0]||dirname(fileURLToPath(import.meta.url)));
const read=async path=>{try{return await fs.readFile(path,'utf8');}catch(error){if(error.code==='ENOENT')return null;throw error;}};
const pending=[];
for(const patch of patches){
 const path=join(root,patch.file);
 const stat=await fs.lstat(path).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
 if(stat&&!stat.isFile())throw new Error(`Se esperaba un archivo regular: ${patch.file}`);
 const source=await read(path);
 if(source!==null&&hash(source)===patch.after){console.log(`Ya aplicado: ${patch.file}`);continue;}
 if((source===null?null:hash(source))!==patch.before)throw new Error(`La versión de ${patch.file} cambió. No se ha escrito ningún archivo; revisa el conflicto antes de aplicar.`);
 const lines=(source||'').match(/[^\n]*\n|[^\n]+$/g)||[];
 for(const edit of [...patch.edits].reverse())lines.splice(edit.start,edit.end-edit.start,edit.text);
 const output=lines.join('');
 if(hash(output)!==patch.after)throw new Error(`Parche corrupto: ${patch.file}`);
 pending.push({...patch,path,source,output,mode:stat?.mode});
}
if(check){console.log(`Verificación correcta: ${pending.length} archivo(s) pendientes.`);process.exit(0);}
if(!pending.length){console.log('Alineación ya aplicada.');process.exit(0);}
const backup=join(root,'.alineacion-backups',`${new Date().toISOString().replaceAll(':','-')}-${randomUUID()}`);
const staged=[];const committed=[];
try{
 // Preparar todas las escrituras y verificar sintaxis antes de reemplazar archivos.
 for(const patch of pending){
  const saved=join(backup,patch.file);
  await fs.mkdir(dirname(saved),{recursive:true});
  if(patch.source!==null)await fs.writeFile(saved,patch.source,{flag:'wx'});
  await fs.mkdir(dirname(patch.path),{recursive:true});
  const temp=join(dirname(patch.path),`.alineacion-${randomUUID()}${patch.file.endsWith('.mjs')?'.mjs':'.tmp'}`);
  staged.push({...patch,temp});
  await fs.writeFile(temp,patch.output,{flag:'wx',mode:patch.mode});
  if(patch.file.endsWith('.mjs'))execFileSync(process.execPath,['--check',temp],{stdio:'pipe'});
 }
 await fs.writeFile(join(backup,'manifest.json'),JSON.stringify(pending.map(({file,before,after})=>({file,before,after})),null,2));
 for(const patch of staged){
  const current=await read(patch.path);
  if(current!==patch.source)throw new Error(`Cambio concurrente en ${patch.file}.`);
  await fs.rename(patch.temp,patch.path);
  committed.push(patch);
  console.log(`Aplicado: ${patch.file}`);
 }
 console.log(`Copias originales: ${backup}`);
}catch(error){
 for(const patch of committed.reverse()){
  if(patch.source===null)await fs.rm(patch.path,{force:true});
  else{
   const temp=`${patch.path}.${randomUUID()}.rollback`;
   await fs.writeFile(temp,patch.source,{mode:patch.mode});
   await fs.rename(temp,patch.path);
  }
 }
 throw error;
}finally{
 for(const patch of staged)await fs.rm(patch.temp,{force:true});
}
