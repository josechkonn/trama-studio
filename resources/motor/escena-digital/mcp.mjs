// MCP `escena-digital`: the director builds a shot directly in 2D from the real files instead of filming a screen, and
// sees the resulting frames in the answer, so it judges the picture and not the description.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { servirMcp } from '../mcp-stdio.mjs';
import { CORTES, FONDOS, LETRAS, MARCAS, TIPOS, TRATOS } from './esquema.mjs';
import { archivoSpec, crearEscenaDigital } from './render.mjs';

const ESCENA = { type: 'object', description: '{numero, momentos: [...], fuentes: [...], colores?, letra?, sonido?, subtitulos?}. Campos en formato_escena_digital.' };
const HERRAMIENTAS = [
  { name: 'formato_escena_digital', description: 'Explica cómo se construye una escena digital: los tipos de momento, sus campos y un ejemplo. Léelo antes de la primera.', inputSchema: { type: 'object', properties: {} } },
  {
    name: 'previsualizar_escena_digital',
    description: 'Dibuja solo los fotogramas de una escena digital (rápido) y te los devuelve como imagen. Úsala para corregir antes de crear el clip.',
    inputSchema: { type: 'object', properties: { escena: ESCENA, instantes: { type: 'array', items: { type: 'number' }, description: 'Segundos que quieres ver. Por defecto, uno por momento.' }, formato: { type: 'string', enum: ['vertical', 'horizontal'] } }, required: ['escena'] }
  },
  {
    name: 'crear_escena_digital',
    description: 'Construye un plano digital con los archivos reales del proyecto (videos, capturas, imágenes, cifras): deja el clip en material/GR<plano>.mp4, lo anota en material/indice.md y te devuelve sus fotogramas. El montaje lo vuelve a ajustar solo a la voz y al formato del video. Los archivos tienen que estar dentro del proyecto.',
    inputSchema: { type: 'object', properties: { escena: ESCENA, formato: { type: 'string', enum: ['vertical', 'horizontal'] } }, required: ['escena'] }
  }
];

const EJEMPLO = {
  numero: 2,
  fuentes: [{ archivo: 'fuentes/grabaciones/antes.mp4', desde: 6, etiqueta: 'Primer intento' }, { archivo: 'fuentes/grabaciones/hoy.mp4', desde: 6, etiqueta: 'Un mes después' }],
  colores: { papel: '#F3F3EE', tinta: '#0A1216', acento: '#0F6E78', golpe: '#E8431F' },
  momentos: [
    { tipo: 'frase', texto: 'Un mes entre [1] y [2]' },
    { tipo: 'pleno', al_decir: 'El primero', fuente: 1, trato: 'gris', texto: 'El primero salía con los letreros cortados', marcas: [{ tipo: 'circulo', fuente: 1, zona: [0.1, 0.62, 0.8, 0.14] }] },
    { tipo: 'comparar', al_decir: 'Hoy se', clips: [1, 2], gana: 2, texto: 'Hoy se *revisa solo*' }
  ]
};

