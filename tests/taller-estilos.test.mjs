import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  normalizarIntensidad,
  listarSesionesEstilo,
  crearSesionEstilo,
  leerSesionEstilo,
  guardarSesionEstilo,
  eliminarSesionEstilo,
  promptArquitectoEstilos,
  enmarcarPreguntaEstilo,
  aplicarPropuestaEstilo,
  crearSesionEstiloDesdeAnalisis
} from '../resources/motor/laboratorio/taller-estilos.mjs';

function conTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'trama-taller-estilos-'));
  return Promise.resolve().then(() => fn(dir)).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('normalizarIntensidad conserva los niveles que el modelo de la cuenta soporta (default medium)', () => {
  for (const nivel of ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']) assert.equal(normalizarIntensidad(nivel), nivel);
  assert.equal(normalizarIntensidad(' XHigh '), 'xhigh');
  assert.equal(normalizarIntensidad('hard'), 'high');
  assert.equal(normalizarIntensidad('otra'), 'medium');
  assert.equal(normalizarIntensidad(undefined), 'medium');
});


test('CRUD de sesiones de taller de estilos bajo <workspace>/laboratorio/estilos-sesiones', async () => {
  await conTmp(async (ws) => {
    const sesion = crearSesionEstilo(ws, 'Estilo Documental Tech');
    assert.ok(sesion.id.startsWith('est_'));
    assert.equal(sesion.titulo, 'Estilo Documental Tech');
    assert.ok(sesion.borrador);

    const lista = listarSesionesEstilo(ws);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].id, sesion.id);

    const leida = leerSesionEstilo(ws, sesion.id);
    assert.equal(leida.id, sesion.id);
    assert.equal(leerSesionEstilo(ws, '../etc/passwd'), null);

    leida.mensajes.push({ id: 'm1', rol: 'usuario', texto: 'Quiero un estilo rápido.' });
    guardarSesionEstilo(ws, leida);
    assert.equal(leerSesionEstilo(ws, sesion.id).mensajes.length, 1);

    assert.equal(eliminarSesionEstilo(ws, sesion.id), true);
    assert.equal(listarSesionesEstilo(ws).length, 0);
  });
});

test('promptArquitectoEstilos incluye borrador actual, motores base y pide JSON estructurado', () => {
  const prompt = promptArquitectoEstilos({
    mensaje: 'Quiero un documental tech con ritmo de 1.2s por plano',
    borrador: {
      manifest: {
        schemaVersion: 1,
        id: 'doc-tech',
        nombre: 'Doc Tech',
        descripcion: 'Documental rápido',
        motorBase: 'documental',
        etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }]
      },
      skillMd: '# Doc Tech'
    },
    historial: 'Usuario: hola',
    intensidad: 'high'
  });
  assert.match(prompt, /documental/);
  assert.match(prompt, /cartoon-3d/);
  assert.match(prompt, /propuestaEstilo/);
  assert.match(prompt, /sugerir_council/);
  assert.match(prompt, /high/i);
});

test('enmarcarPreguntaEstilo prepara el contexto del borrador para correrCouncil', () => {
  const enmarcada = enmarcarPreguntaEstilo({
    pregunta: '¿Conviene usar voz de IA o voz grabada para este estilo?',
    borrador: { manifest: { nombre: 'Doc Tech', motorBase: 'documental', descripcion: 'Rápido' } },
    historial: 'Usuario: Quiero escalar a 5 videos por semana.'
  });
  assert.match(enmarcada, /Doc Tech/);
  assert.match(enmarcada, /documental/);
  assert.match(enmarcada, /5 videos por semana/);
});

test('aplicarPropuestaEstilo fusiona la propuesta, valida manifest y calcula verificación nativa', () => {
  const sesion = {
    id: 'est_1',
    borrador: {
      manifest: {
        schemaVersion: 1,
        id: 'estilo-prueba',
        nombre: 'Estilo Prueba',
        descripcion: 'Inicial',
        motorBase: 'flujo',
        etapas: [{ nombre: 'Guion', listo: 'guion.md', fase: 'guion' }]
      },
      skillMd: '---\nname: estilo-prueba\ndescription: Inicial.\n---\n\n## Formato\nVertical y horizontal.'
    }
  };

  const actualizado = aplicarPropuestaEstilo(sesion, {
    nombre: 'Estilo Neón Rápido',
    descripcion: 'Motion graphics de alto contraste y ritmo veloz.',
    motorBase: 'flujo',
    etapas: [
      { nombre: 'Guion', listo: 'guion.md', fase: 'guion' },
      { nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }
    ],
    skillMd: '---\nname: estilo-neon-rapido\ndescription: Motion graphics veloz.\n---\n\n# Estilo Neón Rápido\n\n## Formato\nVertical (9:16) y horizontal (16:9).'
  });

  assert.equal(actualizado.borrador.manifest.nombre, 'Estilo Neón Rápido');
  assert.equal(actualizado.borrador.manifest.etapas.length, 2);
  assert.equal(actualizado.borrador.verificacion.valido, true);
});

test('crearSesionEstiloDesdeAnalisis pre-carga referenciaVideo y promptArquitectoEstilos inyecta VIDEO.md', async () => {
  await conTmp(async (ws) => {
    const sesion = crearSesionEstiloDesdeAnalisis(ws, {
      titulo: 'Estilo desde Referencia Tech',
      videoPath: '/tmp/ref.mp4',
      hash: 'abc123',
      outDir: '/tmp/out/abc123',
      reportHtmlPath: '/tmp/out/abc123/report.html',
      videoMdResumen: '### Ritmo y cortes (video/rhythm.md)\n28 cortes/min.\n\n### Sonido\n128 BPM.'
    });

    assert.equal(sesion.referenciaVideo.hash, 'abc123');
    assert.equal(sesion.referenciaVideo.reportHtmlPath, '/tmp/out/abc123/report.html');
    assert.equal(leerSesionEstilo(ws, sesion.id).referenciaVideo.hash, 'abc123');

    const prompt = promptArquitectoEstilos({
      mensaje: 'Genera el estilo base',
      borrador: sesion.borrador,
      referenciaVideo: sesion.referenciaVideo
    });
    assert.match(prompt, /28 cortes\/min/);
    assert.match(prompt, /128 BPM/);
    assert.match(prompt, /descarta el contenido/i);
  });
});
