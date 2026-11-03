import React from 'react';

interface FormattedChatMessageProps {
  text: string;
  darkMode?: boolean;
}

// Renderiza spans de texto con soporte para **negrita**, *cursiva*, `código`
function renderInlineFormatting(line: string, keyPrefix: string): React.ReactNode {
  // Regex para capturar **negrita**, *cursiva*, `código`
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = line.split(tokenRegex);

  return parts.map((part, index) => {
    const key = `${keyPrefix}_${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={key} className="font-extrabold text-slate-100">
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
        <code key={key} className="px-1.5 py-0.5 rounded font-mono text-[11px] bg-black/40 text-amber-300 border border-slate-700/60">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export const FormattedChatMessage: React.FC<FormattedChatMessageProps> = ({ text, darkMode = true }) => {
  if (!text) return null;

  const lines = text.split('\n');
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
          className={`border-l-2 border-amber-400 pl-3 py-1 my-1.5 rounded-r-lg italic text-xs leading-relaxed ${
            darkMode ? 'bg-amber-500/10 text-amber-200' : 'bg-amber-50 text-amber-900'
          }`}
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
          <span className="text-amber-400 text-sm leading-none mt-0.5">•</span>
          <div className="flex-1 min-w-0 text-slate-200">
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
        <div key={`header_${i}`} className="font-black text-sm text-amber-400 mt-2 mb-1 flex items-center space-x-1.5">
          <span>{renderInlineFormatting(headerContent, `head_line_${i}`)}</span>
        </div>
      );
      continue;
    }

    // Párrafo normal
    elements.push(
      <p key={`p_${i}`} className="text-xs leading-relaxed my-0.5 text-slate-200">
        {renderInlineFormatting(rawLine, `p_line_${i}`)}
      </p>
    );
  }

  return <div className="space-y-0.5 select-text leading-relaxed">{elements}</div>;
};
