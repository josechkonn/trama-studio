// El motor sonoro de cada estilo: qué efectos tiene, a qué momento del video va cada uno, cómo se alinea su golpe
// con la imagen, cuándo lleva música y cuánto se baja bajo la voz.
//
// La IA elige con el MCP `sonido-trama` (y el catálogo de Epidemic Sound si está conectado) QUÉ suena en cada
// categoría y si hay música; el motor del estilo decide DÓNDE (a partir de su línea de tiempo) y CUÁNTO (niveles y
// «ducking»). Después `comprobar.mjs` mide la mezcla real y confirma las tres cosas.
//
// Niveles de música en dB RELATIVOS a la voz (la mediana de la voz cuando suena = 0 dB):
//   bajoVoz  → dónde se queda la música mientras hay voz
//   hueco    → a dónde sube en los silencios de al menos `huecoMin` segundos
// Alineación de cada efecto con su momento:
//   'ataque' → el arranque del sonido cae en el cuadro del evento (clics, pops, golpes)
//   'pico'   → la parte más fuerte cae en el cuadro del evento (whoosh, swish, risers: el aire llega antes)

import { createHash } from 'node:crypto'

const KIT = (estilo, archivo) => ({ estilo, archivo })

export const PERFILES = {
  'motion-flujo': {
    nombre: 'Flujo (motion graphics)',
    montaje: 'motor',
    musica: {
      politica: 'recomendada',
      criterio: 'Casi siempre: un motion graphics sin cama se siente vacío. Sin música solo si el pedido es sobrio o la voz va muy rápida sobre un tema serio.',
      busqueda: 'electrónica o pop instrumental moderna, optimista, 100-125 BPM, con pulso claro y sin voces; nada de drops bruscos bajo la voz',
      bajoVoz: -19, hueco: -10, huecoMin: 0.7, ataque: 0.08, liberacion: 0.45, retencion: 0.2, entrada: 1.2, salida: 2.5
    },
    efectos: {
      whoosh: { describe: 'aire de una transición orgánica (zoom, morph, empuje)', busqueda: 'whoosh transition airy short', alinear: 'pico', maxDur: 2.0, vol: 0.45, kit: KIT('video-flujo', 'whoosh.wav'), kitOffset: 0.5 },
      swish: { describe: 'barrido rápido y el hilo que conecta escenas', busqueda: 'swish swipe fast', alinear: 'pico', maxDur: 1.2, vol: 0.9, kit: KIT('video-flujo', 'swish.wav'), kitOffset: 0.24 },
      golpe: { describe: 'corte seco o cambio de color', busqueda: 'impact hit punchy short', alinear: 'ataque', maxDur: 1.5, vol: 0.7, kit: KIT('video-flujo', 'golpe.wav'), kitOffset: 0.01 },
      pop: { describe: 'algo que llega con rebote, escala o punto; pulsos', busqueda: 'pop bubble ui short', alinear: 'ataque', maxDur: 0.6, vol: 0.32, kit: KIT('video-flujo', 'pop.wav'), kitOffset: 0 },
      tick: { describe: 'cada paso de un contador que sube', busqueda: 'tick click ui counter', alinear: 'ataque', maxDur: 0.25, vol: 0.5, kit: KIT('video-flujo', 'tick.wav'), kitOffset: 0 }
    },
    // evento de la partitura → categoría
    eventos: { 'transicion-organica': 'whoosh', barrido: 'swish', corte: 'golpe', color: 'golpe', hilo: 'swish', llegada: 'pop', pulso: 'pop', conteo: 'tick' }
  },

  'tutorial-web': {
    nombre: 'Tutorial web',
    montaje: 'motor',
    musica: {
      politica: 'opcional',
      criterio: 'Solo si el tutorial es corto (menos de 3 min) o promocional. En tutoriales largos de paso a paso, sin música: distrae de lo que se explica.',
      busqueda: 'lo-fi o corporativa suave, tranquila, 80-100 BPM, sin voces ni melodía protagonista',
      bajoVoz: -24, hueco: -16, huecoMin: 1.2, ataque: 0.12, liberacion: 0.8, retencion: 0.35, entrada: 2, salida: 4
    },
    efectos: {
      clic: { describe: 'cada clic o tecla del cursor', busqueda: 'mouse click soft', alinear: 'ataque', maxDur: 0.3, vol: 0.32, kit: KIT('video-tutorial-web', 'clic.wav'), kitOffset: -0.008 }
    },
    eventos: { clic: 'clic', escribir: 'clic' }
  },

  'explicativo-3d': {
    nombre: 'Explicativo 3D',
    montaje: 'remotion',
    musica: {
      politica: 'recomendada',
      criterio: 'Sí, una cama que acompañe el recorrido de la cámara. Sin música solo si el tema es triste o delicado.',
      busqueda: 'cinemática ligera o ambient con pulso, curiosa, 90-110 BPM, sin voces',
      bajoVoz: -21, hueco: -12, huecoMin: 0.8, ataque: 0.1, liberacion: 0.6, retencion: 0.25, entrada: 1.5, salida: 3
    },
    efectos: {
      whoosh: { describe: 'movimiento de cámara entre lugares del mundo', busqueda: 'whoosh cinematic soft', alinear: 'pico', maxDur: 2.5, vol: 0.35, kit: KIT('video-flujo', 'whoosh.wav'), kitOffset: 0.5 },
      pop: { describe: 'aparece un objeto o rótulo', busqueda: 'pop ui soft', alinear: 'ataque', maxDur: 0.6, vol: 0.3, kit: KIT('video-flujo', 'pop.wav'), kitOffset: 0 }
    },
    eventos: { camara: 'whoosh', aparece: 'pop' }
  },

  // Material montage (cine-director): measured on the creator's reference reel (124 BPM bed under the voice for 93 %
  // of the video, dings on two key cuts) plus a soft whoosh on every defocus transition.
  'cine-director': {
    nombre: 'Cine de Director (montaje de material)',
    montaje: 'motor',
    musica: {
      politica: 'recomendada',
      criterio: 'Sí: una cama instrumental acorde a la emoción y velocidad del video, entrando directo en su tramo más energético (inicio > 0 si la intro es lenta) y subiendo con fuerza en cada respiro de voz. Pulso 95-165 BPM (jazz-hop / boom-bap jazz con beat y bajos marcados, electro-swing, upbeat electronic); Tensión sin pulso o ≤ 90 BPM; Contemplativo < 100 BPM.',
      busqueda: 'música sin copyright en YouTube acorde a la emoción y ritmo del video: Pulso ágil/creador «jazz hip hop beat heavy bass» o «upbeat boom bap jazz», Tensión «dark cinematic tension», Contemplativo «ambient piano calm»',
      bajoVoz: -9, hueco: -1, huecoMin: 0.18, ataque: 0.03, liberacion: 0.18, retencion: 0.06, entrada: 0.4, salida: 1.5, realceBajos: true
    },
    efectos: {
      whoosh: { describe: 'desenfoque entre tomas (salida y entrada borrosas)', busqueda: 'whoosh soft cinematic short', alinear: 'pico', maxDur: 1.5, vol: 0.65, kit: KIT('video-flujo', 'whoosh.wav'), kitOffset: 0.5 },
      swish: { describe: 'whip pan entre tomas', busqueda: 'swish whip fast', alinear: 'pico', maxDur: 1.0, vol: 0.78, kit: KIT('video-flujo', 'swish.wav'), kitOffset: 0.24 },
      golpe: { describe: 'flash o smash cut en un golpe', busqueda: 'cinematic hit impact short', alinear: 'ataque', maxDur: 1.5, vol: 0.75, kit: KIT('video-flujo', 'golpe.wav'), kitOffset: 0.01 },
      ding: { describe: 'palabra clave gigante o etiqueta que entra', busqueda: 'ding bell ui short', alinear: 'ataque', maxDur: 0.8, vol: 0.62, kit: KIT('video-flujo', 'pop.wav'), kitOffset: 0 }
    },
    eventos: { transicion: 'whoosh', barrido: 'swish', golpe: 'golpe', clave: 'ding' }
  },

  'video-propio': {
    nombre: 'Video Propio (Grabación Real)',
    montaje: 'skill',
    musica: {
      politica: 'recomendada',
      criterio: 'Cama instrumental sutil y moderna que sostenga el ritmo del creador sin competir jamás con su voz real grabada.',
      busqueda: 'beats lo-fi modernos o electrónica sutil sin voces, 95-115 BPM, limpia y envolvente',
      bajoVoz: -21, hueco: -11, huecoMin: 0.6, ataque: 0.06, liberacion: 0.45, retencion: 0.2, entrada: 0.8, salida: 2.0
    },
    efectos: {
      whoosh: { describe: 'transición suave entre cámara y B-roll o pantalla', busqueda: 'whoosh transition soft clean', alinear: 'pico', maxDur: 1.8, vol: 0.42, kit: KIT('video-flujo', 'whoosh.wav'), kitOffset: 0.5 },
      pop: { describe: 'aparición de imagen, recorte, sticker o tarjeta en pantalla', busqueda: 'pop ui bubble clean', alinear: 'ataque', maxDur: 0.6, vol: 0.34, kit: KIT('video-flujo', 'pop.wav'), kitOffset: 0 },
      golpe: { describe: 'énfasis de zoom-in o remate visual del gancho', busqueda: 'punch impact subtle clean', alinear: 'ataque', maxDur: 1.2, vol: 0.6, kit: KIT('video-flujo', 'golpe.wav'), kitOffset: 0.01 },
      riser: { describe: 'subida ligera previa a la revelación o demostración en pantalla', busqueda: 'riser swell subtle short', alinear: 'pico', maxDur: 3.0, vol: 0.4, kit: KIT('video-documental', 'ev1kit/riser_1.wav'), kitOffset: null },
      clic: { describe: 'clic de cursor al mostrar web o app grabada en pantalla', busqueda: 'mouse click ui soft', alinear: 'ataque', maxDur: 0.3, vol: 0.32, kit: KIT('video-tutorial-web', 'clic.wav'), kitOffset: -0.008 }
    },
    eventos: { transicion: 'whoosh', overlay: 'pop', enfasis: 'golpe', subida: 'riser', clic: 'clic' }
  }
}

