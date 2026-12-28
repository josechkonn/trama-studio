// Laboratorio de TRAMA Studio: un chat para evaluar y mejorar lo que el creador ya publica (voz, gancho, ritmo,
// personaje, diseño…) a partir de sus métricas. No produce videos: opina con razones, propone demos para oír/ver
// la alternativa, convoca un council de 5 asesores cuando la duda lo merece y deja las conclusiones como
// decisiones en el grafo de memoria (ver decisiones.mjs) para que los próximos videos las respeten.
//
// El council sigue la metodología de llm-council-skill (Karpathy): 5 asesores independientes en paralelo, revisión
// por pares anónima y un presidente que sintetiza dónde coinciden, dónde chocan, puntos ciegos, la recomendación y
// el primer paso.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { AMBITOS } from './decisiones.mjs';
import { CUENTA_PRINCIPAL, cuentaEnContexto } from '../creador/cuentas.mjs';

// ───────────────────────── almacenamiento ─────────────────────────

// Evaluations and demos belong to the TikTok account in use. The first one keeps the folder it always had.
export function rutasLaboratorio(workspaceRoot) {
  const cuenta = cuentaEnContexto() || CUENTA_PRINCIPAL;
  const comun = join(workspaceRoot, 'laboratorio');
  const raiz = cuenta === CUENTA_PRINCIPAL ? comun : join(comun, 'cuentas', cuenta);
  return { raiz, conversaciones: join(raiz, 'conversaciones'), vault: join(raiz, 'vault'), indiceVault: join(raiz, 'vault', 'vault.json') };
}

