import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parametrosDesdeReaVideo, resumenParametrosParaArquitecto } from '../resources/motor/kit/rea-parametros.mjs';
import { validarKit } from '../resources/motor/kit/catalogo.mjs';
import { analizarReferenciasConSubagentes, combinarReferenciasVideo, crearSesionEstiloDesdeAnalisis, crearSesionEstilo } from '../resources/motor/laboratorio/taller-estilos.mjs';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'rea-video', 'referencia-22-planos');

test('measures shots, BPM, SFX and colour from the REA-VIDEO breakdown', () => {
  const { medido, notas } = parametrosDesdeReaVideo(FIXTURE);
  assert.equal(medido.planos, 22);
  assert.ok(Math.abs(medido.duracionPlano.mediana - 1.0) <= 0.2, `median ${medido.duracionPlano.mediana}`);
  assert.equal(medido.musica.bpm, 124.5);
  assert.ok(medido.musica.cobertura > 0.9);
  assert.equal(Math.round(medido.musica.cambioDeSeccion.posicion * 100), 82);
  assert.equal(medido.sfx.total, 6);
  assert.equal(medido.sfx.audibles, 2);
  assert.equal(medido.sfx.tipos.ding, 1);
  assert.ok(medido.color.saturacion > 0 && medido.color.negrosPct > 0);
  assert.ok(notas.some((n) => n.includes('124.5 BPM')));
});

test('kitPropuesto validates against the kit catalogue and every value cites its measurement', () => {
  const { kitPropuesto, notas } = parametrosDesdeReaVideo(FIXTURE);
  const v = validarKit(kitPropuesto);
  assert.equal(v.valido, true, v.problemas?.join('; '));
  for (const h of ['ritmo', 'transiciones', 'musica', 'sfx', 'color']) {
    assert.ok(kitPropuesto.herramientas[h], `missing ${h}`);
    assert.ok(notas.some((n) => n.startsWith(h)), `no nota for ${h}`);
  }
  // REA-VIDEO without a vision model read no on-screen text: no subtitle proposal, and the note sends the
  // architect to look at the frames instead of switching subtitles off.
  assert.equal(kitPropuesto.herramientas.subtitulos, undefined);
  assert.ok(notas.some((n) => /subtitulos: sin propuesta/.test(n)));
  assert.ok(kitPropuesto.herramientas.ritmo.planoMinimo <= 0.7);
  // a muted reference (mean saturation ~0.23) asks for less saturation than the footage has
  assert.ok(kitPropuesto.herramientas.color.saturacion < 1, `saturacion ${kitPropuesto.herramientas.color.saturacion}`);
  assert.match(kitPropuesto.herramientas.musica.busquedas.pulso[0], /124 bpm|125 bpm/);
});

test('resumenParametrosParaArquitecto lists measurements, the proposed kit and the keep-numbers rule', () => {
  const texto = resumenParametrosParaArquitecto(parametrosDesdeReaVideo(FIXTURE));
  assert.ok(texto.includes('MEDIDO EN LA REFERENCIA'));
  assert.ok(texto.includes('KIT PROPUESTO'));
  assert.ok(texto.includes('124.5 BPM'));
  assert.match(texto, /conserva los números medidos/);
  assert.equal(resumenParametrosParaArquitecto({ medido: {} }), '');
});

test('colour falls back to ffmpeg signalstats on the shot frames when breakdown has no grade', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-rea-param-'));
  try {
    mkdirSync(join(dir, 'shots'));
    writeFileSync(join(dir, 'shots', 'shot_001.jpg'), '');
    writeFileSync(join(dir, 'breakdown.json'), JSON.stringify({ shots: [{ duration: 1, start: 0 }] }));
    const runner = () => 'lavfi.signalstats.SATAVG=20\nlavfi.signalstats.YLOW=30\nlavfi.signalstats.YHIGH=204';
    const { medido, kitPropuesto } = parametrosDesdeReaVideo(dir, { runner });
    assert.equal(medido.color.fuente, 'ffmpeg signalstats');
    assert.equal(kitPropuesto.herramientas.color.techoLuces, 0.8);
    assert.equal(validarKit(kitPropuesto).valido, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('missing or corrupt breakdown.json gives an empty measurement without throwing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-rea-param-'));
  try {
    assert.deepEqual(parametrosDesdeReaVideo(dir).medido, {});
    writeFileSync(join(dir, 'breakdown.json'), '{no json');
    assert.deepEqual(parametrosDesdeReaVideo(dir).medido, {});
    assert.deepEqual(parametrosDesdeReaVideo('').notas, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('taller-estilos stores parametros and parametrosTexto on each analysed reference', async () => {
  const r = await analizarReferenciasConSubagentes({
    videos: [{ nombre: 'ref.mp4', videoPath: '/tmp/ref.mp4' }],
    analizarVideo: async ({ videoPath }) => ({ videoPath, hash: 'h1', outDir: FIXTURE, paquete: {} }),
    sintetizar: () => 'md'
  });
  const ref = r.exitosos[0];
  assert.equal(ref.parametros.medido.planos, 22);
  assert.ok(ref.parametrosTexto.includes('KIT PROPUESTO'));
  assert.equal(ref.parametrosError, undefined);
  assert.equal(combinarReferenciasVideo([], [ref])[0].parametrosTexto, ref.parametrosTexto);
});

test('a failure measuring parameters never breaks the reference analysis', async () => {
  const r = await analizarReferenciasConSubagentes({
    videos: [{ nombre: 'ref.mp4', videoPath: '/tmp/ref.mp4' }],
    analizarVideo: async ({ videoPath }) => ({ videoPath, hash: 'h2', outDir: '/no/existe', paquete: {} }),
    sintetizar: () => 'md',
    medirParametros: () => { throw new Error('boom'); }
  });
  assert.equal(r.exitosos.length, 1);
  assert.equal(r.exitosos[0].parametrosError, 'boom');
  assert.equal(r.exitosos[0].videoMdResumen, 'md');
});

test('crearSesionEstiloDesdeAnalisis keeps parametros handed over by the route', () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-rea-ws-'));
  try {
    const s = crearSesionEstiloDesdeAnalisis(ws, { videoPath: '/x.mp4', hash: 'h', outDir: FIXTURE, parametrosTexto: 'T', parametros: { medido: { planos: 1 } } });
    assert.equal(s.referenciasVideo[0].parametrosTexto, 'T');
    assert.equal(s.referenciasVideo[0].parametros.medido.planos, 1);
  } finally { rmSync(ws, { recursive: true, force: true }); }
});
