#!/usr/bin/env node
// Comprobación de dinamismo de TRAMA Studio.
//   node comprobar-dinamismo.mjs <carpeta-del-proyecto>            → renderiza muestras de cada escena 3D y mide piezas + píxeles
//   node comprobar-dinamismo.mjs <video.mp4> [--recorte x,y,w,h]    → mide un video terminado (o una referencia) por ventanas de 4 s
// Sale con código 1 si algo no alcanza el dinamismo mínimo. Imprime JSON.
import fs from 'node:fs/promises';
import {existsSync,statSync} from 'node:fs';
import { ampliarPath } from './plataforma.mjs';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {auditarDinamismo,resolvePythonBin,DINAMISMO_PY} from './dinamismo.mjs';
const run=promisify(execFile);
const args=process.argv.slice(2);
const objetivo=args[0];
if(!objetivo){console.error('Uso: node comprobar-dinamismo.mjs <proyecto|video.mp4> [--recorte x,y,w,h] [--muestras 4]');process.exit(2);}
const opt=(n,d)=>{const i=args.indexOf(n);return i>=0?args[i+1]:d;};
const ruta=resolve(objetivo);
async function py(a){try{const {stdout}=await run(resolvePythonBin(),[DINAMISMO_PY,...a],{maxBuffer:16<<20,env:{...process.env,PATH:ampliarPath(process.env.PATH)}});return JSON.parse(stdout);}catch(e){if(e.stdout)return JSON.parse(e.stdout);throw e;}}
let salida;
if(statSync(ruta).isDirectory()){
 const manifest=JSON.parse(await fs.readFile(join(ruta,'manifest.json'),'utf8'));
 const outDir=join(ruta,'visual-audit','dinamismo-manual');
 salida=await auditarDinamismo({dir:ruta,manifest,outDir,muestrasPorSeg:Number(opt('--muestras',4)),onProgress:p=>console.error(`· midiendo ${p.scene}…`)});
 salida.carpeta=outDir;
} else {
 const extra=opt('--recorte')?['--recorte',opt('--recorte')]:[];
 const total=await py(['video',ruta,'--fps','4',...extra]);
 const ventanas=[];
 for(let t=0;t<total.duracion;t+=4){const v=await py(['video',ruta,'--fps','4','--desde',String(t),'--hasta',String(Math.min(total.duracion+.3,t+4)),...extra]);ventanas.push({desde:t,hasta:t+4,actividad:v.actividadMedia,golpesPorSegundo:v.golpesPorSegundo,tramoMuertoMax:v.tramoMuertoMax,passed:v.passed,issues:v.issues});}
 salida={...total,ventanas,passed:total.passed&&ventanas.every(v=>v.passed)};
}
console.log(JSON.stringify(salida,null,2));
if(!salida.passed)process.exitCode=1;
