// Small JSON files of the app: written whole or not at all, and readable only by the user.
import { chmodSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

export function leerJson(ruta, porDefecto) {
  try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return porDefecto; }
}

export function escribirPrivado(ruta, datos) {
  const temporal = `${ruta}.${process.pid}.tmp`;
  writeFileSync(temporal, JSON.stringify(datos, null, 1), { mode: 0o600 });
  chmodSync(temporal, 0o600);
  renameSync(temporal, ruta);
}
