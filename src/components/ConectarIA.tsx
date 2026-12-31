import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { SettingsSection } from './SettingsModal';

type Motor = Extract<SettingsSection, 'antigravity' | 'claude' | 'codex' | 'otras-ia'>;
const MOTORES: { id: Motor; nombre: string; detalle: string }[] = [
  { id: 'antigravity', nombre: 'Google', detalle: 'Antigravity, con tu cuenta de Google' },
  { id: 'claude', nombre: 'Claude', detalle: 'Con tu cuenta de Claude' },
  { id: 'codex', nombre: 'ChatGPT', detalle: 'Codex, con tu cuenta de ChatGPT' },
  { id: 'otras-ia', nombre: 'Otra IA', detalle: 'Con tu clave, o en este equipo con Ollama o LM Studio' }
];
const PEDIR = 'trama-conectar-ia';

/** Which AI an error message of the engines asks for. */
export const motorDeError = (texto = '') => /→ Antigravity/.test(texto) ? 'antigravity' : /→ Claude/.test(texto) ? 'claude' : /→ Codex/.test(texto) ? 'codex' : /→ Más IA/.test(texto) ? 'otras-ia' : '';

/** Opens the dialog from any screen. `motor` puts first the one that is needed. */
export const pedirConectarIA = (motor = '') => window.dispatchEvent(new CustomEvent(PEDIR, { detail: motor }));

/**
 * Appears when something the user asked for needs an AI that is not connected, and takes them to the exact place where
 * it is connected. The server counts those failures, so it works for every screen without each one checking.
 */
export const ConectarIA: React.FC<{ onAbrir: (seccion: SettingsSection) => void }> = ({ onAbrir }) => {
  const [motor, setMotor] = useState<string | null>(null);
  const visto = useRef<number | null>(null);
  const primero = useRef<HTMLButtonElement>(null);
  const abierto = motor !== null;

  useEffect(() => {
    const alPedir = (e: Event) => setMotor((e as CustomEvent<string>).detail || '');
    const mirar = async () => {
      const d = await fetch('http://localhost:4949/api/ia/falta').then((r) => r.json()).catch(() => null);
      if (!d?.success) return;
      // What failed before this window opened is not news. A restarted server counts from zero again.
      if (visto.current !== null && d.numero > visto.current) setMotor(d.motor);
      visto.current = d.numero;
    };
    window.addEventListener(PEDIR, alPedir);
    void mirar();
    const reloj = window.setInterval(mirar, 2500);
    return () => { window.removeEventListener(PEDIR, alPedir); window.clearInterval(reloj); };
  }, []);
  useEffect(() => {
    if (!abierto) return;
    primero.current?.focus();
    // Before the Settings window, which also closes with Escape.
    const alPulsar = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setMotor(null); } };
    window.addEventListener('keydown', alPulsar, true);
    return () => window.removeEventListener('keydown', alPulsar, true);
  }, [abierto]);

  if (!abierto) return null;
  const pedido = MOTORES.find((m) => m.id === motor);
  const lista = pedido ? [pedido, ...MOTORES.filter((m) => m !== pedido)] : MOTORES;
  return (
    <div className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/60" onClick={() => setMotor(null)}>
      <section role="dialog" aria-modal="true" aria-labelledby="conectar-ia-titulo" onClick={(e) => e.stopPropagation()}
        className="w-[420px] max-w-full rounded-xl border border-[#E2DDD6] dark:border-[#2A2A32] bg-[#FFFFFF] dark:bg-[#151519] text-[#141417] dark:text-[#F4F1EC] shadow-lg p-5">
        <header className="flex items-start justify-between gap-3">
          <h2 id="conectar-ia-titulo" className="text-[15px] font-semibold">{pedido ? `Conecta ${pedido.nombre} para seguir` : 'Conecta una IA para seguir'}</h2>
          <button type="button" onClick={() => setMotor(null)} aria-label="Cerrar" className="p-1 rounded-lg text-[#575760] dark:text-[#A1A1AA]"><X className="w-4 h-4" /></button>
        </header>
        <p className="mt-1 text-[13px] text-[#575760] dark:text-[#A1A1AA]">
          {pedido ? 'El modelo elegido la necesita. También puedes usar otra y elegirla en el chat.' : 'Con una basta. Después vuelve a intentarlo.'}
        </p>
        <ul className="mt-4 space-y-2">
          {lista.map((m, i) => (
            <li key={m.id}>
              <button ref={i === 0 ? primero : undefined} type="button" onClick={() => { setMotor(null); onAbrir(m.id); }}
                className={`w-full flex items-center gap-3 rounded-control px-3.5 py-2.5 text-left transition-colors ${i === 0 && pedido
                  ? 'bg-trama-600 hover:bg-trama-700 text-white'
                  : 'border border-[#E2DDD6] dark:border-[#2A2A32] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'}`}>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-medium">{m.nombre}</span>
                  <span className={`block text-[12px] ${i === 0 && pedido ? 'text-white/85' : 'text-[#575760] dark:text-[#A1A1AA]'}`}>{m.detalle}</span>
                </span>
                <ChevronRight className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
