import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {findTiledFrames, segmentosConMosaico} from '../resources/motor/tile-audit.mjs';

test('detects repeated capture bands and accepts a clean frame',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'focal-tile-'));
 try{
  const make=(name,tiled)=>{
   const w=108,h=192,frame=Buffer.alloc(w*h);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const row=tiled?y%41:y;
    frame[y*w+x]=x>12&&x<95&&row>18&&row<28?35:220;
   }
   const result=spawnSync('ffmpeg',['-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s','108x192','-r','10','-i','-','-frames:v','10','-c:v','libx264','-pix_fmt','yuv420p',join(dir,name)],{input:Buffer.concat(Array(10).fill(frame))});
   assert.equal(result.status,0,result.stderr?.toString());return join(dir,name);
  };
  assert.ok((await findTiledFrames(make('tiled.mp4',true))).length>0);
  assert.equal((await findTiledFrames(make('clean.mp4',false))).length,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('segmentosConMosaico: mapea segundos a índices de segmento únicos y ordenados con tolerancia de borde', () => {
  const segmentos = [
    { start: 0, end: 299 },
    { start: 300, end: 599 },
    { start: 600, end: 899 }
  ];
  assert.deepEqual(segmentosConMosaico([], segmentos, 30), []);
  // 14.3 s * 30 = frame 429 -> segmento 1; múltiples hits en el mismo segmento se deduplican
  assert.deepEqual(
    segmentosConMosaico([{ second: 14.3 }, { second: 14.5 }, { second: 22.0 }], segmentos, 30),
    [1, 2]
  );
  // Tolerancia de borde (±2 frames): frame 299.5 -> 300 puede tocar 0 y 1 si está justo en la frontera
  assert.deepEqual(
    segmentosConMosaico([{ second: 10.0 }], segmentos, 30),
    [0, 1]
  );
});

test('no marca falso positivo en fondo sutil de puntos con tarjeta encima', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'focal-puntos-'));
  try {
    const w = 108, h = 192, frame = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Fondo periódico sutil (puntos cada 12 px, contraste suave) + tarjeta no repetida en el centro
        const esPunto = (x % 12 === 0) && (y % 30 === 0);
        const enTarjeta = x >= 22 && x <= 86 && y >= 48 && y <= 110;
        frame[y * w + x] = enTarjeta ? 240 : (esPunto ? 45 : 28);
      }
    }
    const out = join(dir, 'puntos.mp4');
    const result = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', '108x192', '-r', '10', '-i', '-', '-frames:v', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out], { input: Buffer.concat(Array(10).fill(frame)) });
    assert.equal(result.status, 0, result.stderr?.toString());
    assert.equal((await findTiledFrames(out)).length, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a scene that is fading to black is not taken for repeated bands', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'focal-fundido-'));
  try {
    const w = 108, h = 192, frame = Buffer.alloc(w * h);
    // One object over a dark background with fine texture, at 12% of its light: every band differs, but only a little.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const objeto = Math.hypot(x - 54, (y - 80) * 0.8) < 30;
      frame[y * w + x] = 16 + Math.round((objeto ? 90 + ((x * 7 + y * 3) % 5) * 28 : ((x * 5 + y * 11) % 7) * 6) * 0.12);
    }
    const out = join(dir, 'fundido.mp4');
    const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${h}`, '-r', '10', '-i', '-', '-frames:v', '1', '-c:v', 'libx264', '-qp', '0', '-pix_fmt', 'yuv420p', out], { input: frame });
    assert.equal(r.status, 0, r.stderr?.toString());
    assert.deepEqual(await findTiledFrames(out), []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
