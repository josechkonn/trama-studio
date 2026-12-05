// The delivered video the app shows must be the project's latest render, even when that render was made outside the
// produce button (a retry from another place, the director, the API): the composition's manifest keeps the latest one.
import type { VideoMetadata } from './types';

interface RenderDelManifest {
  videoPath?: string; revision?: number; width?: number; height?: number; fps?: number; duration?: number; sizeBytes?: number;
  exportedAt?: string; loudness?: VideoMetadata['loudness']; previewOnly?: boolean;
}
interface ProyectoEntregado { videoGenerado?: boolean; renderPath?: string; videoRevision?: number }

const aUrl = (ruta: string) => `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(ruta)}`;

/** Fields to update when the manifest holds a newer final render than the one the project shows; otherwise null. */
export function actualizacionDeRender(proyecto: ProyectoEntregado, render: RenderDelManifest | null | undefined) {
  if (!proyecto.videoGenerado || !render?.videoPath || render.previewOnly) return null;
  if (render.videoPath === proyecto.renderPath) return null;
  const revision = Number(render.revision) || 0;
  if (revision < (proyecto.videoRevision || 0)) return null;
  const videoMetadata: VideoMetadata = {
    width: Number(render.width) || 0, height: Number(render.height) || 0, fps: Number(render.fps) || 0, duration: Number(render.duration) || 0,
    sizeBytes: Number(render.sizeBytes) || 0, revision, videoPath: render.videoPath, videoUrl: aUrl(render.videoPath),
    ...(render.loudness ? { loudness: render.loudness } : {}), ...(render.exportedAt ? { exportedAt: render.exportedAt } : {})
  };
  return { renderPath: render.videoPath, videoUrl: aUrl(render.videoPath), videoRevision: revision, videoMetadata };
}
