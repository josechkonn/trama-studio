// El guion que la IA dejó escrito en la carpeta del proyecto (research-projects/<id>/guiones).
// Si el turno se corta (red, tiempo, cuota) después de escribirlo, la app lo recupera de aquí
// en vez de quedarse sin guion mientras el chat asegura que ya existe.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parsearTablasMarkdown } from './proceso-estilo.mjs';
import { origenAudio, planosDeGuionTecnico } from './montaje-material/plan.mjs';

const leer = (ruta) => { try { return readFileSync(ruta, 'utf8'); } catch { return null; } };
const leerJson = (ruta) => { try { return JSON.parse(readFileSync(ruta, 'utf8')); } catch { return null; } };
const mtime = (ruta) => { try { return statSync(ruta).mtimeMs; } catch { return 0; } };
const contar = (t) => String(t || '').split(/\s+/).filter(Boolean).length;

// "## Escena 3 — Por qué falla (~2,6 s · 8 palabras)" seguido del texto que se dice.
export function escenasDeMarkdown(md) {
  const escenas = [];
  let actual = null;
  for (const linea of String(md || '').split('\n')) {
    const cab = linea.match(/^#{2,4}\s*(?:\*\*)?\s*Escena\s*(\d+)\s*(?:[—–:\-.]\s*)?([^(\n*]*)?(?:\(([^)]*)\))?/i);
    if (cab) {
      if (actual) escenas.push(actual);
      const seg = cab[3]?.match(/~?\s*(\d+(?:[.,]\d+)?)\s*s\b/);
      actual = { nombre: (cab[2] || '').trim(), segundos: seg ? Number(seg[1].replace(',', '.')) : null, lineas: [] };
      continue;
    }
    if (!actual || /^#/.test(linea.trim())) continue;
    const limpia = linea.replace(/^\s*(?:[-*>]\s*)?(?:\*\*)?(?:Locuci[oó]n|Voz|Texto|Audio)\s*:\s*(?:\*\*)?/i, '').replace(/[*_]/g, '').trim();
    if (limpia && !/^(?:Visual|Plano|Direcci[oó]n visual)\s*:/i.test(limpia)) actual.lineas.push(limpia);
  }
  if (actual) escenas.push(actual);
  return escenas
    .map((e) => ({ nombre: e.nombre, segundos: e.segundos, locucion: e.lineas.join(' ').replace(/^[«"]|[»"]$/g, '').trim() }))
    .filter((e) => contar(e.locucion) >= 2);
}

// Words said inside shots whose audio is «escena» (kept out of escenasDeTablaTecnica, i.e. out of the TTS text).
export function dialogoEscenaDeTabla(md) {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const tabla of parsearTablasMarkdown(md)) {
    const cNarr = tabla.columnas.find((c) => /narracion|que digo/.test(norm(c)));
    const cAudio = tabla.columnas.find((c) => /^(audio|sonido)/.test(norm(c)));
    if (!cNarr) continue;
    const cEsc = tabla.columnas.find((c) => /escena|plano|^#$/.test(norm(c)));
    if (!cAudio) return [];
    return tabla.filas
      .filter((f) => origenAudio(f[cAudio]) === 'escena')
      .map((f) => ({ nombre: String(f[cEsc] || '').trim(), dialogo: [...String(f[cNarr] || '').matchAll(/«([^»]+)»/g)].map((m) => m[1].trim()).join(' ') }));
  }
  return [];
}

/**
 * True when the script has shots and every one carries its own scene sound (no voice-over text to synthesize).
 * `escenas` (the app's scenes, each with `audio`) wins over the technical script `md` when it is not empty.
 */
export function todosPlanosEscena({ escenas = [], md = '' } = {}) {
  if (Array.isArray(escenas) && escenas.length) return escenas.every((e) => e?.audio === 'escena');
  const planos = md ? planosDeGuionTecnico(md) : [];
  return planos.length > 0 && planos.every((p) => p.audio === 'escena');
}

// Guion técnico de un estilo del Laboratorio (guion.md en la raíz): una tabla con una fila por plano y la narración entre «».
export function escenasDeTablaTecnica(md) {
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const tabla of parsearTablasMarkdown(md)) {
    const cNarr = tabla.columnas.find((c) => /narracion|que digo/.test(norm(c)));
    if (!cNarr) continue;
    const cDur = tabla.columnas.find((c) => /^dur/.test(norm(c)));
    const cEsc = tabla.columnas.find((c) => /escena|plano|^#$/.test(norm(c)));
    const cAudio = tabla.columnas.find((c) => /^(audio|sonido)/.test(norm(c)));
    // Shots whose sound is recorded in the scene itself are not voice-over: they stay out of the TTS text.
    const escenas = tabla.filas
      .filter((f) => !cAudio || origenAudio(f[cAudio]) !== 'escena')
      .map((f) => ({
        nombre: String(f[cEsc] || '').trim(),
        duracionSegundos: cDur ? Number(String(f[cDur]).replace(',', '.').replace(/[^\d.]/g, '')) || null : null,
        locucion: [...String(f[cNarr] || '').matchAll(/«([^»]+)»/g)].map((m) => m[1].trim()).join(' ')
      }))
      .filter((e) => contar(e.locucion) >= 2);
    if (escenas.length) return escenas;
  }
  return [];
}

function escenasDeJson(json) {
  const lista = Array.isArray(json) ? json : Array.isArray(json?.escenas) ? json.escenas : [];
  return lista
    .map((e) => ({ ...e, locucion: String(e?.locucion || e?.text || e?.voz || '').trim() }))
    .filter((e) => contar(e.locucion) >= 2);
}

/**
 * Lee el guion del proyecto desde disco y lo devuelve con la forma { idea, guion, voz } que usa la app.
 * `desde`: solo acepta archivos escritos a partir de ese instante (ms), para no confundir un guion viejo con el del turno.
 */
export function leerGuionDeDisco(cwd, { desde = 0, selectedVoice = 'Achird', topic = '' } = {}) {
  if (!cwd || !existsSync(cwd)) return null;
  const g = (f) => join(cwd, 'guiones', f);
  const mdRaiz = leer(join(cwd, 'guion.md'));
  const md = mdRaiz && escenasDeTablaTecnica(mdRaiz).length ? mdRaiz : leer(g('guion.md'));
  const fuentes = [
    { ruta: join(cwd, 'guion.md'), escenas: () => escenasDeTablaTecnica(leer(join(cwd, 'guion.md'))) },
    { ruta: g('tutorial.json'), escenas: () => escenasDeJson(leerJson(g('tutorial.json'))) },
    { ruta: g('flujo.json'), escenas: () => escenasDeJson(leerJson(g('flujo.json'))) },
    { ruta: g('segments.json'), escenas: () => escenasDeJson(leerJson(g('segments.json'))) },
    { ruta: g('guion.md'), escenas: () => escenasDeMarkdown(md) }
  ];
  let escenasBase = null;
  for (const f of fuentes) {
    if (!existsSync(f.ruta) || mtime(f.ruta) < desde) continue;
    const e = f.escenas();
    if (e.length) { escenasBase = e; break; }
  }
  if (!escenasBase) return null;

  // Los nombres y tiempos de guion.md completan lo que el JSON no trae.
  const delMd = escenasDeMarkdown(md);
  const tutorialMeta = leerJson(g('tutorial.json')) || {};
  const extra = leerJson(g('flujo.json')) || {};
  const titulo = (md?.match(/^#\s+(.+)$/m)?.[1] || tutorialMeta.titulo || extra.titulo || topic || 'Proyecto de video').replace(/[*_#]/g, '').trim();
  let t = 0;
  const reloj = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const escenas = escenasBase.map((e, i) => {
    const palabras = contar(e.locucion);
    const dur = Number(e.duracionSegundos) || delMd[i]?.segundos || e.segundos || Math.max(2, Math.round((palabras / 3.7) * 10) / 10);
    const inicio = t; t += dur;
    return {
      ...e,
      numero: e.numero || i + 1,
      nombre: e.nombre || delMd[i]?.nombre || `Escena ${i + 1}`,
      tiempoInicio: e.tiempoInicio || reloj(inicio),
      tiempoFin: e.tiempoFin || reloj(t),
      duracionSegundos: dur,
      locucion: e.locucion,
      direccionVisual: e.direccionVisual || delMd[i]?.nombre || '',
      palabras
    };
  });
  const dialogoEscena = dialogoEscenaDeTabla(mdRaiz);
  const palabrasTotales = escenas.reduce((n, e) => n + e.palabras, 0);
  const duracionEstimada = Math.round(t);
  const concepto = leer(join(cwd, 'fuentes', 'concepto.md')) || '';
  const textoCompletoMd = md || escenas.map((e) => `## Escena ${e.numero} — ${e.nombre}\n${e.locucion}`).join('\n\n');
  return {
    idea: {
      tema: titulo,
      premisa: concepto.match(/T[eé]cnica principal:\s*(.+)/i)?.[1]?.trim() || escenas[0].locucion,
      hook: escenas[0].locucion,
      enfoque: extra.identidad?.nombre || '',
      audiencia: '',
      puntosClave: escenas.map((e) => e.locucion),
      cifrasClave: [],
      fuentes: [],
      marcas: []
    },
    guion: {
      titulo,
      ...(tutorialMeta.sitio ? { sitio: tutorialMeta.sitio } : {}),
      ...(tutorialMeta.portada ? { portada: tutorialMeta.portada } : {}),
      duracionEstimada,
      palabrasTotales,
      ppm: 224,
      escenas,
      ...(dialogoEscena.length ? { dialogoEscena } : {}),
      character: tutorialMeta.character || null,
      textoCompletoMd
    },
    voz: { textoFonetico: escenas.map((e) => e.locucion).join(' '), vozRecomendada: selectedVoice, lufsObjetivo: -16, ppm: 224 },
    respuestaChat: `🎬 **Guion recuperado de la carpeta del proyecto**\n\n**Título:** «${titulo}»\n**Hook:** «${escenas[0].locucion}»\n\n${escenas.length} escenas (~${duracionEstimada} s, ${palabrasTotales} palabras).`,
    opciones: [`Aprobar guion y generar locución con ${selectedVoice}`, 'Hacer el gancho de los primeros 3 segundos más directo'],
    recuperadoDeDisco: true
  };
}
