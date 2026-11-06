#!/usr/bin/env node
// Comprobación de composición de escena de TRAMA Studio (cámara, personaje, poses, rótulos 3D y bordes).
//   node comprobar-escena.mjs <carpeta-del-proyecto>              → renderiza 2 muestras/s de cada escena y mide todo
//   node comprobar-escena.mjs <carpeta-del-proyecto> --estatico   → solo revisa los planes (rápido, sin Chrome)
//   opciones: --muestras 2  --escena <id> (solo esa escena)
// Imprime JSON y sale con código 1 si algo falla.
import fs from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {auditarEscena, auditoriaEstatica} from './auditoria-escena.mjs';
const args = process.argv.slice(2);
const objetivo = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--muestras' && args[args.indexOf(a) - 1] !== '--escena');
if (!objetivo) {console.error('Uso: node comprobar-escena.mjs <proyecto> [--estatico] [--muestras 2] [--escena id]'); process.exit(2);}
const opt = (n, d) => {const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d;};
const dir = resolve(objetivo);
let manifest = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8'));
const soloEscena = opt('--escena');
if (soloEscena) manifest = {...manifest, scenes: manifest.scenes.filter(s => s.id === soloEscena)};
if (!manifest.scenes.length) {console.error(`No existe la escena ${soloEscena}`); process.exit(2);}
const salida = args.includes('--estatico')
  ? await auditoriaEstatica(dir, manifest)
  : {...await auditarEscena({dir, manifest, outDir: join(dir, 'visual-audit', 'escena-manual'), muestrasPorSeg: Number(opt('--muestras', 2)), onProgress: p => console.error(`· comprobando ${p.scene}…`)}), carpeta: join(dir, 'visual-audit', 'escena-manual')};
console.log(JSON.stringify(salida, null, 2));
if (!salida.passed) process.exitCode = 1;
