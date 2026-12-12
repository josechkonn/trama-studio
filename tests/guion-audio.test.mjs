import test from 'node:test';
import assert from 'node:assert/strict';
import { fijarAudioPlano, audioDePlanos } from '../resources/motor/guion-audio.mjs';

const sin = `# Guion

Intro libre | con barra

| # | t | dur | escena | narración |
|---|---|---|---|---|
| 1 | 0 | 4 | Calle | «Hola mundo» |
| 2 | 4 | 3 | Puerta | |
| 3 | 7 | 5 | Mesa | «Adiós» |

Fin.
`;
const con = `| # | t | narración | audio | fuente |
|---|---|---|---|---|
| 1 | 0 | «a» | off | x |
| 2 | 3 | «b» |  escena  | y |
`;

test('fija el valor en una columna audio existente sin tocar el resto', () => {
  const r = fijarAudioPlano(con, 1, 'escena');
  assert.equal(r, con.replace('| «a» | off |', '| «a» | escena |'));
  assert.equal(fijarAudioPlano(con, 2, 'off'), con.replace('|  escena  |', '|  off  |'));
});

test('sin columna audio la inserta tras narración, off en las demás filas', () => {
  const r = fijarAudioPlano(sin, 2, 'escena');
  assert.match(r, /\| # \| t \| dur \| escena \| narración \| audio \|/);
  assert.match(r, /\| 1 \| 0 \| 4 \| Calle \| «Hola mundo» \| off \|/);
  assert.match(r, /\| 2 \| 4 \| 3 \| Puerta \| \| escena \|/);
  assert.match(r, /\| 3 \| 7 \| 5 \| Mesa \| «Adiós» \| off \|/);
  assert.equal(r.split('\n').length, sin.split('\n').length);
  assert.ok(r.startsWith('# Guion\n\nIntro libre | con barra\n\n'));
  assert.ok(r.endsWith('\nFin.\n'));
  assert.deepEqual(audioDePlanos(r), { 1: 'off', 2: 'escena', 3: 'off' });
});

test('insertar la columna en medio de la tabla respeta las columnas posteriores', () => {
  const md = '| # | t | narración | fuente |\n|---|---|---|---|\n| 1 | 0 | «a» | x |\n';
  const r = fijarAudioPlano(md, 1, 'escena');
  assert.equal(r, '| # | t | narración | audio | fuente |\n|---|---|---|---|---|\n| 1 | 0 | «a» | escena | x |\n');
});

test('plano inexistente o valor inválido lanzan error en español y no cambian nada', () => {
  assert.throws(() => fijarAudioPlano(sin, 9, 'off'), /El plano 9 no existe en el guion/);
  assert.throws(() => fijarAudioPlano(sin, 1, 'voz'), /Fuente de audio no válida: «voz»/);
  assert.throws(() => fijarAudioPlano('sin tabla', 1, 'off'), /no tiene tabla técnica/);
});

test('audioDePlanos lee la columna con origenAudio; sin columna todo es off', () => {
  assert.deepEqual(audioDePlanos(con), { 1: 'off', 2: 'escena' });
  assert.deepEqual(audioDePlanos(sin), { 1: 'off', 2: 'off', 3: 'off' });
  assert.deepEqual(audioDePlanos('nada'), {});
});
