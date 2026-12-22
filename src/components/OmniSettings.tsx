import React, { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Eye, EyeOff, Key, Loader2, LogIn, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useOmni, type CuentaOmni, type RespuestaOmni, type TrabajoOmni } from '../hooks/useOmni';
import { Group, Row, Status, Switch, type Theme } from './piezasOpciones';

const hora = (t: number) => {
  const d = new Date(t);
  return d.toLocaleString('es', { ...(d.toDateString() === new Date().toDateString() ? {} : { weekday: 'short' }), hour: '2-digit', minute: '2-digit' });
};
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const PASOS: Record<string, string> = { preparando: 'preparando', generando: 'generando', descargando: 'descargando', guardando: 'guardando' };

const estadoCuenta = (c: CuentaOmni): { ok: boolean; texto: string } => {
  if (!c.activa) return { ok: false, texto: 'Apagada' };
  if (c.tipo === 'flow' && c.sesion === 'cerrada') return { ok: false, texto: 'Vuelve a entrar' };
  if (c.tipo === 'flow' && c.sesion === 'falta-leer') return { ok: false, texto: 'Falta entrar' };
  if (c.descansa) return { ok: false, texto: `${c.descansa.motivo === 'saldo' ? 'Sin saldo' : 'En espera'}${c.descansa.hasta ? ` hasta ${hora(c.descansa.hasta)}` : ''}` };
  return { ok: true, texto: 'Lista' };
};
const estadoTrabajo = (t: TrabajoOmni) => t.estado === 'lista' ? 'Listo' : t.estado === 'en-fila' ? 'En fila' : t.estado === 'error' ? 'No salió' : PASOS[t.paso || ''] || 'generando';

