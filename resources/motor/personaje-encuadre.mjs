// Planificador del personaje: elige dónde está el presentador en cada momento de la escena para no tapar lo importante.
// Puede ir abajo, en medio o arriba, a la izquierda, al centro o a la derecha, y en tres tamaños (más uno pequeño de
// emergencia). Recorre la escena en pasos de 0.25 s y busca el recorrido de menor coste (Viterbi): tapar algo
// importante cuesta mucho, moverse cuesta un poco. Así solo se desplaza cuando de verdad hace falta y nunca a saltos.
// Las zonas importantes son: la maqueta de texto, los subtítulos, las protectedAreas que decide la IA (opcionalmente
// solo durante {desde,hasta}) y, en escenas 3D, la huella en pantalla de lo que la cámara está enfocando en cada segundo.
import {createCameraPlan, sampleCamera} from './cinematografia.mjs';
import {interseccionRect, areaRect, clampN, zonaSubtitulos, zonaFoco, posicionPersonaje} from './encuadre-escena.mjs';

export const interseccion = interseccionRect;
const PASO = .25;          // resolución temporal del plan (s)
const MIN_HOLD = 1.25;     // tiempo mínimo en una posición antes de volver a moverse (s)
export const TRANSICION = .7; // lo que tarda en desplazarse (s): sale antes para llegar a tiempo
const PESO = {low: 1, medium: 5, high: 10};

/** Zonas que el personaje no debe tapar. Cada una lleva peso y, si es temporal, su ventana {desde,hasta} en segundos. */
export function zonasProtegidas(scene, width, height, {subtitulos = false} = {}) {
  const vertical = height > width;
  const zonas = [];
  if (scene.layout !== 'diagrama' && !scene.model3d) {
    if (scene.layout === 'portada') zonas.push({x:vertical?45:85,y:height*.31,w:vertical?width-90:width*.72,h:height*.38,peso:10,tipo:'texto'});
    else if (scene.layout === 'cifra') zonas.push({x:vertical?45:85,y:height*.30,w:vertical?width-90:width*.68,h:height*.38,peso:10,tipo:'texto'});
    else if (['lista','cita','palabras'].includes(scene.layout)) zonas.push({x:vertical?45:85,y:height*.27,w:vertical?width-90:width*.72,h:height*.45,peso:9,tipo:'texto'});
    else if (scene.text) zonas.push({x:vertical?45:85,y:height*.36,w:vertical?width-90:width*.7,h:height*.25,peso:8,tipo:'texto'});
  }
  if (scene.captionArea) zonas.push({...scene.captionArea,peso:10,tipo:'subtitulos'});
  else if (subtitulos) zonas.push({...zonaSubtitulos(width,height),peso:9,tipo:'subtitulos'});
  for (const z of scene.protectedAreas || []) {
    const desde = Number(z.desde ?? z.from), hasta = Number(z.hasta ?? z.to);
    zonas.push({x:Number(z.x),y:Number(z.y),w:Number(z.w),h:Number(z.h),peso:PESO[z.importance]??10,tipo:'protegida',
      ...(Number.isFinite(desde)?{desde}:{}),...(Number.isFinite(hasta)?{hasta}:{})});
  }
  return zonas;
}

/** Posiciones posibles del personaje: 3×3 anclajes × 4 tamaños. `pref` es el coste estético (abajo y grande es lo natural). */
export function candidatosPersonaje(width, height) {
  const vertical = height > width;
  const sx = width / (vertical ? 1080 : 1920), sy = height / (vertical ? 1920 : 1080);
  const sizes = (vertical ? [[780,880],[660,760],[550,650],[420,500]] : [[720,800],[600,680],[500,580],[380,440]])
    .map(([w,h]) => [Math.round(w*sx), Math.round(h*sy)]);
  const xs = vertical ? [.18,.5,.82] : [.16,.5,.84];
  const out = [];
  for (const [si,[w,h]] of sizes.entries()) for (const cx of xs) for (const anchor of ['abajo','medio','arriba']) {
    const x = Math.round(clampN(cx*width - w/2, 20, width - w - 20));
    const y = anchor === 'abajo' ? height - h : anchor === 'medio' ? Math.round((height - h) / 2) : Math.round(height * .03);
    const lado = cx < .34 ? 'izquierda' : cx > .66 ? 'derecha' : 'centro';
    // Un presentador de cuerpo entero se apoya abajo; arriba o en medio solo cuando lo de abajo está ocupado.
    const pref = (1 - w/sizes[0][0]) * 22 + (si === 3 ? 10 : 0) + (anchor === 'abajo' ? 0 : anchor === 'arriba' ? 7 : 10)
      + Math.abs(cx - (vertical ? .5 : .84)) * 3;
    out.push({x, y, w, h, anchor, lado, pref});
  }
  return out;
}

