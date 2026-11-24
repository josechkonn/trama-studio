// Rutas HTTP del Laboratorio (/api/laboratorio/*). El servidor le pasa sus motores (IA, voz, imágenes) para no
// duplicar nada: aquí solo se arma el contexto, se habla con la IA, se corre el council y se guardan demos y decisiones.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analizarCuentaPropia } from '../creador/algoritmo.mjs';
import { leerCuentaPropia } from '../creador/config.mjs';
import { AMBITOS, cambiarEstadoDecision, guardarDecision, listarDecisiones } from './decisiones.mjs';
import { generarImagenDemo, listarPersonajes, montarVideoDemo, referenciasDePersonaje } from './demos.mjs';
import {
  agregarAlVault, actualizarItemVault, carpetaVault, correrCouncil, crearConversacion, eliminarConversacion,
  eliminarItemVault, enmarcarPregunta, guardarConversacion, historialParaPrompt, leerConversacion, leerVault,
  listarConversaciones, normalizarDecision, normalizarDemos, nuevoId, promptAnalista, transcriptCouncil
} from './laboratorio.mjs';

const normal = (s = '') => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const slugArchivo = (s) => normal(s).replace(/ /g, '-').slice(0, 40) || 'demo';
const fmt = (n) => Number(n || 0).toLocaleString('es');