export const OmniSettings = ({ t, btnPrimary, btnGhost, inputCls }: { t: Theme; btnPrimary: string; btnGhost: string; inputCls: string }) => {
  const { estado, pedir } = useOmni();
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [entrando, setEntrando] = useState<string | null>(null);
  const [correo, setCorreo] = useState('');
  const [plan, setPlan] = useState('gratis');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [nombre, setNombre] = useState('');
  const [presupuesto, setPresupuesto] = useState('');

  const hacer = async (accion: string, ruta: string, init?: { method?: string; body?: unknown }): Promise<RespuestaOmni> => {
    setOcupado(accion); setError('');
    const d = await pedir(ruta, init);
    if (!d.success) setError(d.error || 'No se pudo.');
    if (d.abierta) setEntrando(d.abierta);
    setOcupado('');
    return d;
  };

  // While the user signs in in the Chrome window: ask until the balance is read, the window closes or something is wrong.
  useEffect(() => {
    if (!entrando) return;
    let vivo = true;
    let cerrada = 0;
    const mirar = async () => {
      const d = await pedir(`/cuentas/${entrando}/conexion`);
      if (!vivo) return;
      cerrada = d.conexion === 'cerrada' ? cerrada + 1 : 0;
      if (d.success && d.conexion !== 'lista' && cerrada < 3) { reloj = window.setTimeout(mirar, 3000); return; }
      if (!d.success) setError(d.error || 'No se pudo leer la cuenta.');
      else if (d.conexion === 'cerrada') setError('La ventana se cerró antes de entrar. Pulsa «Abrir Flow» para seguir.');
      setEntrando(null);
    };
    let reloj = window.setTimeout(mirar, 3000);
    return () => { vivo = false; window.clearTimeout(reloj); };
  }, [entrando, pedir]);

  if (!estado) return <p className={`text-[13px] ${t.muted}`}>Leyendo las cuentas de Google Flow…</p>;
  const { cuentas, modelos, total, hoy, ajustes, pausaFlow, planes, trabajos } = estado;
  const modeloElegido = modelos.some(m => m.nombre === ajustes.modelo) ? ajustes.modelo : 'auto';
  const flow = cuentas.filter(c => c.tipo === 'flow');
  const api = cuentas.filter(c => c.tipo === 'api');
  const girando = (id: string, Icono: React.ElementType) => ocupado === id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icono className="w-3.5 h-3.5" />;
  const eliminar = (c: CuentaOmni) => {
    const aviso = c.tipo === 'flow' ? `¿Quitar ${c.nombre}? Se borra su sesión de este equipo; la cuenta de Google no cambia.` : `¿Borrar la clave ${c.nombre} de este equipo?`;
    if (window.confirm(aviso)) void hacer(`quitar:${c.id}`, `/cuentas/${c.id}`, { method: 'DELETE' });
  };
  const comunes = (c: CuentaOmni) => (
    <>
      <Switch t={t} on={c.activa} label={`Usar ${c.nombre}`} onChange={v => void hacer(`activar:${c.id}`, `/cuentas/${c.id}`, { body: { activa: v } })} />
      <button type="button" className={btnGhost} disabled={!!ocupado} aria-label={`Quitar ${c.nombre}`} onClick={() => eliminar(c)}>{girando(`quitar:${c.id}`, Trash2)}</button>
    </>
  );
  const numero = (campo: 'topeCreditosVideo' | 'topeUsdVideo', etiqueta: string) => (
    <input
      key={`${campo}-${ajustes[campo]}`}
      type="number" min={0} step={campo === 'topeUsdVideo' ? 0.5 : 10} defaultValue={ajustes[campo]} aria-label={etiqueta}
      className={`${inputCls} !w-24 text-right`}
      onBlur={e => { if (e.target.value !== '' && Number(e.target.value) !== ajustes[campo]) void hacer(campo, '/ajustes', { body: { [campo]: Number(e.target.value) } }); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
  const elegir = (valor: string, opciones: [string, string][], guardar: (v: string) => void, etiqueta: string) => (
    <div role="radiogroup" aria-label={etiqueta} className="flex items-center gap-1.5">
      {opciones.map(([v, texto]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} disabled={!!ocupado} onClick={() => guardar(v)} className={`px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${valor === v ? 'bg-trama-500 text-white' : t.ghost}`}>{texto}</button>
      ))}
    </div>
  );

  return (
    <>
      <p className={`text-[13px] ${t.muted}`}>
        Usa Veo, Omni o cualquier modelo de video que tengan tus cuentas de Google Flow para generar escenas que no puedes grabar y retocar las que sí grabaste. Cuando una cuenta se queda sin créditos, TRAMA sigue con la siguiente.
      </p>

      {pausaFlow && (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0 text-[13px]">
            <div className="font-medium">Flow está en pausa hasta {hora(pausaFlow.hasta)}</div>
            <div className={`text-xs mt-0.5 ${t.muted}`}>{pausaFlow.aviso} Abre Flow, mira qué dice y reanuda cuando esté resuelto.</div>
          </div>
          <button type="button" className={btnGhost} disabled={!!ocupado} onClick={() => void hacer('reanudar', '/reanudar', { method: 'POST' })}>Reanudar</button>
        </div>
      )}

      <Group t={t} title="Disponible ahora" footer={hoy.clips ? `Hoy: ${plural(hoy.clips, 'clip', 'clips')}, ${hoy.creditos} créditos${hoy.usd ? ` y ${hoy.usd.toFixed(2)} USD` : ''}.` : undefined}>
        <div className="px-4 py-3 flex items-end gap-8 flex-wrap">
          <div>
            <div className="text-2xl font-semibold tabular-nums leading-none">{total.creditos.toLocaleString('es')}</div>
            <div className={`text-xs mt-1.5 ${t.muted}`}>créditos en {plural(flow.filter(c => c.activa).length, 'cuenta', 'cuentas')} de Flow</div>
          </div>
          {api.length > 0 && (
            <div>
              <div className="text-2xl font-semibold tabular-nums leading-none">${total.usd.toFixed(2)}</div>
              <div className={`text-xs mt-1.5 ${t.muted}`}>en la API oficial</div>
            </div>
          )}
          {total.sinLeer > 0 && <div className={`text-xs ${t.muted}`}>{plural(total.sinLeer, 'cuenta', 'cuentas')} sin leer</div>}
        </div>
      </Group>

      {error && <p role="alert" className="text-[13px] text-rose-400">{error}</p>}

      <Group t={t} title="Cuentas de Google Flow" footer="Flow no tiene una vía oficial para otras apps: TRAMA maneja su página en una ventana de Chrome por cuenta. Google puede limitar las cuentas que se usen para esquivar sus topes. Si avisa de actividad inusual, TRAMA para todo Flow y no salta a otra cuenta.">
        {flow.map(c => {
          const e = estadoCuenta(c);
          return (
            <Row
              key={c.id}
              t={t}
              title={<span className="inline-flex items-center gap-2 flex-wrap">{c.nombre}<Status t={t} ok={e.ok}>{entrando === c.id ? 'Esperando a que entres…' : e.texto}</Status></span>}
              hint={
                <span className="tabular-nums">
                  {c.creditos === null || c.creditos === undefined ? 'Saldo sin leer' : `${c.creditos.toLocaleString('es')} créditos`}
                  {c.saldo?.renueva && c.saldo.renueva > Date.now() ? ` · se renueva ${hora(c.saldo.renueva)}` : ''}
                  {c.saldo ? ` · leído ${hora(c.saldo.leido)}` : ''}
                </span>
              }
            >
              <select value={c.plan} disabled={!!ocupado} aria-label={`Plan de ${c.nombre}`} onChange={ev => void hacer(`plan:${c.id}`, `/cuentas/${c.id}`, { body: { plan: ev.target.value } })} className={`${inputCls} !w-28 !font-sans`}>
                {planes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              {c.sesion === 'lista'
                ? <button type="button" className={btnGhost} disabled={!!ocupado} title="Leer el saldo en Flow" aria-label={`Actualizar el saldo de ${c.nombre}`} onClick={() => void hacer(`saldo:${c.id}`, `/cuentas/${c.id}/saldo`, { method: 'POST' })}>{girando(`saldo:${c.id}`, RefreshCw)}</button>
                : null}
              <button type="button" className={c.sesion === 'lista' ? btnGhost : btnPrimary} disabled={!!ocupado} onClick={() => void hacer(`abrir:${c.id}`, `/cuentas/${c.id}/abrir`, { method: 'POST' })}>{girando(`abrir:${c.id}`, LogIn)}{c.sesion === 'lista' ? 'Abrir' : 'Abrir Flow'}</button>
              {comunes(c)}
            </Row>
          );
        })}
        <form
          className="px-4 py-3 space-y-2"
          onSubmit={async e => { e.preventDefault(); const d = await hacer('agregar', '/cuentas', { body: { tipo: 'flow', correo, plan } }); if (d.abierta || d.success) setCorreo(''); }}
        >
          <div className="flex gap-2">
            <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="correo de la cuenta de Google" aria-label="Correo de la cuenta de Google" className={`${inputCls} flex-1`} autoComplete="off" spellCheck={false} />
            <select value={plan} onChange={e => setPlan(e.target.value)} aria-label="Plan de la cuenta" className={`${inputCls} !w-28 !font-sans`}>
              {planes.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <button type="submit" className={correo.trim() ? btnPrimary : btnGhost} disabled={!correo.trim() || !!ocupado}>{girando('agregar', Plus)}Agregar</button>
          </div>
          <p className={`text-xs ${t.muted}`}>Se abre Chrome para que entres tú. TRAMA no ve tu contraseña.</p>
        </form>
      </Group>

      <Group t={t} title="Modelo de video" footer={flow.some(c => c.modelos) ? 'Son los que Flow muestra en tus cuentas. Se vuelven a leer al actualizar el saldo.' : 'Al conectar una cuenta, TRAMA lee en Flow qué modelos tiene.'}>
        <div role="radiogroup" aria-label="Modelo de video">
          {[{ nombre: 'auto', detalle: 'El que gasta menos créditos y sirve para cada plano.', clips: 0 }, ...modelos].map(m => (
            <label key={m.nombre} className="flex items-start gap-3 px-4 py-2.5 cursor-pointer">
              <input type="radio" name="modelo-flow" className="mt-1 accent-trama-500" checked={modeloElegido === m.nombre} disabled={!!ocupado} onChange={() => void hacer('modelo', '/ajustes', { body: { modelo: m.nombre } })} />
              <span className="flex-1 min-w-0">
                <span className="block text-[13px] font-medium">{m.nombre === 'auto' ? 'Automático' : m.nombre}</span>
                <span className={`block text-xs mt-0.5 ${t.muted}`}>{m.detalle || 'Precio sin leer'}</span>
              </span>
              {m.clips > 0 && <span className={`text-xs tabular-nums whitespace-nowrap mt-0.5 ${t.muted}`}>{plural(m.clips, 'clip', 'clips')} de 8 s</span>}
            </label>
          ))}
        </div>
      </Group>

      <Group t={t} title="Opcional: API oficial de Gemini (de pago)" footer="Unos 0,07 USD por segundo en 720p. Google no deja leer el saldo de una clave: TRAMA descuenta de la cantidad que escribas.">
        {api.map(c => {
          const e = estadoCuenta(c);
          return (
            <Row key={c.id} t={t} title={<span className="inline-flex items-center gap-2">{c.nombre}<Status t={t} ok={e.ok}>{e.texto}</Status></span>} hint={<span className="tabular-nums">Quedan {(c.quedaUsd || 0).toFixed(2)} de {(c.presupuestoUsd || 0).toFixed(2)} USD · <span className="font-mono">{c.muestra}</span></span>}>
              <input key={c.presupuestoUsd} type="number" min={0} step={1} placeholder="Recargar" aria-label={`Nueva cantidad en USD para ${c.nombre}`} className={`${inputCls} !w-24 text-right`} onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); }} onBlur={ev => { const v = ev.target.value; if (v !== '') { void hacer(`usd:${c.id}`, `/cuentas/${c.id}`, { body: { presupuestoUsd: Number(v) } }); ev.target.value = ''; } }} />
              {comunes(c)}
            </Row>
          );
        })}
        <form
          className="px-4 py-3 flex gap-2 flex-wrap"
          onSubmit={async e => { e.preventDefault(); const d = await hacer('clave', '/cuentas', { body: { tipo: 'api', clave, nombre, presupuestoUsd: Number(presupuesto) } }); if (d.success) { setClave(''); setNombre(''); setPresupuesto(''); } }}
        >
          <div className="relative flex-1 min-w-[180px]">
            <input type={verClave ? 'text' : 'password'} value={clave} onChange={e => setClave(e.target.value)} placeholder="Clave de API" aria-label="Clave de API de Gemini" className={`${inputCls} pr-8`} autoComplete="off" spellCheck={false} />
            <button type="button" onClick={() => setVerClave(v => !v)} aria-label={verClave ? 'Ocultar clave' : 'Mostrar clave'} className={`absolute right-2 top-1/2 -translate-y-1/2 ${t.faint}`}>{verClave ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
          </div>
          <input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Nombre" aria-label="Nombre de la clave" className={`${inputCls} !w-28 !font-sans`} />
          <input type="number" min={0} step={1} value={presupuesto} onChange={e => setPresupuesto(e.target.value)} placeholder="USD" aria-label="Cuánto puede gastar en USD" className={`${inputCls} !w-20 text-right`} />
          <button type="submit" className={clave.trim() && Number(presupuesto) > 0 ? btnPrimary : btnGhost} disabled={!clave.trim() || !(Number(presupuesto) > 0) || !!ocupado}>{girando('clave', Key)}Guardar</button>
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-xs text-trama-400 underline inline-flex items-center gap-0.5 self-center">Sacar clave<ExternalLink className="w-3 h-3" /></a>
        </form>
      </Group>

      <Group t={t} title="Cómo gastar">
        {api.length > 0 && (
          <Row t={t} title="Usar primero" hint="La otra entra cuando la primera no puede.">
            {elegir(ajustes.preferir, [['flow', 'Flow'], ['api', 'API']], v => void hacer('preferir', '/ajustes', { body: { preferir: v } }), 'Qué usar primero')}
          </Row>
        )}
        <Row t={t} title="Resolución" hint={`360p solo lo hace Omni.${api.length ? ' 1080p, solo la API.' : ''}`}>
          {elegir(ajustes.resolucion, [['360p', '360p'], ['720p', '720p'], ...(api.length || ajustes.resolucion === '1080p' ? [['1080p', '1080p'] as [string, string]] : [])], v => void hacer('resolucion', '/ajustes', { body: { resolucion: v } }), 'Resolución')}
        </Row>
        <Row t={t} title="Tope por video, en créditos" hint="La IA no puede pasarlo sola.">{numero('topeCreditosVideo', 'Tope de créditos por video')}</Row>
        {api.length > 0 && <Row t={t} title="Tope por video, en USD" hint="Solo para la API.">{numero('topeUsdVideo', 'Tope de USD por video')}</Row>}
      </Group>

      {trabajos.length > 0 && (
        <Group t={t} title="Últimos clips">
          {trabajos.slice(0, 6).map(j => (
            <Row key={j.id} t={t} title={j.archivo} hint={j.error || `${j.tarea === 'retocar' ? 'Retoque' : 'Generado'}${j.modelo ? ` con ${j.modelo}` : ''} · ${j.segundos} s · ${j.coste.usd ? `${j.coste.usd.toFixed(2)} USD` : `${j.coste.creditos} créditos`}${j.cuenta ? ` · ${j.cuenta}` : ''}`}>
              <Status t={t} ok={j.estado === 'lista'}>{estadoTrabajo(j)}</Status>
              {j.estado === 'en-fila' && <button type="button" className={btnGhost} onClick={() => void hacer(`cancelar:${j.id}`, `/trabajos/${j.id}/cancelar`, { method: 'POST' })}>Cancelar</button>}
            </Row>
          ))}
        </Group>
      )}
    </>
  );
};
