// Records a screen shot of TRAMA Studio like Video explicativo: a visible, controlled Chrome with a drawn cursor opens
// the app in read-only recording mode and runs the steps. No macOS permission; the creator's mouse is never used.
//
//   node scripts/grabar-pantalla.mjs <pasos.json> <salida.mp4> [--formato horizontal|vertical]
//
// pasos.json: {"duracion": 3.5, "pasos": [{"accion":"clic","texto":"Galería"}, {"accion":"esperar","segundos":1},
//              {"accion":"desplazar","cantidad":400}, {"accion":"resaltar","texto":"Modelos 3D"}]}
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { grabarPantallaTrama } from '../resources/motor/montaje-material/pantalla-trama.mjs';

const args = process.argv.slice(2);
const [archivoPasos, salida] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const formato = args[args.indexOf('--formato') + 1] === 'vertical' ? 'vertical' : 'horizontal';
if (!archivoPasos || !salida) {
  console.error('Uso: node scripts/grabar-pantalla.mjs <pasos.json> <salida.mp4> [--formato horizontal|vertical]');
  process.exit(2);
}
try {
  const datos = JSON.parse(await readFile(archivoPasos, 'utf8'));
  const r = await grabarPantallaTrama({ pasos: datos.pasos, duracion: datos.duracion, salida: resolve(salida), formato });
  console.log(JSON.stringify({ ok: true, salida: r.salida }));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