/** Videos producidos en TRAMA con la voz y el estilo que usaron, cruzados con sus vistas en TikTok por título. */
export function rendimientoPorProduccion(workspaceRoot, videosTikTok = []) {
  let proyectos = [];
  try {
    const parsed = JSON.parse(readFileSync(join(workspaceRoot, 'trama-proyectos.json'), 'utf8'));
    proyectos = Array.isArray(parsed) ? parsed : parsed?.proyectos || [];
  } catch {}
  const tik = videosTikTok.map((v) => ({ v, k: normal(`${v.titulo} ${v.descripcion || ''}`) }));
  return proyectos.filter((p) => p?.titulo).slice(0, 40).map((p) => {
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

  // ───── contexto que ve la IA ─────
  async function contexto(ws) {
    const l = ['## Datos del creador'];
    let marca = {};
    try { marca = JSON.parse(readFileSync(join(ws, 'marca.json'), 'utf8')); } catch {
      try { marca = JSON.parse(readFileSync(deps.marcaPorDefecto, 'utf8')); } catch {}
    }
    if (marca.nicho || marca.habla) l.push(`- Nicho: ${marca.nicho || '?'} · Habla: ${marca.habla || '?'}${marca.voz_studio ? ` · Voz de la marca: ${marca.voz_studio}` : ''}${marca.personaje ? ` · Personaje: ${marca.personaje}` : ''}`);

    const cuenta = leerCuentaPropia(appSupport);
    const videos = cuenta?.videos || [];
    if (videos.length) {
      const a = analizarCuentaPropia(videos, []);
      l.push('', `## Métricas de su cuenta${cuenta.handle ? ` (@${cuenta.handle})` : ''}`);
      l.push(`- ${a.totalVideos} videos · mediana ${fmt(a.medianaVistas)} vistas · guardados ${a.tasaGuardadosMediaPct}% · compartidos ${a.tasaCompartidosMediaPct}%${a.duracionOptimaSeg ? ` · duración que mejor rinde ≈ ${a.duracionOptimaSeg}s` : ''}`);
      if (a.resumenEjecutivo) l.push(`- Resumen: ${a.resumenEjecutivo}`);
      if (a.mejoresFormulas?.length) l.push(`- Fórmulas que mejor rinden: ${a.mejoresFormulas.slice(0, 3).map((f) => `${f.formula} (${f.ratioVsMediana}x)`).join(', ')}`);
      if (a.peoresFormulas?.length) l.push(`- Fórmulas que peor rinden: ${a.peoresFormulas.slice(0, 3).map((f) => `${f.formula} (${f.ratioVsMediana}x)`).join(', ')}`);
      for (const al of (a.alertasFatiga || []).slice(0, 2)) l.push(`- ⚠️ Fatiga: ${al.formula} ${al.motivo || ''}`);
      l.push('- Últimos videos (vistas · guardados · compartidos · duración):');
      for (const v of [...videos].sort((x, y) => String(y.publicadoEn).localeCompare(String(x.publicadoEn))).slice(0, 10)) {
        l.push(`  - «${String(v.titulo || '').slice(0, 70)}» ${fmt(v.vistas)} · ${fmt(v.guardados)} · ${fmt(v.compartidos)} · ${v.duracionSeg || '?'}s${v.publicadoEn ? ` · ${v.publicadoEn.slice(0, 10)}` : ''}`);
      }
    } else {
      l.push('', '## Métricas', '- Todavía no hay videos de TikTok sincronizados (Opciones → Modo Creador → conectar cuenta). Sin ellas, tus opiniones son hipótesis: dilo.');
    }

    const filas = rendimientoPorProduccion(ws, videos);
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

  const preguntarIA = (ws, { model, effort }) => async (texto, etiqueta) => {
    const r = await ejecutarAcp({
      projectId: `lab-${etiqueta}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      model, effort, text: texto, customWorkspacePath: join(ws, 'laboratorio'), promptTimeoutMs: 6 * 60 * 1000
    });
    return r?.chatText || '';
  };

  const responder = (res, fn) => Promise.resolve().then(fn)
    .then((datos) => res.json({ success: true, ...datos }))
    .catch((e) => { if (!res.headersSent) res.status(e.status || 500).json({ success: false, error: e.message }); });

  // ───── conversaciones ─────
  app.get('/api/laboratorio/conversaciones', (req, res) => responder(res, () => ({ conversaciones: listarConversaciones(raiz(req)) })));
  app.post('/api/laboratorio/conversaciones', (req, res) => responder(res, () => ({ conversacion: crearConversacion(raiz(req), String(req.body?.titulo || 'Nueva evaluación').slice(0, 80)) })));
  app.get('/api/laboratorio/conversaciones/:id', (req, res) => responder(res, () => {
    const conversacion = leerConversacion(raiz(req), req.params.id);
    if (!conversacion) throw Object.assign(new Error('Esa conversación ya no existe.'), { status: 404 });
    return { conversacion };
  }));
  app.delete('/api/laboratorio/conversaciones/:id', (req, res) => responder(res, () => ({ eliminado: eliminarConversacion(raiz(req), req.params.id) })));

  // ───── chat con el analista ─────
  app.post('/api/laboratorio/conversaciones/:id/mensaje', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const conv = leerConversacion(ws, req.params.id);
    if (!conv) throw Object.assign(new Error('Esa conversación ya no existe.'), { status: 404 });
    const mensaje = String(req.body?.texto || '').trim();
    if (!mensaje) throw Object.assign(new Error('Escribe tu pregunta.'), { status: 400 });
    const vaultIds = Array.isArray(req.body?.vaultIds) ? req.body.vaultIds : [];
    const prompt = promptAnalista({
      mensaje, historial: historialParaPrompt(conv.mensajes), contexto: await contexto(ws), adjuntos: await adjuntosTexto(ws, vaultIds)
    });
    conv.mensajes.push({ id: nuevoId('m'), rol: 'usuario', texto: mensaje, fecha: new Date().toISOString(), ...(vaultIds.length ? { vaultIds } : {}) });
    if (conv.mensajes.length === 1) conv.titulo = mensaje.slice(0, 70);
    let json = null;
    let crudo = '';
    for (let intento = 0; intento < 2 && !json?.respuesta; intento++) {
      crudo = await preguntarIA(ws, { model: req.body?.model, effort: req.body?.effort || 'medium' })(
        intento ? `${prompt}\n\nIMPORTANTE: tu respuesta anterior no era un JSON válido. Devuelve SOLO el JSON.` : prompt, `chat-${conv.id}`);
      json = extraerJson(crudo);
    }
    const respuesta = {
      id: nuevoId('m'), rol: 'ia', fecha: new Date().toISOString(),
      texto: String(json?.respuesta || crudo || 'No obtuve respuesta de la IA.').trim(),
      confianza: json?.confianza,
      demos: normalizarDemos(json?.demos),
      sugerirCouncil: Boolean(json?.sugerir_council),
      preguntaCouncil: String(json?.pregunta_council || '').trim(),
      decision: normalizarDecision(json?.decision)
    };
    conv.mensajes.push(respuesta);
    guardarConversacion(ws, conv);
    return { conversacion: conv };
  }));

  // ───── council (NDJSON en streaming: un evento por línea) ─────
  app.post('/api/laboratorio/conversaciones/:id/council', async (req, res) => {
    const ws = raiz(req);
    const conv = leerConversacion(ws, req.params.id);
    if (!conv) return res.status(404).json({ success: false, error: 'Esa conversación ya no existe.' });
    const pregunta = String(req.body?.pregunta || '').trim();
    if (!pregunta) return res.status(400).json({ success: false, error: 'Falta la pregunta para el council.' });
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    const enviar = (e) => { if (!res.writableEnded) res.write(`${JSON.stringify(e)}\n`); };
    try {
      const preguntaEnmarcada = enmarcarPregunta({ pregunta, contexto: await contexto(ws), historial: historialParaPrompt(conv.mensajes, 8) });
      const rapida = preguntarIA(ws, { model: req.body?.model, effort: 'low' });
      const profunda = preguntarIA(ws, { model: req.body?.model, effort: req.body?.effort || 'medium' });
      const council = await correrCouncil({
        preguntaEnmarcada,
        preguntar: (texto, etiqueta) => (etiqueta === 'presidente' ? profunda : rapida)(texto, `council-${etiqueta}`),
        extraerJson,
        onEvento: enviar
      });
      const v = council.veredicto;
      const archivo = join(carpetaVault(ws, 'council'), `council-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${slugArchivo(pregunta)}.md`);
      writeFileSync(archivo, transcriptCouncil(council, pregunta), 'utf8');
      const item = agregarAlVault(ws, {
        tipo: 'council', titulo: `Council: ${pregunta.slice(0, 80)}`, descripcion: String(v.primer_paso || '').slice(0, 300),
        resumen: String(v.recomendacion || '').slice(0, 600), archivo, conversacionId: conv.id
      });
      conv.mensajes.push({ id: nuevoId('m'), rol: 'usuario', texto: `🏛️ Al council: ${pregunta}`, fecha: new Date().toISOString() });
      conv.mensajes.push({
        id: nuevoId('m'), rol: 'council', fecha: new Date().toISOString(), texto: String(v.recomendacion || ''),
        council: { asesores: council.asesores, mapaAnonimo: council.mapaAnonimo, revisiones: council.revisiones, fallidos: council.fallidos, veredicto: v, vaultId: item.id },
        demos: normalizarDemos(v.demos), decision: normalizarDecision(v.decision)
      });
      guardarConversacion(ws, conv);
      enviar({ fase: 'listo', conversacion: conv });
    } catch (e) {
      enviar({ fase: 'error', error: e.message });
    } finally {
      res.end();
    }
  });

  // ───── demos → vault ─────
  app.post('/api/laboratorio/demos', (req, res) => responder(res, async () => {
    const ws = raiz(req);
    const [demo] = normalizarDemos([req.body?.demo]);
    if (!demo) throw Object.assign(new Error('Demo inválida.'), { status: 400 });
    const conversacionId = String(req.body?.conversacionId || '');
    const marca = `${Date.now().toString(36)}-${slugArchivo(demo.titulo)}`;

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
  }));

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
}
