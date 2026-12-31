import test from 'node:test';
import assert from 'node:assert/strict';
import { cifrasDe, comprobarDato, proponerCita, textoDeHtml } from '../resources/motor/fuentes.mjs';

const TEXTOS = [{ url: 'https://ejemplo.test/a', texto: 'The company was founded in 2004. Revenue growth reached 40% in 2025, up from 1,500 million.\nNothing else happened.' }];

test('textoDeHtml: deja el texto y quita menús, código y entidades', () => {
  const { titulo, texto } = textoDeHtml('<html><head><title>Uno &amp; dos</title><style>p{}</style></head><body><nav>Menú</nav><p>Hola&nbsp;<b>mundo</b></p><script>malo()</script><p>Fin &#8211; ya</p></body></html>');
  assert.equal(titulo, 'Uno & dos');
  assert.equal(texto, 'Hola mundo\nFin – ya');
});

test('cifrasDe: la misma cifra escrita de varias formas es una sola', () => {
  assert.deepEqual([...cifrasDe('1.500, 1,500 y 1500')], ['1500']);
  assert.deepEqual([...cifrasDe('2,5 y 2.50')], ['2.5']);
});

test('comprobarDato: propone la frase con las cifras y las palabras del dato', () => {
  const dato = { dato: 'Creció 40% en 2025', claves: 'revenue growth' };
  assert.match(proponerCita(dato, TEXTOS).cita, /^Revenue growth reached 40% in 2025/);
  assert.equal(comprobarDato(dato, TEXTOS).estado, 'propuesta');
  assert.equal(comprobarDato({ dato: 'Creció 41% en 2025', claves: 'revenue growth' }, TEXTOS).estado, 'sin fuente');
});

test('comprobarDato: la cita debe estar en la página y decir las mismas cifras', () => {
  const cita = 'revenue growth reached 40% in 2025';
  assert.equal(comprobarDato({ dato: 'Creció 40%', cita }, TEXTOS).estado, 'comprobado');
  assert.match(comprobarDato({ dato: 'Creció 45%', cita }, TEXTOS).motivo, /45/);
  assert.match(comprobarDato({ dato: 'Creció 40%', cita: 'growth was 40%' }, TEXTOS).motivo, /no está/);
  assert.equal(comprobarDato({ dato: 'Creció 40%', cita, url: 'https://otra.test' }, TEXTOS).estado, 'error');
});