const FORMATO = `ESCENA DIGITAL: un plano construido en 2D con los archivos de verdad. Se cuenta en «momentos» atados a lo que dice la voz; el mismo clip viaja de uno al siguiente, así que se lee como un solo plano que se mueve.

MOMENTOS (elige por lo que hay que contar, no por variar)
${Object.entries(TIPOS).map(([k, v]) => `- ${k} — ${v.para} Campos: ${v.campos}. Archivos: ${v.clips[0] === v.clips[1] ? v.clips[0] : `${v.clips[0]}–${v.clips[1]}`}.`).join('\n')}

CAMPOS DE TODO MOMENTO
- t (segundo del plano) o al_decir («palabras exactas» de la narración: empieza cuando se dicen; se ajusta solo a la voz real). El primero empieza en 0.
- texto: la frase que se lee, palabra a palabra con la voz. *entre asteriscos* va en cursiva de acento; [1] pone ahí el clip 1.
- fondo: ${FONDOS.join(' | ')}. corte: ${CORTES.join(' | ')} («viaje»: los clips se transforman; «seco»: corte en golpe; «parpado»: se cierra y se abre, para un antes y después).
- trato del clip: ${TRATOS.join(' | ')}. Usa gris para lo que quedó atrás y color para lo que vale.
- marcas: [{tipo: ${MARCAS.join(' | ')}, palabra: «del texto» | fuente + zona: [x, y, ancho, alto] del clip de 0 a 1, t?}]. Un trazo a mano sobre lo que hay que mirar: uno por momento.

DE LA ESCENA
- fuentes: [{archivo, desde?, saltos?: [segundos], cada?, bucle?, etiqueta?, centro?: [x, y]}]. «saltos» muestra varios momentos del archivo dentro de la misma ventana, a golpes.
- colores: {papel, tinta, acento, golpe} en HEX, de color.md. Un solo acento y un solo color de golpe para todo el video.
- letra: ${LETRAS.join(' | ')} (la palabra gigante), la misma en todo el video.
- sonido: número de la fuente cuyo audio se oye. subtitulos: true solo si la escena no escribe lo que se dice.

REGLAS
- El archivo real manda: nada de tarjetas con títulos genéricos ni iconos. Si la escena funcionaría igual con otro tema, rehazla.
- Cada momento dice UNA cosa y dura entre 0,8 y 4 s. No repitas el mismo tipo de momento dos veces seguidas en el video.
- Mira los fotogramas que devuelve la herramienta: si algo no se lee en un segundo, corrígelo.
- La composición de 9:16 y la de 16:9 son distintas y las calcula el motor: no des posiciones.

EJEMPLO (plano 2, narración «Un mes entre esto y esto. El primero salía con los letreros cortados. Hoy se revisa solo.»):
${JSON.stringify(EJEMPLO)}

LIBRE: {tipo: "libre", pagina: "material/digital/<nombre>.html"}. La página define window.animar(t, k): k trae tramo(t, inicio, duración), mezcla, lim, dur, ancho, alto, colores, escena. Todo es función de t, sin red ni temporizadores; <img data-fuente="1"> muestra la fuente 1 en ese segundo.`;

export function crearManejadorEscenaDigital({ proyectoDir, formato = 'vertical' }) {
  const parte = (r, texto) => [{ type: 'text', text: [texto, ...r.avisos.map((a) => `⚠ ${a}`), r.avisos.length ? 'Corrige los avisos y vuelve a crearla.' : ''].filter(Boolean).join('\n') }, { type: 'image', data: readFileSync(r.hoja).toString('base64'), mimeType: 'image/jpeg' }];
  const handlers = {
    formato_escena_digital: async () => FORMATO,
    async previsualizar_escena_digital({ escena, instantes, formato: f } = {}) {
      const r = await crearEscenaDigital({ proyecto: proyectoDir, spec: escena, formato: f || formato, soloVista: true, instantes });
      return parte(r, `Fotogramas de la escena (${f || formato}, ${r.dur} s).`);
    },
    async crear_escena_digital({ escena, formato: f } = {}) {
      const r = await crearEscenaDigital({ proyecto: proyectoDir, spec: escena, formato: f || formato });
      const ruta = join(proyectoDir, archivoSpec(Number(escena.numero)));
      mkdirSync(dirname(ruta), { recursive: true });
      writeFileSync(ruta, `${JSON.stringify(escena, null, 2)}\n`);
      return parte(r, `${r.reutilizada ? 'Sin cambios' : 'Creada'}: ${r.archivo} (${f || formato}, plano de ${r.dur} s) y anotada en material/indice.md. Escena editable: ${archivoSpec(Number(escena.numero))}.`);
    }
  };
  return {
    tools: HERRAMIENTAS,
    call: async (nombre, args) => { const h = handlers[nombre]; if (!h) throw new Error(`Herramienta desconocida: ${nombre}`); return h(args || {}); }
  };
}

export function mcpEscenaDigital({ proyecto, formato = 'vertical' } = {}) {
  if (!proyecto) return [];
  let script = fileURLToPath(import.meta.url);
  if (script.includes('app.asar/') && !script.includes('app.asar.unpacked')) script = script.replace('app.asar/', 'app.asar.unpacked/');
  return [{ name: 'escena-digital', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_PROYECTO: String(proyecto), TRAMA_FORMATO: formato === 'horizontal' ? 'horizontal' : 'vertical' } }];
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) servirMcp({ nombre: 'escena-digital', manejador: crearManejadorEscenaDigital({ proyectoDir: resolve(process.env.TRAMA_PROYECTO || '.'), formato: process.env.TRAMA_FORMATO }) });
