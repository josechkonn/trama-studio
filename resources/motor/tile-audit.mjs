import {spawn} from 'node:child_process';

// Detects repeated raster bands caused by Chromium/GPU capture, not repeated scene content.
export async function findTiledFrames(videoPath,{ffmpeg='ffmpeg',fps=10,width=108,height=192}={}) {
 const size=width*height, hits=[];
 const child=spawn(ffmpeg,['-nostdin','-v','error','-i',videoPath,'-map','0:v:0','-vf',`fps=${fps},scale=${width}:${height}:flags=area,format=gray`,'-f','rawvideo','-'],{stdio:['ignore','pipe','pipe']});
 let data=Buffer.alloc(0),index=0,stderr='';
 child.stderr.on('data',chunk=>stderr+=chunk.toString());
 for await(const chunk of child.stdout){
  data=Buffer.concat([data,chunk]);
  while(data.length>=size){
   const frame=data.subarray(0,size);
   let best=Infinity,period=0;
   // Contrast of the frame: in a fade to black every difference shrinks, so "nearly equal" is relative to it.
   let suma=0;for(const v of frame)suma+=v;
   const media=suma/size;let contraste=0;for(const v of frame)contraste+=Math.abs(v-media);contraste/=size;
   // Compare three consecutive bands; genuine animated layouts rarely repeat pixel-for-pixel.
   for(let shift=28;shift<=Math.floor(height/3);shift++){
    let diff=0,detail=0,count=0;
    for(let y=6;y<height-2*shift-6;y+=2)for(let x=6;x<width-6;x+=2){
     const a=frame[y*width+x],b=frame[(y+shift)*width+x],c=frame[(y+2*shift)*width+x];
     diff+=Math.abs(a-b)+Math.abs(b-c);
     detail+=Math.abs(a-frame[y*width+x+1]);count+=2;
    }
    if(count && detail/count>0.8 && diff/count<best){best=diff/count;period=shift;}
   }
   if(best<Math.min(5.5,contraste*.5))hits.push({second:index/fps,period,score:best});
   index++;data=data.subarray(size);
  }
 }
 const code=await new Promise(resolve=>child.on('close',resolve));
 if(code!==0)throw new Error(`No se pudo auditar el video: ${stderr.slice(-500)}`);
 return hits;
}

/** Mapea los segundos con mosaico GPU a los índices únicos y ordenados de los segmentos afectados. */
export function segmentosConMosaico(tiledFrames = [], segmentos = [], fps = 30) {
 if (!tiledFrames?.length || !segmentos?.length) return [];
 const indices = new Set();
 const tol = 2;
 for (const hit of tiledFrames) {
  const frame = Math.round(Number(hit?.second || 0) * fps);
  for (let i = 0; i < segmentos.length; i++) {
   const seg = segmentos[i];
   if (frame >= seg.start - tol && frame <= seg.end + tol) indices.add(i);
  }
 }
 return Array.from(indices).sort((a, b) => a - b);
}
