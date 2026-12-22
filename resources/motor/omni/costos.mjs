// What a clip costs in each source and model. Flow: credits (support.google.com/flow/answer/16526234).
// API: dollars per second of gemini-omni-1.2-flash (aistudio.google.com/docs/pricing). Read on 2026-12-21.
export const MODELO_API = 'gemini-omni-1.2-flash';
export const MODELO_FLOW = 'Omni 1.2 Flash';
export const RESOLUCIONES = ['360p', '720p', '1080p', '4k'];
export const FORMATOS = { vertical: '9:16', horizontal: '16:9' };
export const SEGUNDOS = { min: 3, max: 15, sinPlan: 10 };

const CREDITOS_S = { '360p': 1, '720p': 3 };
const USD_S = { '360p': 0.023, '720p': 0.07, '1080p': 0.104, '4k': 0.209 };

/** Credits that Google gives with each plan: the free ones every day, the others every month on top of them. */
export const PLANES = {
  gratis: { nombre: 'Gratis', diarios: 50, mensuales: 0 },
  plus: { nombre: 'AI Plus', diarios: 50, mensuales: 200 },
  pro: { nombre: 'AI Pro', diarios: 50, mensuales: 1000 },
  ultra: { nombre: 'AI Ultra', diarios: 50, mensuales: 10000 },
  'ultra-max': { nombre: 'AI Ultra (200 USD)', diarios: 50, mensuales: 25000 }
};

export const redondear = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

/** { creditos, usd } of a clip, or null when that source cannot make it. Seconds above 10 cost double in Flow. */
export function costeDe(tipo, { segundos, resolucion = '720p' }) {
  const s = Math.ceil(Number(segundos));
  if (!Number.isFinite(s) || s <= 0) return null;
  if (tipo === 'api') return USD_S[resolucion] ? { creditos: 0, usd: redondear(s * USD_S[resolucion]) } : null;
  const porSegundo = CREDITOS_S[resolucion];
  return porSegundo ? { creditos: Math.min(s, 10) * porSegundo + Math.max(0, s - 10) * porSegundo * 2, usd: 0 } : null;
}

/**
 * The video models of Flow TRAMA knows, with their limits (support.google.com/flow/answer/16352836). The ones each account
 * really has are read on its page: a model that is not here can be used too, with the limits and price Flow shows for it.
 */
export const MODELOS = [
  { nombre: 'Veo 3.1 - Lite', detalle: '10 créditos por clip de 4, 6 u 8 s (5 con Ultra)', duraciones: [4, 6, 8], resoluciones: ['720p'], conReferencias: 8, creditos: (s, r, plan) => (/^ultra/.test(plan) ? 5 : 10) },
  { nombre: MODELO_FLOW, detalle: '3 créditos por segundo en 720p y 1 en 360p, de 3 a 15 s. Retoca tomas', retoca: true, minimo: SEGUNDOS.min, maximo: SEGUNDOS.max, resoluciones: Object.keys(CREDITOS_S), creditos: (s, r) => costeDe('flow', { segundos: s, resolucion: r }).creditos }
];
const plano = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
export const modeloConocido = (nombre) => MODELOS.find((m) => plano(m.nombre) === plano(nombre)) || null;

/** The clip a model of Flow would make for a request, { segundos, creditos }, or { no } with the reason it cannot. */
export function clipDeFlow(modelo, { segundos, resolucion = '720p', tarea = 'generar', plan = 'gratis', referencias = [] }) {
  const n = modelo.nombre;
  const m = modeloConocido(n) || modelo;
  if (tarea === 'retocar' && !m.retoca) return { no: `${n} no retoca tomas` };
  if (!(m.resoluciones?.length ? m.resoluciones : ['720p']).includes(resolucion)) return { no: `${n} no hace ${resolucion}` };
  let s = Math.ceil(Number(segundos) - 0.001);
  if (m.duraciones?.length) {
    const largos = [...m.duraciones].sort((a, b) => a - b);
    if (s > largos.at(-1)) return { no: `${n} llega a ${largos.at(-1)} s` };
    s = referencias.length && m.conReferencias ? m.conReferencias : largos.find((x) => x >= s);
  } else {
    if (s > (m.maximo || SEGUNDOS.max)) return { no: `${n} llega a ${m.maximo || SEGUNDOS.max} s` };
    s = Math.max(s, m.minimo || SEGUNDOS.min);
    if (s > SEGUNDOS.sinPlan && plan === 'gratis') return { no: `más de ${SEGUNDOS.sinPlan} s pide un plan de Google AI` };
  }
  if (m.creditos instanceof Function) return { segundos: s, creditos: m.creditos(s, resolucion, plan) };
  if (!Number.isFinite(m.creditos)) return { no: `no he leído el precio de ${n}` };
  // Lengths as buttons are charged per clip; a free length, per second.
  return { segundos: s, creditos: Math.ceil(m.duraciones?.length || !m.segundos ? m.creditos : m.creditos * Math.max(1, s / m.segundos)) };
}

/** The model the user or the AI means («veo», «Omni 1.2 Flash»…) among those available; null for the automatic choice. */
export function resolverModelo(dicho, modelos) {
  const q = plano(dicho || '');
  if (!q || q.startsWith('auto')) return null;
  const m = modelos.find((x) => plano(x.nombre) === q) || modelos.find((x) => plano(x.nombre).includes(q));
  if (!m) throw new Error(`No hay ningún modelo «${dicho}» en tus cuentas. Hay: ${modelos.map((x) => x.nombre).join(', ')}.`);
  return m.nombre;
}

/** Seconds of 720p that a balance still pays for. */
export const segundosQueAlcanzan = ({ creditos = 0, usd = 0 }) => Math.floor(creditos / CREDITOS_S['720p']) + Math.floor(redondear(usd / USD_S['720p'], 6));

export const decirCoste = (c) => (c.usd ? `${c.usd.toFixed(2)} USD` : `${c.creditos} créditos`);
