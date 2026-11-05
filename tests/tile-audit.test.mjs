import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {findTiledFrames} from '../resources/motor/tile-audit.mjs';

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