const pesoEn = (z, t) => (Number.isFinite(z.desde) && t < z.desde) || (Number.isFinite(z.hasta) && t >= z.hasta) ? Math.min(1, z.peso) * .1 : z.peso;

/** Suma ponderada de la fracción de cada zona que tapa la caja (0 = no tapa nada; 10 = tapa entera una zona alta). */
export function obstruccion(box, zonas, t = 0) {
  return zonas.reduce((sum, z) => sum + pesoEn(z, t) * interseccionRect(box, z) / Math.max(1, areaRect(z)), 0);
}

function planCamara(scene) {
  if (!scene.model3d) return null;
  if (scene.cameraPlan?.shots?.length) return scene.cameraPlan;
  try { return createCameraPlan(scene); } catch { return null; }
}

/** Zonas activas en el segundo t: las fijas más la huella de lo que enfoca la cámara. */
export function zonasEn(scene, width, height, t, opciones = {}) {
  const zonas = zonasProtegidas(scene, width, height, opciones);
  const plan = planCamara(scene);
  if (plan) zonas.push({...zonaFoco(sampleCamera(plan, Math.min(t, plan.duration)), width, height), peso: 10, tipo: 'foco'});
  return zonas;
}

export function planificarEncuadre(scene, width, height, fps = 30, opciones = {}) {
  const duration = Math.max(.001, Number(scene.duration) || 0);
  const defaultPose = scene.pose || 'normal';
  // Con la lista de poses del personaje se completa hasta MIN_POSES, cada una en la palabra que la justifica.
  const raw0 = opciones.poses ? completarPoses(scene, opciones.poses, opciones.palabras || scene.palabras || []) : scene.poseChanges;
  const raw = Array.isArray(raw0) && raw0.length ? raw0 : [{at:0,pose:defaultPose}];
  const changes = raw.map(c=>({at:clampN(Number(c.at)||0,0,Math.max(0,duration-.001)),pose:c.pose,...(c.motivo?{motivo:c.motivo}:{})})).sort((a,b)=>a.at-b.at);
  if (changes[0].at > 0) changes.unshift({at:0,pose:defaultPose});
  const still = changes.some((c,i)=> (i+1<changes.length?changes[i+1].at:duration)-c.at > Math.min(4,Math.max(2.5,duration*.65)));

  const cands = candidatosPersonaje(width, height);
  const diag = Math.hypot(width, height);
  const steps = Math.max(1, Math.ceil(duration / PASO));
  const tiempos = Array.from({length: steps}, (_, i) => Math.min(duration, (i + .5) * PASO));
  const zonasPorPaso = tiempos.map(t => zonasEn(scene, width, height, t, opciones));
  const coste = (c, k) => (obstruccion(c, zonasPorPaso[k], tiempos[k]) * 100 + c.pref) * PASO;
  const cambio = (a, b) => a === b ? 0 : 30 + 60 * Math.hypot(a.x - b.x, a.y - b.y) / diag + Math.abs(a.w - b.w) / width * 20;

  // Viterbi: recorrido de menor coste total (tapar + moverse).
  let acum = cands.map(c => coste(c, 0));
  const desde = [cands.map(() => -1)];
  for (let k = 1; k < steps; k++) {
    const nuevo = [], previo = [];
    for (const [j, c] of cands.entries()) {
      let mejor = Infinity, idx = 0;
      for (const [i, p] of cands.entries()) {const v = acum[i] + cambio(p, c); if (v < mejor) {mejor = v; idx = i;}}
      nuevo.push(mejor + coste(c, k)); previo.push(idx);
    }
    acum = nuevo; desde.push(previo);
  }
  let j = acum.indexOf(Math.min(...acum));
  const camino = new Array(steps);
  for (let k = steps - 1; k >= 0; k--) {camino[k] = j; j = desde[k][j];}

  // Tramos: un cambio de posición se mantiene al menos MIN_HOLD; los tramos más cortos se funden con el anterior.
  const tramos = [];
  for (let k = 0; k < steps; k++) {
    if (tramos.length && tramos.at(-1).c === camino[k]) continue;
    tramos.push({c: camino[k], at: k ? k * PASO : 0});
  }
  for (let i = 1; i < tramos.length; i++) {
    const fin = i + 1 < tramos.length ? tramos[i + 1].at : duration;
    if (fin - tramos[i].at < MIN_HOLD && i + 1 < tramos.length) {tramos.splice(i, 1); i--;}
  }
  for (let i = 1; i < tramos.length; i++) if (tramos[i].c === tramos[i - 1].c) {tramos.splice(i, 1); i--;}
  // Cada desplazamiento empieza TRANSICION antes para que el personaje ya esté en su sitio cuando hace falta.
  const moves = tramos.map(({c, at}, i) => {
    const b = cands[c];
    const sale = i ? Math.max(tramos[i - 1].at + .5, at - TRANSICION) : 0;
    return {at: +sale.toFixed(3), x: b.x, y: b.y, width: b.w, height: b.h, anchor: b.anchor, lado: b.lado};
  });

  // Métricas del recorrido final (incluidas las transiciones), en el mismo muestreo.
  const plan = {moves};
  const obs = tiempos.map((t, k) => {const p = posicionPersonaje(plan, t); return obstruccion({x:p.x,y:p.y,w:p.width,h:p.height}, zonasPorPaso[k], t);});
  const first = moves[0];
  return {
    poseChanges: changes, poseCount: new Set(changes.map(c=>c.pose)).size,
    staticSeconds: Math.max(...changes.map((c,i)=>(i+1<changes.length?changes[i+1].at:duration)-c.at)), tooStatic: still,
    position: {x: first.x, y: first.y, bottom: height - first.y - first.height, width: first.width, height: first.height},
    moves, obstruction: obs.reduce((a, b) => a + b, 0) / obs.length, obstructionMax: Math.max(...obs),
    protectedZones: zonasPorPaso[0].length, minHoldSeconds: MIN_HOLD, frame: {width, height}
  };
}

