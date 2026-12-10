#!/usr/bin/env node
// Checks guion.md (technical script): every shot row has a complete director card, a closed intention that
// matches its scene in color.md, coherent scale/angle/palette, the mode's rhythm and prohibitions,
// continuous timecodes, and the style seal (shot 1 = cut-out over generated background, conflict before 1.5 s).
import {proyecto, leer, norm, num, recurso, salir, tablaCon, col, modoDe} from './lib/comun.mjs';

const dir = proyecto();
const md = leer(dir, 'guion.md');
const clave = modoDe(dir);
const modo = recurso('modos.json')[clave];
const intenciones = recurso('intenciones.json');
const vocab = recurso('vocabulario.json');
const errores = [];
const avisos = [];

const t = tablaCon(md, ['#', 'escena', 't (s)', 'dur', 'siente', 'fuente', 'escala', 'angulo', 'movimiento', 'lente', 'luz', 'paleta', 'accion', 'narracion', 'texto', 'transicion']);
if (!t || !t.rows.length) salir(1, ['guion.md necesita la tabla de fichas con columnas: # | escena | t (s) | dur | siente | fuente | escala | ángulo | movimiento | lente | luz | paleta | acción y actuación | narración | texto · zona | transición (ver plantillas/guion.md).']);

// Scene → intention / palette from color.md
const escenas = {};
const cmd = leer(dir, 'color.md', {obligatorio: false});
const ct = cmd && tablaCon(cmd, ['escena', 'intencion', 'paleta']);
if (ct) for (const f of ct.rows) escenas[norm(col(f, 'escena'))] = {int: norm(col(f, 'intencion')).split(/[ ·(]/)[0], pal: norm(col(f, 'paleta')).split(/[ ·(]/)[0]};
else avisos.push('No se encontró color.md: no se comprueba la intención por escena.');

const base = s => norm(s).split(/ ·|\(|,/)[0].trim();
const eje = f => num((norm(col(f, 'angulo')).match(/eje\s*(\d+)\s*°/) || [])[1]);
const enLista = (v, lista) => lista.includes(base(v));
const planos = t.rows.map(f => ({f, id: col(f, '#'), t: num(col(f, 't (s)')), dur: num(col(f, 'dur'))}));
let reloj = 0;

planos.forEach(({f, id, t: ini, dur}, i) => {
  const P = `Plano ${id || i + 1}`;
  const ultimo = i === planos.length - 1;
  const rompe = /rompe:/i.test(col(f, 'accion'));
  for (const c of ['escena', 'siente', 'fuente', 'escala', 'angulo', 'movimiento', 'lente', 'luz', 'paleta', 'accion', 'transicion']) {
    if (!norm(col(f, c)) || norm(col(f, c)) === '—' || norm(col(f, c)) === '-') errores.push(`${P}: columna «${c}» vacía.`);
  }
  if (!Number.isFinite(ini) || !Number.isFinite(dur) || dur <= 0) { errores.push(`${P}: t o dur no son números.`); return; }
  if (Math.abs(ini - reloj) > 0.05) errores.push(`${P}: empieza en ${ini} s pero el anterior termina en ${reloj.toFixed(2)} s.`);
  reloj = ini + dur;

  const int = base(col(f, 'siente'));
  if (!vocab.intenciones.includes(int)) { errores.push(`${P}: «siente» = «${col(f, 'siente')}» no está en ${vocab.intenciones.join(', ')}.`); return; }
  const esc = escenas[norm(col(f, 'escena'))];
  if (ct && !esc) errores.push(`${P}: la escena «${col(f, 'escena')}» no existe en color.md.`);
  if (esc && esc.int !== int) errores.push(`${P}: siente «${int}» pero su escena ${col(f, 'escena')} declara «${esc.int}» (una intención por escena).`);
  if (!enLista(col(f, 'fuente'), vocab.fuentes)) errores.push(`${P}: fuente «${col(f, 'fuente')}» no es ${vocab.fuentes.join('/')}.`);
  if (!enLista(col(f, 'escala'), vocab.escalas)) errores.push(`${P}: escala «${col(f, 'escala')}» fuera del vocabulario.`);
  if (!enLista(col(f, 'angulo'), vocab.angulos)) errores.push(`${P}: ángulo «${col(f, 'angulo')}» fuera del vocabulario.`);
  if (!enLista(col(f, 'movimiento'), vocab.movimientos)) errores.push(`${P}: movimiento «${col(f, 'movimiento')}» fuera del vocabulario.`);
  if (!enLista(col(f, 'paleta'), vocab.paletas)) errores.push(`${P}: paleta «${col(f, 'paleta')}» fuera del vocabulario.`);
  if (!/\d+\s*mm|\d(\.\d)?x|\d(,\d)?x/i.test(col(f, 'lente'))) errores.push(`${P}: lente debe indicar mm o zoom del móvil (p. ej. «85 mm · tele 3x»).`);
  if (!/(dura|suave)/.test(norm(col(f, 'luz')))) errores.push(`${P}: luz debe decir si es dura o suave, su dirección y su motivo.`);
  if (!/\b[1-5]\/5\b/.test(col(f, 'accion'))) errores.push(`${P}: acción y actuación necesita la intensidad «N/5».`);
  if (esc && esc.pal && base(col(f, 'paleta')) !== esc.pal && !rompe) errores.push(`${P}: paleta ${base(col(f, 'paleta'))} distinta de la de su escena (${esc.pal}).`);

  const reg = intenciones[int];
  if (!rompe) {
    if (!reg.escalas.includes(base(col(f, 'escala')))) errores.push(`${P}: escala «${base(col(f, 'escala'))}» no sirve a «${int}» (usa ${reg.escalas.join(', ')}, o justifica con «ROMPE: …»).`);
    if (!reg.angulos.includes(base(col(f, 'angulo')))) errores.push(`${P}: ángulo «${base(col(f, 'angulo'))}» no sirve a «${int}».`);
    if (!reg.paletas.includes(base(col(f, 'paleta')))) errores.push(`${P}: paleta «${base(col(f, 'paleta'))}» no sirve a «${int}».`);
  }
  if (modo.movimientosProhibidos.includes(base(col(f, 'movimiento')))) errores.push(`${P}: el modo ${modo.nombre} prohíbe el movimiento «${base(col(f, 'movimiento'))}».`);
  const tr = norm(col(f, 'transicion'));
  for (const p of modo.transicionesProhibidas) if (tr.includes(p)) errores.push(`${P}: el modo ${modo.nombre} prohíbe la transición «${p}».`);
  if (modo.paletasProhibidas.includes(base(col(f, 'paleta')))) errores.push(`${P}: el modo ${modo.nombre} prohíbe la paleta «${base(col(f, 'paleta'))}».`);

  const [dmin, dmax] = ultimo ? modo.cierre : modo.durPlano;
  if (dur < dmin - 1e-6 || dur > dmax + 1e-6) errores.push(`${P}: dura ${dur} s; en ${modo.nombre} un ${ultimo ? 'plano de cierre' : 'plano'} va de ${dmin} a ${dmax} s.`);
  // Dutch angle must be strong enough to read in the background verticals.
  const ang = norm(col(f, 'angulo'));
  if (base(ang) === 'holandes') {
    const g = num((ang.match(/(\d+(?:[.,]\d+)?)\s*°/) || [])[1]);
    const [gmin, gmax] = vocab.holandesGrados;
    if (!(g >= gmin && g <= gmax)) errores.push(`${P}: «holandés» necesita sus grados reales, ${gmin}–${gmax}° (p. ej. «holandés · 10°»); por debajo de ${gmin}° no se ve en las verticales del fondo.`);
  }
  // Digital reframe of recorded footage is capped: more than that means shooting closer.
  const re = num((norm(col(f, 'lente')).match(/reencuadre\s*([\d.,]+)\s*x/) || [])[1]);
  if (Number.isFinite(re) && re > vocab.reencuadreMax + 1e-6) errores.push(`${P}: reencuadre ${re}x; el máximo sobre material grabado es ${vocab.reencuadreMax}x. Graba una toma más cerca.`);
  // On-screen text sits in a reserved free zone, never over the face.
  const tx = norm(col(f, 'texto'));
  if (tx && tx !== '—' && tx !== '-') {
    const zona = tx.split(' · ').pop().trim();
    if (!vocab.zonasTexto.includes(zona)) errores.push(`${P}: texto «${col(f, 'texto')}» debe terminar en « · zona», con zona = ${vocab.zonasTexto.join(', ')} (nunca sobre cara, barbilla ni torso).`);
  }
  // The line that carries the story fits whole inside the 90 % safe area: short lines (« / » splits lines).
  if (tx && tx !== '—' && tx !== '-') {
    const lineas = tx.split(' · ')[0].replace(/[«»"]/g, '').split('/').map(s => s.trim());
    if (lineas.length > vocab.textoMaxLineas || lineas.some(l => l.length > vocab.textoMaxCaracteresLinea))
      errores.push(`${P}: texto «${col(f, 'texto')}» no cabe entero en el 90 % seguro: máximo ${vocab.textoMaxLineas} líneas de ${vocab.textoMaxCaracteresLinea} caracteres (separa con « / » o abrevia). Nunca se corta la frase que se quiere leer.`);
  }
  // Viewer-readable: no technical jargon or hashes in what is said or read.
  for (const c of ['narracion', 'texto']) {
    const v = norm(col(f, c)).split(' · ')[0];
    const j = vocab.jerga.find(w => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(v)) || (v.match(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/) || [])[0];
    if (j) errores.push(`${P}: ${c} usa «${j}», que un espectador no técnico no entiende. Tradúcelo a una frase legible; el material técnico queda de textura.`);
  }
  // Flat screen captures are frontal only; an angled screen is filmed on a real device.
  if (base(col(f, 'fuente')) === 'captura' && (base(col(f, 'angulo')) !== 'normal' || eje(f) || !vocab.capturaMovimientos.includes(base(col(f, 'movimiento')))))
    errores.push(`${P}: una «captura» va frontal (ángulo normal, sin eje, ${vocab.capturaMovimientos.join(' o ')}). Si la pantalla va en ángulo, fílmala en un monitor o móvil real y usa fuente «pantalla».`);
  if (vocab.fuentesPantalla.includes(base(col(f, 'fuente'))) && !/[a-z0-9]{2}/.test(norm(col(f, 'narracion')).replace(/[—-]/g, '') + norm(col(f, 'texto')).replace(/[—-]/g, '')))
    errores.push(`${P}: plano de pantalla sin frase legible: pon en narración o texto qué dice esa pantalla en palabras de cualquiera.`);
  // Cut-out integration: visible rim light from the background's light side.
  if (base(col(f, 'fuente')) === 'recorte+fondo' && !/borde/.test(norm(col(f, 'luz')))) errores.push(`${P}: recorte+fondo necesita en luz la «luz de borde» del mismo lado que la fuente del fondo (p. ej. «· borde fría desde la izquierda»).`);
  // Headroom at the end of any approach.
  const acc = norm(col(f, 'accion'));
  const aire = num((acc.match(/aire final:\s*([\d.,]+)/) || [])[1]);
  if ((base(col(f, 'movimiento')) === 'push-in' || /se acerca|se inclina|acerca la cara/.test(acc)) && !['primerisimo primer plano', 'detalle', 'inserto'].includes(base(col(f, 'escala'))) && !(aire >= 3))
    errores.push(`${P}: hay acercamiento; escribe en acción «aire final: N %» con N ≥ 3 (aire sobre la coronilla en el último fotograma del movimiento, sin tocar borde ni franja).`);
  if (clave === 'pulso' && dur > 2.5) {
    const m = norm(col(f, 'accion')).match(/cambios:\s*(\d+)/);
    const min = Math.floor(dur / 0.5) - 1;
    if (!m || Number(m[1]) < min) errores.push(`${P}: en Pulso un plano de ${dur} s necesita «cambios: ${min}» o más (un cambio interno cada ~0,5 s, medido en referencias/ritmo-medido.md).`);
  }
});

// Consecutive shots must be a new shot: scale ≥ 1 step, vertical angle, or horizontal axis ≥ 30°. Color/format do not count.
const distinto = (a, b) => base(col(a, 'escala')) !== base(col(b, 'escala')) || base(col(a, 'angulo')) !== base(col(b, 'angulo')) || Math.abs((eje(b) || 0) - (eje(a) || 0)) >= vocab.cambioEjeMinGrados;
// The person's opening and closing shots differ in scale, angle or axis: the change shows in the camera, not only in the grade.
const persona = planos.filter(p => vocab.fuentesPersona.includes(base(col(p.f, 'fuente'))));
if (persona.length >= 2 && !distinto(persona[0].f, persona.at(-1).f))
  errores.push(`Planos ${persona[0].id} y ${persona.at(-1).id}: la persona abre y cierra con la misma escala y el mismo ángulo. El cierre cambia escala o eje ≥ ${vocab.cambioEjeMinGrados}° para que la transformación se vea en la cámara, no solo en el color.`);
for (let i = 1; i < planos.length; i++) {
  const a = planos[i - 1].f, b = planos[i].f;
  const mismaEscala = base(col(a, 'escala')) === base(col(b, 'escala'));
  const mismoAngulo = base(col(a, 'angulo')) === base(col(b, 'angulo'));
  const giro = Math.abs((eje(b) || 0) - (eje(a) || 0));
  if (mismaEscala && mismoAngulo && giro < vocab.cambioEjeMinGrados)
    errores.push(`Planos ${planos[i - 1].id} → ${planos[i].id}: misma escala y mismo ángulo. Cambia la escala un paso o el ángulo (o «eje N°» con ≥ ${vocab.cambioEjeMinGrados}° de diferencia); un cambio de color o de franjas no es un plano nuevo.`);
  // A text that crosses a cut keeps the same free zone in both shots.
  const ta = norm(col(a, 'texto')), tb = norm(col(b, 'texto'));
  if (ta.length > 3 && ta === tb) continue;
  const fa = ta.split(' · ')[0], fb = tb.split(' · ')[0];
  if (fa.length > 3 && fa === fb) errores.push(`Planos ${planos[i - 1].id} → ${planos[i].id}: el mismo texto cruza el corte con zonas distintas; debe caber en la misma zona libre de los dos encuadres.`);
}

// Story, not mood: every scene shows at least one concrete fact (object, screen or recorded detail) marked «hecho:».
const porEscena = {};
for (const p of planos) (porEscena[norm(col(p.f, 'escena'))] ||= []).push(p.f);
for (const [e, filas] of Object.entries(porEscena)) {
  const ok = filas.some(f => /hecho:\s*\S/.test(norm(col(f, 'accion'))) && (vocab.fuentesDeHecho.includes(base(col(f, 'fuente'))) || (vocab.fuentesDeRodaje.includes(base(col(f, 'fuente'))) && vocab.escalasDeHecho.includes(base(col(f, 'escala'))))));
  if (!ok) errores.push(`Escena ${e.toUpperCase()}: ningún plano muestra un hecho concreto de la historia. Marca en acción «hecho: …» un plano de ${vocab.fuentesDeHecho.join(' o ')}, o un ${vocab.escalasDeHecho.join('/')} rodado. Un intertítulo o un fondo generado no cuentan: si no hay material para contar el qué, falta rodaje.`);
}

// Cinema, not a screen recording: every scene has a really shot frame, and screens stay under a third of the runtime.
for (const [e, filas] of Object.entries(porEscena))
  if (!filas.some(f => vocab.fuentesRodadas.includes(base(col(f, 'fuente')))))
    errores.push(`Escena ${e.toUpperCase()}: ningún plano rodado (${vocab.fuentesRodadas.join(', ')}). Cada bloque necesita manos, objeto, espacio o una pantalla filmada.`);
const durPantalla = planos.filter(p => vocab.fuentesPantalla.includes(base(col(p.f, 'fuente')))).reduce((a, p) => a + (p.dur || 0), 0);
if (reloj && durPantalla / reloj > vocab.pantallaMaxFraccion + 1e-6)
  errores.push(`Pantalla y capturas ocupan ${Math.round(100 * durPantalla / reloj)} % del metraje; máximo ${Math.round(100 * vocab.pantallaMaxFraccion)} %. Cambia planos de pantalla por rodaje de manos, objetos o espacio.`);
// Every scene leaves something a non-technical viewer can read or hear.
for (const [e, filas] of Object.entries(porEscena))
  if (!filas.some(f => /[a-z0-9]{2}/.test(norm(col(f, 'narracion')).replace(/[—-]/g, '') + norm(col(f, 'texto')).replace(/[—-]/g, ''))))
    errores.push(`Escena ${e.toUpperCase()}: no deja ningún dato legible (ni narración ni texto). El espectador tiene que entender qué pasa sin pausar.`);

// Music ends on an event, never with the file.
const accFinal = norm(col(planos.at(-1)?.f || {}, 'accion'));
const fade = num((accFinal.match(/fade\s*([\d.,]+)\s*s/) || [])[1]);
if (!/musica:/.test(accFinal) || !(/acento|resolucion/.test(accFinal) || fade >= 0.5)) errores.push('Último plano: escribe en acción «música: acento | resolución | fade N s» (N ≥ 0,5) alineado con el último texto o gesto.');

// Rhythm of the mode (mean without the closing shot)
const cuerpo = planos.slice(0, -1).filter(p => Number.isFinite(p.dur));
const media = cuerpo.reduce((a, p) => a + p.dur, 0) / Math.max(1, cuerpo.length);
if (cuerpo.length && (media < modo.durMedia[0] || media > modo.durMedia[1])) errores.push(`Duración media de plano ${media.toFixed(2)} s fuera de ${modo.nombre} (${modo.durMedia[0]}–${modo.durMedia[1]} s, sin el cierre).`);

// Seal: shot 1 is an impossible image; conflict before 1.5 s
if (planos[0] && base(col(planos[0].f, 'fuente')) !== 'recorte+fondo') errores.push('Sello: el plano 1 debe ser una imagen imposible (fuente «recorte+fondo»: tú grabado dentro de un fondo generado).');
const conflicto = planos.some(p => p.t < 1.5 && norm(col(p.f, 'narracion')).replace(/[—-]/g, '').length > 3);
if (!conflicto) errores.push('Sello: la narración tiene que plantear el conflicto antes del segundo 1,5 (ningún plano con t < 1,5 lleva narración).');

// Total vs declared duration
const total = reloj;
const trat = norm(leer(dir, 'tratamiento.md'));
const dDecl = num((trat.match(/duracion:\s*([\d.,]+)/) || [])[1]);
if (Number.isFinite(dDecl) && Math.abs(total - dDecl) > dDecl * 0.1) errores.push(`El guion dura ${total.toFixed(1)} s y el tratamiento declara ${dDecl} s (tolerancia 10 %).`);

// Soft rules
if (clave === 'pulso') {
  const rev = planos.find(p => base(col(p.f, 'siente')) === 'revelacion' && p.t / total >= 0.6);
  if (!rev) avisos.push('Pulso: no hay revelación en el último 40 %. En las 3 referencias el cambio de sección cae al 82 % (23,0/28,0 s y 22,5/27,3 s).');
  const ganchoRafaga = planos.filter(p => p.t < 2 && p.dur <= 0.2).length;
  const ganchoFuerte = planos[0] && planos[0].dur >= 0.5 && planos[0].dur <= 2.4;
  if (ganchoRafaga < 6 && !ganchoFuerte) avisos.push('Pulso: el gancho no es ni ráfaga (≥ 6 planos ≤ 0,2 s) ni un plano fuerte de 0,5–2,4 s.');
}
// Framing direction: every shot of 0.5 s or more names one composition device; no device twice in a row; enough depth.
const recursoDe = (f) => { const m = norm(col(f, 'accion')).match(/composicion:\s*([^—–;\-]+)/); return m ? m[1].trim() : null; };
const conIdea = planos.filter(p => p.dur >= 0.5);
let previo = null, conProfundidad = 0;
for (const p of conIdea) {
  const r = recursoDe(p.f);
  if (!r) { errores.push(`Plano ${p.id}: falta la idea de encuadre. Escribe en acción «composición: <recurso> — <qué cuenta>» (${vocab.recursosComposicion.join(', ')}).`); previo = null; continue; }
  const rec = vocab.recursosComposicion.find(v => r.startsWith(v));
  if (!rec) { errores.push(`Plano ${p.id}: «composición: ${r}» no es un recurso del vocabulario (${vocab.recursosComposicion.join(', ')}).`); previo = null; continue; }
  if (rec === previo) errores.push(`Plano ${p.id}: repite el recurso «${rec}» del plano anterior. Dos planos seguidos no repiten idea de encuadre.`);
  if (vocab.recursosProfundidad.includes(rec)) conProfundidad++;
  previo = rec;
}
if (conIdea.length && conProfundidad / conIdea.length < vocab.composicionProfundidadMin)
  errores.push(`Solo ${conProfundidad} de ${conIdea.length} planos tienen profundidad (${vocab.recursosProfundidad.join(', ')}); hace falta al menos el ${Math.round(vocab.composicionProfundidadMin * 100)} %: algo entre la cámara y el sujeto.`);

// Audio source per shot (optional `audio` column): `off` = voice-over (default), `escena` = the take's own recorded sound.
// Scene sound only exists in recorded material (takes, filmed screens, captured clips with sound); its «…» is what is heard
// in the shot and counts as speech for coverage.
const origenAudio = (f) => {
  const v = norm(col(f, 'audio') || col(f, 'sonido')).replace(/[—-]/g, '').trim();
  if (!v || v === 'off' || v === 'voz en off') return 'off';
  if (v === 'escena' || v === 'sonido de escena' || v === 'directo') return 'escena';
  return null;
};
const grabadas = ['rodaje-persona', 'rodaje-objeto', 'pantalla', 'recorte+fondo', 'captura'];
for (const p of planos) {
  const o = origenAudio(p.f);
  if (o === null) errores.push(`Plano ${p.id}: audio «${col(p.f, 'audio') || col(p.f, 'sonido')}» no vale. Usa «off» (voz en off) o «escena» (sonido grabado en la propia toma).`);
  else if (o === 'escena' && !grabadas.includes(base(col(p.f, 'fuente')))) errores.push(`Plano ${p.id}: «escena» necesita una toma grabada con sonido (fuente ${grabadas.join(', ')}); un plano ${col(p.f, 'fuente')} no tiene sonido propio. Ponlo en «off».`);
}

// Voice time estimated from word count at the mode's narration pace; voice-over must run almost without gaps.
const pps = Number(modo.palabrasPorSegundo) || 2.7;
const conVoz = (f) => /[a-z0-9ñ]{2}/.test(norm(col(f, 'narracion')).replace(/[«»"—-]/g, ' '));
const palabras = planos.reduce((a, p) => a + (norm(col(p.f, 'narracion')).replace(/[«»"—-]/g, ' ').match(/[a-z0-9ñ]+/g) || []).length, 0);
const pct = Math.round(100 * (palabras / pps) / total);
if (pct < modo.vozPct[0] - 10 || pct > modo.vozPct[1] + 10) errores.push(`Voz estimada ${pct} % del tiempo (${palabras} palabras a ${pps} palabras/s); ${modo.nombre} pide voz en off casi continua: ${modo.vozPct[0]}–${modo.vozPct[1]} % (±10). ${pct < modo.vozPct[0] ? `Faltan ~${Math.ceil((modo.vozPct[0] / 100) * total * pps - palabras)} palabras: añádelas dentro de los mismos planos, sin cambiar escenas ni duraciones.` : 'Sobra texto para la duración.'}`);
else if (pct < modo.vozPct[0] || pct > modo.vozPct[1]) avisos.push(`Voz estimada ${pct} %; el ideal de ${modo.nombre} es ${modo.vozPct[0]}–${modo.vozPct[1]} %.`);
// Gaps: consecutive shots without narration. A burst carries its sentence on its first shot, running over the cuts.
const huecoMax = clave === 'contemplativo' ? 2.5 : 1.5;
let hueco = 0, desde = null;
for (const p of planos) {
  if (conVoz(p.f)) { hueco = 0; desde = null; continue; }
  if (desde === null) desde = p;
  hueco += p.dur;
  if (hueco > huecoMax) { errores.push(`Hueco de voz de ${hueco.toFixed(1)} s desde el plano ${col(desde.f, '#')}: la voz en off va casi sin cortes (máx. ${huecoMax} s sin narración). Escribe narración en esos planos.`); hueco = -Infinity; }
}

salir(errores.length ? 1 : 0, errores, avisos, `guion.md · ${planos.length} planos · ${total.toFixed(2)} s · media ${media.toFixed(2)} s · modo ${modo.nombre}`);
