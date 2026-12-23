// The accounts video AI can spend: Google accounts of Flow (credits, read from Flow itself) and Gemini API keys (the
// money the user sets for each). Decides who pays each clip and keeps the ledger. Keys stay in TRAMA's data folder with
// owner-only permissions and never reach the interface, a prompt or a project.
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MODELOS, MODELO_FLOW, PLANES, RESOLUCIONES, SEGUNDOS, clipDeFlow, costeDe, modeloConocido, redondear, segundosQueAlcanzan } from './costos.mjs';

const AJUSTES = { modelo: 'auto', preferir: 'flow', resolucion: '720p', topeCreditosVideo: 120, topeUsdVideo: 3 };
const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
const DESCANSO_CREDITOS = 3 * 60 * MINUTO;
const PAUSA_FLOW = 6 * 60 * MINUTO;
const MAX_GASTOS = 3000;
const clonar = (v) => JSON.parse(JSON.stringify(v));
const enmascarar = (v) => `${v.slice(0, 4)}••••${v.slice(-4)}`;

export class GestorCuentasOmni {
  constructor(appSupport, { ahora = Date.now } = {}) {
    this.archivo = join(appSupport, 'data', 'omni', 'cuentas.json');
    this.ahora = ahora;
  }

  leer() {
    let d = null;
    if (existsSync(this.archivo)) {
      try { d = JSON.parse(readFileSync(this.archivo, 'utf8')); }
      catch { try { renameSync(this.archivo, `${this.archivo}.danado-${Date.now()}`); } catch {} }
    }
    return { cuentas: d?.cuentas || [], gastos: d?.gastos || [], pausaFlow: d?.pausaFlow || null, ajustes: { ...AJUSTES, ...(d?.ajustes || {}) } };
  }

