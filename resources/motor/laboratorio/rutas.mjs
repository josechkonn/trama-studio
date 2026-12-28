// Rutas HTTP del Laboratorio (/api/laboratorio/*). El servidor le pasa sus motores (IA, voz, imágenes) para no
// duplicar nada: aquí solo se arma el contexto, se habla con la IA, se corre el council y se guardan demos y decisiones.
import { reglasEficiencia } from '../eficiencia.mjs';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { appDataDir } from '../plataforma.mjs';
import {
  analizarVideoReferencia,
  leerPaqueteVideoMd,
  sintetizarContextoEstiloDesdeVideoMd
} from '../rea-video.mjs';
import { analizarCuentaPropia } from '../creador/algoritmo.mjs';
import { leerConfigCreador, leerCuentaPropia } from '../creador/config.mjs';
import { bloqueAprendizaje } from '../creador/aprendizaje.mjs';
import { cuentaUsaYouTube, filtroProyectosDeCuenta, usandoCuenta } from '../creador/cuentas.mjs';
import { analizarCuentaYouTube, cruzarTikTokYYouTube, leerCuentaYouTube } from '../creador/youtube.mjs';
import { mcpKit } from '../kit/kit-mcp.mjs';
import { bloqueKitParaArquitecto, resumenAprendizajesParaIA } from '../kit/aprendizajes.mjs';
import { resumenKitParaIA, presetsDeWorkspace } from '../kit/catalogo.mjs';
import { AMBITOS, cambiarEstadoDecision, guardarDecision, listarDecisiones } from './decisiones.mjs';
import { generarImagenDemo, listarPersonajes, montarVideoDemo, referenciasDePersonaje } from './demos.mjs';
import { crearRegistroActividad } from './actividad.mjs';
import {
  agregarAlVault, actualizarItemVault, carpetaVault, correrCouncil, crearConversacion, eliminarConversacion,
  eliminarItemVault, enmarcarPregunta, guardarConversacion, historialParaPrompt, leerConversacion, leerVault,
  listarConversaciones, normalizarDecision, normalizarDemos, nuevoId, promptAnalista, transcriptCouncil
} from './laboratorio.mjs';
import {
  eliminarEstiloUsuario, exportarEstiloZip, guardarEstiloUsuario, importarEstiloZip,
  inspeccionarEstiloZip, leerEstiloUsuario, listarEstilosUsuario, cambiarActivoEstilo,
  leerComposicionDeSync, leerHerramientasDeSync, CARPETA_ESTILOS_USUARIO
} from '../estilos-paquete.mjs';
import { generarPruebaVisualEstilo } from './prueba-visual.mjs';
import { criticarVideo } from '../critico-visual.mjs';
import {
  correrPruebaReal, hashPaqueteEstilo, mensajeRonda, promptCorreccionDesdeCritica, promptProduccionPrueba, resumenPruebaReal
} from './prueba-real.mjs';
import {
  adjuntarReferenciasAlBorrador, analizarReferenciasConSubagentes, aplicarPropuestaEstilo, combinarReferenciasVideo,
  crearSesionEstilo, crearSesionEstiloDesdeAnalisis, eliminarSesionEstilo,
  enmarcarPreguntaEstilo, guardarSesionEstilo, leerSesionEstilo, listarSesionesEstilo,
  normalizarIntensidad, obtenerReferenciasVideo, promptArquitectoEstilos,
  carpetaBorradorEstilo, catalogoEstructuraNativa, leerBorradorDesdeCarpeta, aplicarGoogleFlow, materializarBorrador
} from './taller-estilos.mjs';

const normal = (s = '') => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const slugArchivo = (s) => normal(s).replace(/ /g, '-').slice(0, 40) || 'demo';
const fmt = (n) => Number(n || 0).toLocaleString('es');

/**
 * Videos producidos en TRAMA con la voz y el estilo que usaron, cruzados con sus vistas en TikTok por título.
 * `esDeLaCuenta(id)` leaves out the videos made for another account.
 */
export function rendimientoPorProduccion(workspaceRoot, videosTikTok = [], esDeLaCuenta = () => true) {
  let proyectos = [];
  try {
    const parsed = JSON.parse(readFileSync(join(workspaceRoot, 'trama-proyectos.json'), 'utf8'));
    proyectos = Array.isArray(parsed) ? parsed : parsed?.proyectos || [];
  } catch {}
  const tik = videosTikTok.map((v) => ({ v, k: normal(`${v.titulo} ${v.descripcion || ''}`) }));
  return proyectos.filter((p) => p?.titulo && esDeLaCuenta(p.id)).slice(0, 40).map((p) => {
    const k = normal(p.titulo);
    const palabras = k.split(' ').filter((w) => w.length > 3);
    const hit = tik.find((t) => k && (t.k.includes(k) || (palabras.length >= 3 && palabras.filter((w) => t.k.includes(w)).length / palabras.length >= 0.7)));
    return {
      titulo: p.titulo,
      estilo: p.estilo || '',
      voz: p.vozSeleccionada || '',
      proveedorVoz: p.vozModo || p.vozOrigen || '',
      duracionSeg: Number(p.duracionSegundos || 0) || undefined,
      gancho: p.ideaData?.hook || '',
      vistas: hit ? hit.v.vistas : undefined,
      guardados: hit ? hit.v.guardados : undefined,
      compartidos: hit ? hit.v.compartidos : undefined
    };
  });
}

/** Rendimiento agrupado por voz (solo videos con vistas conocidas). */
export function rendimientoPorVoz(filas = []) {
  const grupos = new Map();
  for (const f of filas) {
    if (!f.voz || f.vistas == null) continue;
    if (!grupos.has(f.voz)) grupos.set(f.voz, []);
    grupos.get(f.voz).push(f.vistas);
  }
  return [...grupos.entries()].map(([voz, vistas]) => {
    const orden = [...vistas].sort((a, b) => a - b);
    const m = orden.length % 2 ? orden[(orden.length - 1) / 2] : (orden[orden.length / 2 - 1] + orden[orden.length / 2]) / 2;
    return { voz, videos: vistas.length, medianaVistas: Math.round(m) };
  }).sort((a, b) => b.medianaVistas - a.medianaVistas);
}