function escribirJson(ruta, datos) {
  mkdirSync(join(ruta, '..'), { recursive: true });
  const tmp = `${ruta}.tmp.${process.pid}.${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(datos, null, 2), 'utf8');
  renameSync(tmp, ruta);
}
function leerJson(ruta, defecto) {
  try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return defecto; }
}
const idSeguro = (id) => /^[a-z0-9_-]{4,80}$/i.test(String(id || ''));
export const nuevoId = (prefijo) => `${prefijo}_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`;

export function listarConversaciones(workspaceRoot) {
  const { conversaciones } = rutasLaboratorio(workspaceRoot);
  if (!existsSync(conversaciones)) return [];
  return readdirSync(conversaciones).filter((f) => f.endsWith('.json'))
    .map((f) => leerJson(join(conversaciones, f), null)).filter(Boolean)
    .map((c) => ({ id: c.id, titulo: c.titulo, creada: c.creada, actualizada: c.actualizada, mensajes: c.mensajes?.length || 0 }))
    .sort((a, b) => String(b.actualizada).localeCompare(String(a.actualizada)));
}

export function leerConversacion(workspaceRoot, id) {
  if (!idSeguro(id)) return null;
  return leerJson(join(rutasLaboratorio(workspaceRoot).conversaciones, `${id}.json`), null);
}

export function guardarConversacion(workspaceRoot, conv) {
  if (!idSeguro(conv?.id)) throw new Error('Conversación inválida.');
  conv.actualizada = new Date().toISOString();
  escribirJson(join(rutasLaboratorio(workspaceRoot).conversaciones, `${conv.id}.json`), conv);
  return conv;
}

export function crearConversacion(workspaceRoot, titulo = 'Nueva evaluación') {
  const ahora = new Date().toISOString();
  return guardarConversacion(workspaceRoot, { id: nuevoId('lab'), titulo, creada: ahora, actualizada: ahora, mensajes: [] });
}

export function eliminarConversacion(workspaceRoot, id) {
  if (!idSeguro(id)) return false;
  const ruta = join(rutasLaboratorio(workspaceRoot).conversaciones, `${id}.json`);
  if (!existsSync(ruta)) return false;
  rmSync(ruta, { force: true });
  return true;
}

// Vault: cada demo (voz, imagen, video) o transcript de council, con su archivo dentro de laboratorio/vault/<tipo>/.
export function leerVault(workspaceRoot) {
  return leerJson(rutasLaboratorio(workspaceRoot).indiceVault, { items: [] }).items || [];
}

export function carpetaVault(workspaceRoot, tipo) {
  const dir = join(rutasLaboratorio(workspaceRoot).vault, tipo);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function agregarAlVault(workspaceRoot, item) {
  const items = leerVault(workspaceRoot);
  const nuevo = { id: nuevoId('vlt'), creado: new Date().toISOString(), favorito: false, ...item };
  escribirJson(rutasLaboratorio(workspaceRoot).indiceVault, { items: [nuevo, ...items] });
  return nuevo;
}

export function actualizarItemVault(workspaceRoot, id, cambios = {}) {
  const items = leerVault(workspaceRoot);
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Ese elemento ya no está en el vault.');
  const permitidos = {};
  if (typeof cambios.favorito === 'boolean') permitidos.favorito = cambios.favorito;
  if (typeof cambios.titulo === 'string' && cambios.titulo.trim()) permitidos.titulo = cambios.titulo.trim().slice(0, 140);
  if (typeof cambios.nota === 'string') permitidos.nota = cambios.nota.slice(0, 2000);
  items[i] = { ...items[i], ...permitidos };
  escribirJson(rutasLaboratorio(workspaceRoot).indiceVault, { items });
  return items[i];
}

export function eliminarItemVault(workspaceRoot, id) {
  const items = leerVault(workspaceRoot);
  const item = items.find((x) => x.id === id);
  if (!item) return false;
  const raizVault = rutasLaboratorio(workspaceRoot).vault;
  for (const ruta of [item.archivo, ...(item.archivosExtra || [])]) {
    if (ruta && String(ruta).startsWith(raizVault)) rmSync(ruta, { force: true });
  }
  escribirJson(rutasLaboratorio(workspaceRoot).indiceVault, { items: items.filter((x) => x.id !== id) });
  return true;
}

// ───────────────────────── prompts ─────────────────────────

const recortar = (s, n) => { const t = String(s || ''); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/** Historial reciente en texto plano (las respuestas del council van resumidas a su recomendación). */
export function historialParaPrompt(mensajes = [], max = 12) {
  return mensajes.slice(-max).map((m) => {
    if (m.rol === 'usuario') return `CREADOR: ${recortar(m.texto, 1200)}`;
    if (m.rol === 'council') return `COUNCIL (veredicto): ${recortar(m.council?.veredicto?.recomendacion || m.texto, 700)}`;
    return `LABORATORIO: ${recortar(m.texto, 1200)}`;
  }).join('\n\n');
}

const ESQUEMA_DEMOS = `"demos": [ // 0 a 3 demos para que el creador OIGA o VEA la alternativa antes de decidir; solo si ayudan de verdad
    {"tipo":"voz","titulo":"…","texto":"frase de muestra de 1-3 oraciones (idealmente un gancho real suyo)","voz":"nombre exacto de una voz disponible","proveedor":"voicestudio|elevenlabs|ai-studio","estilo":"dirección de actuación (energía, ritmo, emoción)","velocidad":1.0},
    {"tipo":"imagen","titulo":"…","prompt":"descripción visual completa en español","personaje":"nombre de un personaje disponible si es un cambio de diseño sobre él, si no vacío","aspecto":"9:16|1:1|16:9"},
    {"tipo":"video","titulo":"…","escenas":[{"prompt":"imagen de la escena"}],"texto":"locución de 5-15 s","voz":"…","proveedor":"…","estilo":"…"}
  ]`;

const ESQUEMA_DECISION = `"decision": null | {"titulo":"corto","regla":"instrucción concreta y verificable para los próximos videos","porque":"la razón, con el dato que la sostiene","ambito":"${Object.keys(AMBITOS).join('|')}","estilos":["estilos de TRAMA a los que aplica; vacío = todos"],"evidencia":["datos/métricas concretas"]}`;

export function promptAnalista({ mensaje, historial = '', contexto = '', adjuntos = '' }) {
  return `Eres el LABORATORIO de TRAMA Studio: el analista de crecimiento del creador. NO produces videos aquí. Tu trabajo es
ayudarle a entender por qué sus videos funcionan o no y qué cambiar, conversando como un socio honesto y experto en
contenido corto (TikTok, Reels, Shorts): retención, gancho de 1-3 s, voz y actuación, ritmo de edición, diseño, personaje.

Cómo respondes:
- Opina con postura clara y di POR QUÉ lo crees. Apóyate en sus métricas reales (abajo) y nómbralas; si no hay datos
  suficientes, dilo y explica qué dato lo resolvería. Nunca inventes números.
- Distingue lo que sabes (dato) de lo que supones (hipótesis). Si algo suena mal o no sirve para viralizar, dilo sin rodeos.
- Si una demo le ayudaría a decidir (oír otra voz, ver otro diseño del personaje, ver una muestra con la nueva
  característica), propónla en "demos". Usa solo voces y personajes que existan en el contexto.
- Si la duda es una decisión con costo real y opciones en tensión (cambiar de voz, de personaje, de formato), pon
  "sugerir_council": true y redacta la pregunta para el council.
- Cuando ya hayan llegado juntos a una conclusión (el creador la acepta o es evidente), propón la "decision" para
  guardarla en el grafo de conocimiento; si todavía se está explorando, decision = null.
- Responde en español, de tú, en markdown breve (máx. ~250 palabras en "respuesta").

${contexto}
${historial ? `\n## Conversación hasta ahora\n${historial}\n` : ''}${adjuntos ? `\n## Lo que el creador adjuntó o eligió del vault\n${adjuntos}\n` : ''}
## Mensaje del creador
${mensaje}

Devuelve SOLO un JSON válido (sin texto fuera):
{
  "respuesta": "markdown para el creador",
  "confianza": "alta|media|baja",
  ${ESQUEMA_DEMOS},
  "sugerir_council": false,
  "pregunta_council": "",
  ${ESQUEMA_DECISION}
}`;
}

// ───────────────────────── council ─────────────────────────

export const ASESORES = [
  { id: 'contrario', nombre: 'El Contrario', estilo: 'Busca activamente lo que está mal, lo que falta y lo que va a fallar. Asume que la propuesta tiene un fallo fatal e intenta encontrarlo. No es pesimista: es el amigo que te salva de una mala decisión haciendo las preguntas que evitas.' },
  { id: 'principios', nombre: 'Primeros Principios', estilo: 'Ignora la pregunta superficial y pregunta "¿qué estamos intentando resolver de verdad?". Quita supuestos y reconstruye el problema desde cero. A veces lo más valioso es decir "estás haciendo la pregunta equivocada".' },
  { id: 'expansionista', nombre: 'El Expansionista', estilo: 'Busca el potencial que nadie ve. ¿Qué podría ser más grande? ¿Qué oportunidad adyacente se esconde? ¿Qué se está infravalorando? No le importa el riesgo: le importa qué pasa si esto funciona mejor de lo esperado.' },
  { id: 'forastero', nombre: 'El Espectador', estilo: 'Es alguien que hace scroll y no conoce al creador, su nicho ni su historia. Responde solo a lo que tiene delante, en el primer segundo y medio. Detecta la maldición del conocimiento: lo que al creador le parece obvio y al público le confunde o le aburre.' },
  { id: 'ejecutor', nombre: 'El Ejecutor', estilo: 'Solo le importa si se puede hacer y cuál es el camino más rápido. Ignora teoría y estrategia: "vale, pero ¿qué haces en el próximo video?". Si una idea suena brillante pero no tiene primer paso claro, lo dice.' }
];

export function enmarcarPregunta({ pregunta, contexto = '', historial = '' }) {
  return `${pregunta}

## Contexto del creador (métricas y estado actual)
${contexto || '(sin métricas disponibles)'}
${historial ? `\n## Lo que ya se habló en el Laboratorio\n${recortar(historial, 3000)}\n` : ''}
Lo que está en juego: el crecimiento del canal de videos cortos del creador (alcance, retención, seguidores).`;
}

export function promptAsesor(asesor, preguntaEnmarcada) {
  return `Eres ${asesor.nombre} en un Council de asesores (método LLM Council de Karpathy).

Tu forma de pensar: ${asesor.estilo}

El creador trae esta pregunta al council:

---
${preguntaEnmarcada}
---

Responde desde tu perspectiva. Sé directo y concreto, usa sus datos cuando los haya. No intentes ser equilibrado: lleva tu ángulo al máximo; los otros asesores cubren los demás.
Entre 150 y 300 palabras, en español. Sin preámbulo: entra directo al análisis. No uses herramientas ni edites archivos.`;
}

export function promptRevisor(preguntaEnmarcada, anonimas) {
  return `Estás revisando el trabajo de un Council. Cinco asesores respondieron de forma independiente a esta pregunta:

---
${preguntaEnmarcada}
---

Sus respuestas, anónimas:

${anonimas.map((r) => `**Respuesta ${r.letra}:**\n${r.texto}`).join('\n\n')}

Responde estas tres preguntas, citando las respuestas por su letra:
1. ¿Cuál es la respuesta más sólida y por qué?
2. ¿Cuál tiene el mayor punto ciego y qué le falta?
3. ¿Qué se les escapó a LAS CINCO que el council debería considerar?

Menos de 200 palabras, en español, directo. No uses herramientas ni edites archivos.`;
}

export function promptPresidente(preguntaEnmarcada, asesores, revisiones) {
  return `Eres el Presidente de un Council. Sintetiza el trabajo de 5 asesores y sus revisiones por pares en un veredicto final.

La pregunta:
---
${preguntaEnmarcada}
---

RESPUESTAS DE LOS ASESORES:

${asesores.map((a) => `**${a.nombre}:**\n${a.texto}`).join('\n\n')}

REVISIONES POR PARES:

${revisiones.map((r, i) => `**Revisión ${i + 1}:**\n${r}`).join('\n\n')}

Puedes contradecir a la mayoría si el razonamiento del disidente es mejor; explica por qué. No digas "depende".
Indica la postura de cada asesor frente a tu recomendación (a_favor | en_contra | matiza).
Si una demo ayudaría al creador a confirmar el veredicto (oír la voz propuesta, ver el diseño), propónla.

Devuelve SOLO un JSON válido, en español:
{
  "coinciden": "markdown: puntos en los que varios asesores coincidieron por su cuenta (señales de alta confianza)",
  "chocan": "markdown: los desacuerdos reales, con ambos lados y por qué gente razonable discrepa",
  "puntos_ciegos": "markdown: lo que solo salió en la revisión por pares",
  "recomendacion": "markdown: una recomendación clara y directa, con su razonamiento",
  "primer_paso": "UNA acción concreta para el próximo video",
  "posturas": {${ASESORES.map((a) => `"${a.id}":"a_favor|en_contra|matiza"`).join(',')}},
  ${ESQUEMA_DEMOS},
  ${ESQUEMA_DECISION}
}`;
}

function barajar(lista, aleatorio = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(aleatorio() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Corre el council completo. `preguntar(prompt, etiqueta)` devuelve el texto de la IA; `extraerJson(texto)` parsea
 * la respuesta del presidente. `onEvento` recibe el progreso para la interfaz.
 */
export async function correrCouncil({ preguntaEnmarcada, preguntar, extraerJson, onEvento = () => {}, aleatorio = Math.random }) {
  onEvento({ fase: 'asesores', mensaje: 'Los 5 asesores analizan la pregunta por separado…' });
  const respuestas = await Promise.allSettled(ASESORES.map(async (a) => {
    const texto = String(await preguntar(promptAsesor(a, preguntaEnmarcada), `asesor-${a.id}`) || '').trim();
    if (!texto) throw new Error('respuesta vacía');
    onEvento({ fase: 'asesor', asesor: a.id, nombre: a.nombre, texto });
    return { ...a, texto };
  }));
  const asesores = respuestas.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  const fallidos = respuestas.map((r, i) => (r.status === 'rejected' ? `${ASESORES[i].nombre}: ${r.reason?.message || r.reason}` : null)).filter(Boolean);
  if (asesores.length < 3) throw new Error(`El council necesita al menos 3 asesores y respondieron ${asesores.length}. ${fallidos.join(' · ')}`);

  onEvento({ fase: 'revision', mensaje: 'Revisión por pares anónima…' });
  const letras = 'ABCDE';
  const mezcla = barajar(asesores, aleatorio).map((a, i) => ({ letra: letras[i], id: a.id, nombre: a.nombre, texto: a.texto }));
  const revisionesRes = await Promise.allSettled(asesores.map((a) => preguntar(promptRevisor(preguntaEnmarcada, mezcla), `revisor-${a.id}`)));
  const revisiones = revisionesRes.filter((r) => r.status === 'fulfilled' && String(r.value || '').trim()).map((r) => String(r.value).trim());
  onEvento({ fase: 'revisiones', total: revisiones.length });

  onEvento({ fase: 'presidente', mensaje: 'El presidente redacta el veredicto…' });
  const textoPresidente = await preguntar(promptPresidente(preguntaEnmarcada, asesores, revisiones), 'presidente');
  const veredicto = extraerJson(textoPresidente);
  if (!veredicto || !veredicto.recomendacion) throw new Error('El presidente no devolvió un veredicto legible.');
  return {
    pregunta: preguntaEnmarcada,
    asesores: asesores.map(({ id, nombre, texto }) => ({ id, nombre, texto })),
    mapaAnonimo: mezcla.map(({ letra, nombre }) => ({ letra, nombre })),
    revisiones,
    fallidos,
    veredicto
  };
}

/** Transcript completo del council en markdown (para el vault). */
export function transcriptCouncil(council, preguntaOriginal = '') {
  const v = council.veredicto || {};
  return [
    `# Council · ${recortar(preguntaOriginal || council.pregunta, 90)}`,
    '',
    `_${new Date().toLocaleString('es')}_`,
    '',
    '## Pregunta enmarcada', council.pregunta, '',
    '## Veredicto del presidente',
    '### Dónde coinciden', v.coinciden || '', '',
    '### Dónde chocan', v.chocan || '', '',
    '### Puntos ciegos', v.puntos_ciegos || '', '',
    '### Recomendación', v.recomendacion || '', '',
    '### Primer paso', v.primer_paso || '', '',
    '## Asesores',
    ...council.asesores.flatMap((a) => [`### ${a.nombre}`, a.texto, '']),
    '## Revisiones por pares',
    `Mapa anónimo: ${council.mapaAnonimo.map((m) => `${m.letra} = ${m.nombre}`).join(', ')}`, '',
    ...council.revisiones.flatMap((r, i) => [`### Revisión ${i + 1}`, r, '']),
    ...(council.fallidos?.length ? ['## Asesores que no respondieron', ...council.fallidos.map((f) => `- ${f}`), ''] : [])
  ].join('\n');
}

