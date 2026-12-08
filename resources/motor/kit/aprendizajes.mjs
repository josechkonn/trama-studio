// Style learnings: lessons the Laboratorio keeps between styles. They are stored as decisions with the
// ámbito 'estilo', so they live in the memory vault / graph and the style architect reads them before creating.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { guardarDecision, listarDecisiones, CARPETA_DECISIONES } from '../laboratorio/decisiones.mjs';

const MARCA_SEMILLAS = '.kit-semillas-v1';
const unaLinea = (s = '') => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Lessons from this project's real feedback (cine-director), written once per workspace. */
export const APRENDIZAJES_SEMILLA = [
  { herramienta: 'subtitulos', texto: 'Subtítulos: no fijar una franja única; colocar las palabras en el espacio libre de cada plano (a los lados de la cabeza, en el lado vacío, grandes sobre planos abiertos) y variar color por el papel de la palabra.' },
  { herramienta: 'subtitulos', texto: 'Subtítulos: nunca más pequeños que el 85 % de su tamaño; si no caben junto a la cara, al lado más amplio o abajo.' },
  { herramienta: 'subtitulos', texto: 'Frases de subtítulos por oración, hasta 4 palabras, sin terminar en conector y al menos 0,8 s en pantalla; no cortar en los cambios de plano.' },
  { herramienta: 'subtitulos', texto: 'Títulos del guion solo en silencios: el texto en pantalla sigue al audio.' },
  { herramienta: 'ritmo', texto: 'Ráfaga de apertura con tomas reales: cada plano al menos 0,44 s; el tiempo sale del plano narrado largo.' },
  { herramienta: 'transcripcion', texto: 'Transcribir con Whisper cuando el estilo escribe subtítulos palabra por palabra; Parakeet confunde palabras.' },
  { herramienta: 'color', texto: 'Color: base fílmica (negros levantados, altas luces suaves, saturación 0,84); mezclar la halación en RGB, en YUV tiñe todo de magenta.' },
  { herramienta: 'musica', texto: 'El video necesita música bajo la voz y efectos en las transiciones; un estilo sin sonido se siente incompleto.' }
];

const prefijo = (h) => (h ? `Kit ${h}: ` : 'Kit estilo: ');
const tituloDe = (h, texto) => `${prefijo(h)}${unaLinea(texto).slice(0, 60)}`;
const herramientaDe = (titulo = '') => (titulo.match(/^Kit ([a-z0-9-]+): /) || [])[1] || '';

function sembrar(ws) {
  const dir = join(ws, 'memoria-vault', CARPETA_DECISIONES);
  if (existsSync(join(dir, MARCA_SEMILLAS))) return;
  APRENDIZAJES_SEMILLA.forEach((a, i) => {
    guardarDecision(ws, { titulo: tituloDe(a.herramienta, a.texto), regla: a.texto, ambito: 'estilo', archivo: `kit-semilla-${i + 1}.md`, porque: 'Aprendizaje sembrado desde los comentarios reales del proyecto.' });
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, MARCA_SEMILLAS), 'seeded\n');
}

/** Saves a learning in the memory graph. `herramienta` ties it to a kit tool; `estilo` to the style it came from. */
export function guardarAprendizaje(ws, { texto, herramienta = '', estilo = '' } = {}) {
  const regla = unaLinea(texto);
  if (!regla) throw new Error('Un aprendizaje necesita texto.');
  sembrar(ws);
  const h = unaLinea(herramienta).toLowerCase();
  const d = guardarDecision(ws, { titulo: tituloDe(h, regla), regla, ambito: 'estilo', estilos: estilo ? [estilo] : [], porque: 'Aprendido al crear o corregir un estilo.' });
  return { ...d, herramienta: h };
}

/** Vigente learnings, optionally of one tool. */
export function listarAprendizajes(ws, { herramienta = '' } = {}) {
  sembrar(ws);
  const h = unaLinea(herramienta).toLowerCase();
  return listarDecisiones(ws)
    .filter((d) => d.ambito === 'estilo' && d.estado === 'vigente')
    .map((d) => ({ ...d, herramienta: herramientaDe(d.titulo) }))
    .filter((d) => !h || d.herramienta === h);
}

/** Text for the architect's prompt. */
export function resumenAprendizajesParaIA(ws, { max = 30 } = {}) {
  const lista = listarAprendizajes(ws).slice(0, max);
  if (!lista.length) return '';
  return lista.map((a) => `- ${a.herramienta ? `[${a.herramienta}] ` : ''}${a.regla}`).join('\n');
}

/**
 * Block appended to the architect prompt: the kit tools, the learnings, each reference's measured parameters
 * and the creator's standing decisions, plus how to use the kit-trama MCP.
 */
export function bloqueKitParaArquitecto({ resumenKit = '', aprendizajes = '', referencias = [], decisiones = '' } = {}) {
  const l = ['## Kit de herramientas del motor (MCP kit-trama)',
    'Configura las herramientas del motor con el MCP kit-trama (listar_herramientas, ver_presets, configurar_herramienta, clonar_preset) en lugar de describirlas en la skill: lo que configures queda en kit.json y el montaje lo lee. Puedes apagar una herramienta con {"activo":false}.',
    resumenKit];
  if (aprendizajes) l.push('', '## Aprendizajes de estilos anteriores (aplícalos; no repitas esos errores)', aprendizajes);
  const conParametros = (referencias || []).filter((r) => r?.parametrosTexto);
  if (conParametros.length) {
    l.push('', '## Parámetros medidos de los videos de referencia', 'Basa los números del kit en estas mediciones, no en impresiones:');
    for (const r of conParametros) l.push(`### ${r.titulo || r.nombre || r.id || 'Referencia'}`, String(r.parametrosTexto).trim());
  }
  if (decisiones) l.push('', '## Decisiones vigentes del creador', decisiones);
  l.push('', 'Cuando el usuario corrija algo, guarda la lección con guardar_aprendizaje (texto, herramienta, estilo) para que los próximos estilos nazcan mejor.');
  return l.join('\n');
}
