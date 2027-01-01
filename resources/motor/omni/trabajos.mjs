// The queue of Omni clips. It checks each request before spending, gives it to the account that can pay, moves on when
// a balance runs out, and leaves the result in the project's material ready for the montage: shots that cannot be filmed
// (G04.mp4) and filmed takes retouched into a new file (T04_a_omni.mp4) that keeps the real voice.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { registrarEnIndice } from '../escena-digital/render.mjs';
import { hayFfmpeg, probar } from '../ffmpeg.mjs';
import { ffmpegBin } from '../medicion.mjs';
import { materialDeIndice } from '../montaje-material/plan.mjs';
import { generarConApi, mimeDe } from './api.mjs';
import { FORMATOS, RESOLUCIONES, SEGUNDOS, redondear, resolverModelo } from './costos.mjs';
import { ErrorOmni } from './errores.mjs';

const exec = promisify(execFile);
const ff = (args) => exec(ffmpegBin(), ['-nostdin', '-v', 'error', '-y', ...args], { maxBuffer: 16 * 1024 * 1024 });
// Flow works on one page at a time; the API can take two clips.
const CARRILES = { flow: 1, api: 2 };
const TERMINADO = new Set(['lista', 'error']);
const MAX_GUARDADOS = 200;
const dos = (n) => String(n).padStart(2, '0');
const duracionDe = (ruta) => Number(probar(ruta).format?.duration) || 0;

/** A file of the project, following links: nothing else of the computer can be sent to Google. */
function delProyecto(proyecto, archivo, tipo) {
  const ruta = isAbsolute(String(archivo)) ? String(archivo) : join(proyecto, String(archivo));
  const dentro = (r) => r.startsWith(realpathSync(proyecto) + sep);
  if (!existsSync(ruta)) {
    if (!resolve(ruta).startsWith(resolve(proyecto) + sep)) throw new Error(`«${archivo}» tiene que estar dentro del proyecto.`);
    throw new Error(`No existe «${archivo}» en el proyecto.`);
  }
  const real = realpathSync(ruta);
  if (!dentro(real)) throw new Error(`«${archivo}» tiene que estar dentro del proyecto. Cópialo primero a fuentes/.`);
  if (!mimeDe(real)?.startsWith(`${tipo}/`)) throw new Error(`«${archivo}» no es ${tipo === 'image' ? 'una imagen (.png, .jpg o .webp)' : 'un video (.mp4, .mov o .webm)'}.`);
  return real;
}

const apartado = (carpeta) => join(carpeta, carpeta.endsWith('omni') ? 'versiones' : 'omni');

/** The clip is written, and older versions are moved, only inside the project: through a link that would touch other files. */
function carpetaPropia(proyecto, salida) {
  const raiz = realpathSync(proyecto) + sep;
  const carpeta = dirname(salida);
  for (const r of [dirname(carpeta), carpeta, apartado(carpeta), join('material', 'indice.md')]) {
    if (r !== '.' && existsSync(join(proyecto, r)) && !realpathSync(join(proyecto, r)).startsWith(raiz)) throw new Error(`«${r}» es un enlace a otra carpeta. Omni solo escribe dentro del proyecto.`);
  }
}

/** The file that already has that name, as it is written on disk: a Mac does not tell T04_a from t04_A. */
function enDisco(proyecto, salida) {
  const carpeta = join(proyecto, dirname(salida));
  const igual = existsSync(carpeta) && readdirSync(carpeta).find((f) => f.toLowerCase() === basename(salida).toLowerCase());
  return igual ? `${dirname(salida)}/${igual}` : null;
}

export class ColaOmni {
  constructor({ cuentas, flow, api = generarConApi, carpeta, ahora = Date.now, herramientas = hayFfmpeg, retomar = true }) {
    Object.assign(this, { cuentas, flow, api, ahora, herramientas });
    this.archivo = join(carpeta, 'data', 'omni', 'trabajos.json');
    this.oyentes = new Set();
    this.trabajos = [];
    try { this.trabajos = JSON.parse(readFileSync(this.archivo, 'utf8')); } catch {}
    // The clips under way belong to the studio that is running: a process that only imports the server does not close them.
    if (!retomar) return;
    const abiertos = this.trabajos.filter((t) => !TERMINADO.has(t.estado));
    if (!abiertos.length) return;
    try { for (const t of abiertos) this.interrumpido(t); this.avisar(); } catch (e) { console.error(`[Omni] No se pudo cerrar la cuenta de los clips a medias: ${e.message}`); }
  }

