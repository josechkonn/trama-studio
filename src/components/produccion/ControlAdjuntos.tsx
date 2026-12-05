import React from 'react';
import { Paperclip } from 'lucide-react';
import type { TipoAdjunto } from '../../../resources/motor/interfaz/capacidades.mjs';

/** `accept` attribute for the allowed attachment kinds (all four = the studio's historic list). */
export const acceptDeAdjuntos = (tipos: TipoAdjunto[]): string => [
  tipos.includes('imagen') ? 'image/*' : '',
  tipos.includes('audio') ? 'audio/*' : '',
  tipos.includes('video') ? 'video/*' : '',
  tipos.includes('audio') ? '.mp3,.wav,.m4a,.ogg,.opus,.flac' : '',
  tipos.includes('documento') ? '.pdf,.txt,.md,.json,.doc,.docx' : ''
].filter(Boolean).join(',');

/** Kind of a file as the studio's upload path classifies it. */
export const tipoDeArchivo = (file: { name: string; type: string }): TipoAdjunto => {
  const esVideo = file.type.startsWith('video/') || /\.(mp4|mov|m4v|mkv|avi)$/i.test(file.name);
  if (esVideo) return 'video';
  if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|opus|flac|aiff?|webm|amr)$/i.test(file.name)) return 'audio';
  if (file.type.startsWith('image/')) return 'imagen';
  return 'documento';
};

interface ControlAdjuntosProps {
  adjuntos: TipoAdjunto[];
  cantidad: number;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Attach button and its hidden file input. Renders nothing when the style accepts no attachments. */
export const ControlAdjuntos: React.FC<ControlAdjuntosProps> = ({ adjuntos, cantidad, inputRef, onChange }) => {
  if (adjuntos.length === 0) return null;
  return (
    <>
      <input
        type="file"
        ref={inputRef}
        onChange={onChange}
        accept={acceptDeAdjuntos(adjuntos)}
        multiple
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors flex-shrink-0 relative"
        title="Añadir imagen, audio, video o documento"
      >
        <Paperclip className="w-4 h-4" />
        {cantidad > 0 && (
          <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-200 text-slate-950 text-[11px] font-semibold flex items-center justify-center">
            {cantidad}
          </span>
        )}
      </button>
    </>
  );
};
