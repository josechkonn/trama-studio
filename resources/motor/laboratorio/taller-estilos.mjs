// Taller de Creación de Estilos dentro del Laboratorio: sesiones persistentes, prompt de arquitectura de estilo,
// integración con el Council y generación/validación de paquetes .trama-style en espacio de usuario.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  FASES_ETAPA,
  MOTORES_BASE,
  SCHEMA_VERSION_ESTILO,
  esIdEstiloValido,
  slugEstilo,
  validarManifiestoEstilo,
  verificarEstiloNativo
} from '../estilos-paquete.mjs';

const idSeguro = (id) => /^[a-z0-9_-]{4,80}$/i.test(String(id || ''));
const nuevoId = (prefijo) => `${prefijo}_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`;
const leerJson = (ruta, defecto) => {
  try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return defecto; }
};
const escribirJson = (ruta, datos) => {
  mkdirSync(join(ruta, '..'), { recursive: true });
  const tmp = `${ruta}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(datos, null, 2), 'utf8');
  renameSync(tmp, ruta);
};

// Los niveles de razonamiento que pueden ofrecer los modelos de la cuenta (Claude, Codex, Antigravity). El que elige el
// usuario ya sale de lo que soporta su modelo; aquí solo se descarta lo desconocido y cada motor ajusta el resto.
const NIVELES_INTENSIDAD = new Set(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']);

export function normalizarIntensidad(effort) {
  const v = String(effort || '').trim().toLowerCase();
  if (v === 'hard') return 'high';
  return NIVELES_INTENSIDAD.has(v) ? v : 'medium';
}

export function rutaSesionesEstilo(ws) {
  return join(ws, 'laboratorio', 'estilos-sesiones');
}

function borradorInicial() {
  const manifest = {
    schemaVersion: SCHEMA_VERSION_ESTILO,
    id: `mi-estilo-${Date.now().toString(36).slice(-4)}`,
    nombre: 'Nuevo Estilo Audiovisual',
    descripcion: 'Define el tono, ritmo, formato y reglas visuales conversando con la IA.',
    motorBase: 'flujo',
    version: '1.0.0',
    icono: 'claqueta',
    containsCode: false,
    minRuntimeVersion: '1.0.0',
    etapas: [
      { nombre: 'Guion', listo: 'guion.md', copiar: true, fase: 'guion' },
      { nombre: 'Voz', listo: 'audio/voz.wav', fase: 'sonido' },
      { nombre: 'Video', listo: 'out/video.mp4', fase: 'video' },
      { nombre: 'Portada', listo: 'portada.png', fase: 'entrega' }
    ],
    reglas: {
      formatoDual: true,
      voz: 'opcional',
      checksNativos: ['audio', 'guion', 'contraste', 'formato']
    }
  };
  const skillMd = `---
name: ${manifest.id}
description: ${manifest.descripcion}
---

# ${manifest.nombre}

## Formato
Soporta vertical (9:16, 1080x1920) y horizontal (16:9, 1920x1080).

## Reglas visuales
- Define aquí la identidad, ritmo de planos, tipografía y sonido.
`;
  return {
    manifest,
    skillMd,
    archivosExtra: [],
    verificacion: verificarEstiloNativo({ manifest, skillMd, archivos: ['manifest.json', 'SKILL.md'] })
  };
}

export function listarSesionesEstilo(ws) {
  const dir = rutaSesionesEstilo(ws);
  let archivos = [];
  try { archivos = readdirSync(dir); } catch { return []; }
  return archivos
    .filter((f) => f.endsWith('.json'))
    .map((f) => leerJson(join(dir, f), null))
    .filter(Boolean)
    .map((s) => ({
      id: s.id,
      titulo: s.titulo,
      creada: s.creada,
      actualizada: s.actualizada,
      mensajes: s.mensajes?.length || 0,
      nombreEstilo: s.borrador?.manifest?.nombre || '',
      motorBase: s.borrador?.manifest?.motorBase || ''
    }))
    .sort((a, b) => String(b.actualizada).localeCompare(String(a.actualizada)));
}

export function crearSesionEstilo(ws, titulo = 'Nuevo estilo') {
  const ahora = new Date().toISOString();
  const sesion = {
    id: nuevoId('est'),
    titulo: String(titulo || 'Nuevo estilo').slice(0, 80),
    creada: ahora,
    actualizada: ahora,
    mensajes: [],
    borrador: borradorInicial()
  };
  return guardarSesionEstilo(ws, sesion);
}

export function crearSesionEstiloDesdeAnalisis(ws, analisis = {}) {
  const sesion = crearSesionEstilo(ws, analisis.titulo || 'Estilo desde referencia');
  sesion.referenciaVideo = {
    videoPath: String(analisis.videoPath || ''),
    hash: String(analisis.hash || ''),
    outDir: String(analisis.outDir || ''),
    reportHtmlPath: String(analisis.reportHtmlPath || ''),
    videoMdResumen: String(analisis.videoMdResumen || '').slice(0, 24_000),
    creada: new Date().toISOString()
  };
  return guardarSesionEstilo(ws, sesion);
}

export function leerSesionEstilo(ws, id) {
  if (!idSeguro(id)) return null;
  return leerJson(join(rutaSesionesEstilo(ws), `${id}.json`), null);
}

export function guardarSesionEstilo(ws, sesion) {
  if (!idSeguro(sesion?.id)) throw new Error('Sesión de estilo inválida.');
  sesion.actualizada = new Date().toISOString();
  escribirJson(join(rutaSesionesEstilo(ws), `${sesion.id}.json`), sesion);
  return sesion;
}

export function eliminarSesionEstilo(ws, id) {
  if (!idSeguro(id)) return false;
  const ruta = join(rutaSesionesEstilo(ws), `${id}.json`);
  if (!existsSync(ruta)) return false;
  rmSync(ruta, { force: true });
  return true;
}

export function promptArquitectoEstilos({ mensaje, borrador, historial = '', intensidad = 'medium', referenciaVideo = null }) {
  const manifestActual = borrador?.manifest || {};
  const skillActual = borrador?.skillMd || '';
  const bloqueReferencia = referenciaVideo?.videoMdResumen
    ? `\n## Análisis técnico del video de referencia (VIDEO.md)\nAbstrae la FORMA (ritmo de cortes, empaque visual, subtítulos, paleta, audio/BPM, tipo de producción) y descarta el contenido o tema específico del video original:\n${referenciaVideo.videoMdResumen}\n`
    : '';
  return `Eres Arquitecto de Estilos Audiovisuales en TRAMA Studio (nivel de profundidad seleccionado: ${intensidad}).
Tu trabajo es diseñar junto al creador un estilo audiovisual completo, portable (.trama-style) y verificable por el verificador nativo de TRAMA.

## Motores base disponibles en TRAMA
${MOTORES_BASE.join(', ')}

## Fases válidas para etapas
${FASES_ETAPA.join(', ')}

## Borrador actual del estilo
### manifest.json
${JSON.stringify(manifestActual, null, 2)}

### SKILL.md actual
${skillActual}
${bloqueReferencia}
${historial ? `## Conversación previa\n${historial}\n` : ''}
## Mensaje del creador
${mensaje}

## Reglas de diseño
1. Mantén el estilo declarativo y portable por defecto (sin código arbitrario salvo que el creador pida explícitamente una plantilla Remotion/Three.js o script propio).
2. Todo estilo soporta formato dual: vertical (9:16) y horizontal (16:9), reflejado en la sección \`## Formato\` del \`SKILL.md\`.
3. \`SKILL.md\` debe tener frontmatter YAML con \`name\` y \`description\`.
4. Si hay una decisión creativa con tradeoffs reales (ej. voz grabada vs TTS, ritmo rápido vs explicativo, 2D vs 3D), pon \`"sugerir_council": true\` y redacta \`"pregunta_council"\`.
5. Responde en español claro, directo y sin relleno.

Devuelve SOLO un JSON válido (sin texto fuera):
{
  "respuesta": "markdown breve explicando qué diseñaste o ajustaste y qué sigue",
  "sugerir_council": false,
  "pregunta_council": "",
  "propuestaEstilo": {
    "id": "slug-en-minusculas",
    "nombre": "Nombre del estilo",
    "descripcion": "Descripción breve y clara",
    "motorBase": "uno de ${MOTORES_BASE.join('|')}",
    "icono": "claqueta",
    "etapas": [
      { "nombre": "Guion", "listo": "guion.md", "copiar": true, "fase": "guion" }
    ],
    "reglas": {
      "formatoDual": true,
      "voz": "opcional",
      "checksNativos": ["audio", "guion", "contraste", "formato"]
    },
    "skillMd": "---\\nname: slug\\ndescription: ...\\n---\\n\\n# Nombre\\n\\n## Formato\\nVertical (9:16) y Horizontal (16:9)..."
  }
}`;
}

