// The Laboratorio designs styles at the cine-director level: each shot picks camera or digital scene, nothing generic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { promptArquitectoEstilos } from '../resources/motor/laboratorio/taller-estilos.mjs';
import { verificarEstiloNativo } from '../resources/motor/estilos-paquete.mjs';
import { validarPlanEscena, TIPOS_RECURSO } from '../resources/motor/plan-escenas/esquema.mjs';
import { construirPromptEscena } from '../resources/motor/plan-escenas/planificador.mjs';

const manifest = { schemaVersion: 1, id: 'mi-cine', nombre: 'Mi cine', descripcion: 'x', motorBase: 'compositor', version: '1.0.0', etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }] };
const skillMd = '---\nname: mi-cine\ndescription: x\n---\n## Formato\nvertical y horizontal\n';
const archivos = ['manifest.json', 'SKILL.md', 'interfaz.json', 'planificacion.json', 'skills/luz.md'];
const conPropias = (propias) => ({ version: 1, propias, reglas: ['skills/luz.md'] });
const errores = (interfaz, planificacion, estricto = true) => verificarEstiloNativo({ manifest, skillMd, archivos, interfaz, planificacion, estricto }).errores.join('\n');

test('the architect is told to choose camera or digital per shot, in both formats, and to avoid stock shots', () => {
  const prompt = promptArquitectoEstilos({ sesion: { borrador: { manifest: { motorBase: 'compositor' } } }, mensaje: 'un estilo de cine' });
  assert.match(prompt, /CÁMARA O DIGITAL/);
  assert.match(prompt, /crear_escena_digital/);
  assert.match(prompt, /9:16 y 16:9/);
  assert.match(prompt, /otro video/);
  assert.match(prompt, /proyectos_de_codigo/);
});

test('a style that edits recorded material must plan the medium of each shot and what makes it unique', () => {
  const material = { paneles: { material: true } };
  assert.match(errores(material, conPropias([])), /cámara o digital/);
  assert.match(errores(material, conPropias([{ id: 'medio', descripcion: 'cámara o digital y por qué' }])), /otro video/);
  const completo = conPropias([{ id: 'medio', descripcion: 'cámara o digital y por qué' }, { id: 'solo-aqui', descripcion: 'qué detalle no serviría para otro video' }]);
  assert.doesNotMatch(errores(material, completo), /cámara o digital|otro video/);
  assert.doesNotMatch(errores({}, conPropias([])), /cámara o digital/);
  assert.doesNotMatch(errores(material, conPropias([]), false), /cámara o digital/);
});

test('a scene plan may use a digital scene built from real files, and the planner explains when', () => {
  assert.ok(TIPOS_RECURSO.includes('digital'));
  const plan = { version: 1, escena: 'e1', numero: 1, duracion: 3, intencion: 'ver el antes y el después', tomas: [{ id: 'e1-t1', inicio: 0, duracion: 3, recursos: [{ tipo: 'digital', descripcion: 'comparar los dos videos reales' }], necesitaPrompt: false }] };
  assert.equal(validarPlanEscena(plan, { dimensiones: ['recursos'] }).valido, true);
  const prompt = construirPromptEscena({ escena: { id: 'e1', numero: 1, duracion: 3, texto: 'antes y después' }, estilo: { nombre: 'x', dir: '/x' }, plan: { dimensiones: ['recursos'], tomas: { min: 1, max: 2 }, prompts: {} }, rutas: [], previos: [] });
  assert.match(prompt, /"digital"/);
  assert.match(prompt, /otro video/);
});
