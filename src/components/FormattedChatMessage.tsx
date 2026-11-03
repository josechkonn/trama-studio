import React from 'react';

interface FormattedChatMessageProps {
  text: string;
  darkMode?: boolean;
}

/**
 * Réplica exacta del parser `$t` de Sloth (`index-CkfFto7Z.js`):
 * Extrae el bloque final `<opciones>...</opciones>` en un arreglo de opciones
 * y oculta etiquetas parciales (`<opci`, `</opci`) durante el streaming.
 */
export function parseSlothOpciones(rawText: string): { limpio: string; opciones: string[] } {
  if (!rawText) return { limpio: '', opciones: [] };
  const normalized = rawText.replace(/\r\n/g, '\n');

  const closedMatch = normalized.match(/\n*<opciones>[ \t]*\n([\s\S]*?)\n[ \t]*<\/opciones>[ \t]*$/);
  if (closedMatch && closedMatch.index !== undefined) {
    const clean = normalized.slice(0, closedMatch.index).trimEnd();
    const opts = closedMatch[1]
      .split('\n')
      .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter(Boolean);
    if (opts.length >= 2) {
      return { limpio: clean, opciones: opts };
    }
  }

  const openIdx = normalized.search(/<opciones\b/i);
  if (openIdx !== -1) {
    return { limpio: normalized.slice(0, openIdx).trimEnd(), opciones: [] };
  }

  const partialTag = normalized.match(/<\/?[a-zA-Z]*$/);
  if (partialTag && partialTag.index !== undefined && '<opciones>'.startsWith(partialTag[0].toLowerCase())) {
    return { limpio: normalized.slice(0, partialTag.index).trimEnd(), opciones: [] };
  }

  return { limpio: normalized, opciones: [] };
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

  const { limpio } = parseSlothOpciones(text);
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
