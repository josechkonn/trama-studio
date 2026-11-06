// Independiza los datos de TRAMA Studio de la antigua instalación de FOCAL Studio.
// En la migración del nombre, varias carpetas de ~/Library/Application Support/TRAMA Studio quedaron como
// enlaces simbólicos a «FOCAL Studio». Al arrancar, cada enlace que apunte allí se reemplaza por una copia
// real (se copia primero a una carpeta temporal y solo entonces se sustituye el enlace), en segundo plano.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const apuntaAFocal = (ruta) => /\/FOCAL Studio(\/|$)/.test(ruta);

async function enlacesHaciaFocal(dir, profundidad = 0, out = []) {
  let entradas = [];
  try { entradas = await fs.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entradas) {
    const ruta = join(dir, e.name);
    if (e.isSymbolicLink()) {
      try {
        const real = await fs.realpath(ruta);
        if (apuntaAFocal(real)) out.push({ enlace: ruta, real });
      } catch { /* enlace roto: se deja como está */ }
    } else if (e.isDirectory() && profundidad < 2) {
      await enlacesHaciaFocal(ruta, profundidad + 1, out);
    }
  }
  return out;
}

async function materializar({ enlace, real }) {
  const temporal = join(dirname(enlace), `.${basename(enlace)}.migrando`);
  await fs.rm(temporal, { recursive: true, force: true });
  await fs.cp(real, temporal, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, errorOnExist: false, force: true });
  await fs.unlink(enlace);
  await fs.rename(temporal, enlace);
}

export async function independizarDeFocal(appSupportDir, log = console) {
  const marca = join(appSupportDir, '.independiente-de-focal');
  if (existsSync(marca)) return { omitido: true };
  // Si la carpeta entera de TRAMA es un enlace a FOCAL, se materializa primero.
  try {
    const st = await fs.lstat(appSupportDir);
    if (st.isSymbolicLink()) {
      const real = await fs.realpath(appSupportDir);
      if (apuntaAFocal(real)) await materializar({ enlace: appSupportDir, real });
    }
  } catch { await fs.mkdir(appSupportDir, { recursive: true }); }
  const pendientes = await enlacesHaciaFocal(appSupportDir);
  const hechos = [], fallidos = [];
  for (const item of pendientes) {
    try { await materializar(item); hechos.push(item.enlace); }
    catch (error) { fallidos.push({ enlace: item.enlace, error: error.message }); }
  }
  if (!fallidos.length) await fs.writeFile(marca, JSON.stringify({ fecha: new Date().toISOString(), copiados: hechos }, null, 2));
  if (hechos.length) log.log(`[TRAMA] Datos independizados de FOCAL Studio: ${hechos.length} carpetas copiadas.`);
  if (fallidos.length) log.warn('[TRAMA] No se pudieron independizar algunas carpetas (se reintentará en el próximo arranque):', fallidos);
  return { hechos, fallidos };
}
