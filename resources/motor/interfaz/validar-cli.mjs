#!/usr/bin/env node
// Validates a style's interfaz.json: `node validar-cli.mjs <interfaz.json> <motorBase>`. Exit 0 = OK, 1 = problems.
import { readFileSync } from 'node:fs';
import { capacidadesNativas, estiloDeMotor, resolverCapacidades, validarInterfaz } from './capacidades.mjs';

const [ruta, motorBase] = process.argv.slice(2);
if (!ruta || !motorBase) {
  console.log('Uso: node validar-cli.mjs <interfaz.json> <motorBase>');
  process.exit(1);
}
if (!estiloDeMotor(motorBase)) {
  console.log(`motorBase desconocido: "${motorBase}".`);
  process.exit(1);
}

let obj;
try {
  obj = JSON.parse(readFileSync(ruta, 'utf8'));
} catch (e) {
  console.log(`interfaz.json no es un JSON válido: ${e.message}`);
  process.exit(1);
}

const val = validarInterfaz(obj, { motorBase });
if (!val.valido) {
  for (const p of val.problemas) console.log(`- ${p}`);
  process.exit(1);
}

const nativas = capacidadesNativas(estiloDeMotor(motorBase));
const finales = resolverCapacidades({ motorBase, interfaz: obj });
console.log('OK');
for (const k of Object.keys(finales)) {
  if (JSON.stringify(finales[k]) !== JSON.stringify(nativas[k])) console.log(`  ${k}: ${JSON.stringify(finales[k])}`);
}
