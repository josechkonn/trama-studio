/**
 * Catálogo del motor de fondos de TRAMA Studio.
 *
 * El fondo NO está limitado a este catálogo. La IA conectada (Antigravity, Codex…) lo decide y lo PROGRAMA:
 *  1. En el guion describe el fondo de cada escena con libertad:
 *       { descripcion: 'qué se ve y cómo se mueve', luminancia: 'claro'|'oscuro', paleta?: ['#hex'...],
 *         movimiento?: 0..1, sombra?: bool, foco?: {x,y}, motivo?: 'por qué', tipo?/variante?: opcionales }
 *  2. En la autoría visual lo escribe como código en src/Fondos.tsx (un componente por escena), usando si quiere
 *     las piezas del kit (src/fondos-kit.tsx) o código propio (SVG, CSS, canvas, Three).
 * Este catálogo solo sirve de RESPALDO (si la IA no escribió el componente, se dibuja la variante más parecida a
 * su descripción) y de inspiración en el prompt. Lo usan el servidor, la plantilla y los scripts de comprobación.
 */

export const CATALOGO = {
  plano: {
    claro:      {luminancia: 'claro',  sombra: true,  paleta: ['#F6F5F2', '#E7E5E0'], descripcion: 'Blanco roto de estudio con luz suave detrás del objeto. Neutro, para cualquier tema.'},
    oscuro:     {luminancia: 'oscuro', sombra: true,  paleta: ['#111318', '#1C2029'], descripcion: 'Gris carbón de estudio con halo detrás del objeto. Elegante, para tecnología o drama.'},
    color:      {luminancia: 'auto',   sombra: true,  paleta: ['#E9F1FF', '#D3E2FF'], descripcion: 'Un color de marca plano con luz suave. Indica el color en paleta[0].'},
    degradado:  {luminancia: 'auto',   sombra: true,  paleta: ['#0F172A', '#1E3A8A'], descripcion: 'Degradado diagonal entre dos colores (paleta[0] → paleta[1]) con luz que se desplaza.'},
    estudio:    {luminancia: 'claro',  sombra: true,  paleta: ['#ECEEF2', '#C9CED8'], descripcion: 'Ciclorama de estudio fotográfico: pared que se curva hacia el suelo, sin línea de horizonte.'}
  },
  textura: {
    papel:          {luminancia: 'claro',  sombra: true,  paleta: ['#F2F0EC'], descripcion: 'Papel arrugado real que respira (deriva, temblor stop-motion, luz rasante). Explicativo, cercano.'},
    cuadricula:     {luminancia: 'claro',  sombra: true,  paleta: ['#F7F8FA', '#3B82F6'], descripcion: 'Papel de cuadrícula de ingeniería que se desliza. Ciencia, matemáticas, diseño.'},
    'plano-tecnico':{luminancia: 'oscuro', sombra: false, paleta: ['#0B2A4A', '#7DD3FC'], descripcion: 'Plano técnico (blueprint) azul con líneas de cota que se dibujan. Ingeniería, inventos, mecanismos.'},
    puntos:         {luminancia: 'claro',  sombra: true,  paleta: ['#F5F5F4', '#A8A29E'], descripcion: 'Retícula de puntos con onda suave. Minimalista, producto, startups.'},
    pizarra:        {luminancia: 'oscuro', sombra: false, paleta: ['#1F2A24', '#E7E5E4'], descripcion: 'Pizarra verde oscura con polvo de tiza y trazos que aparecen. Educación, historia.'},
    grano:          {luminancia: 'auto',   sombra: true,  paleta: ['#1A1A1A', '#3A3A3A'], descripcion: 'Degradado con grano de película vivo. Cine, documental, misterio.'}
  },
  escenario: {
    espacio:      {luminancia: 'oscuro', sombra: false, paleta: ['#03040A', '#1B1240', '#2B6CB0'], descripcion: 'Espacio profundo: estrellas en tres capas de paralaje que titilan y nebulosa que gira lento.', claves: ['espacio','satelite','satélite','cohete','nasa','spacex','galaxia','estrella','estrellas','universo','astronauta','telescopio','nebulosa','cometa','asteroide','marte','luna','jupiter','júpiter','sistema solar','agujero negro','esa']},
    orbita:       {luminancia: 'oscuro', sombra: false, paleta: ['#02040A', '#1D4ED8', '#7DD3FC'], descripcion: 'Vista desde la órbita: curvatura de la Tierra con atmósfera azul brillante y estrellas.', claves: ['orbita','órbita','starlink','gps','estacion espacial','estación espacial','iss','tierra desde el espacio','orbital','geoestacionario']},
    oceano:       {luminancia: 'oscuro', sombra: false, paleta: ['#021B2E', '#05506B', '#5EEAD4'], descripcion: 'Bajo el mar: rayos de luz que ondulan desde la superficie y partículas que suben.', claves: ['oceano','océano','mar','submarino','pez','peces','ballena','tiburon','tiburón','coral','arrecife','buceo','profundidades','marino','marina','cable submarino']},
    cielo:        {luminancia: 'claro',  sombra: false, paleta: ['#7CC4F8', '#DCEFFF', '#FFFFFF'], descripcion: 'Cielo abierto con nubes que pasan en paralaje. Aviación, clima, drones, libertad.', claves: ['cielo','avion','avión','aviones','vuelo','volar','nube','nubes','clima','dron','drones','viento','atmosfera','atmósfera','pajaro','pájaro','globo','helicoptero','helicóptero']},
    ciudad:       {luminancia: 'oscuro', sombra: false, paleta: ['#0B1020', '#1E293B', '#F59E0B'], descripcion: 'Ciudad de noche: siluetas de edificios en paralaje, ventanas que se encienden y luces desenfocadas.', claves: ['ciudad','ciudades','edificio','edificios','urbano','urbana','trafico','tráfico','metro','calle','rascacielos','smart city','movilidad','coche','coches','auto','autos']},
    laboratorio:  {luminancia: 'claro',  sombra: true,  paleta: ['#F0FDFA', '#CCFBF1', '#14B8A6'], descripcion: 'Laboratorio limpio: blanco clínico con patrón hexagonal sutil y barras de luz que barren.', claves: ['laboratorio','medicina','medico','médico','vacuna','hospital','farmaco','fármaco','quimica','química','experimento','salud','clinico','clínico','ensayo','cientifico','científico','biotecnologia','biotecnología']},
    microscopico: {luminancia: 'oscuro', sombra: false, paleta: ['#0B1026', '#3B0764', '#F472B6'], descripcion: 'Mundo microscópico: células y partículas desenfocadas que flotan a distintas profundidades.', claves: ['celula','célula','celulas','células','bacteria','bacterias','virus','adn','dna','gen','genes','proteina','proteína','molecula','molécula','atomo','átomo','microscopio','neurona','neuronas','sangre']},
    circuito:     {luminancia: 'oscuro', sombra: false, paleta: ['#04110D', '#064E3B', '#34D399'], descripcion: 'Placa de circuito: pistas que se iluminan con pulsos de energía que las recorren.', claves: ['chip','chips','procesador','cpu','gpu','circuito','transistor','semiconductor','semiconductores','electronica','electrónica','placa','silicio','nvidia','tsmc','hardware','microchip']},
    datos:        {luminancia: 'oscuro', sombra: false, paleta: ['#050816', '#1E1B4B', '#818CF8'], descripcion: 'Red de datos: nodos conectados que laten y flujos de información que viajan entre ellos.', claves: ['inteligencia artificial','ia','ai','datos','algoritmo','algoritmos','red neuronal','redes neuronales','internet','nube digital','servidor','servidores','software','modelo de lenguaje','chatgpt','gemini','claude','machine learning','aprendizaje automatico','aprendizaje automático','ciberseguridad','hacker','digital','codigo','código','programacion','programación','blockchain']},
    naturaleza:   {luminancia: 'claro',  sombra: true,  paleta: ['#ECFCCB', '#86EFAC', '#166534'], descripcion: 'Naturaleza luminosa: verdes suaves con luz entre hojas desenfocadas que se mecen.', claves: ['bosque','planta','plantas','arbol','árbol','arboles','árboles','animal','animales','naturaleza','agricultura','cultivo','selva','ecologia','ecología','medio ambiente','fotosintesis','fotosíntesis','semilla','flor','flores','insecto','abeja']},
    industria:    {luminancia: 'oscuro', sombra: true,  paleta: ['#120C08', '#3F2A1D', '#F97316'], descripcion: 'Nave industrial: penumbra cálida, chispas que saltan y haces de luz con polvo.', claves: ['fabrica','fábrica','industria','industrial','motor','motores','maquina','máquina','maquinaria','acero','metal','soldadura','produccion','producción','manufactura','mina','mineria','minería','petroleo','petróleo','energia','energía','turbina']},
    finanzas:     {luminancia: 'oscuro', sombra: false, paleta: ['#04130E', '#0F2A1E', '#22C55E'], descripcion: 'Mercados: líneas de cotización que avanzan sobre una rejilla y cifras que suben.', claves: ['bolsa','dinero','economia','economía','inflacion','inflación','banco','bancos','mercado','mercados','acciones','inversion','inversión','criptomoneda','criptomonedas','bitcoin','dolar','dólar','precio','precios','finanzas','pib','deuda','wall street']}
  }
};

