// What a Gemini Omni clip costs in each source. Flow: credits per second (support.google.com/flow/answer/16526234).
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

/** Seconds of 720p that a balance still pays for. */
export const segundosQueAlcanzan = ({ creditos = 0, usd = 0 }) => Math.floor(creditos / CREDITOS_S['720p']) + Math.floor(redondear(usd / USD_S['720p'], 6));

export const decirCoste = (c) => (c.usd ? `${c.usd.toFixed(2)} USD` : `${c.creditos} créditos`);