/**
 * Comprueba un plan de personaje contra las zonas de su escena. Falla si en algún momento tapa más del
 * `umbral` de una zona de peso alto (texto, subtítulos, protegida high o lo que enfoca la cámara).
 */
export function auditarPersonaje(scene, width, height, opciones = {}, {umbral = .2, paso = .25} = {}) {
  const plan = scene.characterPlan;
  const issues = [];
  if (!plan?.moves?.length) return {scene: scene.id, passed: true, issues, omitido: 'sin plan de recorrido'};
  let peor = {fraccion: 0};
  for (let t = 0; t < scene.duration; t += paso) {
    // Mientras cruza de un sitio a otro (TRANSICION) puede pasar por encima un instante: eso no es tapar.
    const enTransito = plan.moves.some((m, i) => i && t > m.at && t < m.at + TRANSICION);
    const p = posicionPersonaje(plan, t);
    if (enTransito) continue;
    const box = {x: p.x, y: p.y, w: p.width, h: p.height};
    if (box.x < -1 || box.y < -1 || box.x + box.w > width + 1 || box.y + box.h > height + 1) issues.push(`personaje fuera del cuadro en ${t.toFixed(2)} s`);
    for (const z of zonasEn(scene, width, height, t, opciones)) {
      if (pesoEn(z, t) < 8) continue;
      const fraccion = interseccionRect(box, z) / Math.max(1, areaRect(z));
      if (fraccion > peor.fraccion) peor = {fraccion, t, tipo: z.tipo};
    }
  }
  if (peor.fraccion > umbral) issues.push(`el personaje tapa el ${(peor.fraccion * 100).toFixed(0)} % de ${peor.tipo === 'foco' ? 'lo que enfoca la cámara' : peor.tipo === 'subtitulos' ? 'los subtítulos' : peor.tipo === 'texto' ? 'el texto de la maqueta' : 'una zona protegida'} en ${peor.t.toFixed(2)} s`);
  return {scene: scene.id, passed: !issues.length, issues: [...new Set(issues)].slice(0, 6), peorSolape: +peor.fraccion.toFixed(3), movimientos: plan.moves.length,
    recorrido: plan.moves.map(m => `${m.at}s ${m.anchor}-${m.lado}`)};
}

