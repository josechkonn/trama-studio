import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { registrarLaboratorio } from '../resources/motor/laboratorio/rutas.mjs';
import { carpetaBorradorEstilo } from '../resources/motor/laboratorio/taller-estilos.mjs';
import { hashPaqueteEstilo, promptCorreccionDesdeCritica } from '../resources/motor/laboratorio/prueba-real.mjs';
import { extraerJsonCritico } from '../resources/motor/critico-visual.mjs';
import { ffmpegBin } from '../resources/motor/medicion.mjs';

const manifest = {
  schemaVersion: 1, id: 'cine-prueba', nombre: 'Cine Prueba', descripcion: 'Cine contemplativo.', motorBase: 'flujo',
  etapas: [{ nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }]
};
const skillMd = '---\nname: cine-prueba\ndescription: Cine.\n---\n\n# Cine Prueba\n\n## Formato\nVertical y horizontal.\n';

function videoFalso(destino) {
  mkdirSync(join(destino, '..'), { recursive: true });
  const r = spawnSync(ffmpegBin(), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=320x180:d=2:r=30',
    '-f', 'lavfi', '-i', 'sine=frequency=300:duration=2', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', destino]);
  assert.equal(r.status, 0, String(r.stderr));
}

const VEREDICTO_MALO = '{"puntaje": 3, "fallos": [{"t": 1, "criterio": "planos", "severidad": "grave", "problema": "todos los planos son el mismo encuadre", "arreglo": "alternar escala en cada corte"}], "resumen": "plano"}';
const VEREDICTO_BUENO = '{"puntaje": 8, "fallos": [], "resumen": "bien"}';

/** ejecutarAcp stub: producer renders a fake video, critic answers from `criticas`, architect answers plain JSON. */
function crearIA(criticas) {
  const llamadas = [];
  const ejecutarAcp = async (body) => {
    llamadas.push(body);
    if (body.projectId.includes('estilo-prueba-produccion')) {
      videoFalso(join(body.customWorkspacePath, 'out', 'video.mp4'));
      writeFileSync(join(body.customWorkspacePath, 'NOTAS.md'), 'plano 1 medio, plano 2 medio');
      return { chatText: '{"respuesta": "hecho", "video": "out/video.mp4"}' };
    }
    if (body.projectId.includes('estilo-critico')) return { chatText: criticas.shift() || VEREDICTO_BUENO };
    return { chatText: '{"respuesta": "corregí las reglas de planos"}' };
  };
  return { llamadas, ejecutarAcp };
}

async function conServidor(ia, fn) {
  const ws = mkdtempSync(join(tmpdir(), 'trama-prueba-real-'));
  const app = express();
  app.use(express.json());
  registrarLaboratorio(app, { raiz: () => ws, appSupport: ws, ejecutarAcp: ia.ejecutarAcp, extraerJson: extraerJsonCritico });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn({ ws, base }); } finally { server.close(); rmSync(ws, { recursive: true, force: true }); }
}

