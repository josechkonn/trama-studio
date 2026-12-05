// Says whether a take was shot on a green screen (the background around the subject is saturated green).
//
//   node scripts/detectar-croma.mjs material/T01_a.mov   →   {"archivo":"material/T01_a.mov","croma":false}
//
// Without chroma a take keeps its real background: no cut-out over a generated background.
import { tieneCroma } from '../resources/motor/montaje-material/croma.mjs';

const archivo = process.argv[2];
if (!archivo) {
  console.error('Uso: node scripts/detectar-croma.mjs <video>');
  process.exit(2);
}
try {
  console.log(JSON.stringify({ archivo, croma: await tieneCroma(archivo) }));
} catch (e) {
  console.error(`No se pudo analizar ${archivo}: ${e.message}`);
  process.exit(1);
}
