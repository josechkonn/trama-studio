import test from 'node:test';
import assert from 'node:assert/strict';
import {
  humanizarRutas,
  extraerAvances,
  quitarAvances,
  partirHerramientasParaAvance,
  debeCerrarLoteAutomatico,
  resumenLoteHerramientas
} from '../src/chatDirector.ts';

test('humanizarRutas: ruta Windows con backslash', () => {
  assert.equal(humanizarRutas('Listo: C:\\Users\\ana\\Videos\\final.mp4 guardado'), 'Listo: final.mp4 guardado');
});
test('humanizarRutas: ruta Windows con slash', () => {
  assert.equal(humanizarRutas('Ver C:/Users/ana/x.txt ahora'), 'Ver x.txt ahora');
});
test('humanizarRutas: ruta POSIX /Users', () => {
  assert.equal(humanizarRutas('Guardé /Users/jose/proyecto/guion.md.'), 'Guardé guion.md.');
});
test('humanizarRutas: enlace markdown a ruta', () => {
  assert.equal(humanizarRutas('Abre [el video](C:/Users/a/v.mp4) ya'), 'Abre el video ya');
});
test('humanizarRutas: ruta en backticks con espacios', () => {
  assert.equal(humanizarRutas('Está en `C:\\Users\\Ana Perez\\Mi Video.mp4`.'), 'Está en Mi Video.mp4.');
});
test('humanizarRutas: URL http intacta', () => {
  const t = 'Mira https://example.com/Users/a y http://x.com/home/b';
  assert.equal(humanizarRutas(t), t);
});
test('humanizarRutas: nombre relativo intacto', () => {
  const t = 'Edité guion.txt y assets/logo.png';
  assert.equal(humanizarRutas(t), t);
});
test('humanizarRutas: file:// y /Volumes', () => {
  assert.equal(humanizarRutas('file:///Users/a/b/c.png y /Volumes/Externo/p/d.mp4'), 'c.png y d.mp4');
});

test('extraerAvances: línea completa e incompleta', () => {
  const r = extraerAvances('hola\n» Guion listo. Ahora la voz.\n  » Voz en C:\\Users\\a\\v.mp3 lista\n» incomp');
  assert.deepEqual(r.avances, ['Guion listo. Ahora la voz.', 'Voz en v.mp3 lista']);
  assert.equal(r.resto, '» incomp');
});
test('extraerAvances: sin saltos devuelve todo como resto', () => {
  const r = extraerAvances('texto parcial');
  assert.deepEqual(r.avances, []);
  assert.equal(r.resto, 'texto parcial');
});

test('quitarAvances: elimina líneas » y colapsa blancos', () => {
  const t = 'Hola\n\n» Paso uno hecho\n\nResultado final';
  assert.equal(quitarAvances(t), 'Hola\n\nResultado final');
});
test('quitarAvances: sin avances no cambia', () => {
  assert.equal(quitarAvances('Listo.'), 'Listo.');
});

test('partirHerramientasParaAvance: separa completadas de activas sin perder en curso', () => {
  const tools = [
    { id: '1', name: 'Read', status: 'completed', target: 'a.txt' },
    { id: '2', name: 'Bash', status: 'error', target: 'npm test' },
    { id: '3', name: 'WebSearch', status: 'running', target: 'noticias' }
  ];
  const res = partirHerramientasParaAvance(tools);
  assert.deepEqual(res.cerradas.map((t) => t.id), ['1', '2']);
  assert.deepEqual(res.activas.map((t) => t.id), ['3']);
});

test('debeCerrarLoteAutomatico: dispara solo al alcanzar el límite de completadas', () => {
  const cinco = Array.from({ length: 5 }, (_, i) => ({ id: String(i), name: 'Read', status: 'completed' }));
  const conRunning = [...cinco, { id: 'r', name: 'Bash', status: 'running' }];
  const seis = [...cinco, { id: '6', name: 'Write', status: 'completed' }];
  assert.equal(debeCerrarLoteAutomatico(cinco, 6), false);
  assert.equal(debeCerrarLoteAutomatico(conRunning, 6), false);
  assert.equal(debeCerrarLoteAutomatico(seis, 6), true);
});

test('resumenLoteHerramientas: resume bloque en español sin rutas absolutas', () => {
  const lote = [
    { id: '1', name: 'WebSearch', status: 'completed', target: 'fuentes' },
    { id: '2', name: 'Read', status: 'completed', target: '/Users/jose/proyecto/datos.json' }
  ];
  const txt = resumenLoteHerramientas(lote);
  assert.match(txt, /2 pasos/);
  assert.doesNotMatch(txt, /\/Users\/jose/);
  assert.match(txt, /datos\.json/);
});
