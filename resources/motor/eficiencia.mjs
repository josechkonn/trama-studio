// Token-saving rules for TRAMA's own agents, per role. Built from the vendored Ponytail skill
// (resources/skills/ponytail) plus autoria-eficiente for the 3D visual author. Never lowers a quality bar.
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fueraDelAsar } from './plataforma.mjs';

export const ROLES_EFICIENCIA = ['codigo', 'visual3d', 'planificador', 'director', 'chat'];

const rutaSkill = (rel) => fueraDelAsar(fileURLToPath(new URL(`../skills/${rel}`, import.meta.url)));
const leer = (rel) => fs.readFile(rutaSkill(rel), 'utf8').catch(() => '');

async function ponytailCodigo() {
  const texto = await leer('ponytail/rules.md');
  // Drop the upstream title and the note addressed to the ponytail repo itself.
  const cuerpo = texto.replace(/^# .*\n+/, '').replace(/\n\(Yes, this file also applies[\s\S]*$/, '').trim();
  return cuerpo ? `PONYTAIL (código mínimo que resuelve todo; no rebaja ninguna exigencia de calidad del estilo ni del motor):\n${cuerpo}` : '';
}

async function autoriaEficiente(model) {
  const texto = (await leer('autoria-eficiente/SKILL.md')).replace(/^---[\s\S]*?---\s*/, '');
  if (!texto) return '';
  const m = String(model || '').toLowerCase();
  const ia = m.startsWith('codex:') || m.includes('gpt') ? 'GPT / Codex' : m.includes('claude') || m.includes('opus') || m.includes('sonnet') ? 'Claude (Antigravity)' : 'Gemini (Antigravity)';
  const seccion = (nombre) => texto.split(/^## /m).find((parte) => parte.startsWith(nombre)) || '';
  return `TRABAJO EFICIENTE (skill autoria-eficiente; no rebaja ninguna exigencia de calidad):\n## ${seccion('Todas las IAs')}## ${seccion(ia)}`.trim();
}

const PLANIFICADOR = `TRABAJO EFICIENTE (ponytail para planificadores; no rebaja ninguna exigencia de calidad del plan):
- Lee solo los archivos que te indica el prompt, una vez cada uno. No explores otras carpetas.
- No razones en voz alta ni expliques el plan: responde solo el JSON pedido, sin texto antes ni después.
- Cada campo dice algo concreto y verificable en pantalla (qué se ve, desde dónde, con qué luz); nada de frases genéricas.
- Nunca recortes lo que el estilo exige: menos palabras, no menos decisiones.`;

const DIRECTOR = `TRABAJO EFICIENTE (ponytail; no rebaja ninguna exigencia de calidad):
- Lee cada archivo una sola vez por turno y solo los que la tarea necesita.
- Edita por partes; no reescribas archivos enteros ni repitas lo que ya está bien.
- Respuesta final corta: qué hiciste y qué falta, en pocas líneas. El detalle va en los archivos, no en el chat.
- El formato de respuesta que pide este prompt (JSON, etiquetas, campos) manda sobre estas reglas: respétalo completo.`;

const CHAT = `TRABAJO EFICIENTE (ponytail; no rebaja ninguna exigencia de calidad):
- Responde corto y directo, en una lectura. Sin relleno ni repetir lo que el usuario ya dijo.
- No abras archivos que la respuesta no necesita.
- El formato de respuesta que pide este prompt (etiquetas de acción, opciones) manda sobre estas reglas: respétalo completo.`;

/** Efficiency block to append to a prompt for an agent of the given role. Unknown roles → 'codigo'. */
export async function reglasEficiencia({ model, rol = 'codigo' } = {}) {
  const r = ROLES_EFICIENCIA.includes(rol) ? rol : 'codigo';
  if (r === 'planificador') return PLANIFICADOR;
  if (r === 'director') return DIRECTOR;
  if (r === 'chat') return CHAT;
  const bloques = r === 'visual3d' ? [await autoriaEficiente(model), await ponytailCodigo()] : [await ponytailCodigo()];
  return bloques.filter(Boolean).join('\n\n');
}
