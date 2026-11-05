import fs from 'node:fs/promises';
import {createCameraPlan,auditCameraPlan} from '../resources/motor/cinematografia.mjs';
const path=process.argv[2];
if(!path)throw new Error('Uso: node scripts/comprobar-movimiento.mjs /ruta/manifest.json');
const manifest=JSON.parse(await fs.readFile(path,'utf8'));
const reports=manifest.scenes.filter(s=>s.model3d).map((scene,index)=>({scene:scene.id,...auditCameraPlan(scene.cameraPlan||createCameraPlan(scene,index))}));
console.log(JSON.stringify({scope:'Plan de cámara; no mide movimiento de píxeles ni piezas del modelo',reports},null,2));
if(reports.some(r=>!r.passed))process.exitCode=1;