export const ESTILOS_CON_SONIDO = Object.keys(PERFILES)

export function perfilDe(estilo) {
  return PERFILES[estilo] || null
}

/** El perfil en texto para la IA (lo devuelve la herramienta `perfil_sonoro` y va en el prompt). */
export function describirPerfil(estilo) {
  const p = perfilDe(estilo)
  if (!p) return `El estilo «${estilo}» no tiene perfil sonoro.`
  const m = p.musica
  const efectos = Object.entries(p.efectos).map(([id, e]) => `- «${id}»: ${e.describe}. Buscar: "${e.busqueda}". Máx ${e.maxDur} s; se alinea por su ${e.alinear === 'pico' ? 'parte más fuerte' : 'arranque'}.${e.kit ? ' (Si no eliges, suena el del kit del estilo.)' : ' (Sin kit: si no eliges, no suena.)'}`).join('\n')
  return `PERFIL SONORO · ${p.nombre}
MÚSICA (${m.politica}): ${m.criterio}
  Qué buscar: ${m.busqueda}.
  Mezcla automática: ${m.bajoVoz} dB bajo la voz mientras habla; sube a ${m.hueco} dB en silencios de ${m.huecoMin} s o más; baja en ${Math.round(m.ataque * 1000)} ms y vuelve en ${Math.round(m.liberacion * 1000)} ms.
EFECTOS (el motor los pone en su cuadro; tú solo eliges qué suena):
${efectos}`
}