// ───────────────────────── normalización de la salida de la IA ─────────────────────────

const TIPOS_DEMO = new Set(['voz', 'imagen', 'video']);

export function normalizarDemos(demos) {
  return (Array.isArray(demos) ? demos : []).filter((d) => d && TIPOS_DEMO.has(d.tipo)).slice(0, 3).map((d) => ({
    tipo: d.tipo,
    titulo: recortar(d.titulo || (d.tipo === 'voz' ? 'Muestra de voz' : d.tipo === 'imagen' ? 'Imagen de muestra' : 'Video de muestra'), 120),
    ...(d.texto ? { texto: recortar(d.texto, 900) } : {}),
    ...(d.voz ? { voz: recortar(d.voz, 80) } : {}),
    ...(d.proveedor ? { proveedor: String(d.proveedor) } : {}),
    ...(d.estilo ? { estilo: recortar(d.estilo, 400) } : {}),
    ...(d.velocidad ? { velocidad: Math.min(1.5, Math.max(0.7, Number(d.velocidad) || 1)) } : {}),
    ...(d.prompt ? { prompt: recortar(d.prompt, 1500) } : {}),
    ...(d.personaje ? { personaje: recortar(d.personaje, 80) } : {}),
    ...(d.aspecto ? { aspecto: ['9:16', '1:1', '16:9'].includes(d.aspecto) ? d.aspecto : '9:16' } : {}),
    ...(Array.isArray(d.escenas) ? { escenas: d.escenas.filter((e) => e?.prompt).slice(0, 5).map((e) => ({ prompt: recortar(e.prompt, 800) })) } : {})
  }));
}

export function normalizarDecision(d) {
  if (!d || typeof d !== 'object' || !d.titulo || !d.regla) return null;
  return {
    titulo: recortar(d.titulo, 120),
    regla: recortar(d.regla, 600),
    porque: recortar(d.porque || '', 800),
    ambito: Object.keys(AMBITOS).includes(d.ambito) ? d.ambito : 'guion',
    estilos: Array.isArray(d.estilos) ? d.estilos.map(String).slice(0, 6) : [],
    evidencia: Array.isArray(d.evidencia) ? d.evidencia.map(String).slice(0, 6) : []
  };
}