  // TRAMA closed with this clip on its way. What was already sent may have been charged, so it counts as spent.
  interrumpido(t) {
    const fin = (motivo, error) => Object.assign(t, { estado: 'error', paso: null, motivo, error });
    if (t.estado === 'en-fila' || ['preparando', 'permiso'].includes(t.paso)) return fin('pedido', 'TRAMA se cerró antes de empezar este clip. No se gastó nada: pídelo otra vez.');
    if (t.paso === 'guardando') return fin('incierto', 'TRAMA se cerró al guardar este clip, que ya está pagado. Si lo hizo Flow, bájalo de ahí en vez de repetirlo.');
    this.cuentas.cobrar(t.cuentaId, t.coste, t);
    return fin('incierto', 'TRAMA se cerró mientras se hacía este clip. Puede haberse cobrado: míralo en Flow antes de repetirlo.');
  }

  publico({ interno, ...t }) { return structuredClone(t); }
  trabajo(id) { const t = this.trabajos.find((x) => x.id === id); return t ? this.publico(t) : null; }
  listar(proyecto = null) { return this.trabajos.filter((t) => !proyecto || t.proyecto === proyecto).map((t) => this.publico(t)).reverse(); }

  avisar() {
    this.trabajos = this.trabajos.slice(-MAX_GUARDADOS);
    mkdirSync(dirname(this.archivo), { recursive: true });
    writeFileSync(`${this.archivo}.tmp`, JSON.stringify(this.trabajos.map((t) => this.publico(t)), null, 1));
    renameSync(`${this.archivo}.tmp`, this.archivo);
    for (const f of [...this.oyentes]) f();
  }

  /** Resolves when the clip ends or after `ms`, with its state at that moment. */
  esperar(id, ms = 40_000) {
    return new Promise((ok) => {
      const listo = () => { const t = this.trabajo(id); if (t && !TERMINADO.has(t.estado)) return; acabar(); };
      const acabar = () => { clearTimeout(reloj); this.oyentes.delete(listo); ok(this.trabajo(id)); };
      const reloj = setTimeout(acabar, ms);
      this.oyentes.add(listo);
      listo();
    });
  }