export function registrarLaboratorio(app, deps) {
  const { raiz, appSupport, ejecutarAcp, extraerJson, sintetizarVoz, obtenerGeminiApiKey, estadoVoces, escucharAudio, procesosDir } = deps;

  // ───── métricas al día antes de responder ─────
  const FRESCAS_MS = 10 * 60 * 1000;
  const ESPERA_LECTURA_MS = 3 * 60 * 1000;
  const ultimaLectura = () => Date.parse(leerConfigCreador(appSupport).tiktok?.ultimaSincronizacion || '') || 0;

  /**
   * Reads TikTok again when the saved metrics are not recent, so the AI also sees what was just published. It waits
   * for a reading already under way, and a failed or endless one never blocks the answer: it goes on with what is saved.
   */
  async function refrescarTikTok(convId) {
    const motor = deps.motorCreador;
    if (!motor?.sincronizarTodo || !leerConfigCreador(appSupport).tiktok?.conectado) return;
    const { activo, terminado } = motor.estadoSync();
    if (!activo) {
      // A failed attempt also counts: it is not repeated in every message.
      if (Date.now() - Math.max(ultimaLectura(), Date.parse(terminado || '') || 0) < FRESCAS_MS) return;
      motor.sincronizarTodo({ onFin: () => deps.sincronizarGrafo?.() }).catch(() => {});
    }
    const trabajo = trabajos.get(convId);
    const mensaje = trabajo?.mensaje;
    const limite = Date.now() + ESPERA_LECTURA_MS;
    for (let s = motor.estadoSync(); s.activo && Date.now() < limite; s = motor.estadoSync()) {
      if (trabajo && s.fase) trabajo.mensaje = s.fase;
      await new Promise((ok) => setTimeout(ok, 250));
    }
    if (trabajo) trabajo.mensaje = mensaje;
  }

  // ───── contexto que ve la IA ─────
  async function contexto(ws) {
    const l = ['## Datos del creador'];
    let marca = {};
    try { marca = JSON.parse(readFileSync(join(ws, 'marca.json'), 'utf8')); } catch {
      try { marca = JSON.parse(readFileSync(deps.marcaPorDefecto, 'utf8')); } catch {}
    }
    // The niche of the account in use wins over the one of the shared brand file.
    const { nicho } = leerConfigCreador(appSupport);
    if (nicho.nombre) l.push(`- Nicho de esta cuenta: ${nicho.nombre}`);
    if (nicho.nombre || marca.nicho || marca.habla) l.push(`- ${nicho.nombre ? 'Marca del estudio' : `Nicho: ${marca.nicho || '?'}`} · Habla: ${marca.habla || '?'}${marca.voz_studio ? ` · Voz de la marca: ${marca.voz_studio}` : ''}${marca.personaje ? ` · Personaje: ${marca.personaje}` : ''}`);

    const aprendizaje = bloqueAprendizaje(appSupport);
    if (aprendizaje) l.push(aprendizaje.trimEnd());

    const cuenta = leerCuentaPropia(appSupport);
    const videos = cuenta?.videos || [];
    if (videos.length) {
      const a = analizarCuentaPropia(videos, []);
      l.push('', `## Métricas de su cuenta${cuenta.handle ? ` (@${cuenta.handle})` : ''}`);
      l.push(`- ${a.totalVideos} videos · mediana ${fmt(a.medianaVistas)} vistas · guardados ${a.tasaGuardadosMediaPct}% · compartidos ${a.tasaCompartidosMediaPct}%${a.duracionOptimaSeg ? ` · duración que mejor rinde ≈ ${a.duracionOptimaSeg}s` : ''}`);
      const leido = ultimaLectura();
      const fallo = deps.motorCreador?.estadoSync?.().error;
      if (leido) l.push(`- Leídas de TikTok hace ${Math.round((Date.now() - leido) / 60000)} min.${fallo ? ` La última lectura falló (${fallo}): puede faltar algún video reciente; dilo si importa.` : ' Un video que no salga aquí no era público en ese momento o es de otra cuenta.'}`);
      if (a.resumenEjecutivo) l.push(`- Resumen: ${a.resumenEjecutivo}`);
      if (a.mejoresFormulas?.length) l.push(`- Fórmulas que mejor rinden: ${a.mejoresFormulas.slice(0, 3).map((f) => `${f.formula} (${f.ratioVsMediana}x)`).join(', ')}`);
      if (a.peoresFormulas?.length) l.push(`- Fórmulas que peor rinden: ${a.peoresFormulas.slice(0, 3).map((f) => `${f.formula} (${f.ratioVsMediana}x)`).join(', ')}`);
      for (const al of (a.alertasFatiga || []).slice(0, 2)) l.push(`- ⚠️ Fatiga: ${al.formula} ${al.motivo || ''}`);
      l.push('- Últimos videos (vistas · guardados · compartidos · duración):');
      for (const v of [...videos].sort((x, y) => String(y.publicadoEn).localeCompare(String(x.publicadoEn))).slice(0, 10)) {
        l.push(`  - «${String(v.titulo || '').slice(0, 70)}» ${fmt(v.vistas)} · ${fmt(v.guardados)} · ${fmt(v.compartidos)} · ${v.duracionSeg || '?'}s${v.publicadoEn ? ` · ${v.publicadoEn.slice(0, 10)}` : ''}`);
      }
    } else {
      l.push('', '## Métricas', '- Todavía no hay videos de TikTok sincronizados. Pídele que pulse «Sincronizar TikTok» arriba del chat (o que conecte su cuenta en Opciones → Modo Creador). Sin ellas, tus opiniones son hipótesis: dilo.');
    }

    const studio = deps.motorCreador?.leerAnalyticsStudio?.();
    if (studio?.paneles || studio?.videos?.length) {
      l.push('', `## TikTok Studio Analytics (texto de sus paneles privados, leído el ${String(studio.actualizadoEn).slice(0, 16).replace('T', ' ')})`);
      l.push('- Aquí están la retención, el tiempo medio de visualización, el % que ve el video completo, las fuentes de tráfico y la audiencia. Úsalos: son la mejor señal de por qué un video se viraliza o no.');
      // Pages TikTok did not show this time keep their last reading: say from when.
      const deAntes = (iso) => (iso && Date.parse(studio.actualizadoEn) - Date.parse(iso) > 3600e3 ? ` · lectura anterior, del ${iso.slice(0, 10)}` : '');
      const titulos = { general: 'Resumen general', contenido: 'Contenido', espectadores: 'Espectadores', seguidores: 'Seguidores' };
      for (const [k, t] of Object.entries(studio.paneles || {})) l.push('', `### ${titulos[k] || k}${deAntes(studio.leidos?.[k])}`, String(t).slice(0, 1800));
      for (const v of (studio.videos || []).slice(0, 8)) l.push('', `### Analytics del video «${v.titulo}»${v.publicadoEn ? ` (${String(v.publicadoEn).slice(0, 10)})` : ''}${deAntes(v.leidoEn)}`, String(v.texto).slice(0, 1500));
    } else if (videos.length) {
      l.push('- (Solo métricas públicas: aún no se leyó TikTok Studio Analytics, que trae retención y tiempo de visualización. Si hace falta para responder, pídele pulsar «Conectar TikTok Studio» arriba del chat.)');
    }

    // ───── Métricas oficiales de YouTube (Shorts + Largo + Retención + Cruce con TikTok) ─────
    const ytCuenta = cuentaUsaYouTube(appSupport) ? deps.motorYouTube?.leerCuenta?.() || leerCuentaYouTube(appSupport) : null;
    if (ytCuenta?.videos?.length) {
      const ytAna = ytCuenta.analisis || analizarCuentaYouTube(ytCuenta.videos);
      const ch = ytCuenta.canal || {};
      l.push('', `## Métricas de YouTube (${ch.titulo || 'Canal'}${ch.handle ? ` · ${ch.handle}` : ''} · ${fmt(ch.suscriptores)} suscriptores · actualizado ${String(ytCuenta.actualizadoEn || '').slice(0, 16).replace('T', ' ')})`);
      if (ytCuenta.resumen28d) {
        const r = ytCuenta.resumen28d;
        l.push(`- Últimos 28 días (${r.desde} a ${r.hasta}): ${fmt(r.vistas)} vistas · ${fmt(r.minutosVistos)} min vistos · retención media ${r.porcentajeMedioVisto}% (${r.duracionMediaSeg}s) · +${fmt(r.suscriptoresGanados)}/-${fmt(r.suscriptoresPerdidos)} suscriptores · ${fmt(r.likes)} likes · ${fmt(r.compartidos)} compartidos · ${fmt(r.comentarios)} comentarios.`);
      }
      if (ytAna.shorts) {
        const s = ytAna.shorts;
        l.push(`- **YouTube Shorts (${s.totalVideos} publicados):** mediana ${fmt(s.medianaVistas)} vistas · % medio visto ${s.porcentajeMedioVisto != null ? `${s.porcentajeMedioVisto}%` : 'n/d'} · tiempo medio ${s.duracionMediaVistaSeg != null ? `${s.duracionMediaVistaSeg}s` : 'n/d'} · +${fmt(s.suscriptoresGanados)} suscriptores.`);
      }
      if (ytAna.largos) {
        const lg = ytAna.largos;
        l.push(`- **YouTube Largo 16:9 (${lg.totalVideos} publicados):** mediana ${fmt(lg.medianaVistas)} vistas · % medio visto ${lg.porcentajeMedioVisto != null ? `${lg.porcentajeMedioVisto}%` : 'n/d'} · tiempo medio ${lg.duracionMediaVistaSeg != null ? `${lg.duracionMediaVistaSeg}s` : 'n/d'} · +${fmt(lg.suscriptoresGanados)} suscriptores.`);
      }
      if (ytAna.programados?.length) {
        l.push(`- **Programados en YouTube (${ytAna.programados.length}):** ${ytAna.programados.slice(0, 5).map((p) => `«${p.titulo.slice(0, 45)}» (${String(p.publishAt).slice(0, 16).replace('T', ' ')} UTC)`).join(' · ')}`);
      }
      if (ytCuenta.fuentesTrafico28d?.length) {
        l.push(`- Fuentes de tráfico (28d): ${ytCuenta.fuentesTrafico28d.slice(0, 6).map((f) => `${f.fuente} ${fmt(f.vistas)}`).join(' · ')}`);
      }
      if (ytCuenta.terminosBusqueda28d?.length) {
        l.push(`- Búsquedas en YouTube que traen tráfico: ${ytCuenta.terminosBusqueda28d.slice(0, 6).map((b) => `«${b.termino}» (${fmt(b.vistas)})`).join(' · ')}`);
      }
      l.push('- Últimos videos de YouTube (tipo · vistas · % visto · tiempo medio · +subs · curva retención):');
      for (const v of ytCuenta.videos.slice(0, 10)) {
        const a = v.analytics;
        const curva = a?.curvaRetencion?.length ? ` · curva ${a.curvaRetencion.map((c) => `${c.pctVideo}%:${c.retencionPct}%`).join('→')}` : '';
        l.push(`  - [${v.esShort ? 'Short' : 'Largo'}${v.publishAt ? ' · Prog' : ''}] «${String(v.titulo || '').slice(0, 65)}» ${fmt(v.vistas)} vistas · ${v.duracionSeg || '?'}s${a?.porcentajeMedioVisto != null ? ` · ${a.porcentajeMedioVisto}% visto (${a.duracionMediaSeg}s)` : ''}${a?.suscriptoresGanados ? ` · +${a.suscriptoresGanados} subs` : ''}${curva}`);
      }
      const comentarios = ytCuenta.videos.flatMap((v) => (v.comentariosTop || []).map((c) => ({ video: v.titulo, ...c }))).slice(0, 6);
      if (comentarios.length) {
        l.push('- Comentarios recientes en YouTube:');
        for (const c of comentarios) l.push(`  - En «${c.video.slice(0, 40)}»: "${c.texto}"`);
      }
      const cruces = cruzarTikTokYYouTube(videos, ytCuenta.videos);
      if (cruces.length) {
        l.push('', '## Comparativa cruzada TikTok ↔ YouTube Shorts (mismos videos)');
        for (const c of cruces.slice(0, 8)) {
          l.push(`- «${c.titulo.slice(0, 55)}» → TikTok: ${fmt(c.tiktok.vistas)} vistas (${fmt(c.tiktok.guardados)} guardados) | YouTube Shorts: ${fmt(c.youtube.vistas)} vistas${c.youtube.porcentajeMedioVisto != null ? `, ${c.youtube.porcentajeMedioVisto}% visto` : ''}${c.youtube.suscriptoresGanados ? `, +${c.youtube.suscriptoresGanados} subs` : ''}`);
        }
      }
    } else if (deps.motorYouTube?.estadoPublico?.().conectado) {
      l.push('', '## Métricas de YouTube', '- YouTube está conectado pero aún sin videos sincronizados. Pídele pulsar «Sincronizar» en YouTube arriba del chat.');
    }

    const filas = rendimientoPorProduccion(ws, videos, filtroProyectosDeCuenta(appSupport));
    if (filas.length) {
      l.push('', '## Videos hechos en TRAMA (voz · estilo · vistas si se encontraron en TikTok)');
      for (const f of filas.slice(0, 12)) l.push(`- «${f.titulo.slice(0, 60)}» · voz ${f.voz || '?'} · ${f.estilo || '?'}${f.vistas != null ? ` · ${fmt(f.vistas)} vistas` : ''}`);
      const porVoz = rendimientoPorVoz(filas);
      if (porVoz.length) l.push(`- Mediana de vistas por voz: ${porVoz.map((x) => `${x.voz} ${fmt(x.medianaVistas)} (${x.videos} videos)`).join(' · ')}`);
    }

    try {
      const voces = await estadoVoces();
      const partes = Object.entries(voces).filter(([, lista]) => lista?.length).map(([prov, lista]) => `${prov}: ${lista.slice(0, 25).join(', ')}`);
      if (partes.length) l.push('', '## Voces disponibles para demos', ...partes.map((p) => `- ${p}`));
    } catch {}
    const personajes = listarPersonajes(ws);
    if (personajes.length) l.push('', `## Personajes del canal (para demos de diseño): ${personajes.map((p) => p.nombre).join(', ')}`);

    const decisiones = listarDecisiones(ws).filter((d) => d.estado === 'vigente');
    if (decisiones.length) {
      l.push('', '## Decisiones ya tomadas (no las repitas; propone cambiarlas solo si los datos lo justifican)');
      for (const d of decisiones.slice(0, 15)) l.push(`- [${AMBITOS[d.ambito]}] ${d.regla}`);
    }
    return l.join('\n');
  }

  async function adjuntosTexto(ws, vaultIds = []) {
    if (!vaultIds?.length) return '';
    const items = leerVault(ws).filter((x) => vaultIds.includes(x.id));
    const lineas = [];
    for (const it of items) {
      lineas.push(`- ${it.tipo.toUpperCase()} «${it.titulo}»: ${it.descripcion || ''}${it.parametros?.voz ? ` (voz ${it.parametros.voz})` : ''}`);
      if (it.analisis) lineas.push(it.analisis);
      if (it.tipo === 'council' && it.resumen) lineas.push(`  Veredicto: ${it.resumen}`);
    }
    return lineas.join('\n');
  }

  const preguntarIA = (ws, { model, effort, cwd = null, timeoutMs = 6 * 60 * 1000, maxTurns = null, mcpExtra = [] }) => async (texto, etiqueta, onEvent = () => {}, images = []) => {
    const r = await ejecutarAcp({
      projectId: `lab-${etiqueta}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      model, effort, text: texto, customWorkspacePath: cwd || join(ws, 'laboratorio'), promptTimeoutMs: timeoutMs,
      ...(Number.isInteger(maxTurns) && maxTurns > 0 ? { maxTurns } : {}),
      ...(mcpExtra.length ? { mcpExtra } : {}),
      ...(images.length ? { images } : {})
    }, onEvent);
    return r?.chatText || '';
  };

  const responder = (res, fn) => Promise.resolve().then(fn)
    .then((datos) => res.json({ success: true, ...datos }))
    .catch((e) => { if (!res.headersSent) res.status(e.status || 500).json({ success: false, error: e.message }); });

  // ───── conversaciones ─────
  app.get('/api/laboratorio/conversaciones', (req, res) => responder(res, () => ({ conversaciones: listarConversaciones(raiz(req)).map((c) => ({ ...c, trabajando: trabajos.has(c.id) })) })));
  app.post('/api/laboratorio/conversaciones', (req, res) => responder(res, () => ({ conversacion: crearConversacion(raiz(req), String(req.body?.titulo || 'Nueva evaluación').slice(0, 80)) })));
  app.get('/api/laboratorio/conversaciones/:id', (req, res) => responder(res, () => {
    const conversacion = leerConversacion(raiz(req), req.params.id);
    if (!conversacion) throw Object.assign(new Error('Esa conversación ya no existe.'), { status: 404 });
    return { conversacion: conTrabajo(conversacion) };
  }));
  app.delete('/api/laboratorio/conversaciones/:id', (req, res) => responder(res, () => ({ eliminado: eliminarConversacion(raiz(req), req.params.id) })));

  // ───── TikTok: sincronización compartida con Modo Creador + TikTok Studio Analytics ─────
  const estadoTikTok = () => {
    const cfg = leerConfigCreador(appSupport);
    const cuenta = leerCuentaPropia(appSupport);
    const studio = deps.motorCreador?.leerAnalyticsStudio?.();
    const st = deps.motorCreador?.estadoStudio?.() || {};
    const sync = deps.motorCreador?.estadoSync?.() || { activo: false, fase: '', error: '', aviso: '', terminado: null };
    return {
      conectado: Boolean(cfg.tiktok?.conectado), handle: cfg.tiktok?.handle || '', metodo: cfg.tiktok?.metodo || null,
      ultimaSincronizacion: cfg.tiktok?.ultimaSincronizacion || null, totalVideos: cuenta?.videos?.length || 0,
      analytics: studio ? { actualizadoEn: studio.actualizadoEn, videos: studio.videos?.length || 0, paneles: Object.keys(studio.paneles || {}) } : null,
      conectandoStudio: Boolean(st.conectando),
      sync
    };
  };
  app.get('/api/laboratorio/tiktok', (req, res) => responder(res, () => ({ tiktok: estadoTikTok() })));
  app.post('/api/laboratorio/tiktok/sincronizar', (req, res) => responder(res, () => {
    if (!deps.motorCreador) throw new Error('El Modo Creador no está disponible.');
    deps.motorCreador.sincronizarTodo({
      conAnalytics: req.body?.analytics !== false,
      onFin: () => deps.sincronizarGrafo?.()
    }).catch(() => {});
    return { tiktok: estadoTikTok() };
  }));
  app.post('/api/laboratorio/tiktok/conectar-studio', (req, res) => responder(res, () => {
    if (!deps.motorCreador) throw new Error('El Modo Creador no está disponible.');
    deps.motorCreador.conectarStudio({
      onFin: (r) => { if (r?.ok) deps.sincronizarGrafo?.(); }
    });
    return { tiktok: estadoTikTok(), mensaje: 'Se abrió Chrome: inicia sesión en TikTok (si pide verificación, resuélvela ahí) y TRAMA leerá tu Analytics sola al detectar tu sesión.' };
  }));

  // ───── trabajos en segundo plano ─────
  // La pregunta se guarda en la conversación al instante y la IA trabaja aquí, sin depender de que la pestaña siga
  // abierta: la vista consulta la conversación (trae `trabajo`) hasta que aparece la respuesta o el error.
  const trabajos = new Map(); // convId → { tipo, fase, mensaje, listos, modelo, desde }
  const demosEnCurso = new Set(); // `${convId}:${mensajeId}:${indice}`
  const nombreModelo = (m) => String(m || 'modelo por defecto').replace(/^(claude-code|codex):/, '');

  /** Añade un mensaje a la conversación releyéndola del disco (por si cambió mientras la IA pensaba). */
  const anotar = (ws, convId, ...mensajes) => {
    const conv = leerConversacion(ws, convId);
    if (!conv) return null;
    conv.mensajes.push(...mensajes);
    return guardarConversacion(ws, conv);
  };
  const mensajeError = (tipo, e, modelo, reintento) => ({
    id: nuevoId('m'), rol: 'ia', fecha: new Date().toISOString(), error: true, reintento,
    texto: `No pude ${tipo === 'council' ? 'terminar el council' : 'responder'} con **${nombreModelo(modelo)}**: ${e?.message || e}.\n\nTu pregunta quedó guardada. Elige otro modelo arriba y pulsa «Reintentar».`
  });

  const nuevoTrabajo = (trabajo, base) => {
    const registro = crearRegistroActividad({ base });
    const t = { listos: [], desde: new Date().toISOString(), ...trabajo, get actividad() { return registro.lista(); } };
    Object.defineProperty(t, 'registro', { value: registro }); // no se serializa
    return t;
  };

  /** onEvent del trabajo `id`; si es un reintento, deja antes un aviso en la actividad. */
  const actividadDe = (id, intento = 0) => {
    const onEvent = trabajos.get(id)?.registro?.onEvent;
    if (onEvent && intento) onEvent({ type: 'thinking_delta', delta: `🔄 Reintentando: la respuesta no era JSON válido (${intento + 1}/2)` });
    return onEvent;
  };

  function lanzar(ws, convId, trabajo, fn) {
    trabajos.set(convId, nuevoTrabajo(trabajo));
    // The account cannot be removed while the AI works on its evaluation.
    usandoCuenta(appSupport, fn).catch((e) => {
      console.error(`[laboratorio] ${trabajo.tipo} falló:`, e?.message || e);
      anotar(ws, convId, mensajeError(trabajo.tipo, e, trabajo.modelo, trabajo.reintento));
    }).finally(() => trabajos.delete(convId));
  }

  const conTrabajo = (conv) => ({
    ...conv,
    trabajo: trabajos.get(conv.id) || null,
    demosEnCurso: [...demosEnCurso].filter((k) => k.startsWith(`${conv.id}:`)).map((k) => k.slice(conv.id.length + 1))
  });

  /** Sample footage for a real test: paths the user picked inside the workspace, else the session's reference videos. */
  const materialDePrueba = (ws, sesion, pedidas) => {
    let wsReal = null;
    try { wsReal = realpathSync(resolve(ws)); } catch {}
    const dentro = (p) => { try { const r = realpathSync(resolve(p)); return wsReal && r.startsWith(wsReal + sep); } catch { return false; } };
    const elegidas = (Array.isArray(pedidas) ? pedidas : []).map(String).filter(dentro);
    if (elegidas.length) return elegidas.slice(0, 12);
    return obtenerReferenciasVideo(sesion).map((r) => r.videoPath).filter((p) => p && existsSync(p)).slice(0, 6);
  };

  const ocupada = (convId) => {
    if (trabajos.has(convId)) throw Object.assign(new Error('La IA todavía está trabajando en esta conversación.'), { status: 409 });
  };

  // ───── chat con el analista ─────
  app.post('/api/laboratorio/conversaciones/:id/mensaje', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const conv = leerConversacion(ws, req.params.id);
    if (!conv) throw Object.assign(new Error('Esa conversación ya no existe.'), { status: 404 });
    ocupada(conv.id);
    const mensaje = String(req.body?.texto || '').trim();
    if (!mensaje) throw Object.assign(new Error('Escribe tu pregunta.'), { status: 400 });
    const vaultIds = Array.isArray(req.body?.vaultIds) ? req.body.vaultIds : [];
    const model = req.body?.model;
    const effort = normalizarIntensidad(req.body?.effort);
    // Reintento: la pregunta ya está guardada, no se repite.
    const ultimo = [...conv.mensajes].reverse().find((m) => m.rol === 'usuario');
    const yaGuardada = req.body?.reintento && ultimo?.texto === mensaje;
    const historial = historialParaPrompt(conv.mensajes.filter((m) => !m.error && (!yaGuardada || m !== ultimo)));
    if (!yaGuardada) {
      conv.mensajes.push({ id: nuevoId('m'), rol: 'usuario', texto: mensaje, fecha: new Date().toISOString(), ...(vaultIds.length ? { vaultIds } : {}) });
      if (conv.mensajes.filter((m) => m.rol === 'usuario').length === 1) conv.titulo = mensaje.slice(0, 70);
      guardarConversacion(ws, conv);
    }
    lanzar(ws, conv.id, { tipo: 'mensaje', fase: 'pensando', mensaje: `Pensando con ${nombreModelo(model)}…`, modelo: model, reintento: { tipo: 'mensaje', texto: mensaje } }, async () => {
      await refrescarTikTok(conv.id);
      const prompt = promptAnalista({ mensaje, historial, contexto: await contexto(ws), adjuntos: await adjuntosTexto(ws, vaultIds) });
      let json = null;
      let crudo = '';
      for (let intento = 0; intento < 2 && !json?.respuesta; intento++) {
        crudo = await preguntarIA(ws, { model, effort })(
          intento ? `${prompt}\n\nIMPORTANTE: tu respuesta anterior no era un JSON válido. Devuelve SOLO el JSON.` : prompt, `chat-${conv.id}`, actividadDe(conv.id, intento));
        json = extraerJson(crudo);
      }
      if (!json?.respuesta && !crudo.trim()) throw new Error('la IA no devolvió texto');
      anotar(ws, conv.id, {
        id: nuevoId('m'), rol: 'ia', fecha: new Date().toISOString(), modelo: model,
        texto: String(json?.respuesta || crudo).trim(),
        confianza: json?.confianza,
        demos: normalizarDemos(json?.demos),
        sugerirCouncil: Boolean(json?.sugerir_council),
        preguntaCouncil: String(json?.pregunta_council || '').trim(),
        decision: normalizarDecision(json?.decision)
      });
    });
    return { conversacion: conTrabajo(leerConversacion(ws, conv.id)) };
  }));

  // ───── council (en segundo plano; el avance va en `trabajo`) ─────
  app.post('/api/laboratorio/conversaciones/:id/council', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const conv = leerConversacion(ws, req.params.id);
    if (!conv) throw Object.assign(new Error('Esa conversación ya no existe.'), { status: 404 });
    ocupada(conv.id);
    const pregunta = String(req.body?.pregunta || '').trim();
    if (!pregunta) throw Object.assign(new Error('Falta la pregunta para el council.'), { status: 400 });
    const model = req.body?.model;
    const historial = historialParaPrompt(conv.mensajes.filter((m) => !m.error), 8);
    const texto = `🏛️ Al council: ${pregunta}`;
    const ultimo = [...conv.mensajes].reverse().find((m) => m.rol === 'usuario');
    if (!(req.body?.reintento && ultimo?.texto === texto)) {
      conv.mensajes.push({ id: nuevoId('m'), rol: 'usuario', texto, fecha: new Date().toISOString() });
      guardarConversacion(ws, conv);
    }
    lanzar(ws, conv.id, { tipo: 'council', fase: 'asesores', mensaje: `Convocando al council con ${nombreModelo(model)}…`, modelo: model, reintento: { tipo: 'council', texto: pregunta } }, async () => {
      await refrescarTikTok(conv.id);
      const preguntaEnmarcada = enmarcarPregunta({ pregunta, contexto: await contexto(ws), historial });
      const rapida = preguntarIA(ws, { model, effort: 'low' });
      const profunda = preguntarIA(ws, { model, effort: normalizarIntensidad(req.body?.effort) });
      const council = await correrCouncil({
        preguntaEnmarcada,
        preguntar: (t, etiqueta) => (etiqueta === 'presidente' ? profunda : rapida)(t, `council-${etiqueta}`, actividadDe(conv.id)),
        extraerJson,
        onEvento: (e) => {
          const t = trabajos.get(conv.id);
          if (!t) return;
          t.fase = e.fase;
          if (e.mensaje) t.mensaje = e.mensaje;
          if (e.fase === 'asesor' && e.nombre) t.listos = [...t.listos, e.nombre];
        }
      });
      const v = council.veredicto;
      const archivo = join(carpetaVault(ws, 'council'), `council-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${slugArchivo(pregunta)}.md`);
      writeFileSync(archivo, transcriptCouncil(council, pregunta), 'utf8');
      const item = agregarAlVault(ws, {
        tipo: 'council', titulo: `Council: ${pregunta.slice(0, 80)}`, descripcion: String(v.primer_paso || '').slice(0, 300),
        resumen: String(v.recomendacion || '').slice(0, 600), archivo, conversacionId: conv.id
      });
      anotar(ws, conv.id, {
        id: nuevoId('m'), rol: 'council', fecha: new Date().toISOString(), texto: String(v.recomendacion || ''), modelo: model,
        council: { asesores: council.asesores, mapaAnonimo: council.mapaAnonimo, revisiones: council.revisiones, fallidos: council.fallidos, veredicto: v, vaultId: item.id },
        demos: normalizarDemos(v.demos), decision: normalizarDecision(v.decision)
      });
    });
    return { conversacion: conTrabajo(leerConversacion(ws, conv.id)) };
  }));

  // ───── demos → vault ─────
  app.post('/api/laboratorio/demos', (req, res) => responder(res, () => usandoCuenta(appSupport, async () => {
    const ws = raiz(req);
    const [demo] = normalizarDemos([req.body?.demo]);
    if (!demo) throw Object.assign(new Error('Demo inválida.'), { status: 400 });
    const conversacionId = String(req.body?.conversacionId || '');
    const marca = `${Date.now().toString(36)}-${slugArchivo(demo.titulo)}`;
    const claveDemo = `${conversacionId}:${req.body?.mensajeId}:${req.body?.indice ?? 0}`;
    demosEnCurso.add(claveDemo);
    try {

    const hacerVoz = async (dir) => {
      const texto = demo.texto || 'Esto es una muestra de cómo sonaría tu próximo gancho con esta voz.';
      const r = await sintetizarVoz({ texto, voz: demo.voz, proveedor: demo.proveedor, estilo: demo.estilo, velocidad: demo.velocidad, salida: join(dir, `${marca}.wav`) });
      let analisis = '';
      try { analisis = (await escucharAudio(r.audioPath, { procesosDir, nombre: demo.titulo })).texto; } catch {}
      return { ...r, analisis };
    };

    let item;
    if (demo.tipo === 'voz') {
      const r = await hacerVoz(carpetaVault(ws, 'voz'));
      item = { tipo: 'voz', archivo: r.audioPath, descripcion: `«${(demo.texto || '').slice(0, 160)}»`, parametros: { voz: r.voice, proveedor: r.provider, estilo: demo.estilo, velocidad: demo.velocidad }, duracion: r.duration, analisis: r.analisis };
    } else if (demo.tipo === 'imagen') {
      const salida = join(carpetaVault(ws, 'imagen'), `${marca}.png`);
      const referencias = referenciasDePersonaje(ws, demo.personaje);
      const r = await generarImagenDemo({ apiKey: obtenerGeminiApiKey(), prompt: demo.prompt, referencias, aspecto: demo.aspecto || (referencias.length ? '1:1' : '9:16'), salida });
      item = { tipo: 'imagen', archivo: r.ruta, descripcion: demo.prompt, parametros: { modelo: r.modelo, personaje: referencias.length ? demo.personaje : undefined } };
    } else {
      const dir = carpetaVault(ws, 'video');
      const escenas = demo.escenas?.length ? demo.escenas : [{ prompt: demo.prompt || demo.titulo }];
      const imagenes = [];
      for (const [i, e] of escenas.entries()) {
        const r = await generarImagenDemo({ apiKey: obtenerGeminiApiKey(), prompt: e.prompt, referencias: referenciasDePersonaje(ws, demo.personaje), aspecto: '9:16', salida: join(dir, `${marca}-escena${i + 1}.png`) });
        imagenes.push(r.ruta);
      }
      const voz = demo.texto ? await hacerVoz(dir) : null;
      const r = await montarVideoDemo({ imagenes, audio: voz?.audioPath, salida: join(dir, `${marca}.mp4`) });
      item = {
        tipo: 'video', archivo: r.ruta, archivosExtra: [...imagenes, ...(voz ? [voz.audioPath] : [])], duracion: r.duracion,
        descripcion: demo.texto ? `«${demo.texto.slice(0, 160)}»` : escenas.map((e) => e.prompt).join(' / ').slice(0, 300),
        parametros: { voz: voz?.voice, proveedor: voz?.provider, estilo: demo.estilo, escenas: escenas.length }, analisis: voz?.analisis
      };
    }
    const guardado = agregarAlVault(ws, { ...item, titulo: demo.titulo, conversacionId, demo });
    // Deja constancia en la conversación para que la IA sepa que ya se generó y pueda comentarla.
    const conv = conversacionId ? leerConversacion(ws, conversacionId) : null;
    if (conv) {
      const msg = conv.mensajes.find((m) => m.id === req.body?.mensajeId);
      if (msg) { msg.demosGeneradas = { ...(msg.demosGeneradas || {}), [String(req.body?.indice ?? 0)]: guardado.id }; guardarConversacion(ws, conv); }
    }
    return { item: guardado };
    } finally { demosEnCurso.delete(claveDemo); }
  })));

  app.get('/api/laboratorio/vault', (req, res) => responder(res, () => ({ items: leerVault(raiz(req)) })));
  app.patch('/api/laboratorio/vault/:id', (req, res) => responder(res, () => ({ item: actualizarItemVault(raiz(req), req.params.id, req.body || {}) })));
  app.delete('/api/laboratorio/vault/:id', (req, res) => responder(res, () => ({ eliminado: eliminarItemVault(raiz(req), req.params.id) })));
  app.get('/api/laboratorio/vault/:id/texto', (req, res) => responder(res, () => {
    const it = leerVault(raiz(req)).find((x) => x.id === req.params.id);
    if (!it || it.tipo !== 'council' || !existsSync(it.archivo)) throw Object.assign(new Error('No encontrado.'), { status: 404 });
    return { texto: readFileSync(it.archivo, 'utf8') };
  }));

  // ───── decisiones → grafo de conocimiento ─────
  app.get('/api/laboratorio/decisiones', (req, res) => responder(res, () => ({ decisiones: listarDecisiones(raiz(req)), ambitos: AMBITOS })));
  app.post('/api/laboratorio/decisiones', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const d = req.body || {};
    const items = leerVault(ws);
    const demos = (Array.isArray(d.vaultIds) ? d.vaultIds : []).map((id) => items.find((x) => x.id === id)).filter(Boolean).map((x) => ({ titulo: x.titulo, ruta: x.archivo }));
    const decision = guardarDecision(ws, { ...d, demos, conversacion: d.conversacionId });
    deps.alCambiarDecisiones?.(ws);
    return { decision, decisiones: listarDecisiones(ws) };
  }));
  app.patch('/api/laboratorio/decisiones/:archivo', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const decision = cambiarEstadoDecision(ws, req.params.archivo, req.body?.estado);
    deps.alCambiarDecisiones?.(ws);
    return { decision, decisiones: listarDecisiones(ws) };
  }));

  // ───── taller de creación de estilos (.trama-style) ─────
  const anotarEstilo = (ws, sesionId, mensaje, propuesta) => {
    let sesion = leerSesionEstilo(ws, sesionId);
    if (!sesion) return null;
    sesion.mensajes.push(mensaje);
    sesion = sincronizarCarpetaEstilo(ws, sesion, propuesta);
    return guardarSesionEstilo(ws, sesion);
  };

  // Disk first (what the builder agent wrote), then the JSON proposal on top, then back to disk.
  function sincronizarCarpetaEstilo(ws, sesion, propuesta = null) {
    const dir = carpetaBorradorEstilo(ws, sesion.id);
    if (!existsSync(dir) && !propuesta) return sesion;
    if (existsSync(dir)) sesion.borrador = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    if (propuesta) sesion = aplicarPropuestaEstilo(sesion, propuesta);
    materializarBorrador(ws, sesion);
    if (typeof sesion.googleFlow === 'boolean') aplicarGoogleFlow(dir, sesion.googleFlow);
    sesion.borrador = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    return sesion;
  }

  /** One turn of the style architect: it edits the package on disk and answers in the session. */
  async function turnoArquitecto(ws, sesionId, { mensaje, model, effort, historial = '' }) {
    const leida = leerSesionEstilo(ws, sesionId);
    if (!leida) throw new Error('esa sesión de estilo ya no existe');
    const sesionActual = sincronizarCarpetaEstilo(ws, leida);
    const carpeta = materializarBorrador(ws, sesionActual);
    guardarSesionEstilo(ws, sesionActual);
    const prompt = promptArquitectoEstilos({
      mensaje,
      borrador: sesionActual.borrador,
      historial,
      intensidad: effort,
      referenciasVideo: obtenerReferenciasVideo(sesionActual),
      carpeta,
      catalogoNativo: deps.skillsDir ? catalogoEstructuraNativa(deps.skillsDir) : '',
      motorDir: deps.motorDir || '',
      decisionesCouncil: sesionActual.mensajes
        .filter((m) => m.rol === 'council' && !m.error)
        .slice(-3)
        .map((m) => String(m.council?.veredicto?.recomendacion || m.texto || '').trim())
        .filter(Boolean)
    }) + `\n\n${bloqueKitParaArquitecto({
      resumenKit: resumenKitParaIA({ presets: await presetsDeWorkspace(ws) }),
      aprendizajes: resumenAprendizajesParaIA(ws),
      referencias: obtenerReferenciasVideo(sesionActual),
      decisiones: listarDecisiones(ws).filter((d) => d.estado === 'vigente' && d.ambito !== 'estilo').slice(0, 15).map((d) => `- [${AMBITOS[d.ambito]}] ${d.regla}`).join('\n')
    })}\n\n${await reglasEficiencia({ model, rol: 'codigo' })}`;
    let json = null;
    let crudo = '';
    for (let intento = 0; intento < 2 && !json?.respuesta; intento++) {
      crudo = await preguntarIA(ws, { model, effort, cwd: carpeta, timeoutMs: 45 * 60 * 1000, maxTurns: 25, mcpExtra: mcpKit({ carpetaEstilo: carpeta, workspace: ws }) })(
        intento ? `${prompt}\n\nIMPORTANTE: tu respuesta anterior no era JSON válido. Devuelve SOLO el JSON.` : prompt,
        `estilo-chat-${sesionId}`, actividadDe(sesionId, intento)
      );
      json = extraerJson(crudo);
    }
    if (!json?.respuesta && !crudo.trim()) throw new Error('la IA no devolvió texto');
    anotarEstilo(ws, sesionId, {
      id: nuevoId('m'), rol: 'ia', fecha: new Date().toISOString(), modelo: model, effort,
      texto: String(json?.respuesta || crudo).trim(),
      sugerirCouncil: Boolean(json?.sugerir_council),
      preguntaCouncil: String(json?.pregunta_council || '').trim()
    }, json?.propuestaEstilo);
  }

  function lanzarEstilo(ws, sesionId, trabajo, fn) {
    trabajos.set(sesionId, nuevoTrabajo(trabajo, carpetaBorradorEstilo(ws, sesionId)));
    Promise.resolve().then(fn).catch((e) => {
      console.error(`[taller-estilos] ${trabajo.tipo} falló:`, e?.message || e);
      anotarEstilo(ws, sesionId, mensajeError(trabajo.tipo, e, trabajo.modelo, trabajo.reintento));
    }).finally(() => trabajos.delete(sesionId));
  }

  app.get('/api/laboratorio/estilos/sesiones', (req, res) => responder(res, () => ({
    sesiones: listarSesionesEstilo(raiz(req)).map((s) => ({ ...s, trabajando: trabajos.has(s.id) }))
  })));

  app.post('/api/laboratorio/estilos/sesiones', (req, res) => responder(res, () => ({
    sesion: crearSesionEstilo(raiz(req), String(req.body?.titulo || 'Nuevo estilo').slice(0, 80))
  })));

  // Opens a published style in a new session (its full package as the draft) so it can be tested and improved.
  app.post('/api/laboratorio/estilos/sesiones/desde-estilo', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const estilo = await leerEstiloUsuario(ws, String(req.body?.id || '')).catch(() => null);
    if (!estilo) throw Object.assign(new Error('Ese estilo no existe en Mis estilos.'), { status: 404 });
    const sesion = crearSesionEstilo(ws, `Mejorar «${estilo.manifest.nombre}»`.slice(0, 80));
    if (typeof estilo.manifest.googleFlow === 'boolean') sesion.googleFlow = estilo.manifest.googleFlow;
    const dir = carpetaBorradorEstilo(ws, sesion.id);
    cpSync(join(ws, CARPETA_ESTILOS_USUARIO, estilo.manifest.id), dir, { recursive: true, filter: (src) => !basename(src).startsWith('.') });
    return { sesion: conTrabajo(guardarSesionEstilo(ws, sincronizarCarpetaEstilo(ws, sesion))) };
  }));

  app.get('/api/laboratorio/estilos/sesiones/:id', (req, res) => responder(res, () => {
    const sesion = leerSesionEstilo(raiz(req), req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    return { sesion: conTrabajo(sesion) };
  }));

  app.delete('/api/laboratorio/estilos/sesiones/:id', (req, res) => responder(res, () => ({
    eliminado: eliminarSesionEstilo(raiz(req), req.params.id)
  })));

  const resolverVideoEntrada = (ws, body = {}) => {
    if (body.videoPath && existsSync(String(body.videoPath))) {
      return String(body.videoPath);
    }
    const b64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!b64) throw Object.assign(new Error('Envía un archivo de video o una ruta válida.'), { status: 400 });
    const dir = join(ws, 'laboratorio', 'referencias');
    mkdirSync(dir, { recursive: true });
    const nombre = basename(String(body.filename || 'referencia.mp4')).replace(/[^a-zA-Z0-9._-]/g, '_');
    const destino = join(dir, `${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${nombre}`);
    writeFileSync(destino, Buffer.from(b64, 'base64'));
    return destino;
  };

  const normalizarVideosEntrada = (ws, lista = []) => {
    if (!Array.isArray(lista) || lista.length === 0) return [];
    return lista.map((item) => {
      const videoPath = resolverVideoEntrada(ws, item);
      const nombre = String(item?.filename || item?.nombre || basename(videoPath) || 'referencia.mp4');
      return { nombre, videoPath };
    });
  };

  const ejecutarAnalisisReferencias = async (ws, sesionId, videosResueltos) => {
    const total = videosResueltos.length;
    const usandoSubagentes = total > 1;
    const tInicio = trabajos.get(sesionId);
    if (tInicio) {
      tInicio.fase = 'analizando';
      tInicio.subagentes = videosResueltos.map((v, idx) => ({
        id: usandoSubagentes ? `subagente-rea-${idx + 1}` : 'rea-video',
        nombre: v.nombre,
        estado: 'pendiente'
      }));
      tInicio.mensaje = usandoSubagentes
        ? `Lanzando ${total} subagentes rea-video en paralelo (0/${total})…`
        : `Analizando «${videosResueltos[0].nombre}» con rea-video (VIDEO.md)…`;
    }

    let completados = 0;
    const resultado = await analizarReferenciasConSubagentes({
      videos: videosResueltos,
      concurrencia: 3,
      analizarVideo: ({ videoPath }) => analizarVideoReferencia({
        videoPath,
        cacheRoot: join(ws, 'analisis-video')
      }),
      sintetizar: sintetizarContextoEstiloDesdeVideoMd,
      onProgreso: (ev) => {
        const t = trabajos.get(sesionId);
        if (!t) return;
        const lista = Array.isArray(t.subagentes) ? t.subagentes : [];
        const entrada = lista.find((s) => s.id === ev.subagente);
        if (ev.evento === 'inicio') {
          if (entrada) entrada.estado = 'analizando';
        } else if (ev.evento === 'listo') {
          completados += 1;
          if (entrada) {
            entrada.estado = 'listo';
            entrada.desdeCache = Boolean(ev.desdeCache);
          }
          t.listos = [...(t.listos || []), `${ev.subagente}: ${ev.nombre}`];
        } else if (ev.evento === 'error') {
          completados += 1;
          if (entrada) {
            entrada.estado = 'error';
            entrada.error = ev.error;
          }
        }
        if (usandoSubagentes) {
          t.mensaje = `Subagentes rea-video en paralelo (${completados}/${ev.total})…`;
        }
      }
    });

    if (resultado.exitosos.length > 0) {
      const actual = leerSesionEstilo(ws, sesionId);
      if (actual) {
        const combinadas = combinarReferenciasVideo(obtenerReferenciasVideo(actual), resultado.exitosos);
        actual.referenciasVideo = combinadas;
        actual.referenciaVideo = combinadas[combinadas.length - 1];
        guardarSesionEstilo(ws, adjuntarReferenciasAlBorrador(actual, leerPaqueteVideoMd));
      }
    }

    return resultado;
  };

  app.post('/api/laboratorio/estilos/subir-video', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const videoPath = resolverVideoEntrada(ws, req.body);
    const filename = String(req.body?.filename || basename(videoPath));
    return { filename, videoPath };
  }));

  app.post('/api/laboratorio/estilos/sesiones/:id/mensaje', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const mensaje = String(req.body?.texto || '').trim();
    const videosEntrada = normalizarVideosEntrada(ws, req.body?.videos);
    if (!mensaje && videosEntrada.length === 0) {
      throw Object.assign(new Error('Describe qué estilo quieres crear o adjunta al menos un video de referencia.'), { status: 400 });
    }
    const model = req.body?.model;
    const effort = normalizarIntensidad(req.body?.effort);

    const textoVisibleUsuario = mensaje || (
      videosEntrada.length === 1
        ? `Analiza el video de referencia: ${videosEntrada[0].nombre}`
        : `Analiza estos ${videosEntrada.length} videos de referencia con rea-video`
    );
    const ultimo = [...sesion.mensajes].reverse().find((m) => m.rol === 'usuario');
    const yaGuardada = req.body?.reintento && ultimo?.texto === textoVisibleUsuario && videosEntrada.length === 0;
    const historial = historialParaPrompt(sesion.mensajes.filter((m) => !m.error && (!yaGuardada || m !== ultimo)));
    if (!yaGuardada) {
      sesion.mensajes.push({
        id: nuevoId('m'),
        rol: 'usuario',
        texto: textoVisibleUsuario,
        ...(videosEntrada.length > 0 ? { adjuntosVideo: videosEntrada.map((v) => ({ nombre: v.nombre })) } : {}),
        fecha: new Date().toISOString()
      });
      if (sesion.mensajes.filter((m) => m.rol === 'usuario').length === 1) {
        sesion.titulo = (mensaje || `Ref: ${videosEntrada.map((v) => v.nombre).join(', ')}`).slice(0, 70);
      }
      guardarSesionEstilo(ws, sesion);
    }

    const tieneVideos = videosEntrada.length > 0;
    const mensajeInicialTrabajo = tieneVideos
      ? (videosEntrada.length > 1
        ? `Lanzando ${videosEntrada.length} subagentes rea-video en paralelo…`
        : `Analizando «${videosEntrada[0].nombre}» con rea-video (VIDEO.md)…`)
      : `Diseñando estilo (${effort}) con ${nombreModelo(model)}…`;

    lanzarEstilo(ws, sesion.id, {
      tipo: 'mensaje',
      fase: tieneVideos ? 'analizando' : 'pensando',
      mensaje: mensajeInicialTrabajo,
      modelo: model,
      reintento: { tipo: 'mensaje', texto: mensaje || textoVisibleUsuario }
    }, async () => {
      let fallidosAnalisis = [];
      if (tieneVideos) {
        const resAna = await ejecutarAnalisisReferencias(ws, sesion.id, videosEntrada);
        fallidosAnalisis = resAna.fallidos;
        if (resAna.exitosos.length === 0 && !mensaje) {
          throw new Error(fallidosAnalisis.map((f) => `${f.nombre}: ${f.error}`).join(' | ') || 'No se pudo analizar ningún video.');
        }
        if (!mensaje) {
          const lineas = resAna.exitosos.map((r) => `- **${r.nombre}** (\`${r.hash}\`, ${r.desdeCache ? 'caché SHA-256' : 'nuevo'}${resAna.usandoSubagentes ? ` · ${r.subagente}` : ''})`);
          if (fallidosAnalisis.length > 0) {
            lineas.push('', '**No se pudieron analizar:**');
            for (const f of fallidosAnalisis) lineas.push(`- ${f.nombre}: ${f.error}`);
          }
          const cabecera = resAna.usandoSubagentes
            ? `Análisis **rea-video** completado en paralelo con **${resAna.exitosos.length} subagentes**:`
            : 'Análisis **rea-video** completado:';
          anotarEstilo(ws, sesion.id, {
            id: nuevoId('m'),
            rol: 'ia',
            fecha: new Date().toISOString(),
            texto: `${cabecera}\n\n${lineas.join('\n')}\n\nYa tengo los \`VIDEO.md\` cargados en esta sesión. Pídeme *"Genera un borrador desde estas referencias"* o dime qué quieres combinar.`
          });
          return;
        }
      }

      const t = trabajos.get(sesion.id);
      if (t) {
        t.fase = 'pensando';
        t.mensaje = `Diseñando estilo (${effort}) con ${nombreModelo(model)}…`;
      }
      const notaFallidos = fallidosAnalisis.length > 0
        ? `\n\n(Nota: no se pudieron analizar estos videos: ${fallidosAnalisis.map((f) => `${f.nombre} [${f.error}]`).join(', ')})`
        : '';
      await turnoArquitecto(ws, sesion.id, { mensaje: `${mensaje}${notaFallidos}`, model, effort, historial });
    });

    return { sesion: conTrabajo(leerSesionEstilo(ws, sesion.id)) };
  }));

  app.post('/api/laboratorio/estilos/sesiones/:id/council', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const pregunta = String(req.body?.pregunta || '').trim();
    if (!pregunta) throw Object.assign(new Error('Falta la pregunta para el council.'), { status: 400 });
    const model = req.body?.model;
    const effort = normalizarIntensidad(req.body?.effort);
    const historial = historialParaPrompt(sesion.mensajes.filter((m) => !m.error), 8);
    const texto = `🏛️ Al council: ${pregunta}`;
    const ultimo = [...sesion.mensajes].reverse().find((m) => m.rol === 'usuario');
    if (!(req.body?.reintento && ultimo?.texto === texto)) {
      sesion.mensajes.push({ id: nuevoId('m'), rol: 'usuario', texto, fecha: new Date().toISOString() });
      guardarSesionEstilo(ws, sesion);
    }

    lanzarEstilo(ws, sesion.id, {
      tipo: 'council', fase: 'asesores',
      mensaje: `Convocando al council de estilos (${effort}) con ${nombreModelo(model)}…`,
      modelo: model, reintento: { tipo: 'council', texto: pregunta }
    }, async () => {
      const preguntaEnmarcada = enmarcarPreguntaEstilo({ pregunta, borrador: sesion.borrador, historial });
      const rapida = preguntarIA(ws, { model, effort: effort === 'high' ? 'medium' : 'low' });
      const profunda = preguntarIA(ws, { model, effort });
      const council = await correrCouncil({
        preguntaEnmarcada,
        preguntar: (t, etiqueta) => (etiqueta === 'presidente' ? profunda : rapida)(t, `estilo-council-${etiqueta}`, actividadDe(sesion.id)),
        extraerJson,
        onEvento: (e) => {
          const t = trabajos.get(sesion.id);
          if (!t) return;
          t.fase = e.fase;
          if (e.mensaje) t.mensaje = e.mensaje;
          if (e.fase === 'asesor' && e.nombre) t.listos = [...t.listos, e.nombre];
        }
      });
      const v = council.veredicto;
      anotarEstilo(ws, sesion.id, {
        id: nuevoId('m'), rol: 'council', fecha: new Date().toISOString(),
        texto: String(v.recomendacion || ''), modelo: model, effort,
        council: { asesores: council.asesores, mapaAnonimo: council.mapaAnonimo, revisiones: council.revisiones, fallidos: council.fallidos, veredicto: v }
      });
    });

    return { sesion: conTrabajo(leerSesionEstilo(ws, sesion.id)) };
  }));

  // Manual edits of the stage pipeline (add/remove/reorder stages and their sections) from the workshop UI.
  app.put('/api/laboratorio/estilos/sesiones/:id/etapas', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const etapas = Array.isArray(req.body?.etapas) ? req.body.etapas : [];
    if (!etapas.length) throw Object.assign(new Error('El estilo necesita al menos una etapa.'), { status: 400 });
    return { sesion: conTrabajo(guardarSesionEstilo(ws, sincronizarCarpetaEstilo(ws, sesion, { etapas }))) };
  }));

  // Whether the style uses Google Flow: the creator's answer (si / no), or auto to let the architect decide.
  app.put('/api/laboratorio/estilos/sesiones/:id/google-flow', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const valor = req.body?.valor;
    if (!['si', 'no', 'auto'].includes(valor)) throw Object.assign(new Error('Google Flow admite: si, no o auto.'), { status: 400 });
    if (valor === 'auto') delete sesion.googleFlow; else sesion.googleFlow = valor === 'si';
    const dir = materializarBorrador(ws, sincronizarCarpetaEstilo(ws, sesion));
    aplicarGoogleFlow(dir, sesion.googleFlow);
    sesion.borrador = leerBorradorDesdeCarpeta(dir, sesion.borrador);
    return { sesion: conTrabajo(guardarSesionEstilo(ws, sesion)) };
  }));

  app.post('/api/laboratorio/estilos/sesiones/:id/publicar', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const leida = leerSesionEstilo(ws, req.params.id);
    if (!leida) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    const sesion = guardarSesionEstilo(ws, sincronizarCarpetaEstilo(ws, leida, {}));
    const probada = sesion.pruebaReal?.aprobado && sesion.pruebaReal.hash === hashPaqueteEstilo(carpetaBorradorEstilo(ws, sesion.id));
    if (!probada && req.body?.forzar !== true) {
      throw Object.assign(new Error(sesion.pruebaReal?.aprobado
        ? 'El estilo cambió después de su última prueba real aprobada: vuelve a probarlo o publícalo sin aprobar.'
        : 'Este estilo todavía no pasó una prueba real con el crítico: pruébalo o publícalo sin aprobar.'), { status: 409 });
    }
    const guardado = await guardarEstiloUsuario(ws, {
      manifest: sesion.borrador?.manifest,
      skillMd: sesion.borrador?.skillMd,
      origenDir: carpetaBorradorEstilo(ws, sesion.id)
    });
    const detalle = await leerEstiloUsuario(ws, guardado.manifest.id);
    return {
      estilo: guardado.manifest, verificacion: guardado.verificacion, estilos: await listarEstilosUsuario(ws),
      capacidades: detalle?.capacidades || null, planificacion: detalle?.planificacion || null, interfaz: detalle?.interfaz || null
    };
  }));

  // Real test: an agent renders a sample with the draft package, the visual critic judges it, the architect fixes
  // the package on failure; repeats until approved or out of rounds. Publishing requires an approved round.
  app.post('/api/laboratorio/estilos/sesiones/:id/prueba-real', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const model = req.body?.model;
    const effort = normalizarIntensidad(req.body?.effort);
    const formato = req.body?.formato === 'horizontal' ? 'horizontal' : 'vertical';
    const brief = String(req.body?.brief || '').trim().slice(0, 2000);
    const rondas = Number(req.body?.rondas) || undefined;
    const material = materialDePrueba(ws, sesion, req.body?.material);
    const paqueteDir = carpetaBorradorEstilo(ws, sesion.id);
    sesion.mensajes.push({ id: nuevoId('m'), rol: 'usuario', fecha: new Date().toISOString(),
      texto: `🎬 Prueba real con crítico${brief ? `: ${brief}` : ''}` });
    guardarSesionEstilo(ws, sesion);

    lanzarEstilo(ws, sesion.id, {
      tipo: 'prueba-real', fase: 'produciendo', modelo: model,
      mensaje: `Preparando la prueba real con ${nombreModelo(model)}…`,
      reintento: { tipo: 'prueba-real', texto: brief }
    }, async () => {
      const sincronizar = () => {
        const leida = leerSesionEstilo(ws, sesion.id);
        if (leida) guardarSesionEstilo(ws, sincronizarCarpetaEstilo(ws, leida, {}));
      };
      const registro = await correrPruebaReal({
        paqueteDir, rondas, material, sincronizar,
        producir: async ({ dir, material: copiado, rondaAnterior }) => {
          const manifest = leerSesionEstilo(ws, sesion.id)?.borrador?.manifest || {};
          const texto = promptProduccionPrueba({ manifest, paqueteDir, motorDir: deps.motorDir || '', brief, formato, material: copiado, rondaAnterior })
            + `\n\n${await reglasEficiencia({ model, rol: 'director' })}`;
          await preguntarIA(ws, { model, effort, cwd: dir, timeoutMs: 60 * 60 * 1000, maxTurns: 50 })(texto, `estilo-prueba-produccion-${sesion.id}`, actividadDe(sesion.id));
        },
        criticar: async ({ dir, video, notas }) => {
          const manifest = leerSesionEstilo(ws, sesion.id)?.borrador?.manifest || {};
          return criticarVideo({
            video, salidaDir: join(dir, 'critica'), notas,
            intencion: brief || `un video corto que luzca el estilo «${manifest.nombre || ''}»`,
            estilo: { nombre: manifest.nombre, descripcion: manifest.descripcion },
            extraerJson,
            preguntar: (texto, imagenes) => preguntarIA(ws, { model, effort, cwd: dir, maxTurns: 5 })(texto, `estilo-critico-${sesion.id}`, actividadDe(sesion.id), imagenes)
          });
        },
        corregir: (veredicto) => turnoArquitecto(ws, sesion.id, {
          mensaje: promptCorreccionDesdeCritica(veredicto), model, effort,
          historial: historialParaPrompt((leerSesionEstilo(ws, sesion.id)?.mensajes || []).filter((m) => !m.error), 6)
        }),
        alFase: (fase, mensaje) => { const t = trabajos.get(sesion.id); if (t) { t.fase = fase; t.mensaje = mensaje; } },
        alRonda: (entrada, hasta) => {
          const leida = leerSesionEstilo(ws, sesion.id);
          if (!leida) return;
          leida.pruebaReal = resumenPruebaReal(hasta);
          leida.mensajes.push({ id: nuevoId('m'), rol: 'ia', fecha: new Date().toISOString(), modelo: model,
            texto: mensajeRonda(entrada, rondas), pruebaReal: resumenPruebaReal([entrada]) });
          guardarSesionEstilo(ws, leida);
        }
      });
      const final = leerSesionEstilo(ws, sesion.id);
      if (final) {
        final.pruebaReal = resumenPruebaReal(registro);
        guardarSesionEstilo(ws, final);
      }
    });

    return { sesion: conTrabajo(leerSesionEstilo(ws, sesion.id)) };
  }));

  app.post('/api/laboratorio/estilos/sesiones/:id/prueba-visual', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    const dir = carpetaBorradorEstilo(ws, sesion.id);
    const comp = leerComposicionDeSync(dir);
    const herr = leerHerramientasDeSync(dir);
    const formato = req.body?.formato === 'horizontal' ? 'horizontal' : 'vertical';
    const prueba = generarPruebaVisualEstilo({
      manifest: sesion.borrador?.manifest || {},
      composicion: comp && comp !== '__invalido__' ? comp : null,
      herramientas: herr && herr !== '__invalido__' ? herr : null,
      formato,
      salidaDir: dir
    });
    return { prueba };
  }));

  app.post('/api/laboratorio/estilos/sesiones/:id/referencia', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const sesion = leerSesionEstilo(ws, req.params.id);
    if (!sesion) throw Object.assign(new Error('Esa sesión de estilo ya no existe.'), { status: 404 });
    ocupada(sesion.id);
    const videosEntrada = Array.isArray(req.body?.videos) && req.body.videos.length > 0
      ? normalizarVideosEntrada(ws, req.body.videos)
      : normalizarVideosEntrada(ws, [req.body]);

    lanzarEstilo(ws, sesion.id, {
      tipo: 'referencia',
      fase: 'analizando',
      mensaje: videosEntrada.length > 1
        ? `Lanzando ${videosEntrada.length} subagentes rea-video en paralelo…`
        : 'Analizando video de referencia con rea-video (VIDEO.md)…'
    }, async () => {
      const resAna = await ejecutarAnalisisReferencias(ws, sesion.id, videosEntrada);
      if (resAna.exitosos.length === 0) {
        throw new Error(resAna.fallidos.map((f) => `${f.nombre}: ${f.error}`).join(' | ') || 'No se pudo analizar ningún video.');
      }
      const lineas = resAna.exitosos.map((r) => `- **${r.nombre}** (\`${r.hash}\`, ${r.desdeCache ? 'caché SHA-256' : 'nuevo'}${resAna.usandoSubagentes ? ` · ${r.subagente}` : ''})`);
      if (resAna.fallidos.length > 0) {
        lineas.push('', '**No se pudieron analizar:**');
        for (const f of resAna.fallidos) lineas.push(`- ${f.nombre}: ${f.error}`);
      }
      const cabecera = resAna.usandoSubagentes
        ? `Análisis **rea-video** completado en paralelo con **${resAna.exitosos.length} subagentes**:`
        : 'Análisis **rea-video** completado:';
      anotarEstilo(ws, sesion.id, {
        id: nuevoId('m'),
        rol: 'ia',
        fecha: new Date().toISOString(),
        texto: `${cabecera}\n\n${lineas.join('\n')}\n\nYa tengo los \`VIDEO.md\` con el ritmo, empaque visual, sonido y estructura. Pídeme *"Genera un borrador desde esta referencia"* o dime qué quieres ajustar.`
      });
    });

    return { sesion: conTrabajo(leerSesionEstilo(ws, sesion.id)) };
  }));

  app.post('/api/laboratorio/estilos/desde-analisis', (req, res) => responder(res, () => {
    const ws = raiz(req);
    const outDir = resolve(String(req.body?.outDir || ''));
    const permitidas = [resolve(ws), resolve(join(appDataDir(), 'piezas', 'cache-rea-video'))];
    const dentro = permitidas.some((b) => outDir === b || outDir.startsWith(b + sep));
    if (!dentro || !existsSync(join(outDir, 'VIDEO.md'))) {
      throw Object.assign(new Error('No se encontró un análisis VIDEO.md válido en esa ruta.'), { status: 404 });
    }
    const paquete = leerPaqueteVideoMd(outDir);
    const sesionNueva = crearSesionEstiloDesdeAnalisis(ws, {
      titulo: String(req.body?.titulo || 'Estilo desde referencia').slice(0, 80),
      videoPath: String(req.body?.videoPath || ''),
      hash: basename(outDir),
      outDir,
      reportHtmlPath: paquete.reportHtmlPath,
      videoMdResumen: sintetizarContextoEstiloDesdeVideoMd(paquete)
    });
    const sesion = guardarSesionEstilo(ws, adjuntarReferenciasAlBorrador(sesionNueva, leerPaqueteVideoMd));
    return { sesion: conTrabajo(sesion) };
  }));

  app.post('/api/analisis-video/analizar', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const videoPath = resolverVideoEntrada(ws, req.body);
    const analisis = await analizarVideoReferencia({
      videoPath,
      cacheRoot: join(ws, 'analisis-video')
    });
    const resumen = sintetizarContextoEstiloDesdeVideoMd(analisis.paquete);
    return {
      hash: analisis.hash,
      outDir: analisis.outDir,
      videoPath: analisis.videoPath,
      reportHtmlPath: analisis.reportHtmlPath,
      tieneReporteHtml: analisis.paquete.tieneReporteHtml,
      desdeCache: analisis.desdeCache,
      resumen,
      videoMdTexto: analisis.paquete.capas.card
    };
  }));

  app.get('/api/analisis-video/reporte', (req, res) => {
    const ws = raiz(req);
    const dir = resolve(String(req.query?.outDir || ''));
    const permitidas = [resolve(ws), resolve(join(appDataDir(), 'piezas', 'cache-rea-video'))];
    const dentro = permitidas.some((b) => dir === b || dir.startsWith(b + sep));
    const reportPath = join(dir, 'report.html');
    if (!dentro || !existsSync(reportPath)) {
      return res.status(404).send('Reporte no encontrado.');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(readFileSync(reportPath, 'utf8'));
  });

  // ───── paquetes portables .trama-style en espacio de usuario ─────
  app.get('/api/estilos-usuario', (req, res) => responder(res, async () => ({
    estilos: await listarEstilosUsuario(raiz(req))
  })));

  app.put('/api/estilos-usuario/:id/activo', (req, res) => responder(res, async () => {
    const activo = req.body?.activo;
    if (typeof activo !== 'boolean') throw Object.assign(new Error('«activo» debe ser verdadero o falso.'), { status: 400 });
    const ws = raiz(req);
    const estilo = await cambiarActivoEstilo(ws, req.params.id, activo);
    return { estilo, estilos: await listarEstilosUsuario(ws) };
  }));

  app.get('/api/estilos-usuario/:id', (req, res) => responder(res, async () => {
    const detalle = await leerEstiloUsuario(raiz(req), req.params.id);
    if (!detalle) throw Object.assign(new Error('Estilo no encontrado.'), { status: 404 });
    return detalle;
  }));

  app.get('/api/estilos-usuario/:id/exportar', async (req, res) => {
    try {
      const zip = await exportarEstiloZip(raiz(req), req.params.id);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${req.params.id}.trama-style"`);
      res.send(zip);
    } catch (e) {
      res.status(e.status || 500).json({ success: false, error: e.message });
    }
  });

  const decodificarArchivoBase64 = (b64) => {
    const limpio = String(b64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!limpio) throw Object.assign(new Error('Falta el archivo .trama-style.'), { status: 400 });
    return Buffer.from(limpio, 'base64');
  };

  app.post('/api/estilos-usuario/inspeccionar', (req, res) => responder(res, () => {
    const buf = decodificarArchivoBase64(req.body?.archivoBase64);
    const info = inspeccionarEstiloZip(buf);
    return { manifest: info.manifest, archivos: info.archivos, containsCode: info.containsCode, verificacion: info.verificacion };
  }));

  app.post('/api/estilos-usuario/importar', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const buf = decodificarArchivoBase64(req.body?.archivoBase64);
    const importado = await importarEstiloZip(ws, buf, {
      aceptarCodigo: Boolean(req.body?.aceptarCodigo),
      sobrescribir: req.body?.sobrescribir !== false
    });
    return { estilo: importado.manifest, verificacion: importado.verificacion, estilos: await listarEstilosUsuario(ws) };
  }));

  app.post('/api/estilos-usuario/:id/verificar', (req, res) => responder(res, async () => {
    const detalle = await leerEstiloUsuario(raiz(req), req.params.id);
    if (!detalle) throw Object.assign(new Error('Estilo no encontrado.'), { status: 404 });
    return { verificacion: detalle.verificacion };
  }));

  app.delete('/api/estilos-usuario/:id', (req, res) => responder(res, async () => ({
    eliminado: await eliminarEstiloUsuario(raiz(req), req.params.id),
    estilos: await listarEstilosUsuario(raiz(req))
  })));
}