// ───────────────────────────── Poses acordes a lo que se dice ─────────────────────────────
export const MIN_POSES = 3;
const MIN_GAP_POSE = .9; // segundos mínimos entre dos cambios de pose
const sinTildes = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Intención de la frase → palabras que la delatan y poses que la expresan (por nombre, sin tildes).
const INTENCIONES = [
  {id: 'pregunta', palabras: /^(por que|porque\?|como|que|cual|cuando|donde|quien)$|\?$/, poses: /piensa|duda|ladea|reojo|pregunta|curios/},
  {id: 'sorpresa', palabras: /!$|^(increible|sorpresa|nunca|enorme|gigante|millones?|miles|wow|imagina|atencion|ojo|brutal|record)$/, poses: /sorpres|asombr|susto|alerta|wow|impact/},
  {id: 'senala', palabras: /^(este|esta|esto|estos|aqui|ahi|alli|mira|mirad|fijate|ves|dentro|pieza|parte|lado|arriba|abajo|asi)$/, poses: /senal|presenta|pata|apunta|indica|mentor/},
  {id: 'explica', palabras: /^(porque|significa|funciona|entonces|decir|explica|primero|segundo|paso|sirve|gracias|permite|hace)$/, poses: /explica|mentor|presenta|profe|lentes/},
  {id: 'positivo', palabras: /^(gana|ganar|exito|mejor|feliz|logra|logro|perfecto|facil|genial|bien|solucion|resuelve)$/, poses: /feliz|celebra|hero|heroe|pulgar|magia|sonri/},
  {id: 'negativo', palabras: /^(problema|falla|fallo|peligro|pierde|malo|mal|riesgo|roto|rompe|caro|error|muere|cuidado)$/, poses: /triste|alerta|susto|preocup|enfad/},
  {id: 'dinero', palabras: /^(dinero|precio|dolares?|euros?|cuesta|pagar|paga|ahorro|ahorra|gasta|vale|\$.*|.*€)$/, poses: /dinero|billete|moneda|rico/},
  {id: 'analiza', palabras: /^(datos?|estudio|investig.*|analiz.*|cientific.*|prueba|mide|medir|detalle)$/, poses: /analis|analiza|lupa|detective|lentes|investiga/},
];

const VACIAS = new Set('para pero como porque cuando donde esta este esto estos estas tiene tienen hace hacen sobre entre desde hasta tambien cada todo toda todos todas otro otra muy mas menos solo ellos ellas nosotros vamos eran sido estan habia hay'.split(' '));
function intencionDe(palabra) {
  const raw = sinTildes(palabra).trim();
  const limpia = raw.replace(/^[^a-z0-9$€¿¡]+|[^a-z0-9$€?!]+$/g, '').replace(/^[¿¡]/, '');
  return INTENCIONES.filter(i => i.palabras.test(limpia) || i.palabras.test(limpia.replace(/[?!]$/, ''))).map(i => i.id);
}

/**
 * Garantiza al menos MIN_POSES poses distintas por escena (si el personaje tiene tantas y la escena dura lo suficiente),
 * colocando cada pose nueva en la palabra de la locución que mejor la justifica (pregunta → piensa, «mira esto» → señala,
 * «¡increíble!» → sorpresa…). Conserva las que decidió la IA. `palabras` = [{text,t}] relativas a la escena.
 */