  // Everything that can be wrong is said here, before anything is spent.
  revisar(p) {
    const proyecto = resolve(String(p.proyecto || ''));
    if (!p.proyecto || !existsSync(proyecto)) throw new Error('Falta la carpeta del proyecto.');
    const prompt = String(p.prompt || '').trim();
    if (!prompt || prompt.length > 6000) throw new Error('Falta el prompt: describe qué se ve y qué pasa (en inglés, hasta 6000 caracteres).');
    if (!this.herramientas()) throw new Error('Falta FFmpeg en este equipo y sin él no se puede guardar el clip. TRAMA lo instala en su primer arranque: ábrelo, instálalo y vuelve a pedirlo. No se gastó nada.');
    const plano = p.plano === undefined || p.plano === null ? null : Number(p.plano);
    if (plano !== null && (!Number.isInteger(plano) || plano < 1 || plano > 999)) throw new Error('«plano» es el número del plano en el guion.');
    const nombre = p.nombre ? String(p.nombre) : null;
    if (nombre && !/^[\w-]{1,60}$/.test(nombre)) throw new Error('«nombre» lleva solo letras, números, guiones y guion bajo.');
    const formato = p.formato || 'vertical';
    if (!FORMATOS[formato]) throw new Error('«formato» es vertical u horizontal.');
    const { ajustes } = this.cuentas.leer();
    const modelos = this.cuentas.modelos();
    // A model asked for this clip must exist; the one in the settings may have been retired by Google.
    const modelo = p.modelo ? resolverModelo(p.modelo, modelos) : modelos.find((m) => m.nombre === ajustes.modelo)?.nombre || null;
    const comun = { proyecto, prompt, plano, formato, modelo };
    if ((p.referencias || []).length > 3) throw new Error('Como mucho 3 imágenes de referencia.');
    const img = (a) => (a ? delProyecto(proyecto, a, 'image') : null);
    if (p.tarea === 'retocar') {
      const video = delProyecto(proyecto, p.video || '', 'video');
      const total = duracionDe(video);
      const desde = Math.max(0, Number(p.desde) || 0);
      const hasta = Math.min(total, p.hasta === undefined || p.hasta === null ? total : Number(p.hasta));
      const dura = redondear(hasta - desde, 2);
      if (!(dura >= SEGUNDOS.min - 0.05 && dura <= SEGUNDOS.max)) throw new Error(`El tramo a retocar dura ${dura} s y Omni acepta de ${SEGUNDOS.min} a ${SEGUNDOS.max} s. Indica «desde» y «hasta» alrededor de lo que se va a usar.`);
      // A take can cover several shots, and the piece that is retouched belongs to one of them.
      const suyos = this.filaDe(proyecto, video)?.planos || [];
      if (plano === null && suyos.length > 1) throw new Error(`Esa toma cubre los planos ${suyos.join(', ')}: di en «plano» para cuál es el retoque.`);
      const base = nombre || `${basename(video, extname(video))}_omni${suyos.length > 1 ? `_p${dos(plano)}` : ''}`;
      // A retouch keeps the size Omni gives an edit: the length and the frame are those of the take.
      return { ...comun, tarea: 'retocar', video, referencias: (p.referencias || []).map(img), desde, segundos: dura, resolucion: '720p', salida: this.destino(proyecto, `material/${base}.mp4`), sonido: p.sonido === 'nuevo' ? 'nuevo' : 'original' };
    }
    if (plano === null && !nombre) throw new Error('Di el «plano» del guion o un «nombre» para el clip.');
    const segundos = Math.max(Number(p.segundos) || 0, Number(p.segundos) > 0 ? SEGUNDOS.min : 0);
    if (!(segundos >= SEGUNDOS.min && segundos <= SEGUNDOS.max)) throw new Error(`Omni hace clips de ${SEGUNDOS.min} a ${SEGUNDOS.max} s.`);
    const resolucion = p.resolucion || ajustes.resolucion;
    if (!RESOLUCIONES.includes(resolucion)) throw new Error(`La resolución es una de: ${RESOLUCIONES.join(', ')}.`);
    if (p.ultimoCuadro && !p.primerCuadro) throw new Error('«ultimoCuadro» necesita también «primerCuadro».');
    if (p.primerCuadro && p.referencias?.length) throw new Error('Usa «primerCuadro» o «referencias», no los dos.');
    if (p.ultimoCuadro && segundos > 10) throw new Error('Con primer y último cuadro el clip dura como mucho 10 s.');
    return { ...comun, tarea: 'generar', segundos: Math.ceil(segundos - 0.001), resolucion, primerCuadro: img(p.primerCuadro), ultimoCuadro: img(p.ultimoCuadro), referencias: (p.referencias || []).map(img), salida: this.destino(proyecto, plano === null ? `recursos/omni/${nombre}.mp4` : `material/${nombre || `G${dos(plano)}`}.mp4`) };
  }

  /** Where the clip goes. Another version of a generated clip can take its place; what the user filmed is never touched. */
  destino(proyecto, salida) {
    carpetaPropia(proyecto, salida);
    const ya = enDisco(proyecto, salida);
    if (ya && !this.generado(proyecto, ya)) throw new Error(`${ya} ya existe y no lo generó TRAMA: el original no se toca. Usa otro «nombre».`);
    return ya || salida;
  }

  /** Whether a file of the project was generated, by its row in the index or, without one, by its name. */
  generado(proyecto, archivo) {
    if (!archivo.startsWith('material')) return true;
    const fila = this.filaDe(proyecto, realpathSync(join(proyecto, archivo)));
    if (fila) return /retocad|digital|\bia\b/.test(fila.tipo);
    return /^G\d{2,3}\.|_omni(_p\d+)?\./i.test(basename(archivo));
  }

