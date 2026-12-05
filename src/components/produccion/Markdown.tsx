import React from 'react';

// Small markdown renderer for the style's documents: headings, lists, checkboxes, quotes, tables, bold, italic, code, links.
// It builds React elements only (never HTML strings), so document text cannot inject markup.

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[[^\]]+\]\([^)]+\))/g;

function inline(texto: string, clave = 'i'): React.ReactNode[] {
  return texto.split(INLINE).filter((p) => p !== '').map((p, i) => {
    const k = `${clave}-${i}`;
    if (/^\*\*[^*]+\*\*$/.test(p) || /^__[^_]+__$/.test(p)) return <strong key={k} className="font-semibold text-slate-100">{inline(p.slice(2, -2), k)}</strong>;
    if (/^`[^`]+`$/.test(p)) return <code key={k} className="px-1 py-px rounded-[4px] bg-slate-800 text-[12px] font-mono text-slate-200">{p.slice(1, -1)}</code>;
    if (/^\*[^*\s][^*]*\*$/.test(p) || /^_[^_\s][^_]*_$/.test(p)) return <em key={k} className="italic">{inline(p.slice(1, -1), k)}</em>;
    const enlace = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
    if (enlace) return /^https?:\/\//i.test(enlace[2])
      ? <a key={k} href={enlace[2]} target="_blank" rel="noreferrer" className="underline underline-offset-2 decoration-slate-600 hover:decoration-slate-300">{enlace[1]}</a>
      : <span key={k}>{enlace[1]}</span>;
    return <React.Fragment key={k}>{p}</React.Fragment>;
  });
}

const celdas = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const esSeparador = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

export const Markdown: React.FC<{ texto: string }> = ({ texto }) => {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n');
  const salida: React.ReactNode[] = [];
  let i = 0;
  let n = 0;
  const clave = () => `b${n++}`;
  while (i < lineas.length) {
    const l = lineas[i];
    if (l.trim() === '') { i++; continue; }

    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) {
      const nivel = h[1].length;
      const cls = nivel === 1 ? 'text-[18px] font-semibold text-slate-100 mt-1' : nivel === 2 ? 'text-[14px] font-semibold text-slate-100 mt-4' : 'text-[13px] font-semibold text-slate-200 mt-3';
      salida.push(React.createElement(`h${Math.min(nivel + 1, 6)}`, { key: clave(), className: cls }, inline(h[2])));
      i++; continue;
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(l)) { salida.push(<hr key={clave()} className="border-slate-800 my-3" />); i++; continue; }

    if (l.includes('|') && lineas[i + 1] && esSeparador(lineas[i + 1])) {
      const cab = celdas(l);
      const filas: string[][] = [];
      i += 2;
      while (i < lineas.length && lineas[i].includes('|') && lineas[i].trim() !== '') { filas.push(celdas(lineas[i])); i++; }
      salida.push(
        <div key={clave()} className="overflow-x-auto my-2">
          <table className="text-[12px] text-slate-300 border-collapse min-w-full">
            <thead><tr>{cab.map((c, j) => <th key={j} className="text-left font-medium text-slate-400 pr-4 py-1 border-b border-slate-800 whitespace-nowrap">{inline(c)}</th>)}</tr></thead>
            <tbody>{filas.map((f, r) => <tr key={r}>{cab.map((_, j) => <td key={j} className="pr-4 py-1.5 align-top border-b border-slate-800/60 min-w-[6rem]">{inline(f[j] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }

    if (/^\s*>/.test(l)) {
      const citas: string[] = [];
      while (i < lineas.length && /^\s*>/.test(lineas[i])) { citas.push(lineas[i].replace(/^\s*>\s?/, '')); i++; }
      salida.push(<blockquote key={clave()} className="border border-slate-800 rounded-control px-3 py-2 text-[13px] text-slate-400 my-2">{inline(citas.join(' '))}</blockquote>);
      continue;
    }

    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    if (item.test(l)) {
      const ordenada = /^\s*\d/.test(l);
      const items: { sangria: number; texto: string }[] = [];
      while (i < lineas.length && item.test(lineas[i])) {
        const m = item.exec(lineas[i])!;
        items.push({ sangria: Math.min(Math.floor(m[1].length / 2), 3), texto: m[3] });
        i++;
      }
      const Lista = ordenada ? 'ol' : 'ul';
      salida.push(
        <Lista key={clave()} className={`flex flex-col gap-1 my-1 ${ordenada ? 'list-decimal' : ''} pl-5 text-[13px] leading-relaxed text-slate-300`}>
          {items.map((it, j) => {
            const casilla = /^\[( |x|X)\]\s+(.*)$/.exec(it.texto);
            return (
              <li key={j} style={{ marginLeft: it.sangria * 16 }} className={casilla || ordenada ? '' : 'list-disc marker:text-slate-600'}>
                {casilla
                  ? <span className="inline-flex items-start gap-2 -ml-5"><span aria-hidden className={`mt-[5px] w-3 h-3 shrink-0 rounded-[3px] border ${casilla[1] === ' ' ? 'border-slate-600' : 'border-emerald-400 bg-emerald-400/20'}`} /><span>{inline(casilla[2])}</span></span>
                  : inline(it.texto)}
              </li>
            );
          })}
        </Lista>
      );
      continue;
    }

    const parrafo: string[] = [];
    while (i < lineas.length && lineas[i].trim() !== '' && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lineas[i]) && !(lineas[i].includes('|') && lineas[i + 1] && esSeparador(lineas[i + 1]))) { parrafo.push(lineas[i].trim()); i++; }
    salida.push(<p key={clave()} className="text-[13px] leading-relaxed text-slate-300 my-1">{inline(parrafo.join(' '))}</p>);
  }
  return <div className="flex flex-col min-w-0 break-words">{salida}</div>;
};