  guardar(d) {
    mkdirSync(dirname(this.archivo), { recursive: true });
    const tmp = `${this.archivo}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(d, null, 2), { mode: 0o600 });
    try { chmodSync(tmp, 0o600); } catch {}
    renameSync(tmp, this.archivo);
  }

  cambiar(id, fn) {
    const d = this.leer();
    const c = d.cuentas.find((x) => x.id === id);
    if (!c) throw new Error('Esa cuenta ya no está.');
    fn(c, d);
    this.guardar(d);
    return c;
  }

  sumar(cuenta) {
    const d = this.leer();
    if (d.cuentas.some((c) => (cuenta.clave ? c.clave === cuenta.clave : c.tipo === 'flow' && c.correo && c.correo === cuenta.correo))) throw new Error('Esa cuenta ya está agregada.');
    const nueva = { id: `${cuenta.tipo}-${randomBytes(4).toString('hex')}`, activa: true, descansa: null, creada: this.ahora(), usada: 0, ...cuenta };
    d.cuentas.push(nueva);
    this.guardar(d);
    return clonar(nueva);
  }

  /**
   * A Google account for Flow. Its browser profile lives in TRAMA's data folder, named after the account id. Whose it is and
   * its plan are read in Flow once the user signs in; until then there is only one waiting.
   */
  agregarFlow({ correo = '', plan = 'gratis' } = {}) {
    if (!correo) return clonar(this.leer().cuentas.find((c) => c.tipo === 'flow' && !c.correo) || null) || this.sumar({ tipo: 'flow', correo: null, nombre: 'Cuenta nueva', plan, saldo: null, sesion: 'falta-leer' });
    const limpio = String(correo).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio)) throw new Error('Escribe el correo de la cuenta de Google.');
    if (!PLANES[plan]) throw new Error(`Plan desconocido. Usa: ${Object.keys(PLANES).join(', ')}.`);
    return this.sumar({ tipo: 'flow', correo: limpio, nombre: limpio, plan, saldo: null, sesion: 'falta-leer' });
  }

  agregarApi({ clave = '', nombre = '', presupuestoUsd = 0 } = {}) {
    const limpia = String(clave).trim();
    if (!/^[\w.-]{16,200}$/.test(limpia)) throw new Error('La clave de API no parece completa.');
    const previas = this.leer().cuentas.filter((c) => c.tipo === 'api').length;
    return this.sumar({ tipo: 'api', clave: limpia, nombre: String(nombre).trim().slice(0, 60) || `API ${previas + 1}`, presupuestoUsd: this.dinero(presupuestoUsd), gastadoUsd: 0 });
  }

  dinero(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 100000) throw new Error('El presupuesto en USD debe ser un número de 0 en adelante.');
    return redondear(n, 2);
  }

  claveDe(id) { return this.leer().cuentas.find((c) => c.id === id)?.clave || null; }
  cuenta(id) { return this.leer().cuentas.find((c) => c.id === id) || null; }
  activar(id, activa) { return this.cambiar(id, (c) => { c.activa = Boolean(activa); }); }
  eliminar(id) { const d = this.leer(); d.cuentas = d.cuentas.filter((c) => c.id !== id); this.guardar(d); }

  editar(id, { nombre, plan, presupuestoUsd } = {}) {
    return this.cambiar(id, (c) => {
      if (nombre !== undefined && String(nombre).trim()) c.nombre = String(nombre).trim().slice(0, 60);
      if (plan !== undefined) { if (!PLANES[plan]) throw new Error('Plan desconocido.'); c.plan = plan; }
      // A new budget is what is left from now on: the money already spent stays in the ledger.
      if (presupuestoUsd !== undefined) { c.presupuestoUsd = this.dinero(presupuestoUsd); c.gastadoUsd = 0; if (c.descansa?.motivo === 'saldo') c.descansa = null; }
    });
  }

  ajustar(cambios = {}) {
    const d = this.leer();
    const a = d.ajustes;
    if (cambios.modelo !== undefined) a.modelo = String(cambios.modelo || 'auto').trim().slice(0, 60);
    if (cambios.preferir !== undefined) { if (!['flow', 'api'].includes(cambios.preferir)) throw new Error('«preferir» es flow o api.'); a.preferir = cambios.preferir; }
    if (cambios.resolucion !== undefined) { if (!RESOLUCIONES.includes(cambios.resolucion)) throw new Error(`La resolución es una de: ${RESOLUCIONES.join(', ')}.`); a.resolucion = cambios.resolucion; }
    for (const k of ['topeCreditosVideo', 'topeUsdVideo']) {
      if (cambios[k] === undefined) continue;
      const n = Number(cambios[k]);
      if (!Number.isFinite(n) || n < 0) throw new Error('El tope por video debe ser un número de 0 en adelante.');
      a[k] = n;
    }
    this.guardar(d);
    return clonar(a);
  }

  anotarSaldo(id, { creditos, renueva = null, correo = null, plan = null }) {
    return this.cambiar(id, (c) => {
      if (correo && !c.correo) Object.assign(c, { correo, nombre: correo });
      if (PLANES[plan] && !(plan === 'ultra' && c.plan === 'ultra-max')) c.plan = plan;
      c.saldo = { creditos: Math.max(0, Math.round(Number(creditos) || 0)), renueva, leido: this.ahora() };
      c.sesion = 'lista';
      if (c.descansa?.motivo === 'saldo' && c.saldo.creditos >= SEGUNDOS.min) c.descansa = null;
    });
  }

  /** The video models Flow showed in this account, and the project TRAMA works in. */
  anotarModelos(id, lista, proyecto = null) {
    return this.cambiar(id, (c) => {
      if (lista?.length) c.modelos = { lista: lista.map((m) => ({ ...m, nombre: modeloConocido(m.nombre)?.nombre || m.nombre })), leido: this.ahora() };
      if (proyecto) c.proyectoFlow = proyecto;
    });
  }

  /** The models an account can use: those read in Flow or, until then, the ones Google documents. */
  modelosDe(c) { return c.tipo === 'api' ? [{ nombre: MODELO_FLOW }] : c.modelos?.lista?.length ? c.modelos.lista : MODELOS; }

  // What an account would make and pay with one of its models: { modelo, segundos, coste } or { no }.
  clip(c, modelo, pedido) {
    if (c.tipo === 'api') {
      const coste = costeDe('api', pedido);
      return coste ? { modelo: modelo.nombre, segundos: Math.ceil(pedido.segundos), coste } : { no: `la API no hace ${pedido.resolucion}` };
    }
    const r = clipDeFlow(modelo, { ...pedido, plan: c.plan });
    return r.no ? r : { modelo: modelo.nombre, segundos: r.segundos, coste: { creditos: r.creditos, usd: 0 } };
  }

  sinSesion(id) { return this.cambiar(id, (c) => { c.sesion = 'cerrada'; }); }

  /** The source said there is no balance left: rest until it renews. */
  agotada(id, hasta = null) {
    return this.cambiar(id, (c) => {
      const t = this.ahora();
      const renueva = c.saldo?.renueva > t ? c.saldo.renueva : null;
      // An API key whose prepaid money is gone does not come back by itself: the user tops it up.
      c.descansa = { motivo: 'saldo', hasta: hasta || (c.tipo === 'api' ? null : Math.min(renueva || t + DESCANSO_CREDITOS, t + DIA)) };
    });
  }

  descansar(id, hasta, motivo = 'limite') { return this.cambiar(id, (c) => { c.descansa = { motivo, hasta }; }); }

  /** Google noticed something it did not like. Every Flow account stops: insisting from another one is what gets them closed. */
  pausarFlow(aviso) { const d = this.leer(); d.pausaFlow = { aviso: String(aviso || '').slice(0, 300), hasta: this.ahora() + PAUSA_FLOW }; this.guardar(d); }
  reanudarFlow() { const d = this.leer(); d.pausaFlow = null; this.guardar(d); }

  // Credits of the last reading, or null when unknown: never read, or already renewed since then.
  creditosDe(c) { return !c.saldo || (c.saldo.renueva && c.saldo.renueva <= this.ahora()) ? null : c.saldo.creditos; }

  /**
   * Who makes a clip, with which model and at what cost: { cuenta, modelo, segundos, coste } or { cuenta: null, motivo, vuelve }.
   * The model asked for is respected unless no account could do that clip with it (Veo does not retouch); without one, it
   * is the known model that spends less.
   * Among Flow accounts: the one whose credits expire first, then the one that is left with less, so nothing is wasted.
   * `reservado`: what each account already owes to the clips being made. `cabe`: the limit of the video for that cost.
   */
  elegir({ modelo = null, ...pedido }, { probadas = [], fuente = null, reservado = {}, cabe = null } = {}) {
    const d = this.leer();
    const t = this.ahora();
    const usables = d.cuentas.filter((c) => c.activa && !probadas.includes(c.id) && (!fuente || c.tipo === fuente));
    if (!usables.length) return { cuenta: null, vuelve: null, motivo: probadas.length ? 'Ninguna otra cuenta puede hacerlo.' : 'No hay cuentas de Google Flow conectadas. Agrégalas en Opciones → Google Flow.' };
    const pausado = d.pausaFlow && d.pausaFlow.hasta > t;
    const p = { ...pedido, resolucion: pedido.resolucion || '720p' };
    const deseado = modelo && d.cuentas.some((c) => c.activa && this.modelosDe(c).some((m) => m.nombre === modelo && !this.clip(c, m, p).no)) ? modelo : null;
    const trabas = new Map();
    const vuelven = [];
    let tope = null;
    const puede = (c) => {
      const no = (m, cuando = null) => { trabas.set(m, (trabas.get(m) || 0) + 1); if (cuando) vuelven.push(cuando); return null; };
      const clips = this.modelosDe(c).filter((m) => (deseado ? m.nombre === deseado : modeloConocido(m.nombre))).map((m) => this.clip(c, m, p));
      if (!clips.length) return no(`${c.tipo === 'api' ? 'la API' : 'la cuenta'} no tiene ${deseado || 'un modelo conocido'}`);
      const hechos = clips.filter((x) => !x.no).sort((a, b) => a.coste.creditos - b.coste.creditos);
      if (!hechos.length) return no([...new Set(clips.map((x) => x.no))].join(', '));
      if (c.tipo === 'flow') {
        if (!c.correo) return no('falta entrar en la cuenta nueva');
        if (pausado) return no('Flow está en pausa: Google avisó de actividad inusual', d.pausaFlow.hasta);
        if (c.sesion === 'cerrada') return no('hay que volver a iniciar sesión en Flow');
      }
      if (c.descansa && (!c.descansa.hasta || c.descansa.hasta > t)) return no(c.descansa.motivo === 'saldo' ? 'sin créditos' : 'en espera por el límite de Google', c.descansa.hasta);
      const debe = reservado[c.id] || { creditos: 0, usd: 0 };
      const leidos = this.creditosDe(c);
      let queda = c.tipo === 'api' ? redondear(c.presupuestoUsd - c.gastadoUsd - debe.usd) : leidos === null ? null : leidos - debe.creditos;
      let clip = hechos.find((x) => queda === null || queda >= (c.tipo === 'api' ? x.coste.usd : x.coste.creditos));
      // Flow gives credits every day: a low balance of yesterday is unknown today, and the job reads it before sending.
      if (!clip && c.tipo === 'flow' && t - c.saldo.leido > DIA) { [clip] = hechos; queda = null; }
      if (!clip) return no(c.tipo === 'api' ? 'sin presupuesto en USD' : 'sin créditos suficientes', c.saldo?.renueva > t ? c.saldo.renueva : null);
      const video = cabe?.(clip.coste);
      if (video && !video.cabe) { tope = video.motivo; return null; }
      return { cuenta: clonar(c), ...clip, queda, caduca: c.saldo?.renueva > t ? c.saldo.renueva : Infinity };
    };
    const lista = usables.map(puede).filter(Boolean).sort((a, b) =>
      (a.cuenta.tipo === d.ajustes.preferir ? 0 : 1) - (b.cuenta.tipo === d.ajustes.preferir ? 0 : 1)
      || (a.modelo === b.modelo ? 0 : a.coste.creditos - b.coste.creditos)
      || (a.queda === null ? 1 : 0) - (b.queda === null ? 1 : 0)
      || (a.caduca === b.caduca ? 0 : a.caduca - b.caduca)
      || (a.queda ?? 0) - (b.queda ?? 0));
    if (lista.length) { const { cuenta, modelo: m, segundos, coste } = lista[0]; return { cuenta, modelo: m, segundos, coste }; }
    const motivo = trabas.size ? `Ninguna cuenta puede ahora: ${[...trabas].map(([m, n]) => (n > 1 ? `${m} (${n})` : m)).join('; ')}.` : '';
    return { cuenta: null, tope, vuelve: vuelven.length ? Math.min(...vuelven) : null, motivo: [tope, motivo].filter(Boolean).join(' ') };
  }

  /** Writes down a paid clip, also when its account was removed meanwhile. `saldo`: the balance read afterwards in Flow. */
  cobrar(id, coste, { proyecto = '', plano = null, segundos = 0, resolucion = '720p', tarea = 'generar', modelo = null, saldo = null } = {}) {
    const d = this.leer();
    const c = d.cuentas.find((x) => x.id === id);
    if (c) {
      c.usada = this.ahora();
      if (c.tipo === 'api') c.gastadoUsd = redondear((c.gastadoUsd || 0) + coste.usd);
      else if (saldo) c.saldo = { ...saldo, leido: this.ahora() };
      else if (c.saldo) c.saldo.creditos = Math.max(0, c.saldo.creditos - coste.creditos);
    }
    d.gastos.push({ cuando: this.ahora(), cuenta: id, proyecto, plano, segundos, resolucion, tarea, modelo, ...coste });
    d.gastos = d.gastos.slice(-MAX_GASTOS);
    this.guardar(d);
  }

  gastadoEn(proyecto) {
    return this.leer().gastos.filter((g) => g.proyecto === proyecto).reduce((s, g) => ({ creditos: s.creditos + g.creditos, usd: redondear(s.usd + g.usd) }), { creditos: 0, usd: 0 });
  }

  /** The limit the user set for each video: the director cannot go over it by itself. `enCurso`: clips asked and not paid yet. */
  cabeEnVideo(proyecto, coste, enCurso = { creditos: 0, usd: 0 }) {
    const { ajustes } = this.leer();
    const g = this.gastadoEn(proyecto);
    const [va, pide, tope, u] = coste.usd ? [redondear(g.usd + enCurso.usd), coste.usd, ajustes.topeUsdVideo, 'USD'] : [g.creditos + enCurso.creditos, coste.creditos, ajustes.topeCreditosVideo, 'créditos'];
    if (va + pide <= tope + 1e-9) return { cabe: true };
    return { cabe: false, motivo: `Este video ya lleva ${va} ${u} en Omni, este clip pide ${pide} y el tope por video es ${tope}. El usuario puede subirlo en Opciones → Google Flow.` };
  }

  /** The models of all the accounts, with how many clips of 8 s the credits pay for. Known ones first. */
  modelos(d = this.leer()) {
    const activas = d.cuentas.filter((c) => c.activa);
    const todos = new Map();
    for (const c of activas.length ? activas : [{ tipo: 'flow', plan: 'gratis' }]) for (const m of this.modelosDe(c)) {
      const x = todos.get(m.nombre) || { nombre: m.nombre, detalle: modeloConocido(m.nombre)?.detalle || '', retoca: Boolean(modeloConocido(m.nombre)?.retoca), clips: 0 };
      if (c.tipo === 'flow') {
        const clip = clipDeFlow(m, { segundos: 8, plan: c.plan });
        if (!x.detalle && !clip.no) x.detalle = `${clip.creditos} créditos por clip de ${clip.segundos} s`;
        if (clip.creditos > 0) x.clips += Math.floor((this.creditosDe(c) || 0) / clip.creditos);
      }
      todos.set(m.nombre, x);
    }
    const orden = (m) => { const i = MODELOS.findIndex((x) => x.nombre === m.nombre); return i < 0 ? MODELOS.length : i; };
    return [...todos.values()].sort((a, b) => orden(a) - orden(b));
  }

  /** What the interface and the AI see: no keys. */
  resumen() {
    const d = this.leer();
    const t = this.ahora();
    const inicioDia = new Date(t); inicioDia.setHours(0, 0, 0, 0);
    const cuentas = d.cuentas.map(({ clave, modelos, proyectoFlow, ...c }) => ({
      ...c,
      ...(c.tipo === 'flow' ? { modelos: modelos?.lista?.map((m) => m.nombre) || null } : {}),
      ...(clave ? { muestra: enmascarar(clave), quedaUsd: Math.max(0, redondear(c.presupuestoUsd - c.gastadoUsd)) } : { creditos: this.creditosDe(c), planNombre: PLANES[c.plan]?.nombre || c.plan }),
      descansa: c.descansa && (!c.descansa.hasta || c.descansa.hasta > t) ? c.descansa : null
    }));
    const activas = cuentas.filter((c) => c.activa);
    const flow = activas.filter((c) => c.tipo === 'flow');
    const total = {
      creditos: flow.reduce((s, c) => s + (c.creditos || 0), 0),
      sinLeer: flow.filter((c) => c.creditos === null).length,
      usd: redondear(activas.filter((c) => c.tipo === 'api').reduce((s, c) => s + c.quedaUsd, 0))
    };
    const hoy = d.gastos.filter((g) => g.cuando >= inicioDia.getTime());
    return {
      cuentas, modelos: this.modelos(d), ajustes: clonar(d.ajustes), pausaFlow: d.pausaFlow && d.pausaFlow.hasta > t ? d.pausaFlow : null,
      total: { ...total, segundos: segundosQueAlcanzan(total) },
      hoy: { clips: hoy.length, creditos: hoy.reduce((s, g) => s + g.creditos, 0), usd: redondear(hoy.reduce((s, g) => s + g.usd, 0)) }
    };
  }
}
