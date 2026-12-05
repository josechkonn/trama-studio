// Registro de actividad de la IA: convierte los eventos de los motores (tool_start, thinking_delta, text_delta…)
// en una lista corta de líneas legibles para mostrar el progreso mientras trabaja.

const VERBOS = { read: 'Leyendo', edit: 'Escribiendo', write: 'Escribiendo', exec: 'Ejecutando', bash: 'Ejecutando' };
const aviso = /^\s*(🔄|⚡)/;

export function crearRegistroActividad({ max = 80, base = '' } = {}) {
  const entradas = [];
  let n = 0;
  let rodante = null; // última entrada 'pensando' o 'texto' mientras siga llegando lo mismo
  let acumulado = '';

  const poner = (e) => {
    entradas.push({ id: `a${++n}`, t: new Date().toISOString(), ...e });
    while (entradas.length > max) entradas.shift();
    return entradas[entradas.length - 1];
  };
  const verbo = ({ operation, name }) => {
    if (/^websearch$/i.test(name || '')) return 'Buscando en la web';
    return VERBOS[String(operation || '').toLowerCase()] || (/^bash$/i.test(name || '') ? 'Ejecutando' : `Usando ${name || 'herramienta'}`);
  };
  const corto = (t) => {
    let s = String(t || '');
    if (base && s.startsWith(`${base.replace(/\/$/, '')}/`)) s = s.slice(base.replace(/\/$/, '').length + 1);
    return s.replace(/\s+/g, ' ').trim().slice(0, 120);
  };

  function onEvent(evt) {
    try {
      if (!evt || typeof evt !== 'object') return;
      if (evt.type === 'tool_start' && evt.tool) {
        rodante = null;
        poner({ tipo: 'herramienta', texto: `${verbo(evt.tool)} ${corto(evt.tool.target)}`.trim(), estado: 'en-curso', toolId: evt.tool.id });
      } else if (evt.type === 'tool_complete') {
        const e = entradas.find((x) => x.tipo === 'herramienta' && x.toolId === evt.toolId);
        if (e) e.estado = 'ok';
      } else if (evt.type === 'thinking_delta') {
        const delta = String(evt.delta || '');
        if (aviso.test(delta)) {
          rodante = null;
          poner({ tipo: 'aviso', texto: delta.replace(/\s+/g, ' ').trim() });
          return;
        }
        if (rodante?.tipo !== 'pensando') { rodante = poner({ tipo: 'pensando', texto: '' }); acumulado = ''; }
        acumulado += delta;
        rodante.texto = acumulado.replace(/\s+/g, ' ').trim().slice(-280);
      } else if (evt.type === 'text_delta') {
        if (rodante?.tipo !== 'texto') { rodante = poner({ tipo: 'texto', texto: '' }); acumulado = ''; }
        acumulado += String(evt.delta || '');
        rodante.texto = `Redactando la respuesta… (${acumulado.length} caracteres)`;
      }
    } catch { /* la actividad es solo informativa */ }
  }

  return { onEvent, lista: () => entradas.map(({ toolId, ...e }) => e) };
}