/** La parte del prompt del director que trata el sonido (va cuando la IA tiene el MCP sonido-trama). */
export function instruccionesSonido(estilo, { catalogoLibre = true } = {}) {
  const p = perfilDe(estilo)
  if (!p) return ''
  const buscar = catalogoLibre
    ? `3. Con la biblioteca libre sin copyright (Openverse · Freesound CC0 + Jamendo + Wikimedia, activa y gratuita): busca la música con buscar_musica usando palabras clave cortas en inglés a partir de «Qué buscar» y del tono de TU guion. Para cada categoría de efecto que mejore el video, usa buscar_efectos (CC0 / dominio público). Prefiere efectos cortos que suenen al instante. Descarga lo elegido con descargar_sonido (lo deja en sonido/ y te dice cuándo arranca y dónde golpea).`
    : `3. La biblioteca libre de sonido está en pausa: el estilo usa su kit local de efectos. Si el criterio pide música y no hay pista, pon usar=false y dilo en el motivo.`
  const mezcla = p.montaje === 'motor'
    ? 'El motor del estilo pone cada efecto en el cuadro de su evento, baja la música bajo la voz y la sube en los silencios, y lo COMPRUEBA midiendo la mezcla. No pongas tiempos de efectos tú.'
    : p.montaje === 'remotion'
      ? 'Al montar, usa la música del plan como pista de fondo y los efectos del plan en su fotograma; el nivel bajo la voz es el del perfil.'
      : 'Este estilo mezcla en su skill: cuando armes el sonido usa los archivos del plan (música y cada categoría) en vez de los del kit, con la música a los niveles del perfil bajo la voz.'
  return `

SONIDO (MCP sonido-trama)
1. Llama a perfil_sonoro antes de terminar el guion: dice qué efectos tiene ${p.nombre}, a qué momento va cada uno y cuándo lleva música.
2. Decide si el video lleva música con el criterio del perfil (${p.musica.politica}) y el tema; ni por costumbre ni por relleno.
${buscar}
4. Guarda la decisión con escribir_plan_sonido (música sí/no con su motivo, y el archivo de cada categoría elegida). Si devuelve errores, corrígelos.
${mezcla}`
}

