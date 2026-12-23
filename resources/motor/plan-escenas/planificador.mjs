// Per-scene planner: one AI run per scene (bounded pool), validated against the C8 contract.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validarPlanEscena, PLANIFICACION_POR_DEFECTO } from './esquema.mjs';

const dos = (n) => String(n).padStart(2, '0');
const unaLinea = (t, max = 80) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, max);

function escribirAtomico(archivo, contenido) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const tmp = `${archivo}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  fs.writeFileSync(tmp, contenido);
  fs.renameSync(tmp, archivo);
}

function leerJson(archivo) {
  try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch { return null; }
}

/** Extracts the first balanced JSON object from a reply (fenced or surrounded by text). */
export function extraerJson(respuesta) {
  const s = String(respuesta ?? '');
  for (let ini = s.indexOf('{'); ini !== -1; ini = s.indexOf('{', ini + 1)) {
    let prof = 0, enTexto = false, esc = false;
    for (let i = ini; i < s.length; i++) {
      const c = s[i];
      if (enTexto) {
        if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') enTexto = false;
      } else if (c === '"') enTexto = true;
      else if (c === '{') prof++;
      else if (c === '}' && --prof === 0) {
        try { return JSON.parse(s.slice(ini, i + 1)); } catch { break; }
      }
    }
  }
  return null;
}

async function pool(items, limite, fn) {
  let i = 0;
  const trabajador = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, items.length)) }, trabajador));
}

function formaJson(dimensiones, propias, cuando, web = 'no') {
  const d = new Set(dimensiones);
  const toma = ['"id": "<escena>-t<k>"', '"inicio": 0', '"duracion": 0'];
  if (d.has('encuadre')) toma.push('"encuadre": { "plano": "", "angulo": "", "lente": "", "composicion": "" }');
  if (d.has('camara')) toma.push('"camara": { "movimiento": "", "velocidad": "" }');
  if (d.has('luz')) toma.push('"luz": { "esquema": "", "direccion": "", "temperatura": "", "contraste": "" }');
  if (d.has('imagen')) toma.push('"imagen": "que se ve, concreto"');
  if (d.has('recursos')) toma.push(`"recursos": [ { "tipo": "stock|3d|generado|grabacion|captura|digital|texto|audio", "descripcion": "", "fuente": ""${web !== 'no' ? ', "web": { "url": "https://...", "pasos": [ { "accion": "clic", "texto": "...", "t": 1.2 } ] }   // web solo en tipo captura' : ''} } ]`);
  if (d.has('tecnicaCine')) toma.push('"tecnicaCine": ""');
  if (d.has('tecnicaEdicion')) toma.push('"tecnicaEdicion": { "corte": "", "transicion": "", "ritmo": "" }');
  if (propias.length) toma.push(`"extra": { ${propias.map((p) => `"${p.id}": "${p.descripcion}"`).join(', ')} }`);
  toma.push('"necesitaPrompt": false');
  if (cuando !== 'nunca') toma.push('"prompt": { "tipo": "imagen|video", "texto": "", "negativo": "", "relacion": "" }   // solo si necesitaPrompt es true');
  return `{ "version": 1, "escena": "<id>", "numero": 0, "duracion": 0, "intencion": "",\n  "tomas": [ {\n    ${toma.join(',\n    ')}\n  } ] }`;
}

const POLITICA = {
  necesario: 'Incluye "prompt" solo en las tomas cuyos recursos hay que generar (necesitaPrompt true); en el resto necesitaPrompt false y sin prompt.',
  siempre: 'Todas las tomas llevan necesitaPrompt true y su "prompt".',
  nunca: 'Ninguna toma lleva prompt: necesitaPrompt es false en todas, sin "prompt".'
};

const REGLA_MEDIO = [
  'Elige para cada toma el medio que mejor la cuenta. Si lo que hay que ver ya existe como archivo (un video, una foto, una captura, un dato) y basta con verlo o compararlo, usa un recurso tipo "digital": una escena 2D hecha con esos archivos reales, nunca filmar o capturar una pantalla que los reproduce. Graba ("grabacion") lo que pasa en un lugar, pesa o le ocurre a alguien.',
  'Cada toma debe tener algo que no serviría para otro video: un lugar, un objeto o un gesto de esta historia. Nada de teclear, mirar el monitor, libretas con tachones o sonrisas satisfechas de archivo.'
].join('\n');

const REGLA_WEB = {
  'ia-decide': 'GRABACIONES DE NAVEGADOR (ia-decide): usa un recurso tipo "captura" con "web" SOLO cuando la escena muestra o explica un sitio o app real y verlo en vivo aporta más que una imagen; si no, no lo uses. En "web.pasos" usa las acciones del navegador (ir, mover, clic, escribir, tecla, desplazar, resaltar, acercar, alejar, esperar) con "t" en segundos desde el inicio de la toma. Antes de escribir "pasos", comprueba los selectores con las herramientas ver_pagina y ensayar_escena del navegador.',
  siempre: 'GRABACIONES DE NAVEGADOR (siempre): toda escena que nombre una web o app lleva en alguna toma un recurso tipo "captura" con "web" (url y pasos con las acciones ir, mover, clic, escribir, tecla, desplazar, resaltar, acercar, alejar, esperar y "t" en segundos desde el inicio de la toma). Antes de escribir "pasos", comprueba los selectores con las herramientas ver_pagina y ensayar_escena del navegador.'
};

/** The prompt one scene planner receives (exported for tests). */
export function construirPromptEscena(opciones) { return construirPrompt(opciones); }

function construirPrompt({ web = 'no', escena, anterior, siguiente, estilo, plan, campos, variante, formato, previos, eficiencia, rutas, guia }) {
  const dims = plan.dimensiones;
  const cuando = plan.prompts?.cuando || 'necesario';
  const palabras = (escena.palabras || []).map((w) => `${Number(w.t).toFixed(2)}s ${w.palabra}`).join(' | ');
  const vecino = (e, rol) => (e ? `- ${rol}: escena ${e.numero}: "${unaLinea(e.texto)}"` : null);
  const camposTxt = Object.entries(campos || {}).map(([k, v]) => `- ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  const partes = [
    `Eres el planificador de escena del estilo "${estilo.nombre}". Planeas SOLO esta escena; nadie más lo hará por ti.`,
    `ESCENA_ID=${escena.id}`,
    `## Escena ${escena.numero}\nDuración: ${escena.duracion}s\nTexto completo:\n${escena.texto}${palabras ? `\nPalabras con segundos: ${palabras}` : ''}`,
    `## Contexto vecino (una línea)\n${[vecino(anterior, 'anterior'), vecino(siguiente, 'siguiente')].filter(Boolean).join('\n') || '(sin vecinas)'}`,
    `## Formato\n${formato || 'no indicado'}`
  ];
  if (camposTxt.length) partes.push(`## Elecciones del usuario\n${camposTxt.join('\n')}`);
  if (variante) partes.push(`## Variante elegida: ${variante.nombre || variante.id}\n${variante.descripcion}${variante.reglas?.length ? `\nReglas de la variante (léelas): ${variante.reglas.map((r) => path.join(estilo.dir, r)).join(', ')}` : ''}`);
  if (rutas.length || guia) {
    partes.push(`## Reglas del estilo (léelas tú mismo con tus herramientas, no te las copio)\n${[...rutas, ...(guia ? [`${guia} (guía de prompts)`] : [])].map((r) => `- ${r}`).join('\n')}`);
  }
  partes.push(`## Tomas\nEntre ${plan.tomas.min} y ${plan.tomas.max} tomas; deben cubrir los ${escena.duracion}s en orden, sin huecos (inicio y duración en segundos dentro de la escena).`);
  if (dims.includes('recursos')) partes.push(`## Medio de cada toma\n${REGLA_MEDIO}`);
  if (REGLA_WEB[web]) partes.push(`## Navegador\n${REGLA_WEB[web]}`);
  partes.push(`## Prompts de generación (prompts.cuando = ${cuando})\n${POLITICA[cuando] || POLITICA.necesario}`);
  if (plan.variacion?.modo === 'por-video' && previos.length) {
    partes.push(`## Planes recientes de este estilo (no repitas estas decisiones)\n${previos.map((p) => `- ${p}`).join('\n')}`);
  }
  partes.push(`## Cómo trabajar\nPrimero decide la "intencion" de la escena (qué debe sentir o entender quien mira) y el desglose de tomas; después detalla cada toma.\nResponde SOLO con un objeto JSON con esta forma, sin texto adicional:\n${formaJson(dims, plan.propias || [], cuando, web)}`);
  if (eficiencia) partes.push(eficiencia);
  return partes.join('\n\n');
}