export const TIPOS = Object.keys(CATALOGO);

/** Texto del catálogo para meterlo en los prompts de la IA. */
export function catalogoParaIA() {
  const filas = [];
  for (const [tipo, variantes] of Object.entries(CATALOGO)) {
    for (const [variante, d] of Object.entries(variantes)) filas.push(`- ${tipo}/${variante} (${d.luminancia === 'auto' ? 'claro u oscuro según paleta' : d.luminancia}): ${d.descripcion}`);
  }
  return filas.join('\n');
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const quitarAcentos = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Luminancia relativa (WCAG) de un #hex. */
export function luminanciaHex(hex) {
  let h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) return 0.5;
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** ¿El fondo es claro (texto oscuro encima) u oscuro (texto claro)? */
export function esClaro(fondo) {
  const d = CATALOGO[fondo?.tipo]?.[fondo?.variante];
  if (!d) return true;
  if (d.luminancia !== 'auto') return d.luminancia === 'claro';
  const paleta = fondo.paleta?.length ? fondo.paleta : d.paleta;
  const media = paleta.slice(0, 2).reduce((a, c) => a + luminanciaHex(c), 0) / Math.min(2, paleta.length);
  return media > 0.35;
}

/** Puntúa cada escenario por las palabras clave que aparecen en el texto. */
export function puntuarEscenarios(texto) {
  const t = ` ${quitarAcentos(texto).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ')} `;
  const out = [];
  for (const [variante, d] of Object.entries(CATALOGO.escenario)) {
    let puntos = 0;
    for (const clave of d.claves || []) {
      const k = quitarAcentos(clave);
      if (t.includes(` ${k} `)) puntos += k.includes(' ') ? 3 : (k.length <= 3 ? 1 : 2);
    }
    if (puntos) out.push({variante, puntos});
  }
  return out.sort((a, b) => b.puntos - a.puntos);
}

/**
 * Elige un fondo cuando la IA no lo decidió: si la escena habla claramente de un mundo (espacio, mar, chips…)
 * usa ese escenario; si no, alterna planos y texturas neutros para que el video no sea monótono.
 */
export function elegirFondo(escena = {}, indice = 0, contexto = '') {
  const textoEscena = [escena.title, escena.text, escena.visual, escena.model3d?.elemento].filter(Boolean).join(' ');
  const propios = puntuarEscenarios(textoEscena);
  if (propios[0]?.puntos >= 2) return {tipo: 'escenario', variante: propios[0].variante, movimiento: 0.5, motivo: `Elegido automáticamente por el tema de la escena (${propios[0].variante}).`, automatico: true};
  const generales = puntuarEscenarios(contexto);
  if (generales[0]?.puntos >= 4 && indice % 2 === 0) return {tipo: 'escenario', variante: generales[0].variante, movimiento: 0.4, motivo: `Elegido automáticamente por el tema del video (${generales[0].variante}).`, automatico: true};
  const neutros = [{tipo: 'plano', variante: 'claro'}, {tipo: 'textura', variante: 'papel'}, {tipo: 'plano', variante: 'estudio'}, {tipo: 'textura', variante: 'puntos'}];
  return {...neutros[indice % neutros.length], movimiento: 0.4, motivo: 'Neutro: la escena no pide un ambiente concreto.', automatico: true};
}

/** Convierte el bgStyle antiguo al fondo nuevo. */
export function fondoDesdeBgStyle(bgStyle, color) {
  switch (bgStyle) {
    case 'white': case 'minimal': return {tipo: 'plano', variante: 'claro'};
    case 'paper': return {tipo: 'textura', variante: 'papel'};
    case 'grid': return {tipo: 'textura', variante: 'cuadricula'};
    case 'gradient': return {tipo: 'plano', variante: 'degradado'};
    case 'none': return {tipo: 'plano', variante: 'color', paleta: color && HEX.test(color) ? [color] : undefined};
    default: return null;
  }
}

/** Valida y completa un fondo. Devuelve {fondo, avisos}. Nunca lanza: lo inválido se corrige.
 *  Acepta fondos libres (solo descripcion): se guarda tal cual y se calcula un `respaldo` del catálogo
 *  por si la IA no llega a programar el componente. */
export function normalizarFondo(entrada, escena = {}, indice = 0, contexto = '') {
  const avisos = [];
  let f = entrada && typeof entrada === 'object' ? {...entrada} : null;
  if (typeof entrada === 'string') {
    const [tipo, variante] = entrada.split('/');
    if (variante && CATALOGO[tipo]?.[variante]) f = {tipo, variante};
    else {
      for (const t of TIPOS) if (CATALOGO[t][entrada]) f = {tipo: t, variante: entrada};
      if (!f && entrada.trim().length > 3) f = {descripcion: entrada.trim()};
    }
  }
  if (f && f.tipo && !CATALOGO[f.tipo]) {
    const t = TIPOS.find((k) => CATALOGO[k][f.tipo] || CATALOGO[k][f.variante]);
    if (t) f = {...f, variante: CATALOGO[t][f.variante] ? f.variante : f.tipo, tipo: t};
  }
  const descripcion = String(f?.descripcion || f?.description || '').trim().slice(0, 600);
  const enCatalogo = !!(f && CATALOGO[f.tipo]?.[f.variante]);
  if (!f || (!enCatalogo && !descripcion)) {
    if (entrada) avisos.push(`Fondo sin descripción ni variante conocida ${JSON.stringify(entrada).slice(0, 120)}; se elige uno por el tema.`);
    f = {...elegirFondo(escena, indice, contexto), ...(descripcion ? {descripcion} : {})};
  }
  // Respaldo del catálogo: la variante pedida o la más parecida a la descripción libre.
  let respaldo = CATALOGO[f.tipo]?.[f.variante] ? {tipo: f.tipo, variante: f.variante} : null;
  if (!respaldo) {
    const r = puntuarEscenarios(`${descripcion} ${escena.title || ''} ${escena.text || ''}`)[0];
    const oscuro = /oscur|noche|negro|dark|espacio|profund/i.test(descripcion) || f.luminancia === 'oscuro';
    respaldo = r ? {tipo: 'escenario', variante: r.variante} : {tipo: 'plano', variante: oscuro ? 'oscuro' : 'claro'};
  }
  const d = CATALOGO[respaldo.tipo][respaldo.variante];
  const paleta = Array.isArray(f.paleta) ? f.paleta.filter((c) => HEX.test(String(c))).slice(0, 4) : [];
  if (Array.isArray(f.paleta) && paleta.length < f.paleta.length) avisos.push('Se descartaron colores de la paleta que no son #hex.');
  const movimiento = Number.isFinite(Number(f.movimiento)) ? Math.max(0, Math.min(1, Number(f.movimiento))) : 0.5;
  const foco = f.foco && Number.isFinite(Number(f.foco.x)) && Number.isFinite(Number(f.foco.y))
    ? {x: Math.max(0, Math.min(1, Number(f.foco.x))), y: Math.max(0, Math.min(1, Number(f.foco.y)))} : {x: 0.5, y: 0.45};
  const fondo = {
    tipo: enCatalogo ? f.tipo : (f.tipo && CATALOGO[f.tipo] ? f.tipo : (descripcion ? 'personalizado' : respaldo.tipo)),
    variante: enCatalogo ? f.variante : (descripcion ? undefined : respaldo.variante),
    descripcion: descripcion || d.descripcion,
    paleta: paleta.length ? paleta : d.paleta, movimiento, foco, respaldo,
    motivo: String(f.motivo || '').slice(0, 300) || undefined, automatico: f.automatico || undefined
  };
  fondo.claro = f.luminancia === 'claro' ? true : f.luminancia === 'oscuro' ? false : esClaro({...respaldo, paleta: fondo.paleta});
  fondo.sombra = typeof f.sombra === 'boolean' ? f.sombra : d.sombra;
  return {fondo, avisos};
}

/** Comprobación semántica: ¿el fondo cuadra con lo que dice la escena? Devuelve avisos (no bloquea). */
export function coherenciaTematica(fondo, escena = {}) {
  // Solo una pista para la IA (ella juzga la coherencia mirando el render): si la escena habla con fuerza de un
  // mundo y el fondo es neutro, se le sugiere; nunca se bloquea por esto.
  const textoEscena = [escena.title, escena.text, escena.visual, escena.model3d?.elemento].filter(Boolean).join(' ');
  const fuerte = puntuarEscenarios(textoEscena)[0];
  const neutro = fondo.tipo === 'plano' || (fondo.tipo === 'textura' && !fondo.descripcion);
  if (fuerte && fuerte.puntos >= 4 && neutro && fondo.automatico) return [`La escena habla claramente de «${fuerte.variante}» y el fondo es neutro: un ambiente de ${fuerte.variante} la contaría mejor.`];
  return [];
}