export function enmarcarPreguntaEstilo({ pregunta, borrador, historial = '' }) {
  const m = borrador?.manifest || {};
  return `${pregunta}

## Borrador del estilo en diseño
- Nombre: ${m.nombre || 'Sin nombre'}
- Motor base: ${m.motorBase || 'flujo'}
- Descripción: ${m.descripcion || '(sin descripción)'}
${historial ? `\n## Lo conversado en el taller\n${String(historial).slice(0, 2500)}\n` : ''}
Lo que está en juego: diseñar un estilo audiovisual con identidad clara, fácil de producir repetidamente y con alta retención.`;
}

export function aplicarPropuestaEstilo(sesion, propuesta) {
  if (!propuesta || typeof propuesta !== 'object') return sesion;
  const actual = sesion.borrador || borradorInicial();
  const prevManifest = actual.manifest || {};

  const nombre = String(propuesta.nombre || prevManifest.nombre || 'Nuevo Estilo').trim();
  const idCandidato = String(propuesta.id || '').trim();
  const id = esIdEstiloValido(idCandidato) ? idCandidato : (esIdEstiloValido(prevManifest.id) ? prevManifest.id : slugEstilo(nombre));

  const fusionado = {
    ...prevManifest,
    schemaVersion: SCHEMA_VERSION_ESTILO,
    id,
    nombre,
    descripcion: String(propuesta.descripcion || prevManifest.descripcion || '').trim(),
    motorBase: MOTORES_BASE.includes(propuesta.motorBase) ? propuesta.motorBase : (prevManifest.motorBase || 'flujo'),
    icono: String(propuesta.icono || prevManifest.icono || 'claqueta').trim(),
    etapas: Array.isArray(propuesta.etapas) && propuesta.etapas.length ? propuesta.etapas : prevManifest.etapas,
    reglas: propuesta.reglas && typeof propuesta.reglas === 'object' ? { ...(prevManifest.reglas || {}), ...propuesta.reglas } : prevManifest.reglas
  };

  const val = validarManifiestoEstilo(fusionado);
  const manifest = val.manifest;
  const skillMd = String(propuesta.skillMd || actual.skillMd || '');
  const verificacion = verificarEstiloNativo({
    manifest,
    skillMd,
    archivos: ['manifest.json', 'SKILL.md', ...(actual.archivosExtra || []).map((a) => a.ruta)]
  });

  return {
    ...sesion,
    borrador: {
      ...actual,
      manifest,
      skillMd,
      validacion: { valido: val.valido, problemas: val.problemas },
      verificacion
    }
  };
}
