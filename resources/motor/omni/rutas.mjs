// The studio's side of Google Flow and its optional API: accounts, models, balance, limits and clips. Every answer carries the whole state, without keys.
import { probarClave as probarClaveApi } from './api.mjs';
import { GestorCuentasOmni } from './cuentas.mjs';
import { NavegadorFlow } from './flow.mjs';
import { ColaOmni } from './trabajos.mjs';

const ESPERA_MAX = 45;
const DIA = 86_400_000; // how often the models of an account are read again by themselves

export function registrarOmni(app, { appSupport, flow = new NavegadorFlow(appSupport), probarClave = probarClaveApi, api, retomar = true } = {}) {
  const cuentas = new GestorCuentasOmni(appSupport);
  const cola = new ColaOmni({ cuentas, flow, carpeta: appSupport, retomar, ...(api ? { api } : {}) });
  const estado = (proyecto = null) => ({
    ...cuentas.resumen(),
    trabajos: cola.listar(proyecto).slice(0, 20),
    ...(proyecto ? { gastado: cuentas.gastadoEn(proyecto) } : {})
  });
  const flowDe = (id) => {
    const c = cuentas.cuenta(id);
    if (c?.tipo !== 'flow') throw new Error('Esa cuenta de Flow ya no está.');
    return c;
  };
  // Reads the balance, the plan and whose account it is on Flow's own page. If the window belongs to an account that is already
  // here it says so and writes nothing. Returns { aviso } when the models could not be read.
  const leerSaldo = async (c, { conModelos = !(c.modelos?.leido > Date.now() - DIA) } = {}) => {
    if (flow.ocupado) throw new Error('Flow está ocupado con otra tarea. Prueba en un momento.');
    try {
      const s = await flow.leerSaldo(c, { conModelos });
      if (!c.correo && !s.correo) throw new Error('Entraste en Flow, pero no pude leer qué cuenta es. Déjalo en su página principal y pulsa «Abrir Flow» para volver a intentarlo.');
      if (!c.correo && s.correo && cuentas.leer().cuentas.some((x) => x.tipo === 'flow' && x.correo === s.correo)) {
        cuentas.eliminar(c.id);
        await flow.olvidar(c.id);
        throw new Error(`${s.correo} ya estaba agregada. Para sumar otra, pulsa «Agregar cuenta» y entra con un correo distinto.`);
      }
      if (c.correo && s.correo && s.correo !== c.correo) throw new Error(`En la ventana de ${c.correo} entraste con ${s.correo}. Cierra esa sesión en la ventana y entra con ${c.correo}, o elimina esta cuenta y agrega la otra.`);
      cuentas.anotarSaldo(c.id, s);
      if (s.modelos?.length || s.proyecto) cuentas.anotarModelos(c.id, s.modelos, s.proyecto);
      if (s.avisoModelos) console.warn(`[Flow] ${s.avisoModelos}`);
      return s.avisoModelos ? { aviso: `No pude leer qué modelos tiene la cuenta. ${s.avisoModelos}` } : {};
    } catch (e) {
      if (e.motivo === 'sesion') cuentas.sinSesion(c.id);
      throw e;
    }
  };
  const ruta = (fn) => async (req, res) => {
    try { res.json({ success: true, ...(await fn(req)) }); }
    catch (e) { res.json({ success: false, error: e.message, ...estado() }); }
  };
  const espera = (v) => Math.min(ESPERA_MAX, Math.max(0, Number(v) || 0)) * 1000;

  app.get('/api/omni', ruta((req) => estado(req.query.proyecto || null)));
  app.post('/api/omni/cuentas', ruta(async ({ body = {} }) => {
    if (body.tipo === 'api') {
      if (!(Number(body.presupuestoUsd) > 0)) throw new Error('Escribe cuánto puede gastar TRAMA con esta clave, en USD: Google no deja leer ese saldo.');
      const prueba = await probarClave(String(body.clave || '').trim());
      if (!prueba.ok) throw new Error(prueba.error);
      cuentas.agregarApi(body);
      return estado();
    }
    const c = cuentas.agregarFlow(body);
    await flow.asegurar(c, { alFrente: true });
    return { ...estado(), abierta: c.id };
  }));
  app.post('/api/omni/cuentas/:id', ruta(({ params, body = {} }) => {
    if (body.activa !== undefined) cuentas.activar(params.id, body.activa);
    cuentas.editar(params.id, body);
    return estado();
  }));
  app.delete('/api/omni/cuentas/:id', ruta(async ({ params }) => {
    const c = cuentas.cuenta(params.id);
    if (c?.tipo === 'flow' && flow.ocupado) throw new Error('Flow está haciendo un clip. Espera a que termine para eliminar la cuenta.');
    cuentas.eliminar(params.id);
    if (c?.tipo === 'flow') await flow.olvidar(c.id);
    return estado();
  }));
  app.post('/api/omni/cuentas/:id/abrir', ruta(async ({ params }) => { await flow.asegurar(flowDe(params.id), { alFrente: true }); return { ...estado(), abierta: params.id }; }));
  // The interface asks every few seconds while the user signs in; the page is not touched until they are in.
  app.get('/api/omni/cuentas/:id/conexion', ruta(async ({ params }) => {
    const c = flowDe(params.id);
    const dentro = await flow.conSesion(c);
    if (!dentro || flow.ocupado) return { ...estado(), conexion: dentro === null ? 'cerrada' : 'esperando' };
    const leido = await leerSaldo(c);
    return { ...estado(), ...leido, conexion: 'lista' };
  }));
  app.post('/api/omni/cuentas/:id/saldo', ruta(async ({ params }) => { const leido = await leerSaldo(flowDe(params.id), { conModelos: true }); return { ...estado(), ...leido }; }));
  app.post('/api/omni/ajustes', ruta(({ body }) => { cuentas.ajustar(body || {}); return estado(); }));
  app.post('/api/omni/reanudar', ruta(() => { cuentas.reanudarFlow(); return estado(); }));

  app.post('/api/omni/trabajos', ruta(async ({ body = {} }) => {
    const t = cola.pedir(body);
    return { trabajo: await cola.esperar(t.id, espera(body.espera)) };
  }));
  app.get('/api/omni/trabajos/:id', ruta(async ({ params, query }) => {
    if (!cola.trabajo(params.id)) throw new Error('No conozco ese clip.');
    return { trabajo: await cola.esperar(params.id, espera(query.espera)) };
  }));
  app.post('/api/omni/trabajos/:id/cancelar', ruta(({ params }) => {
    if (!cola.cancelar(params.id)) throw new Error('Ese clip ya empezó o ya terminó.');
    return estado();
  }));
  return { cuentas, cola, flow };
}