const post = (url, body = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function sesionConPaquete(ws, base) {
  const { sesion } = await (await post(`${base}/api/laboratorio/estilos/sesiones`, { titulo: 'cine' })).json();
  const dir = carpetaBorradorEstilo(ws, sesion.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
  writeFileSync(join(dir, 'SKILL.md'), skillMd);
  return { id: sesion.id, dir };
}

async function esperarFin(base, id) {
  for (let i = 0; i < 200; i++) {
    const { sesion } = await (await fetch(`${base}/api/laboratorio/estilos/sesiones/${id}`)).json();
    if (!sesion.trabajo) return sesion;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('el trabajo no terminó');
}

test('prueba real: reprobada en la ronda 1, el arquitecto corrige el paquete, aprobada en la ronda 2', async () => {
  const ia = crearIA([VEREDICTO_MALO, VEREDICTO_BUENO]);
  await conServidor(ia, async ({ ws, base }) => {
    const { id, dir } = await sesionConPaquete(ws, base);
    const r = await post(`${base}/api/laboratorio/estilos/sesiones/${id}/prueba-real`, { brief: 'cómo nació TRAMA', rondas: 3 });
    assert.equal(r.status, 200);
    const sesion = await esperarFin(base, id);

    assert.equal(sesion.pruebaReal.aprobado, true);
    assert.equal(sesion.pruebaReal.ronda, 2);
    assert.equal(sesion.pruebaReal.hash, hashPaqueteEstilo(dir));
    assert.equal(sesion.pruebaReal.rondas.length, 2);
    assert.equal(sesion.pruebaReal.rondas[0].aprobado, false);

    const criticas = ia.llamadas.filter((b) => b.projectId.includes('estilo-critico'));
    assert.equal(criticas.length, 2);
    assert.equal(criticas[0].images.length, 2);
    assert.match(criticas[0].text, /plano 1 medio/); // the producer's notes reach the critic

    const produccion = ia.llamadas.find((b) => b.projectId.includes('estilo-prueba-produccion'));
    assert.match(produccion.text, /cómo nació TRAMA/);
    assert.match(produccion.text, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok(produccion.customWorkspacePath.endsWith(join('pruebas', 'r1')));

    const arquitecto = ia.llamadas.filter((b) => b.projectId.includes('estilo-chat'));
    assert.equal(arquitecto.length, 1);
    assert.match(arquitecto[0].text, /todos los planos son el mismo encuadre/);
    assert.equal(arquitecto[0].customWorkspacePath, dir);

    assert.ok(existsSync(join(dir, '..', 'pruebas', 'r1', 'critica', 'veredicto.json')));
    assert.ok(existsSync(join(dir, '..', 'pruebas', 'r2', 'critica', 'hoja.png')));
    assert.ok(sesion.mensajes.some((m) => m.pruebaReal?.ronda === 1 && /grave/i.test(m.texto)));
  });
});

test('prueba real: al agotar las rondas queda reprobada y no se llama al arquitecto después de la última', async () => {
  const ia = crearIA([VEREDICTO_MALO]);
  await conServidor(ia, async ({ ws, base }) => {
    const { id } = await sesionConPaquete(ws, base);
    await post(`${base}/api/laboratorio/estilos/sesiones/${id}/prueba-real`, { rondas: 1 });
    const sesion = await esperarFin(base, id);
    assert.equal(sesion.pruebaReal.aprobado, false);
    assert.equal(sesion.pruebaReal.rondas.length, 1);
    assert.equal(ia.llamadas.filter((b) => b.projectId.includes('estilo-chat')).length, 0);
  });
});

test('prueba real: si el agente no deja video, la ronda queda reprobada con el motivo', async () => {
  const ia = { llamadas: [], ejecutarAcp: async (body) => { ia.llamadas.push(body); return { chatText: '{"respuesta": "no pude"}' }; } };
  await conServidor(ia, async ({ ws, base }) => {
    const { id } = await sesionConPaquete(ws, base);
    await post(`${base}/api/laboratorio/estilos/sesiones/${id}/prueba-real`, { rondas: 1 });
    const sesion = await esperarFin(base, id);
    assert.equal(sesion.pruebaReal.aprobado, false);
    assert.match(sesion.pruebaReal.resumen, /no existe/i);
    assert.equal(ia.llamadas.filter((b) => b.projectId.includes('estilo-critico')).length, 0);
  });
});

test('publicar exige una prueba real aprobada del paquete actual salvo que se fuerce', async () => {
  const ia = crearIA([VEREDICTO_BUENO]);
  await conServidor(ia, async ({ ws, base }) => {
    const { id, dir } = await sesionConPaquete(ws, base);
    const sinPrueba = await post(`${base}/api/laboratorio/estilos/sesiones/${id}/publicar`);
    assert.equal(sinPrueba.status, 409);
    assert.match((await sinPrueba.json()).error, /prueba real/i);

    await post(`${base}/api/laboratorio/estilos/sesiones/${id}/prueba-real`, { rondas: 1 });
    await esperarFin(base, id);
    assert.equal((await post(`${base}/api/laboratorio/estilos/sesiones/${id}/publicar`)).status, 200);

    writeFileSync(join(dir, 'reglas.md'), 'una regla nueva sin probar');
    assert.equal((await post(`${base}/api/laboratorio/estilos/sesiones/${id}/publicar`)).status, 409);
    assert.equal((await post(`${base}/api/laboratorio/estilos/sesiones/${id}/publicar`, { forzar: true })).status, 200);
  });
});

test('hashPaqueteEstilo cambia con el contenido e ignora la prueba visual sintética', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hash-paquete-'));
  try {
    writeFileSync(join(dir, 'SKILL.md'), 'a');
    const h1 = hashPaqueteEstilo(dir);
    writeFileSync(join(dir, 'prueba-visual.svg'), '<svg/>');
    assert.equal(hashPaqueteEstilo(dir), h1);
    writeFileSync(join(dir, 'SKILL.md'), 'b');
    assert.notEqual(hashPaqueteEstilo(dir), h1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('promptCorreccionDesdeCritica pide arreglar la causa en el paquete, con cada fallo y su tiempo', () => {
  const p = promptCorreccionDesdeCritica({
    ronda: 1, puntaje: 3, resumen: 'plano',
    fallos: [{ t: 1, criterio: 'planos', severidad: 'grave', problema: 'mismo encuadre', arreglo: 'alternar escala' }]
  });
  assert.match(p, /\[planos\]/);
  assert.match(p, /mismo encuadre/);
  assert.match(p, /alternar escala/);
  assert.match(p, /1 s/);
  assert.match(p, /causa/i);
});

test('desde-estilo abre un estilo publicado en una sesión nueva con su paquete completo', async () => {
  const ia = crearIA([]);
  await conServidor(ia, async ({ ws, base }) => {
    const { guardarEstiloUsuario } = await import('../resources/motor/estilos-paquete.mjs');
    const origen = mkdtempSync(join(tmpdir(), 'origen-estilo-'));
    mkdirSync(join(origen, 'skills'), { recursive: true });
    writeFileSync(join(origen, 'skills', 'montaje.md'), 'corta en la frase');
    await guardarEstiloUsuario(ws, { manifest, skillMd, origenDir: origen });
    rmSync(origen, { recursive: true, force: true });

    const r = await post(`${base}/api/laboratorio/estilos/sesiones/desde-estilo`, { id: 'cine-prueba' });
    assert.equal(r.status, 200);
    const { sesion } = await r.json();
    assert.equal(sesion.borrador.manifest.id, 'cine-prueba');
    assert.match(sesion.titulo, /Cine Prueba/);
    const dir = carpetaBorradorEstilo(ws, sesion.id);
    assert.equal(readFileSync(join(dir, 'skills', 'montaje.md'), 'utf8'), 'corta en la frase');
    assert.equal(sesion.pruebaReal, undefined);

    assert.equal((await post(`${base}/api/laboratorio/estilos/sesiones/desde-estilo`, { id: 'no-existe' })).status, 404);
  });
});

test('prueba real: acota maxTurns por rol e incluye reglas de eficiencia en producción', async () => {
  const ia = crearIA([VEREDICTO_MALO, VEREDICTO_BUENO]);
  await conServidor(ia, async ({ ws, base }) => {
    const { id } = await sesionConPaquete(ws, base);
    await post(`${base}/api/laboratorio/estilos/sesiones/${id}/prueba-real`, { brief: 'demo corta', rondas: 2 });
    const sesion = await esperarFin(base, id);
    assert.equal(sesion.pruebaReal.aprobado, true);

    const produccion = ia.llamadas.find((b) => b.projectId.includes('estilo-prueba-produccion'));
    const critico = ia.llamadas.find((b) => b.projectId.includes('estilo-critico'));
    const arquitecto = ia.llamadas.find((b) => b.projectId.includes('estilo-chat'));

    assert.ok(Number.isInteger(produccion.maxTurns) && produccion.maxTurns > 0 && produccion.maxTurns <= 60);
    assert.ok(Number.isInteger(critico.maxTurns) && critico.maxTurns > 0 && critico.maxTurns <= 10);
    assert.ok(Number.isInteger(arquitecto.maxTurns) && arquitecto.maxTurns > 0 && arquitecto.maxTurns <= 30);
    assert.match(produccion.text, /TRABAJO EFICIENTE/i);
    assert.match(produccion.text, /hoja de contactos/i);
  });
});
