// Plan visual de cada escena: qué maqueta usa (cifra, lista, cita, palabras clave, diagrama…) y con qué datos. Todo
// dato que se muestra sale literalmente del guion de la escena; ni la heurística ni la IA pueden añadir cifras o frases
// que la voz no dice.
import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';

export const LAYOUTS = ['portada', 'titular', 'cifra', 'lista', 'cita', 'palabras', 'diagrama', 'medio'];
export const BG_STYLES = ['white', 'paper', 'minimal', 'grid', 'gradient', 'none'];
const STOP = new Set('para porque cuando donde desde hasta entre sobre según contra durante mediante también entonces aunque mientras siempre nunca todos todas otros otras cualquier puede pueden tiene tienen hacer hacen sobre estas estos aquel aquella nuestro nuestra vuestro vuestra cómo cuál cuáles quién quiénes esto eso aquello había habían será serán están estaba estaban sería tanto tanta muchos muchas mucho mucha poco pocos solo sólo cada'.split(' '));
const clean = word => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '');

export function keywords(text, max = 4) {
  const seen = new Set(), out = [];
  for (const raw of String(text || '').split(/\s+/)) {
    const word = clean(raw);
    const key = word.toLowerCase();
    if (word.length < 6 || STOP.has(key) || seen.has(key)) continue;
    seen.add(key); out.push(word);
    if (out.length >= max) break;
  }
  return out;
}