  /** The row of a take in material/indice.md. */
  filaDe(proyecto, video) {
    const indice = join(proyecto, 'material', 'indice.md');
    if (!existsSync(indice)) return null;
    const archivo = relative(realpathSync(join(proyecto, 'material')), video);
    return materialDeIndice(readFileSync(indice, 'utf8')).find((m) => m.archivo === archivo) || null;
  }

  // What the other clips on their way still have to pay, for the limit of the video and for the balance of each account.
  sinPagar(filtro) { return this.trabajos.filter((t) => !TERMINADO.has(t.estado) && !t.interno?.pagado && filtro(t)); }

  /** Who can pay this clip now, with what is already promised to others. `t`: the same clip, when it is in the queue. */
  elegir(pedido, t = null) {
    const sumar = (lista) => lista.reduce((s, x) => ({ creditos: s.creditos + x.coste.creditos, usd: redondear(s.usd + x.coste.usd) }), { creditos: 0, usd: 0 });
    const enCurso = sumar(this.sinPagar((x) => x !== t && x.proyecto === pedido.proyecto));
    const reservado = {};
    for (const x of this.sinPagar((o) => o !== t && o.estado === 'generando')) reservado[x.cuentaId] = sumar([x, ...(reservado[x.cuentaId] ? [{ coste: reservado[x.cuentaId] }] : [])]);
    return this.cuentas.elegir(pedido, { probadas: t?.interno.probadas, fuente: t?.interno.fuente, reservado, cabe: (coste) => this.cuentas.cabeEnVideo(pedido.proyecto, coste, enCurso) });
  }

  pedir(p) {
    const pedido = this.revisar(p);
    const eleccion = this.elegir(pedido);
    if (!eleccion.cuenta) throw Object.assign(new Error(eleccion.motivo + (eleccion.vuelve ? ` La primera vuelve ${new Date(eleccion.vuelve).toLocaleString('es', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.` : '')), { vuelve: eleccion.vuelve });
    if (this.trabajos.some((t) => !TERMINADO.has(t.estado) && t.proyecto === pedido.proyecto && t.archivo.toLowerCase() === pedido.salida.toLowerCase())) throw new Error(`Ya se está haciendo ${pedido.salida}. Espéralo con estado_omni.`);
    const t = {
      id: randomBytes(5).toString('hex'), estado: 'en-fila', paso: null, tarea: pedido.tarea, proyecto: pedido.proyecto, plano: pedido.plano, archivo: pedido.salida,
      prompt: pedido.prompt.slice(0, 400), modelo: eleccion.modelo, segundos: pedido.tarea === 'retocar' ? pedido.segundos : eleccion.segundos, resolucion: pedido.resolucion, coste: eleccion.coste, cuenta: null, cuentaId: null, avisos: [], creado: this.ahora(),
      interno: { pedido, probadas: [], fuente: null }
    };
    this.trabajos.push(t);
    this.avisar();
    this.repartir();
    return this.publico(t);
  }

  cancelar(id) {
    const t = this.trabajos.find((x) => x.id === id);
    if (!t || t.estado !== 'en-fila') return false;
    Object.assign(t, { estado: 'error', motivo: 'pedido', error: 'Cancelado antes de empezar. No se gastó nada.' });
    this.avisar();
    return true;
  }

  repartir() {
    const ocupados = (tipo) => this.trabajos.filter((t) => t.estado === 'generando' && t.interno?.tipo === tipo).length;
    for (const t of this.trabajos) {
      if (t.estado !== 'en-fila' || !t.interno) continue;
      const r = this.elegir(t.interno.pedido, t);
      if (!r.cuenta) {
        const { ultimo } = t.interno;
        Object.assign(t, { estado: 'error', motivo: ultimo?.motivo || 'saldo', error: ultimo ? [ultimo.message, r.tope].filter(Boolean).join(' ') : r.motivo, vuelve: r.vuelve });
        this.avisar();
        continue;
      }
      if (ocupados(r.cuenta.tipo) >= CARRILES[r.cuenta.tipo]) continue;
      Object.assign(t, { estado: 'generando', paso: 'preparando', cuenta: r.cuenta.correo || r.cuenta.nombre, cuentaId: r.cuenta.id, coste: r.coste, modelo: r.modelo, segundos: t.tarea === 'retocar' ? t.segundos : r.segundos });
      t.interno.tipo = r.cuenta.tipo;
      this.avisar();
      this.hacer(t, r)
        .catch((e) => Object.assign(t, { estado: 'error', paso: null, motivo: 'incierto', error: `No pude terminar este clip (${e.message}). Míralo en Flow antes de repetirlo.` }))
        .then(() => { this.avisar(); this.repartir(); })
        .catch((e) => console.error(`[Omni] ${e.message}`));
    }
  }

