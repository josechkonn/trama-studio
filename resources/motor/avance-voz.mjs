// Turns the voice engine's progress events ({ tipo, lote, totalLotes, avance 0..1 }) into what the studio shows:
// part, percentage and remaining time. The percentage only counts text that is already voiced.
const restanteEnTexto = (seg) => {
  if (seg < 60) return 'falta menos de un minuto';
  const min = Math.ceil(seg / 60);
  return min < 60 ? `faltan unos ${min} min` : `faltan unos ${Math.floor(min / 60)} h ${min % 60} min`;
};

export function crearAvanceVoz({ ahora = Date.now } = {}) {
  let inicio = ahora();
  let recuperado = 0;
  let estado = null;

  return {
    registrar(ev) {
      if (typeof ev?.avance !== 'number') return;
      const fraccion = Math.max(estado?.fraccion || 0, Math.min(1, ev.avance));
      // Recovered parts cost no time: the pace is measured only on what is voiced now.
      if (ev.tipo === 'recuperado') { recuperado = fraccion; inicio = ahora(); }
      const nueva = fraccion - recuperado;
      const medido = !estado || fraccion > estado.fraccion;
      estado = {
        fraccion,
        // A recovered part is already done: the one being voiced is the next.
        parte: ev.tipo === 'recuperado' ? Math.min(ev.lote + 1, ev.totalLotes) : ev.lote || 1,
        partes: ev.totalLotes || 1,
        // Estimate taken when the fraction last moved; between fragments it only counts down.
        medidoEn: medido ? ahora() : estado.medidoEn,
        restanteMs: medido ? (nueva > 0 ? ((ahora() - inicio) * (1 - fraccion)) / nueva : null) : estado.restanteMs
      };
    },
    actual() {
      if (!estado) return null;
      const { fraccion, parte, partes, medidoEn, restanteMs } = estado;
      const porcentaje = Math.min(99, Math.floor(fraccion * 100));
      const restanteSegundos = restanteMs === null ? null : Math.max(0, Math.round((restanteMs - (ahora() - medidoEn)) / 1000));
      const detalle = fraccion >= 1
        ? 'uniendo y ajustando el audio'
        : restanteSegundos === null ? 'calculando tiempo restante…' : restanteEnTexto(restanteSegundos);
      return {
        porcentaje, parte, partes, restanteSegundos,
        texto: [partes > 1 && fraccion < 1 ? `Parte ${parte} de ${partes}` : '', `${porcentaje} %`, detalle].filter(Boolean).join(' · ')
      };
    }
  };
}
