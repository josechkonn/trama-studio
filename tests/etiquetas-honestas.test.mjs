import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Labels that claim a check nobody ran, or expose internal tooling, must not come back.
const PROHIBIDO = [
  /CUADRA/, /PRIMARIA/, /Prueba Verificada/, /Cita Textual Verificada/, /Comunicado Oficial Primario/,
  /MÁXIMA ATENCIÓN/, /~224 PPM/, />Sincronizado</, /WebCodecs GPU Metal/,
  /TF-IDF/, /(?:Auditado|Normalizado) con [a-z]+\.py/, /Chromium headless/
];
const base = new URL('../src/components/', import.meta.url);
const archivos = [
  new URL('StudioDirector.tsx', base),
  ...readdirSync(new URL('panels/', base)).filter((f) => f.endsWith('.tsx')).map((f) => new URL(`panels/${f}`, base))
];

test('the creation flow shows no fixed label disguised as a check', () => {
  for (const archivo of archivos) {
    const texto = readFileSync(archivo, 'utf8');
    for (const patron of PROHIBIDO) assert.doesNotMatch(texto, patron, `${archivo.pathname}: ${patron}`);
  }
});

test('a figure shows the real result of its check, or that nobody checked it', () => {
  const idea = readFileSync(new URL('panels/PanelIdea.tsx', base), 'utf8');
  for (const esperado of ['cifra.cuadra === true', 'cifra.cuadra === false', 'Sin comprobar', "'Sin fuente'"]) {
    assert.ok(idea.includes(esperado), esperado);
  }
});