  async hacer(t, { cuenta, coste, modelo }) {
    const { pedido } = t.interno;
    const anotar = (real = coste, saldo = null) => this.cuentas.cobrar(cuenta.id, real, { proyecto: pedido.proyecto, plano: pedido.plano, segundos: t.segundos, resolucion: pedido.resolucion, tarea: pedido.tarea, modelo, saldo });
    const trabajo = mkdtempSync(join(tmpdir(), 'trama-omni-'));
    try {
      const listo = await this.prepararToma(pedido, trabajo);
      const crudo = join(trabajo, 'omni.mp4');
      const alAvanzar = (paso) => { t.paso = paso; this.avisar(); };
      if (cuenta.tipo === 'api') {
        const clave = this.cuentas.claveDe(cuenta.id);
        if (!clave) throw new ErrorOmni('sesion', 'Esa clave de API ya no está en TRAMA.');
        alAvanzar('generando');
        const { usd } = await this.api({ clave, pedido: listo, destino: crudo });
        t.coste = { creditos: 0, usd: usd ?? coste.usd };
        anotar(t.coste);
      } else {
        const r = await this.flow.generar(cuenta, { ...listo, modelo, segundos: t.segundos, topeCreditos: coste.creditos }, { destino: crudo, alAvanzar });
        t.coste = { creditos: r.creditos ?? coste.creditos, usd: 0 };
        anotar(t.coste, r.saldo ? { creditos: r.saldo.creditos, renueva: r.saldo.renueva } : null);
        if (r.proyecto && this.cuentas.cuenta(cuenta.id)) this.cuentas.cambiar(cuenta.id, (c) => { c.proyectoFlow = r.proyecto; });
      }
      t.interno.pagado = true;
      alAvanzar('guardando');
      if (pedido.modelo && pedido.modelo !== modelo) t.avisos.push(`${pedido.modelo} no sirve para este clip: lo hizo ${modelo}.`);
      await this.entregar(t, listo, crudo, trabajo);
      Object.assign(t, { estado: 'lista', paso: null, terminado: this.ahora() });
    } catch (e) {
      const motivo = t.interno.pagado ? 'incierto' : e instanceof ErrorOmni ? e.motivo : 'pedido';
      if (motivo === 'incierto' && !t.interno.pagado) anotar();
      if (!this.seguirConOtra(t, cuenta, motivo, e)) Object.assign(t, { estado: 'error', paso: null, motivo, error: e.message });
    } finally {
      // Windows can still hold a file for a moment: a temporary folder left behind must not hide how the clip ended.
      try { rmSync(trabajo, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    }
  }

  /** Whether the clip goes back to the queue for another account. Only when nothing was spent and it is legitimate to try. */
  seguirConOtra(t, cuenta, motivo, error) {
    const i = t.interno;
    if (['rechazo', 'pedido', 'incierto'].includes(motivo)) return false;
    const sigue = Boolean(this.cuentas.cuenta(cuenta.id)); // the user may have removed it meanwhile
    if (sigue && motivo === 'saldo') this.cuentas.agotada(cuenta.id);
    if (sigue && motivo === 'sesion') this.cuentas.sinSesion(cuenta.id);
    if (sigue && motivo === 'limite') this.cuentas.descansar(cuenta.id, error.hasta || this.ahora() + 30 * 60_000);
    if (motivo === 'inusual') this.cuentas.pausarFlow(error.message);
    i.probadas.push(cuenta.id);
    i.ultimo = error;
    // Flow asked to slow down or its page is not what we expect: another Flow account would be insisting. The API is a
    // different, official door.
    if (cuenta.tipo === 'flow' && !['saldo', 'sesion'].includes(motivo)) i.fuente = 'api';
    Object.assign(t, { estado: 'en-fila', paso: null, cuenta: null, cuentaId: null });
    return true;
  }

  // The piece of the take that is sent: only what will be used, short side at most 1080.
  async prepararToma(pedido, trabajo) {
    if (pedido.tarea !== 'retocar') return pedido;
    const tramo = join(trabajo, `${basename(pedido.video, extname(pedido.video)).replace(/[^\w-]/g, '_')}.mp4`);
    await ff(['-ss', String(pedido.desde), '-i', pedido.video, '-t', String(pedido.segundos), '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='if(gt(iw,ih),-2,min(1080,iw))':'if(gt(iw,ih),min(1080,ih),-2)',format=yuv420p", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', tramo]);
    return { ...pedido, video: tramo };
  }

  async entregar(t, pedido, crudo, trabajo) {
    const { proyecto } = pedido;
    // A take with that name may have arrived while the clip was being made.
    let salida = enDisco(proyecto, pedido.salida) || pedido.salida;
    if (existsSync(join(proyecto, salida)) && !this.generado(proyecto, salida)) {
      salida = pedido.salida.replace(/\.mp4$/, '_omni.mp4');
      t.avisos.push(`Ya había una toma con ese nombre: el clip quedó en ${salida}.`);
    }
    t.archivo = salida;
    const destino = join(proyecto, salida);
    const nombre = basename(salida, '.mp4');
    const guardados = join(proyecto, apartado(dirname(salida)));
    mkdirSync(guardados, { recursive: true });
    let final = crudo;
    if (pedido.tarea === 'retocar') {
      const dura = duracionDe(crudo);
      if (Math.abs(dura - pedido.segundos) > 0.35) t.avisos.push(`El retoque dura ${dura.toFixed(1)} s y la toma ${pedido.segundos} s: revisa que la voz coincida con la boca.`);
      if (pedido.sonido === 'original' && probar(pedido.video).streams.some((s) => s.codec_type === 'audio')) {
        final = join(trabajo, 'con-voz.mp4');
        await ff(['-i', crudo, '-i', pedido.video, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'copy', '-t', String(Math.max(dura, pedido.segundos)), '-movflags', '+faststart', final]);
      }
    }
    // A clip was paid for: the previous version is kept aside, never overwritten.
    if (existsSync(destino)) {
      const previas = readdirSync(guardados).filter((f) => f.toLowerCase().startsWith(`${nombre}_v`.toLowerCase())).map((f) => Number(f.slice(nombre.length).match(/^_v(\d+)\.mp4$/i)?.[1]) || 0);
      renameSync(destino, join(guardados, `${nombre}_v${Math.max(0, ...previas) + 1}.mp4`));
    }
    const junto = `${destino}.${process.pid}.tmp`;
    copyFileSync(final, junto);
    renameSync(junto, destino);
    const total = duracionDe(destino);
    t.duracion = redondear(total, 2);
    t.hoja = join(relative(proyecto, guardados), `${nombre}_vista.jpg`);
    await ff(['-i', destino, '-vf', `fps=${(4 / Math.max(total, 0.5)).toFixed(4)},scale=360:-2,tile=4x1:padding=6:color=gray`, '-frames:v', '1', '-q:v', '3', join(proyecto, t.hoja)]).catch(() => { t.hoja = null; });

    const archivo = basename(destino);
    if (pedido.tarea === 'generar') {
      if (pedido.plano !== null) registrarEnIndice(proyecto, { archivo, tipo: 'plano IA', id: `G${dos(pedido.plano)}`, planos: pedido.plano, nota: `${t.modelo}: ${pedido.prompt.slice(0, 160)}` });
      return;
    }
    const fila = this.filaDe(proyecto, t.interno.pedido.video);
    const planos = pedido.plano !== null ? [pedido.plano] : fila?.planos || [];
    if (planos.length) registrarEnIndice(proyecto, { archivo, tipo: 'rodaje retocado', id: fila?.toma || nombre.match(/^T\d{2}/i)?.[0].toUpperCase() || `G${dos(planos[0])}`, planos: planos.join(', '), nota: `${t.modelo} sobre ${basename(t.interno.pedido.video)}: ${pedido.prompt.slice(0, 140)}` });
  }
}