const EFECTOS_DEL_KIT = ['whoosh', 'swish', 'golpe', 'ding']

/**
 * El perfil base con lo que el kit del estilo cambia: niveles y fundidos de la música (kit.musica) y qué efectos
 * suenan y a qué volumen (kit.sfx). Un efecto apagado se quita del perfil; sin cambios devuelve el mismo perfil.
 */
export function perfilConKit(base, kit) {
  if (!base || !kit) return base
  const musica = { ...base.musica }
  for (const k of ['bajoVoz', 'hueco', 'entrada', 'salida']) if (Number.isFinite(kit.musica?.[k])) musica[k] = kit.musica[k]
  let efectos = base.efectos
  if (kit.sfx) {
    efectos = {}
    for (const [id, def] of Object.entries(base.efectos)) {
      const ajuste = kit.sfx.efectos?.[id]
      if (!EFECTOS_DEL_KIT.includes(id)) { efectos[id] = def; continue }
      if (kit.sfx.activo === false || ajuste?.activo === false) continue
      efectos[id] = Number.isFinite(ajuste?.vol) ? { ...def, vol: ajuste.vol } : def
    }
  }
  const derivado = { ...base, musica, efectos }
  return JSON.stringify(derivado) === JSON.stringify(base) ? base : derivado
}

/**
 * Registra (si hace falta) el perfil derivado del kit y devuelve su id, para los motores que buscan el perfil por id
 * (`mezclarSonido({ estilo })`). Si el kit no cambia nada devuelve el id base: el comportamiento de siempre.
 */
export function idPerfilConKit(baseId, kit) {
  const base = PERFILES[baseId]
  const derivado = perfilConKit(base, kit)
  if (derivado === base) return baseId
  const id = `${baseId}+kit-${createHash('sha1').update(JSON.stringify(derivado)).digest('hex').slice(0, 10)}`
  PERFILES[id] = derivado
  return id
}
