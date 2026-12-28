// Preview and cover of the videos that have no composition to compile: they are assembled into a file (filmed material,
// web tutorials, several styles), so the monitor plays that file.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ffmpegBin } from './medicion.mjs';

const exec = promisify(execFile);
const ENSAMBLADOS = new Set(['montaje-material', 'tutorial-web', 'fusion']);

/** `{ video, fps }` of a project assembled into a file; `video` is null until it is exported. Null for any other project. */
export function videoEnsamblado(folder) {
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')); } catch { return null; }
  if (!ENSAMBLADOS.has(manifest?.style)) return null;
  const video = manifest.render?.videoPath;
  return { video: video && existsSync(video) ? video : null, fps: Number(manifest.fps) || 30 };
}

/** Page that plays the file and speaks the same messages as motor-pagina.jsx, so the transport and the timeline work. */
export function paginaDeArchivo({ video, fps }) {
  const src = JSON.stringify(`/api/workspace/file?path=${encodeURIComponent(video)}`).replace(/</g, '\\u003c');
  return `<!doctype html><html><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;display:block}</style><video id="v" playsinline preload="auto"></video><script>
const v=document.getElementById('v'),avisar=m=>parent.postMessage(m,'*');let bucle=null;
const tiempo=()=>avisar({vivo:'tiempo',t:v.currentTime,playing:!v.paused&&!v.ended});
const paso=()=>{if(bucle&&(v.currentTime>=bucle.hasta||v.currentTime<bucle.desde-.05))v.currentTime=bucle.desde;tiempo();if(!v.paused)requestAnimationFrame(paso)};
const play=()=>{if(v.ended)v.currentTime=0;v.play().catch(e=>{if(e.name!=='AbortError')avisar({vivo:'error',mensaje:String(e.message).slice(0,400)})})};
v.addEventListener('loadedmetadata',()=>avisar({vivo:'listo',duracion:v.duration,fps:${Number(fps)},ancho:v.videoWidth,alto:v.videoHeight}));
v.addEventListener('play',paso);for(const x of ['pause','seeked'])v.addEventListener(x,tiempo);
v.addEventListener('ended',()=>{if(bucle){v.currentTime=bucle.desde;play()}else tiempo()});
v.addEventListener('error',()=>avisar({vivo:'error',mensaje:'No se pudo abrir el video exportado. Vuelve a exportarlo.'}));
v.addEventListener('click',()=>v.paused?play():v.pause());
addEventListener('message',e=>{if(e.source!==parent)return;const m=e.data||{};
if(m.vivo==='ir')v.currentTime=Math.max(0,Math.min(v.duration||0,m.t));else if(m.vivo==='play')play();else if(m.vivo==='pausa')v.pause();
else if(m.vivo==='velocidad')v.playbackRate=m.x;else if(m.vivo==='silencio')v.muted=!!m.si;else if(m.vivo==='bucle')bucle=m.si?{desde:m.desde,hasta:m.hasta}:null});
addEventListener('keydown',e=>{if(['Space','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();avisar({vivo:'tecla',code:e.code,shift:e.shiftKey})}});
v.src=${src};
</script></html>`;
}

const enCurso = new Map();

/** A representative frame of the video as JPEG (never the first one, usually blank), kept until the video changes. */
export async function portadaDeVideo(video) {
  const { size, mtimeMs } = statSync(video);
  const dir = join(tmpdir(), 'trama-portadas');
  const foto = join(dir, `${createHash('sha1').update(`${video}|${size}|${mtimeMs}`).digest('hex')}.jpg`);
  if (existsSync(foto)) return foto;
  if (!enCurso.has(foto)) enCurso.set(foto, (async () => {
    await fs.mkdir(dir, { recursive: true });
    const parcial = join(dir, `${randomUUID()}.jpg`);
    try {
      // Key frames only: a long video costs the same as a short one.
      await exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', '-skip_frame', 'nokey', '-i', video, '-an',
        '-vf', "thumbnail=12,scale='min(720,iw)':-2", '-frames:v', '1', '-q:v', '3', parcial], { timeout: 60_000 });
      await fs.rename(parcial, foto);
    } finally { await fs.rm(parcial, { force: true }); }
    return foto;
  })().finally(() => enCurso.delete(foto)));
  return enCurso.get(foto);
}
