import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  RUBRICA_BASE,
  UMBRAL_APROBACION,
  normalizarVeredicto,
  promptCritico,
  medirVideo,
  criticarVideo
} from '../resources/motor/critico-visual.mjs';
import { ffmpegBin } from '../resources/motor/medicion.mjs';

const conTmp = async (fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'critico-'));
  try { return await fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

// 4 s, 640x360: 2 s red then 2 s blue (one hard cut at 2 s), 440 Hz tone for the first 3 s, then silence.
function videoDePrueba(dir) {
  const salida = join(dir, 'prueba.mp4');
  const r = spawnSync(ffmpegBin(), ['-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=red:s=640x360:d=2:r=30',
    '-f', 'lavfi', '-i', 'color=c=blue:s=640x360:d=2:r=30',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3',
    '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=1',
    '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0[v];[2:a][3:a]concat=n=2:v=0:a=1[a]',
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', salida]);
  assert.equal(r.status, 0, String(r.stderr));
  return salida;
}

test('normalizarVeredicto: aprueba solo sin fallos graves y con puntaje sobre el umbral', () => {
  const ok = normalizarVeredicto({ puntaje: 8, fallos: [{ t: 3, criterio: 'sonido', severidad: 'leve', problema: 'p', arreglo: 'a' }], resumen: 'bien' });
  assert.equal(ok.valido, true);
  assert.equal(ok.aprobado, true);
  assert.equal(ok.puntaje, 8);
  assert.deepEqual(ok.fallos, [{ t: 3, criterio: 'sonido', severidad: 'leve', problema: 'p', arreglo: 'a' }]);

  const grave = normalizarVeredicto({ puntaje: 9.5, fallos: [{ criterio: 'integracion', severidad: 'GRAVE', problema: 'marcos sobre la cara' }] });
  assert.equal(grave.aprobado, false);
  assert.equal(grave.fallos[0].severidad, 'grave');

  const bajo = normalizarVeredicto({ puntaje: UMBRAL_APROBACION - 0.5, fallos: [] });
  assert.equal(bajo.aprobado, false);
});

test('normalizarVeredicto: lo que no es un veredicto nunca aprueba', () => {
  for (const crudo of [null, 'texto', { aprobado: true }, { puntaje: 'diez' }]) {
    const v = normalizarVeredicto(crudo);
    assert.equal(v.aprobado, false);
    assert.equal(v.valido, false);
  }
  // The model saying "aprobado: true" while listing a grave failure does not override the rule.
  assert.equal(normalizarVeredicto({ aprobado: true, puntaje: 9, fallos: [{ severidad: 'grave', problema: 'x' }] }).aprobado, false);
  // Score is clamped and severities default to "media".
  const v = normalizarVeredicto({ puntaje: 14, fallos: [{ problema: 'sin severidad' }] });
  assert.equal(v.puntaje, 10);
  assert.equal(v.fallos[0].severidad, 'media');
});

test('promptCritico incluye la rúbrica base, la del estilo, la intención, las medidas y los tiempos de cada celda', () => {
  const p = promptCritico({
    intencion: 'historia de cómo nació TRAMA',
    estilo: { nombre: 'Cine', descripcion: 'cine contemplativo' },
    rubricaEstilo: ['La luz siempre viene de la ventana'],
    medidas: { duracion: 12, cortes: [4, 8], lufs: -15, silencios: [], tiemposHoja: [0.5, 1.5] },
    notas: 'guion: E1, E2'
  });
  for (const r of RUBRICA_BASE) assert.ok(p.includes(r.id), `falta ${r.id}`);
  assert.match(p, /La luz siempre viene de la ventana/);
  assert.match(p, /historia de cómo nació TRAMA/);
  assert.match(p, /4(\.0)? s/);
  assert.match(p, /celda 1 = 0\.5 s/);
  assert.match(p, /"fallos"/);
});

test('medirVideo mide duración, el corte duro, la sonoridad y el silencio final', () => conTmp((dir) => {
  const m = medirVideo(videoDePrueba(dir));
  assert.ok(Math.abs(m.duracion - 4) < 0.15, `duración ${m.duracion}`);
  assert.equal(m.ancho, 640);
  assert.equal(m.tieneAudio, true);
  assert.equal(m.cortes.length, 1);
  assert.ok(Math.abs(m.cortes[0] - 2) < 0.1, `corte en ${m.cortes[0]}`);
  assert.ok(Number.isFinite(m.lufs));
  assert.ok(m.silencios.some((s) => s.desde >= 2.8 && s.desde <= 3.2), JSON.stringify(m.silencios));
}));

test('criticarVideo manda la hoja de contacto y la onda al modelo y guarda el veredicto normalizado', () => conTmp(async (dir) => {
  const video = videoDePrueba(dir);
  const salidaDir = join(dir, 'critica');
  const llamadas = [];
  const v = await criticarVideo({
    video, salidaDir, intencion: 'prueba', estilo: { nombre: 'X' },
    preguntar: async (texto, imagenes) => { llamadas.push({ texto, imagenes }); return '```json\n{"puntaje": 4, "fallos": [{"t": 2, "criterio": "corte", "severidad": "grave", "problema": "corte sin motivo", "arreglo": "cortar en la frase"}], "resumen": "malo"}\n```'; }
  });
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].imagenes.length, 2);
  for (const img of llamadas[0].imagenes) assert.ok(existsSync(img), img);
  assert.equal(v.aprobado, false);
  assert.equal(v.fallos[0].criterio, 'corte');
  assert.equal(v.medidas.cortes.length, 1);
  const guardado = JSON.parse(readFileSync(join(salidaDir, 'veredicto.json'), 'utf8'));
  assert.equal(guardado.aprobado, false);
  assert.equal(guardado.puntaje, 4);
}));

test('criticarVideo sin video devuelve un veredicto reprobado sin llamar al modelo', async () => {
  let llamado = false;
  const v = await criticarVideo({ video: '/no/existe.mp4', preguntar: async () => { llamado = true; return ''; } });
  assert.equal(llamado, false);
  assert.equal(v.aprobado, false);
  assert.match(v.resumen, /no existe/i);
});
