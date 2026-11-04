import express from 'express';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {registrarProduccion,probeMedia} from '../resources/motor/produccion.mjs';
const workspace=process.env.FOCAL_TEST_WORKSPACE||'/tmp/focal-validation';
const app=express();app.use(express.json());
registrarProduccion(app,{workspaceRoot:()=>workspace,runtimeRoot:()=>resolve('resources/video-runtime'),motorDir:resolve('resources/motor')});
const server=app.listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
const base=`http://127.0.0.1:${server.address().port}`;
try {
 const response=process.env.FOCAL_TEST_REUSE ? await fetch(base+'/api/video/projects/alineacion-real') : await fetch(base+'/api/video/projects/prepare',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({projectId:'alineacion-real',audioPath:workspace+'/voz.wav',guionMd:'Este video demuestra el motor de producción. La cámara recorre la escena y muestra cada palabra.',title:'Motor de producción',style:'explicativo-3d',format:'horizontal',characterPath:resolve('public/character'),regenerate:true})});
 const prepared=await response.json();assert.equal(response.status,200,prepared.error);
 assert.ok(['phonetic-alignment-accelerated','whisperx-accelerated'].includes(prepared.manifest.timing));assert.ok(prepared.manifest.words.length>0);
 console.log('Alineación:',prepared.manifest.words.length,'palabras;',prepared.manifest.duration,'segundos');
 const rendered=await fetch(base+'/api/video/projects/alineacion-real/render',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 let buffer='',done;
 for await(const bytes of rendered.body){buffer+=new TextDecoder().decode(bytes);let end;while((end=buffer.indexOf('\n\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+2);if(!line.startsWith('data: '))continue;const event=JSON.parse(line.slice(6));if(event.type==='error')throw new Error(event.message);if(event.type==='done')done=event;else console.log(event.stage,Math.round(event.progress*100));}}
 assert.ok(done,'No se recibió done');const probe=await probeMedia(done.videoPath);const video=probe.data.streams.find(s=>s.codec_type==='video');assert.equal(video.codec_name,'h264');assert.equal(video.profile,'High');assert.equal(video.pix_fmt,'yuv420p');assert.equal(video.color_space,'bt709');assert.equal(video.width,1920);assert.equal(video.height,1080);assert.equal(Number(video.nb_frames),Math.round(prepared.manifest.duration*30)+1);
 console.log('Render auditado:',done.videoPath,done.audit);
}finally{server.close();}
