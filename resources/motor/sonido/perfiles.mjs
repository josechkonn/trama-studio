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

  'el-diff': {
    nombre: 'El Diff (noticiero)',
    montaje: 'skill',
    musica: {
      politica: 'recomendada',
      criterio: 'Sí: la cama de noticiero sostiene el tono seco. Se corta en seco bajo el remate.',
      busqueda: 'news bed minimalista, sintetizador, tensión ligera, 95-120 BPM, sin voces',
      bajoVoz: -20, hueco: -12, huecoMin: 0.8, ataque: 0.06, liberacion: 0.5, retencion: 0.2, entrada: 0.3, salida: 1.5
    },
    efectos: {
      corte: { describe: 'cambio de nota o de gráfico', busqueda: 'glitch cut short digital', alinear: 'ataque', maxDur: 0.8, vol: 0.5, kit: KIT('video-documental', 'ev1/glitch.wav'), kitOffset: 0 },
      sello: { describe: 'aparece el sello o un dato clave', busqueda: 'stamp impact short', alinear: 'ataque', maxDur: 1.2, vol: 0.6, kit: KIT('video-documental', 'ev1/hit.wav'), kitOffset: 0 }
    },
    eventos: { corte: 'corte', sello: 'sello' }
  },

  'documental-ev1': {
    nombre: 'Documental EV1',
    montaje: 'skill',
    musica: {
      politica: 'recomendada',
      criterio: 'Sí: cama documental tensa que se corta bajo el remate.',
      busqueda: 'documental oscuro, drones y pulso, tensión, 70-100 BPM, sin voces',
      bajoVoz: -18, hueco: -10, huecoMin: 0.6, ataque: 0.05, liberacion: 0.4, retencion: 0.15, entrada: 0.2, salida: 1.5
    },
    efectos: {
      clic: { describe: 'cada cambio de imagen (cada 0,6-1,5 s)', busqueda: 'camera shutter click short', alinear: 'ataque', maxDur: 0.3, vol: 0.4, kit: KIT('video-documental', 'ev1kit/click_2.wav'), kitOffset: 0 },
      impacto: { describe: 'la palabra roja enorme o un golpe de narración', busqueda: 'cinematic impact boom', alinear: 'ataque', maxDur: 2.5, vol: 0.6, kit: KIT('video-documental', 'ev1kit/impact_1.wav'), kitOffset: 0 },
      riser: { describe: 'subida antes de un remate', busqueda: 'riser tension short', alinear: 'pico', maxDur: 4, vol: 0.45, kit: KIT('video-documental', 'ev1kit/riser_1.wav'), kitOffset: null }
    },
    eventos: { cambio: 'clic', palabra: 'impacto', remate: 'riser' }
  },

  'reel-collage': {
    nombre: 'Reel de comedia (collage)',
    montaje: 'skill',
    musica: {
      politica: 'rara',
      criterio: 'Por lo general sin música: el chiste vive del silencio y del golpe. Solo en el clímax (la multitud que festeja) o si el usuario la pide.',
      busqueda: 'música épica o de fanfarria corta para el clímax, sin voces',
      bajoVoz: -18, hueco: -8, huecoMin: 0.5, ataque: 0.05, liberacion: 0.3, retencion: 0.15, entrada: 0.2, salida: 1
    },
    efectos: {
      golpe: { describe: 'golpe físico literal (cachetada, caída)', busqueda: 'cartoon punch slap', alinear: 'ataque', maxDur: 1.2, vol: 0.7, kit: KIT('video-flujo', 'golpe.wav'), kitOffset: 0.01 },
      latigo: { describe: 'latigazo o movimiento rápido', busqueda: 'whip crack', alinear: 'ataque', maxDur: 1, vol: 0.6, kit: null },
      reaccion: { describe: 'rugido, multitud, risa: la reacción del mundo', busqueda: 'crowd cheer short', alinear: 'ataque', maxDur: 4, vol: 0.5, kit: null }
    },
    eventos: { golpe: 'golpe', latigo: 'latigo', reaccion: 'reaccion' }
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
