#!/usr/bin/env node
// Comprobación de fondos de TRAMA Studio.
//   node comprobar-fondos.mjs <carpeta-del-proyecto> [--gl angle|swangle] [--escena <id>]
// Renderiza el cuadro central de cada escena en cinco variantes (solo fondo, solo fondo 1 s después, fondo + 3D,
// 3D sobre blanco y 3D sobre negro) y mide con python/procesos/fondos.py: contraste del objeto con el fondo,
// ruido detrás del objeto y en la franja de subtítulos, luminancia declarada y movimiento.
// Imprime JSON y sale con código 1 si alguna escena no pasa.
import fs from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import { fueraDelAsar } from './plataforma.mjs';
import {manifestConCamara, resolvePythonBin, browserExecutable, firmaRender, leerCache, guardarCache, borrarCache} from './dinamismo.mjs';

const run = promisify(execFile);
const unpacked = (rel) => fueraDelAsar(fileURLToPath(new URL(rel, import.meta.url)));
export const FONDOS_PY = unpacked('../python/procesos/fondos.py');

/** Renderiza las variantes de cada escena y devuelve {passed, scenes, carpeta}. */
export async function auditarFondos({dir, manifest, outDir, serveUrl, gl = 'angle', soloEscena = null, onProgress = () => {}}) {
  const require = createRequire(join(dir, 'package.json'));
  const {bundle} = require('@remotion/bundler');
  const {selectComposition, renderStill, openBrowser} = require('@remotion/renderer');
  const exe = browserExecutable();
  if (!exe) throw new Error('Hace falta Google Chrome para comprobar los fondos.');
  // Solo la medición completa se comparte con el motor (misma clave que usa autor-visual.mjs).
  const clave = soloEscena ? null : await firmaRender(dir, manifest, {tipo: 'fondos', gl});
  const previa = clave && await leerCache(dir, 'fondos', clave);
  if (previa) return {...previa.resultado, carpeta: previa.carpeta, reutilizado: true};
  if (clave) await borrarCache(dir, 'fondos');
  await fs.mkdir(outDir, {recursive: true});
  serveUrl = serveUrl || await bundle({entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: join(outDir, '.bundle')});
  const chromiumOptions = {gl};
  const inputProps = await manifestConCamara(dir, manifest);
  const browser = await openBrowser('chrome', {browserExecutable: exe, chromiumOptions, logLevel: 'error'});
  const especificacion = [];
  try {
    const composition = await selectComposition({serveUrl, id: 'TramaVideo', inputProps, browserExecutable: exe, chromiumOptions, puppeteerInstance: browser});
    const still = (frame, output, modo) => renderStill({serveUrl, composition, inputProps: modo ? {...inputProps, auditoria: {modo}} : inputProps, browserExecutable: exe, chromiumOptions, puppeteerInstance: browser, frame, output, imageFormat: 'png'});
    let offset = 0;
    for (const scene of manifest.scenes) {
      const count = Math.max(1, Math.round(scene.duration * manifest.fps));
      if (!soloEscena || scene.id === soloEscena) {
        onProgress({scene: scene.id});
        const frame = Math.min(offset + count - 1, offset + Math.floor(count * .5));
        const frame2 = Math.min(offset + count - 1, frame + manifest.fps);
        const base = join(outDir, String(scene.id).replace(/[^a-z0-9_-]/gi, '_'));
        const e = {scene: scene.id, claro: scene.fondo?.claro, movimiento: scene.fondo?.movimiento ?? .5, solo_fondo: `${base}.fondo.png`, real: `${base}.png`};
        await still(frame, e.real, null);
        await still(frame, e.solo_fondo, 'solo-fondo');
        if (frame2 > frame) { e.solo_fondo2 = `${base}.fondo-1s.png`; await still(frame2, e.solo_fondo2, 'solo-fondo'); }
        if (scene.model3d) {
          e.escena = `${base}.escena.png`; e.blanco = `${base}.blanco.png`; e.negro = `${base}.negro.png`;
          await still(frame, e.escena, 'escena'); await still(frame, e.blanco, 'blanco'); await still(frame, e.negro, 'negro');
        }
        especificacion.push(e);
      }
      offset += count;
    }
  } finally { await browser.close({silent: true}).catch(() => {}); }
  const spec = join(outDir, 'fondos-spec.json');
  await fs.writeFile(spec, JSON.stringify({scenes: especificacion}));
  const {stdout} = await run(resolvePythonBin(), [FONDOS_PY, spec], {maxBuffer: 8 << 20, timeout: 15 * 60 * 1000});
  const resultado = JSON.parse(stdout);
  for (const sc of resultado.scenes) sc.imagen = especificacion.find((e) => e.scene === sc.scene)?.real;
  if (clave) await guardarCache(dir, 'fondos', clave, outDir, resultado);
  return {...resultado, carpeta: outDir};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args[0]) { console.error('Uso: node comprobar-fondos.mjs <carpeta-del-proyecto> [--gl angle|swangle] [--escena <id>]'); process.exit(2); }
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const dir = resolve(args[0]);
  const manifest = JSON.parse(await fs.readFile(join(dir, 'manifest.json'), 'utf8'));
  const salida = await auditarFondos({dir, manifest, outDir: join(dir, 'visual-audit', 'fondos-manual'), gl: opt('--gl', process.platform === 'darwin' ? 'angle' : 'swangle'), soloEscena: opt('--escena', null), onProgress: (p) => console.error(`· fondo de ${p.scene}…`)});
  console.log(JSON.stringify(salida, null, 2));
  if (!salida.passed) process.exitCode = 1;
}