const NUMBER = /(?:^|\s)((?:[$€£]\s?)?\d[\d.,]*\s?(?:%|por ciento|millones|millón|mil|km|kg|m²|años|veces|horas|minutos|segundos)?)/i;
function findStat(text) {
  const match = String(text || '').match(NUMBER);
  if (!match) return undefined;
  const value = match[1].trim().replace(/[.,]$/, '');
  if (!/\d/.test(value) || /^\d{1,2}$/.test(value) && !/%/.test(value)) return undefined; // "1", "12" sueltos no son cifras
  // La etiqueta: la frase en que aparece la cifra, recortada.
  const sentence = String(text).split(/(?<=[.!?])\s+/).find(s => s.includes(match[1].trim())) || text;
  const label = sentence.replace(match[1].trim(), '').replace(/\s+/g, ' ').trim().slice(0, 110);
  return {value: value.slice(0, 24), label};
}
function findList(text, visual) {
  const source = String(visual || '').match(/:\s*(.+)$/)?.[1] && /,/.test(visual) ? visual : text;
  const after = String(source || '').match(/:\s*([^.]+)/)?.[1];
  const parts = (after || '').split(/,\s*|\s+y\s+|\s+e\s+/).map(s => s.trim()).filter(s => s && s.length <= 60);
  if (parts.length >= 3 && parts.length <= 7) return parts;
  const ordinal = String(text || '').split(/(?<=[.!?])\s+/).filter(s => /^(primero|segundo|tercero|cuarto|luego|después|finalmente|por último)\b/i.test(s.trim()));
  return ordinal.length >= 2 ? ordinal.map(s => s.trim().slice(0, 90)) : undefined;
}
function findQuote(text) {
  const match = String(text || '').match(/[«“"]([^»”"]{12,220})[»”"]/);
  return match?.[1];
}

/** Plan determinista a partir del texto: siempre disponible, sin red. */
export function heuristicPlan(scene, index, total, style) {
  const emphasis = keywords(scene.text);
  const isCover = index === 0 && total > 1;
  // Determinación dinámica de fondo: blanco editorial o papel arrugado stop-motion por defecto
  const defaultBg = (index % 2 === 1) ? 'paper' : 'white';

  const plan = {
    layout: 'titular',
    emphasis,
    showTitle: isCover,
    bgStyle: defaultBg
  };
  if (scene.media) return {...plan, layout: 'medio'};
  if (isCover) return {...plan, layout: 'portada'};
  const quote = findQuote(scene.text);
  if (quote) return {...plan, layout: 'cita', quote};
  const stat = findStat(scene.text);
  if (stat) return {...plan, layout: 'cifra', stat};
  const items = findList(scene.text, scene.visual);
  if (items) return {...plan, layout: 'lista', items};
  if ((scene.model3d || scene.elemento3D) && style === 'explicativo-3d') return {...plan, layout: 'diagrama'};
  // Favorecer palabras clave si hay términos fuertes detectados y texto ágil
  if (emphasis.length >= 2 && String(scene.text || '').split(/\s+/).length <= 25) {
    return {...plan, layout: 'palabras'};
  }
  return plan;
}

const inText = (text, fragment) => {
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
  return norm(text).includes(norm(fragment));
};

/** Valida lo que propone la IA contra el guion de la escena. Lo que no se sostiene se descarta. */
export function sanitizePlan(scene, proposal, fallback) {
  if (!proposal || typeof proposal !== 'object' || !LAYOUTS.includes(proposal.layout)) return fallback;
  const plan = {
    layout: proposal.layout,
    emphasis: [],
    showTitle: typeof proposal.showTitle === 'boolean' ? proposal.showTitle : fallback.showTitle,
    bgStyle: BG_STYLES.includes(proposal.bgStyle) ? proposal.bgStyle : fallback.bgStyle
  };
  const source = `${scene.title} ${scene.text}`;
  if (Array.isArray(proposal.emphasis)) plan.emphasis = proposal.emphasis.map(String).filter(w => w.length <= 40 && inText(source, w)).slice(0, 5);
  if (!plan.emphasis.length) plan.emphasis = fallback.emphasis;
  if (plan.layout === 'cifra') {
    const value = String(proposal.stat?.value || '').slice(0, 24);
    if (!value || !/\d/.test(value) || !inText(scene.text, value.replace(/[^\d.,%]/g, ''))) return {...fallback, emphasis: plan.emphasis};
    plan.stat = {value, label: String(proposal.stat?.label || '').slice(0, 120)};
  }
  if (plan.layout === 'lista') {
    const items = Array.isArray(proposal.items) ? proposal.items.map(item => String(item).slice(0, 90)).filter(Boolean).slice(0, 7) : [];
    if (items.length < 2) return {...fallback, emphasis: plan.emphasis};
    plan.items = items;
  }
  if (plan.layout === 'cita') {
    const quote = String(proposal.quote || '').slice(0, 240);
    if (!quote || !inText(scene.text, quote)) return {...fallback, emphasis: plan.emphasis};
    plan.quote = quote;
  }
  if (plan.layout === 'medio' && !scene.media) plan.layout = fallback.layout === 'medio' ? 'titular' : fallback.layout;
  return plan;
}

function extractJson(text) {
  const start = text.indexOf('['), end = text.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('La IA no devolvió un plan en JSON.');
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * Planificador con Antigravity (agy). Devuelve `(scenes, ctx) => Promise<propuestas[]>` o null si no hay agy.
 */
export function crearPlanificadorAgy({agyBin, model = 'gemini-3.8-flash', timeout = 240000}) {
  if (!agyBin || !existsSync(agyBin)) return null;
  return (scenes, {title, style, format}) => new Promise((resolvePromise, reject) => {
    const prompt = [
      'Eres director de arte cinematográfico de videos explicativos virales (estilo TikTok, Vox, Johnny Harris, Magnates).',
      'Para cada escena elige la maqueta visual (layout), el estilo de fondo (bgStyle) y los datos visuales.',
      `Video: "${title}". Estilo: ${style}. Formato: ${format}.`,
      `Maquetas (layout): ${LAYOUTS.join(', ')}.`,
      '- portada: título grande (solo para abrir). - titular: título + texto. - cifra: un número grande que la escena DICE literalmente.',
      '- lista: 2 a 6 puntos cortos sacados del texto. - cita: una frase literal del texto. - palabras: 3 a 5 palabras clave animadas.',
      '- diagrama: estructura abstracta 3D. - medio: solo si la escena ya tiene imagen/video.',
      'Estilos de fondo (bgStyle) - Piensa creativamente y elige el mejor para cada escena (lo más común, viral y recomendado es "white" o "paper"):',
      '- "white": Fondo blanco limpio editorial de estudio con iluminación diurna (muy común, luminoso y profesional para TikTok/Reels).',
      '- "paper": Fondo con textura de papel arrugado y micro-movimiento stop-motion orgánico (muy común, estético y con alta retención).',
      '- "gradient": Degradado radial limpio con acento de marca.',
      '- "grid": Rejilla 3D técnica en perspectiva (usar puntualmente si el contenido es de servidores/terminales/ciberseguridad).',
      '- "minimal": Estudio oscuro minimalista.',
      '- "none": Fondo plano limpio con el color de la escena.',
      'REGLA ESTRICTA: no inventes cifras, nombres ni frases; todo valor debe aparecer en el texto de la escena.',
      'Responde SOLO un array JSON, un objeto por escena y en el mismo orden:',
      '[{"id":"...","layout":"...","bgStyle":"white|paper|minimal|grid|gradient","emphasis":["..."],"stat":{"value":"...","label":"..."},"items":["..."],"quote":"..."}]',
      'Escenas:',
      JSON.stringify(scenes.map(scene => ({id: scene.id, title: scene.title, text: scene.text.slice(0, 1500), visual: scene.visual.slice(0, 600), media: Boolean(scene.media)}))),
    ].join('\n');
    execFile(agyBin, ['--print', prompt, '--model', model, '--output-format', 'json', '--dangerously-skip-permissions'], {maxBuffer: 20 * 1024 * 1024, timeout}, (error, stdout) => {
      if (error) return reject(new Error(`Antigravity no pudo planificar: ${error.message}`));
      try {
        const raw = JSON.parse(stdout);
        resolvePromise(extractJson(String(raw.response ?? raw.result ?? stdout)));
      } catch (parseError) { reject(parseError); }
    });
  });
}
