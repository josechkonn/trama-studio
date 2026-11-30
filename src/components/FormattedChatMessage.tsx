import React from 'react';
import { humanizarRutas, quitarAvances } from '../chatDirector';

interface FormattedChatMessageProps {
  text: string;
  darkMode?: boolean;
}

/**
 * Parser del formato de los mensajes del chat:
 * Extrae el bloque final `<opciones>...</opciones>` en un arreglo de opciones
 * y oculta etiquetas parciales (`<opci`, `</opci`) durante el streaming.
 */
export function parseTramaOpciones(rawText: string): { limpio: string; opciones: string[] } {
  if (!rawText) return { limpio: '', opciones: [] };
  const normalized = rawText.replace(/\r\n/g, '\n');

  const opcionesMatch = normalized.match(/<opciones>([\s\S]*?)<\/opciones>/i);
  let opciones: string[] = [];
  if (opcionesMatch) {
    opciones = opcionesMatch[1]
      .split('\n')
      .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((s) => s && !s.toLowerCase().includes('opciones') && !s.startsWith('<') && !s.endsWith('>'));
  }

  const limpio = normalized
    .replace(/<opciones>[\s\S]*?<\/opciones>/gi, '')
    .replace(/<\/?[a-z]*opciones[a-z]*>/gi, '')
    .replace(/<\/?[a-zA-Z]*$/i, '')
    .trimEnd();

  const uniqueOpts = Array.from(new Set(opciones)).slice(0, 4);
  return { limpio, opciones: uniqueOpts };
}

// Renderiza spans de texto con soporte para **negrita**, *cursiva*, `código` (100% monocromático, sin colores artificiales)
function renderInlineFormatting(line: string, keyPrefix: string): React.ReactNode {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = line.split(tokenRegex);

  return parts.map((part, index) => {
    const key = `${keyPrefix}_${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} className="font-bold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={key} className="italic text-slate-300">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={key} className="px-1.5 py-0.5 rounded font-mono text-[11px] bg-slate-800 text-slate-200 border border-slate-700/60">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export const FormattedChatMessage: React.FC<FormattedChatMessageProps> = ({ text, darkMode = true }) => {
  if (!text) return null;

  const { limpio } = parseTramaOpciones(humanizarRutas(quitarAvances(text)));
  if (!limpio) return null;

  const lines = limpio.split('\n');
  const elements: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Línea vacía: espacio de separación
    if (!trimmed) {
      elements.push(<div key={`empty_${i}`} className="h-2" />);
      continue;
    }

    // Cita / Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteContent = trimmed.replace(/^>\s*/, '');
      elements.push(
        <blockquote
          key={`quote_${i}`}
          className="border-l-2 border-slate-600 pl-3 py-0.5 my-1.5 italic text-xs leading-relaxed text-slate-400"
        >
          {renderInlineFormatting(quoteContent, `quote_line_${i}`)}
        </blockquote>
      );
      continue;
    }

    // Elemento de lista (- ... o * ...)
    if (/^[-*]\s+/.test(trimmed)) {
      const bulletContent = trimmed.replace(/^[-*]\s+/, '');
      elements.push(
        <div key={`bullet_${i}`} className="flex items-start space-x-2 my-1 text-xs leading-relaxed">
          <span className="text-slate-400 text-xs leading-none mt-1">•</span>
          <div className="flex-1 min-w-0 text-slate-300">
            {renderInlineFormatting(bulletContent, `bullet_line_${i}`)}
          </div>
        </div>
      );
      continue;
    }

    // Imagen Markdown local segura: ![alt](url)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(((?:https?:\/\/localhost:4949)?\/api\/workspace\/file[^)\s]+)\)$/);
    if (imgMatch) {
      const altTxt = imgMatch[1] || 'Imagen del proyecto';
      const srcUrl = imgMatch[2].startsWith('/') ? `http://localhost:4949${imgMatch[2]}` : imgMatch[2];
      elements.push(
        <div key={`img_${i}`} className="my-2 rounded-xl overflow-hidden border border-slate-700/80 bg-black/40 max-w-md">
          <img src={srcUrl} alt={altTxt} className="w-full max-h-80 object-contain block" />
          {altTxt && <div className="px-2.5 py-1 text-[11px] font-mono text-slate-400 border-t border-slate-800/80 truncate">{altTxt}</div>}
        </div>
      );
      continue;
    }

    // Encabezado (# o ## o ###)
    if (trimmed.startsWith('#')) {
      const headerContent = trimmed.replace(/^#+\s*/, '');
      elements.push(
        <div key={`header_${i}`} className="font-bold text-sm text-slate-100 mt-3 mb-1">
          {renderInlineFormatting(headerContent, `head_line_${i}`)}
        </div>
      );
      continue;
    }

    // Párrafo normal
    elements.push(
      <p key={`p_${i}`} className="text-xs leading-relaxed my-1 text-slate-300">
        {renderInlineFormatting(trimmed, `p_line_${i}`)}
      </p>
    );
  }

  return <div className="space-y-0.5">{elements}</div>;
};
