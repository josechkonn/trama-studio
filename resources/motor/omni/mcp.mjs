// The MCP `omni`: how a style's AI makes and retouches clips with the models of Google Flow (Veo, Omni…). It only talks to TRAMA's own server, which keeps the accounts
// and the queue. Each call waits 40 s at most (Codex cuts a tool at 60) and then gives an id to go on with estado_omni.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { servirMcp } from '../mcp-stdio.mjs';
import { fueraDelAsar } from '../plataforma.mjs';
import { CAPAS, CONTRASTES, revisarLuz, textoDeLuz } from '../luz.mjs';
import { decirCoste } from './costos.mjs';

const ESPERA = 40;
const texto = (description) => ({ type: 'string', description });
const cifra = (description) => ({ type: 'number', description });
const MODELO = texto('Modelo de Flow para este clip («Veo 3.1 - Lite», «Omni 1.2 Flash» u otro de los que lista saldo_omni). Solo si el creador pidió uno o el plano lo necesita; sin él se usa el que eligió en Opciones, o el que gasta menos y sirve');
const PROMPT = 'En inglés: sujeto y acción, escala y ángulo, un movimiento de cámara, luz y paleta';

const HERRAMIENTAS = [
  { name: 'saldo_omni', description: 'Cuántos créditos quedan en las cuentas de Google Flow, qué modelos de video hay (Veo, Omni…), cuánto cuesta cada uno, para cuántos clips alcanza y cuánto lleva gastado este video. Úsala antes de planear planos generados o retocados.', inputSchema: { type: 'object', properties: {} } },
  {
    name: 'generar_escena_omni',
    description: 'Genera en Google Flow (Veo, Omni u otro modelo de la cuenta) un plano que no se puede grabar y lo deja en el proyecto. Gasta créditos reales: mira saldo_omni. De 3 a 15 s según el modelo: Veo hace 4, 6 u 8 s; más de 10 s pide un plan de Google AI. Devuelve una hoja de fotogramas para revisarlo.',
    inputSchema: {
      type: 'object',
      properties: {
        plano: cifra('Número del plano en el guion: deja material/G<plano>.mp4 y lo anota en material/indice.md'),
        nombre: texto('O un nombre corto (letras, números y guiones): deja recursos/omni/<nombre>.mp4'),
        prompt: texto(PROMPT),
        iluminacion: {
          type: 'object', description: 'Obligatoria si el plano se ve real o en 3D (no en dibujo plano): la luz por capas, una frase en inglés cada una, o «no: el motivo». TRAMA la añade al prompt',
          properties: { contraste: { type: 'string', enum: Object.keys(CONTRASTES) }, ...Object.fromEntries(CAPAS.map(([k, , que]) => [k, texto(que)])) }, required: ['contraste', ...CAPAS.map(([k]) => k)]
        },
        segundos: cifra('Duración del plano más 1 s, de 3 a 15'),
        modelo: MODELO,
        resolucion: { type: 'string', enum: ['360p', '720p', '1080p', '4k'], description: 'Por defecto la que eligió el usuario. 360p sirve para probar una idea barata y solo lo hace Omni; 1080p y 4k solo salen con clave de API' },
        formato: { type: 'string', enum: ['vertical', 'horizontal'], description: 'Por defecto el del proyecto' },
        primerCuadro: texto('Imagen del proyecto con la que empieza el clip (p. ej. un fotograma de la toma anterior)'),
        ultimoCuadro: texto('Imagen con la que termina (necesita primerCuadro; hasta 10 s)'),
        referencias: { type: 'array', items: { type: 'string' }, description: 'Hasta 3 imágenes del proyecto: el lugar, el objeto, el estilo. No se combina con primerCuadro' }
      },
      required: ['prompt', 'segundos']
    }
  },
  {
    name: 'retocar_toma_omni',
    description: 'Retoca en Google Flow, con un modelo que edita video (Omni), un tramo de una toma grabada (3 a 15 s): quitar un cable, cambiar el fondo, la hora o el clima, añadir un objeto. Guarda una copia <toma>_omni.mp4 con la voz real; la original no se toca y el montaje usa la retocada.',
    inputSchema: {
      type: 'object',
      properties: {
        video: texto('La toma, dentro del proyecto: material/T04_a.mp4'),
        desde: cifra('Segundo de la toma donde empieza el tramo que se va a usar'),
        hasta: cifra('Segundo donde termina'),
        prompt: texto('En inglés: qué cambia y qué se queda igual («Remove the cable on the wall. Keep the person, framing, light and motion unchanged.»)'),
        referencias: { type: 'array', items: { type: 'string' }, description: 'Hasta 3 imágenes del proyecto que dan solo el aspecto (personaje, luz, materia). El movimiento y la cámara son los del video: sirve para vestir una guía 3D' },
        plano: cifra('Plano del guion que cubre, si la toma aún no está en material/indice.md'),
        sonido: { type: 'string', enum: ['original', 'nuevo'], description: 'original (por defecto) conserva la voz de la toma' }
      },
      required: ['video', 'prompt']
    }
  },
  { name: 'estado_omni', description: 'Espera hasta 40 s a un clip pedido y dice si ya está o por qué falló. Sin id, lista los clips de este proyecto.', inputSchema: { type: 'object', properties: { id: texto('El id que dio la herramienta') } } }
];

