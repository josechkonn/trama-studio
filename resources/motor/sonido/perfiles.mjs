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
// Una categoría puede traer varias tomas grabadas de lo mismo: el motor rota entre ellas para que un montaje largo no
// repita el mismo sample, y la ganancia deja las tomas al mismo volumen percibido (la primera toma es la del kit).
const TOMAS = (estilo, ...tomas) => tomas.map(([archivo, ganancia = 1]) => ({ estilo, archivo, ganancia }))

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

  // Material montage (cine-director): a short palette recorded for the style, two takes per category that the engine
  // rotates, mixed low under a 124 BPM bed. Words and repeated defocuses never trigger a sound by themselves: the
  // director writes the cue sheet (sonido/eventos.json, see docs/CINE_SOUND.md) and the kit only fills the silence.
  'cine-director': {
    nombre: 'Cine de Director (montaje de material)',
    montaje: 'motor',
    cues: 'sonido/eventos.json',
    musica: {
      politica: 'recomendada',
      criterio: 'Sí: una cama instrumental acorde a la emoción y velocidad del video, entrando directo en su tramo más energético (inicio > 0 si la intro es lenta) y subiendo con fuerza en cada respiro de voz. Pulso 95-165 BPM (jazz-hop / boom-bap jazz con beat y bajos marcados, electro-swing, upbeat electronic); Tensión sin pulso o ≤ 90 BPM; Contemplativo < 100 BPM.',
      busqueda: 'música sin copyright en YouTube acorde a la emoción y ritmo del video: Pulso ágil/creador «jazz hip hop beat heavy bass» o «upbeat boom bap jazz», Tensión «dark cinematic tension», Contemplativo «ambient piano calm»',
      bajoVoz: -7, hueco: -1, huecoMin: 0.18, ataque: 0.03, liberacion: 0.18, retencion: 0.06, entrada: 0.4, salida: 1.5, realceBajos: true
    },
    efectos: {
      whoosh: { describe: 'aire que pasa de largo: un cambio de lugar o de escena, no cada corte', busqueda: 'air flyby pass-by short', alinear: 'pico', maxDur: 1.5, vol: 0.42, kit: KIT('cine-director', 'air-flyby.wav'), tomas: TOMAS('cine-director', ['air-flyby.wav'], ['air-deep.wav', 0.62]) },
      swish: { describe: 'latigazo de un whip pan o un giro rápido de cámara', busqueda: 'bamboo swish whip fast', alinear: 'pico', maxDur: 1.0, vol: 0.5, kit: KIT('cine-director', 'bamboo-thin.wav'), tomas: TOMAS('cine-director', ['bamboo-thin.wav'], ['bamboo-heavy.wav', 0.92]) },
      golpe: { describe: 'impacto de un flash, un smash cut o un golpe dentro del cuadro', busqueda: 'cinematic punch impact short', alinear: 'ataque', maxDur: 1.5, vol: 0.55, kit: KIT('cine-director', 'cinema-punch.wav'), tomas: TOMAS('cine-director', ['cinema-punch.wav'], ['cinema-impact.wav', 0.94]) },
      ding: { describe: 'toque táctil corto (clic de pestillo o de lápiz) cuando aparece de verdad una palabra o etiqueta; nunca una campana', busqueda: 'tactile click latch short', alinear: 'ataque', maxDur: 0.8, vol: 0.4, kit: KIT('cine-director', 'click-latch.wav'), tomas: TOMAS('cine-director', ['click-latch.wav'], ['click-pencil.wav', 0.37]) }
    },
    eventos: { transicion: 'whoosh', barrido: 'swish', golpe: 'golpe', clave: 'ding' }
  },

  'cine-secuencia': {
    nombre: 'Realista',
    montaje: 'motor',
    musica: {
      politica: 'opcional',
      criterio: 'La música sale, en este orden, de lo que pida el usuario, de su video de referencia (escúchalo con escuchar_musica) y del ánimo de la historia; nunca es una fija. Busca primero una pista que suene así («musica»: "biblioteca" en cine/secuencia.json y musica.usar=true aquí); si el usuario mandó su propio audio, usa ese. Si no aparece ninguna, el motor la compone ("original") con el «animo» que corresponda.',
      busqueda: 'instrumental sin voces, con el género, los instrumentos y el tempo de lo pedido o de la referencia. Si la escena tiene un impacto, «inicio» deja ahí la entrada fuerte',
      bajoVoz: -12, hueco: -2, huecoMin: 0.5, ataque: 0.05, liberacion: 0.4, retencion: 0.1, entrada: 0.4, salida: 0.9
    },
    efectos: {
      whoosh: { describe: 'aire de algo grande que pasa cerca de la cámara (evento «aire»)', busqueda: 'air flyby pass-by deep', alinear: 'pico', maxDur: 1.8, vol: 0.42, kit: KIT('cine-director', 'air-flyby.wav'), tomas: TOMAS('cine-director', ['air-flyby.wav'], ['air-deep.wav', 0.62]) },
      swish: { describe: 'latigazo de un gesto o un giro rápido (evento «latigazo»)', busqueda: 'swish whip fast', alinear: 'pico', maxDur: 1.0, vol: 0.4, kit: KIT('cine-director', 'bamboo-thin.wav'), tomas: TOMAS('cine-director', ['bamboo-thin.wav'], ['bamboo-heavy.wav', 0.92]) },
      golpe: { describe: 'textura del golpe, encima del subgrave que ya pone el motor (eventos «impacto» y «golpe»)', busqueda: 'cinematic impact short', alinear: 'ataque', maxDur: 1.5, vol: 0.38, kit: KIT('cine-director', 'cinema-punch.wav') },
      riser: { describe: 'subida que desemboca en el momento marcado (evento «subida»)', busqueda: 'cinematic riser swell', alinear: 'pico', maxDur: 3.5, vol: 0.32, kit: KIT('video-flujo', 'subida.wav'), kitOffset: null }
    },
    eventos: { aire: 'whoosh', latigazo: 'swish', golpe: 'golpe', impacto: 'golpe', subida: 'riser' }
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
      riser: { describe: 'subida ligera previa a la revelación o demostración en pantalla', busqueda: 'riser swell subtle short', alinear: 'pico', maxDur: 3.0, vol: 0.4, kit: KIT('video-flujo', 'subida.wav'), kitOffset: null },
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
  const efectos = Object.entries(p.efectos).map(([id, e]) => `- «${id}»: ${e.describe}. Buscar: "${e.busqueda}". Máx ${e.maxDur} s; se alinea por su ${e.alinear === 'pico' ? 'parte más fuerte' : 'arranque'}.${e.tomas?.length > 1 ? ` (Si no eliges, el motor rota entre las ${e.tomas.length} tomas ya grabadas y niveladas del estilo.)` : e.kit ? ' (Si no eliges, suena el del kit del estilo.)' : ' (Sin kit: si no eliges, no suena.)'}`).join('\n')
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
  // Material montage: the palette is already recorded in the style and the deliberate accents live in a cue sheet, so
  // the director never downloads effects — only the music — and never leaves the automatic heuristic in charge.
  if (p.cues) {
    const musica = catalogoLibre
      ? '3. Música: búscala con buscar_musica (palabras clave cortas en inglés a partir de «Qué buscar» y del tono de TU guion), descárgala con descargar_sonido y guárdala con escribir_plan_sonido (música sí/no con su motivo).'
      : '3. La biblioteca libre de sonido está en pausa: no descargues música ni efectos de la red. Decide si el video lleva música con las fuentes que ya estén en el proyecto y guárdalo con escribir_plan_sonido; si no hay pista, pon usar=false y dilo en el motivo.'
    return `

SONIDO (MCP sonido-trama)
1. Llama a perfil_sonoro antes de terminar el guion: dice qué efectos tiene ${p.nombre}, a qué momento va cada uno y cuándo lleva música.
2. Decide si el video lleva música con el criterio del perfil (${p.musica.politica}) y el tema; ni por costumbre ni por relleno.
${musica}
4. Efectos: la paleta grabada del estilo es la opción por defecto (dos tomas por categoría que el motor rota y nivela entre sí); NO busques ni descargues efectos. Piensa como director de sonido y elige a oído entre esos cuatro: aire para un cambio de lugar, latigazo para un giro de cámara, impacto para un golpe o un flash, toque táctil para una etiqueta que aparece. Nunca una campana para una palabra. Solo si un efecto real del mundo (un Foley con su licencia) encaja mejor que la paleta en TODOS los usos de una categoría, elige ese único archivo para esa categoría con escribir_plan_sonido: la misma fuente para todos sus cues, nunca un archivo distinto por cue.
5. Escribe la lista de cues en ${p.cues}: [{"ancla": 12.4, "tipo": "golpe", "motivo": "el puño golpea la mesa en este cuadro", "vol": 0.6}, …]. «ancla» son segundos de la línea de tiempo final (la de la voz y el video entregado, no la de la toma original); «tipo» es transicion, barrido, golpe o clave (cada uno tiene su sonido en el perfil); «motivo» es el cambio visual que lo justifica, observado en el material; «vol» es opcional (0 a 1). Deja fuera todo lo que no puedas justificar así.
6. Escasa y deliberada: pocos cues en todo el video — nunca uno por corte ni uno por palabra; el largo del video decide cuántos, no una cuota. Si ningún cambio visual pide sonido, escribe la lista vacía ([]) y el video queda en silencio a propósito. Si no escribes ${p.cues}, el motor decide solo (aire en cambios de escena, latigazo en whip pans, impacto en flashes y nada en las palabras): escribe el archivo cuando quieras mandar tú.
7. El motor pone cada cue en su cuadro, rota las tomas y comprueba la mezcla midiendo las pistas, así que tú eliges QUÉ suena y en qué segundo de la línea de tiempo final; el desfase del archivo lo mide el motor.`
  }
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