export function completarPoses(scene, posesDisponibles, palabras = [], {minimo = MIN_POSES} = {}) {
  const duration = Math.max(.001, Number(scene.duration) || 0);
  const nombres = [...new Set((Array.isArray(posesDisponibles) ? posesDisponibles : Object.keys(posesDisponibles || {})).filter(Boolean))];
  const base = scene.pose || (nombres.includes('normal') ? 'normal' : nombres[0]) || 'normal';
  const cambios = (Array.isArray(scene.poseChanges) && scene.poseChanges.length ? scene.poseChanges : [{at: 0, pose: base}])
    .map(c => ({at: clampN(Number(c.at) || 0, 0, duration), pose: c.pose, motivo: c.motivo || 'guion'})).sort((a, b) => a.at - b.at);
  if (cambios[0].at > 0) cambios.unshift({at: 0, pose: base, motivo: 'guion'});
  const posibles = Math.min(minimo, nombres.length, 1 + Math.floor(Math.max(0, duration - .6) / MIN_GAP_POSE));
  const usadas = () => new Set(cambios.map(c => c.pose));
  const libre = t => t < duration - .6 && cambios.every(c => Math.abs(c.at - t) >= MIN_GAP_POSE);
  const marcas = palabras.map(p => ({t: Number(p.t), texto: p.text, intenciones: intencionDe(p.text)})).filter(p => Number.isFinite(p.t));
  while (usadas().size < posibles) {
    const sinUsar = nombres.filter(n => !usadas().has(n));
    let mejor = null;
    for (const pose of sinUsar) {
      const np = sinTildes(pose);
      for (const m of marcas) {
        if (!libre(m.t)) continue;
        const casa = m.intenciones.find(id => INTENCIONES.find(i => i.id === id).poses.test(np));
        if (casa && (!mejor || m.t < mejor.at)) mejor = {at: m.t, pose, motivo: `«${m.texto}» → ${casa}`};
      }
    }
    if (!mejor) {
      // Nada en la locución la pide: la siguiente pose entra en el hueco más largo, al inicio de una palabra si la hay.
      const cortes = [...cambios.map(c => c.at), duration].sort((a, b) => a - b);
      let hueco = {ini: 0, len: -1};
      for (let i = 0; i + 1 < cortes.length; i++) if (cortes[i + 1] - cortes[i] > hueco.len) hueco = {ini: cortes[i], len: cortes[i + 1] - cortes[i]};
      const medio = hueco.ini + hueco.len / 2;
      // Mejor sobre una palabra con contenido (no «y», «que», «el»): el gesto cae donde la frase pesa.
      const peso = m => sinTildes(m.texto).replace(/[^a-z0-9%$€]/g, '').length >= 4 && !VACIAS.has(sinTildes(m.texto).replace(/[^a-z]/g, '')) ? 0 : 1.5;
      const palabra = marcas.filter(m => libre(m.t)).sort((a, b) => Math.abs(a.t - medio) + peso(a) - Math.abs(b.t - medio) - peso(b))[0];
      const at = palabra ? palabra.t : medio;
      if (!libre(at)) break;
      // Preferir poses expresivas pero neutras para el relleno.
      const pose = sinUsar.find(n => /explica|mentor|presenta|senal|piensa/.test(sinTildes(n))) || sinUsar[0];
      mejor = {at, pose, motivo: palabra ? `ritmo: «${palabra.texto}»` : 'ritmo'};
    }
    cambios.push({...mejor, at: +mejor.at.toFixed(3)});
    cambios.sort((a, b) => a.at - b.at);
  }
  return cambios;
}

/** Comprueba que cada escena con personaje cambie de pose al menos `minimo` veces con sentido. */
export function auditarPoses(scene, posesDisponibles = [], {minimo = MIN_POSES} = {}) {
  const changes = scene.characterPlan?.poseChanges || scene.poseChanges || [];
  const distintas = new Set(changes.map(c => c.pose)).size;
  const nombres = Array.isArray(posesDisponibles) ? posesDisponibles : Object.keys(posesDisponibles || {});
  const exigible = Math.min(minimo, nombres.length || minimo, 1 + Math.floor(Math.max(0, (Number(scene.duration) || 0) - .6) / MIN_GAP_POSE));
  const issues = [];
  if (distintas < exigible) issues.push(`solo ${distintas} pose(s) distinta(s); se esperan al menos ${exigible}`);
  const faltan = nombres.length ? changes.filter(c => !nombres.includes(c.pose)).map(c => c.pose) : [];
  if (faltan.length) issues.push(`poses sin imagen: ${[...new Set(faltan)].join(', ')}`);
  return {scene: scene.id, passed: !issues.length, issues, poses: changes.map(c => `${c.at}s ${c.pose}${c.motivo ? ` (${c.motivo})` : ''}`)};
}

/** Palabras de la locución de cada escena, con su segundo relativo al inicio de la escena (igual que index.tsx). */
export function palabrasPorEscena(manifest) {
  const fps = manifest.fps || 30;
  let inicio = 0;
  return manifest.scenes.map(scene => {
    const desde = inicio;
    inicio += Math.max(1, Math.round(scene.duration * fps)) / fps;
    return (manifest.words || []).filter(w => w.start >= desde - .05 && w.start < desde + scene.duration).map(w => ({text: w.text, t: Math.max(0, w.start - desde)}));
  });
}

/** (Re)planifica personaje y poses de todas las escenas con personaje, ya con su plan de cámara si lo tienen. */
export function planificarPersonajes(manifest) {
  const palabras = palabrasPorEscena(manifest);
  const subtitulos = manifest.captions !== false && !!manifest.words?.length;
  return manifest.scenes.map((scene, i) => {
    const character = scene.character || manifest.character;
    if (!character) return scene;
    const poses = Object.keys(character.poses || {});
    return {...scene, characterPlan: planificarEncuadre(scene, manifest.width, manifest.height, manifest.fps, {subtitulos, poses: poses.length ? poses : undefined, palabras: palabras[i]})};
  });
}