/** Plans each scene with its own AI run and writes planes/escena-NN.json plus planes/indice.json. */
export async function planificarEscenas({ escenas, estilo, campos = {}, formato, dirProyecto, ejecutarIA, eficiencia = '', previos = [], concurrencia = 3, onEvento = () => {} }) {
  const plan = { ...PLANIFICACION_POR_DEFECTO, ...(estilo.planificacion || {}) };
  const dimensiones = plan.dimensiones;
  const web = estilo.capacidades?.entradas?.grabacionesWeb || 'no';
  const propias = plan.propias || [];
  const variante = (plan.variacion?.variantes || []).find((v) => v.id === campos['variante-plan']) || null;
  const rutas = (plan.reglas || []).map((r) => path.join(estilo.dir, r));
  const guia = plan.prompts?.guia ? path.join(estilo.dir, plan.prompts.guia) : null;
  const dirPlanes = path.join(dirProyecto, 'planes');
  const archivosRegla = [...rutas, ...(variante?.reglas || []).map((r) => path.join(estilo.dir, r)), ...(guia ? [guia] : [])];
  const mtimes = archivosRegla.map((f) => { try { return `${f}:${fs.statSync(f).mtimeMs}`; } catch { return `${f}:-`; } });
  const hashDe = (e) => crypto.createHash('sha256').update(JSON.stringify({
    e: { id: e.id, numero: e.numero, texto: e.texto, duracion: e.duracion, palabras: e.palabras || [] },
    mtimes, campos, variante, web: web !== 'no' ? web : undefined, dimensiones, propias, tomas: plan.tomas, prompts: plan.prompts, formato
  })).digest('hex');

  const resultados = new Array(escenas.length);
  await pool(escenas, concurrencia, async (escena, i) => {
    const numero = escena.numero;
    const archivo = path.join(dirPlanes, `escena-${dos(numero)}.json`);
    const entrada = hashDe(escena);
    const previo = leerJson(archivo);
    if (previo?.entrada === entrada) {
      resultados[i] = { escena, plan: previo };
      onEvento({ type: 'plan_escena', numero, estado: 'reutilizada' });
      return;
    }
    onEvento({ type: 'plan_escena', numero, estado: 'iniciada' });
    const base = construirPrompt({ web, escena, anterior: escenas[i - 1], siguiente: escenas[i + 1], estilo, plan, campos, variante, formato, previos, eficiencia, rutas, guia });
    let problemas = [];
    for (let intento = 0; intento < 2; intento++) {
      const prompt = intento === 0 ? base : `${base}\n\n## Tu respuesta anterior no fue válida. Corrige estos problemas y responde de nuevo con el JSON completo:\n${problemas.map((p) => `- ${p}`).join('\n')}`;
      let obj = null;
      try { obj = extraerJson(await ejecutarIA(prompt, { etiqueta: `plan-escena-${dos(numero)}`, conNavegador: web !== 'no' })); }
      catch (e) { problemas = [`La ejecución falló: ${e?.message || e}`]; continue; }
      if (!obj) { problemas = ['La respuesta no contenía un objeto JSON.']; continue; }
      const v = validarPlanEscena(obj, { dimensiones, propias, grabacionesWeb: web });
      if (v.valido) {
        const completo = { ...v.plan, entrada };
        escribirAtomico(archivo, `${JSON.stringify(completo, null, 2)}\n`);
        resultados[i] = { escena, plan: completo };
        onEvento({ type: 'plan_escena', numero, estado: 'lista' });
        return;
      }
      problemas = v.problemas;
    }
    resultados[i] = { escena, fallida: true };
    onEvento({ type: 'plan_escena', numero, estado: 'fallida', problemas });
  });

  const indice = {
    version: 1,
    estilo: estilo.nombre,
    variante: variante?.id ?? null,
    escenas: resultados.map(({ escena, plan: p, fallida }) => fallida
      ? { numero: escena.numero, tomas: 0, resumen: '', fallida: true }
      : { numero: escena.numero, archivo: `escena-${dos(escena.numero)}.json`, tomas: p.tomas.length, resumen: p.intencion })
  };
  escribirAtomico(path.join(dirPlanes, 'indice.json'), `${JSON.stringify(indice, null, 2)}\n`);
  return { indice, fallidas: resultados.filter((r) => r.fallida).map((r) => r.escena.numero) };
}
