// Exports in progress, by project. They live here and not in the screen that starts them: the server cancels a render
// when its connection closes, so leaving that screen must neither close the connection nor lose the progress.
import type { VideoMetadata } from './types';

export interface ResultadoExportacion extends VideoMetadata { videoPath: string; videoUrl: string }
export interface EstadoExportacion { activa: boolean; stage: string; progress: number; error: string; resultado?: ResultadoExportacion }

const ETAPAS: Record<string, string> = {
  bundle: 'Preparando composición 3D', render: 'Renderizando video 3D (GPU ANGLE + multi-core)',
  master: 'Masterizando sonoridad (-14 LUFS / -1.5 dBTP)', cover: 'Inyectando fotograma de portada', audit: 'Generando hoja de auditoría visual'
};
const estados = new Map<string, EstadoExportacion>();
const controles = new Map<string, AbortController>();
const oyentes = new Map<string, Set<(estado: EstadoExportacion) => void>>();

const cambiar = (id: string, cambio: Partial<EstadoExportacion>) => {
  const estado = { activa: false, stage: '', progress: 0, error: '', ...estados.get(id), ...cambio };
  estados.set(id, estado);
  oyentes.get(id)?.forEach((avisar) => avisar(estado));
};

export const estadoExportacion = (id: string) => estados.get(id) || null;

/** Watches the export of a project. Once a finished one has been seen, leaving forgets it. */
export function seguirExportacion(id: string, avisar: (estado: EstadoExportacion) => void) {
  const grupo = oyentes.get(id) || new Set();
  oyentes.set(id, grupo.add(avisar));
  return () => {
    grupo.delete(avisar);
    if (!estados.get(id)?.activa) estados.delete(id);
  };
}

export function renombrarEtapa(id: string, stage: string) { if (estados.get(id)?.activa) cambiar(id, { stage }); }

/** Closes the connection of an export the creator cancelled. */
export function cancelarExportacion(id: string) {
  const control = controles.get(id);
  controles.delete(id);
  control?.abort();
  cambiar(id, { activa: false, stage: 'Exportación cancelada', progress: 0, error: '' });
}

export async function exportar(id: string, { url, workspace, fetchImpl = fetch }: { url: string; workspace?: string; fetchImpl?: typeof fetch }) {
  if (controles.has(id)) return;
  const control = new AbortController();
  controles.set(id, control);
  const vigente = () => controles.get(id) === control;
  estados.delete(id);
  cambiar(id, { activa: true, stage: 'Preparando exportación' });
  let resultado: ResultadoExportacion | undefined;
  try {
    const response = await fetchImpl(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: control.signal, body: JSON.stringify({ workspace })
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Error ${response.status}`);
    if (!response.body) throw new Error('El servidor no envió el progreso de exportación.');
    const evento = (bloque: string) => {
      const lineas = bloque.split('\n');
      const texto = lineas.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (!texto || !vigente()) return;
      const data = JSON.parse(texto);
      const type = data.type || lineas.find((l) => l.startsWith('event:'))?.slice(6).trim();
      if (type === 'progress') cambiar(id, { stage: ETAPAS[data.stage] || 'Exportando video', progress: Math.min(100, Math.max(0, (Number(data.progress) || 0) * 100)) });
      if (type === 'error') throw new Error(data.error || data.message || 'La exportación falló.');
      if (type === 'cancelled') throw new Error('Exportación cancelada.');
      if (type === 'done') {
        if (!data.videoPath || !data.videoUrl) throw new Error('La exportación no devolvió un archivo de video.');
        resultado = data;
      }
    };
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer = (buffer + decoder.decode(chunk.value, { stream: true })).replace(/\r\n/g, '\n');
      let corte;
      while ((corte = buffer.indexOf('\n\n')) >= 0) { evento(buffer.slice(0, corte)); buffer = buffer.slice(corte + 2); }
    }
    if (buffer.trim()) evento(buffer);
    if (!resultado) throw new Error('La exportación terminó sin confirmar un archivo de video.');
    if (vigente()) { controles.delete(id); cambiar(id, { activa: false, stage: 'Video exportado', progress: 100, resultado }); }
  } catch (e) {
    if (vigente()) { controles.delete(id); cambiar(id, { activa: false, error: e instanceof Error ? e.message : String(e) }); }
  }
}