export function crearManejadorOmni({ url, proyecto, formato = 'vertical' }) {
  const pedir = async (ruta, datos) => {
    const r = await fetch(`${url}${ruta}`, datos ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(j.error || `TRAMA respondió ${r.status}`);
    return j;
  };
  const contar = ({ trabajo: t }) => {
    if (t.estado === 'error') throw new Error(`${t.archivo} no salió: ${t.error}${t.motivo === 'incierto' ? ' No lo pidas otra vez sin que el creador lo revise.' : ''}`);
    if (t.estado !== 'lista') return `${t.archivo}: ${t.estado === 'en-fila' ? 'espera su turno' : t.paso === 'permiso' ? 'Flow pide al creador que acepte un aviso en la ventana de Chrome que se abrió: díselo; sin su respuesta no sigue' : `se está haciendo (${t.paso || 'generando'})`} con id "${t.id}". Llama a estado_omni con ese id para esperarlo; mientras, sigue con lo que no lo necesita.`;
    const partes = [{ type: 'text', text: [`Listo: ${t.archivo} (${t.duracion} s, ${t.modelo}, ${decirCoste(t.coste)}, cuenta ${t.cuenta}).`, ...t.avisos.map((a) => `⚠ ${a}`), 'Mira los fotogramas: si algo está deformado o no cuenta el plano, corrige el prompt y rehazlo una sola vez.'].join('\n') }];
    if (t.hoja) partes.push({ type: 'image', data: readFileSync(join(proyecto, t.hoja)).toString('base64'), mimeType: 'image/jpeg' });
    return partes;
  };
  const conLuz = ({ iluminacion, ...args }) => {
    if (!iluminacion) return args;
    const { errores } = revisarLuz({ iluminacion });
    if (errores.length) throw new Error(errores.join('\n'));
    return { ...args, prompt: `${args.prompt || ''} ${textoDeLuz(iluminacion)}` };
  };
  const crear = (tarea) => async (args = {}) => contar(await pedir('/api/omni/trabajos', { formato, ...conLuz(args), tarea, proyecto, espera: ESPERA }));
  const llamadas = {
    async saldo_omni() {
      const e = await pedir(`/api/omni?proyecto=${encodeURIComponent(proyecto)}`);
      if (!e.cuentas.length) return 'No hay cuentas de Google Flow. El creador las conecta en Opciones → Google Flow; mientras tanto, planea esos planos grabados, digitales o en 3D.';
      const { total, ajustes, gastado, modelos } = e;
      return [
        `Quedan ${total.creditos} créditos de Flow${total.usd ? ` y ${total.usd.toFixed(2)} USD de API` : ''}.${total.sinLeer ? ` ${total.sinLeer} cuenta(s) más sin saldo leído todavía.` : ''}`,
        ...e.cuentas.filter((c) => c.activa).map((c) => `- ${c.nombre}: ${c.tipo === 'api' ? `${c.quedaUsd.toFixed(2)} USD` : c.creditos === null ? 'saldo sin leer' : `${c.creditos} créditos (${c.planNombre})`}${c.sesion === 'cerrada' ? ' · hay que volver a entrar' : ''}${c.descansa ? ' · en espera' : ''}`),
        'Modelos de video:',
        ...modelos.map((m) => `- ${m.nombre}: ${m.detalle || 'precio sin leer'}. Alcanza para ${m.clips} clips de 8 s${m.nombre === ajustes.modelo ? ' · el que eligió el creador' : ''}`),
        ajustes.modelo === 'auto' ? 'Sin «modelo», cada clip usa el que gasta menos y sirve para el plano.' : '',
        e.pausaFlow ? `Flow está en pausa: ${e.pausaFlow.aviso}` : '',
        `Este video lleva ${gastado.creditos} créditos${gastado.usd ? ` y ${gastado.usd.toFixed(2)} USD` : ''} de un tope de ${ajustes.topeCreditosVideo} créditos${total.usd ? ` y ${ajustes.topeUsdVideo} USD` : ''}.`
      ].filter(Boolean).join('\n');
    },
    generar_escena_omni: crear('generar'),
    retocar_toma_omni: crear('retocar'),
    async estado_omni({ id } = {}) {
      if (id) return contar(await pedir(`/api/omni/trabajos/${encodeURIComponent(id)}?espera=${ESPERA}`));
      const { trabajos } = await pedir(`/api/omni?proyecto=${encodeURIComponent(proyecto)}`);
      return trabajos.map((t) => `${t.id} · ${t.archivo} · ${t.estado}${t.error ? `: ${t.error}` : ''}`).join('\n') || 'Este proyecto no tiene clips de Flow.';
    }
  };
  return {
    tools: HERRAMIENTAS,
    call: async (nombre, args) => { const f = llamadas[nombre]; if (!f) throw new Error(`Herramienta desconocida: ${nombre}`); return f(args || {}); }
  };
}

/** Descriptor for the engines' `mcpExtra`. It carries the project and the server address, never an account. */
export function mcpOmni({ proyecto, formato = 'vertical', serverUrl } = {}) {
  if (!proyecto) return [];
  const script = fueraDelAsar(fileURLToPath(import.meta.url));
  return [{ name: 'omni', command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1', TRAMA_URL: serverUrl, TRAMA_PROYECTO: String(proyecto), TRAMA_FORMATO: formato === 'horizontal' ? 'horizontal' : 'vertical' } }];
}

const esPrincipal = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (esPrincipal) servirMcp({ nombre: 'omni', manejador: crearManejadorOmni({ url: process.env.TRAMA_URL || 'http://127.0.0.1:4949', proyecto: resolve(process.env.TRAMA_PROYECTO || '.'), formato: process.env.TRAMA_FORMATO }) });
