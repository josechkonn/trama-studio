import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Orbit,
  Network,
  FileText,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Folder,
  Sparkles,
  Save,
  Eye,
  Edit3,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  Compass,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Pause,
  Play,
  X,
  Cpu,
  Check,
  GitBranch,
  Share2
} from 'lucide-react';
import './blackhole/blackhole.css';
import {
  createBlackHole,
  supportsWebGL2,
  type BlackHoleController,
  type BlackHoleGraph,
  type BlackHoleNode
} from './blackhole/blackhole';
import {
  ObsidianLocalGraph,
  type LocalGraphEdge,
  type LocalGraphFilters,
  type LocalGraphNode
} from './ObsidianLocalGraph';

const API = 'http://localhost:4949';

export interface VaultNoteSummary {
  path: string;
  titulo: string;
  carpeta: string;
  tipo: string;
  origen: string;
  estilo: string;
  tokens: number;
  grado: number;
  forelinksCount: number;
  backlinksCount: number;
  updated: string;
  vistas?: number | null;
  editadoManualmente?: boolean;
}

export interface VaultFolderGroup {
  nombre: string;
  total: number;
  notas: VaultNoteSummary[];
}

export interface VaultData {
  vaultRoot: string;
  totalNotas: number;
  totalEnlaces: number;
  totalTokensBoveda: number;
  tokensCrudosEstimados: number;
  tokensPromedioPrompt: number;
  ahorroTokensPct: number;
  carpetas: VaultFolderGroup[];
  notas?: {
    path: string;
    titulo: string;
    carpeta: string;
    tipo: string;
    grado: number;
    tokens: number;
    updated?: string;
  }[];
  aristas?: { origen: string; destino: string }[];
  blackHoleGraph: BlackHoleGraph;
}

export interface NoteDetail {
  path: string;
  absPath: string;
  contenido: string;
  titulo: string;
  frontmatter: Record<string, any>;
  ideas: string[];
  tags: string[];
  tokens: number;
  caracteres: number;
  forelinks: { path: string; titulo: string; carpeta: string; tipo: string; alias?: string | null }[];
  backlinks: { path: string; titulo: string; carpeta: string; tipo: string; linea: number; contexto: string }[];
  unresolvedLinks: string[];
  grado: number;
}

type ViewMode = 'blackhole' | 'obsidian' | 'local' | 'markdown';

interface MemoriaUniverseProps {
  darkMode?: boolean;
  onClose?: () => void;
}

const DOT_POR_CARPETA: Record<string, string> = {
  'Videos TRAMA': 'bg-amber-400',
  'TikTok Propio': 'bg-rose-400',
  Entidades: 'bg-sky-400',
  Temas: 'bg-emerald-400',
  Formulas: 'bg-purple-400',
  Referencias: 'bg-orange-400',
  Notas: 'bg-slate-200',
  Raíz: 'bg-yellow-300'
};

/** Renderizador Markdown limpio con soporte nativo de [[wikilinks]] clicables estilo Obsidian. */
const MarkdownObsidianPreview: React.FC<{
  contenido: string;
  onNavigateLink: (target: string) => void;
}> = ({ contenido, onNavigateLink }) => {
  // Separar frontmatter YAML para mostrarlo como propiedades Obsidian
  const { propsList, body } = useMemo(() => {
    const raw = String(contenido || '').replace(/\r\n/g, '\n');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
    if (!m) return { propsList: [] as [string, string][], body: raw };
    const props: [string, string][] = [];
    for (const line of m[1].split('\n')) {
      const pm = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (pm && pm[2].trim()) props.push([pm[1].trim(), pm[2].trim().replace(/^["']|["']$/g, '')]);
    }
    return { propsList: props, body: raw.slice(m[0].length) };
  }, [contenido]);

  const renderInline = (text: string, keyPrefix: string) => {
    // Dividir por [[wikilinks]], **negrita** y `código`
    const tokens = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      const k = `${keyPrefix}-${i}`;
      if (tok.startsWith('[[') && tok.endsWith(']]')) {
        const inner = tok.slice(2, -2);
        const [targetPart, aliasPart] = inner.split('|');
        const target = targetPart.split('#')[0].trim();
        const label = (aliasPart || target.split('/').pop() || target).trim();
        return (
          <button
            key={k}
            type="button"
            onClick={() => onNavigateLink(target)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-300 text-[12px] font-medium transition-colors align-baseline"
            title={`Abrir [[${target}]]`}
          >
            <span>{label}</span>
          </button>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return <strong key={k} className="font-semibold text-white">{tok.slice(2, -2)}</strong>;
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return <code key={k} className="px-1.5 py-0.5 rounded bg-white/[0.08] text-sky-300 font-mono text-[11.5px]">{tok.slice(1, -1)}</code>;
      }
      return <React.Fragment key={k}>{tok}</React.Fragment>;
    });
  };

  const lines = body.split('\n');

  return (
    <div className="space-y-4">
      {propsList.length > 0 && (
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-2">Propiedades (YAML Frontmatter)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
            {propsList.map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-2 min-w-0">
                <span className="font-mono text-[11px] text-zinc-500 flex-shrink-0">{k}:</span>
                <span className="text-zinc-300 truncate">{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 text-[13.5px] leading-relaxed text-zinc-300">
        {lines.map((line, idx) => {
          const trim = line.trim();
          if (!trim) return <div key={idx} className="h-1.5" />;
          if (trim.startsWith('# ')) {
            return <h1 key={idx} className="text-2xl font-bold text-white tracking-tight pt-1 pb-2 border-b border-white/10">{renderInline(trim.slice(2), `h1-${idx}`)}</h1>;
          }
          if (trim.startsWith('## ')) {
            return <h2 key={idx} className="text-base font-bold text-amber-300 pt-3 flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />{renderInline(trim.slice(3), `h2-${idx}`)}</h2>;
          }
          if (trim.startsWith('### ')) {
            return <h3 key={idx} className="text-sm font-semibold text-sky-300 pt-2">{renderInline(trim.slice(4), `h3-${idx}`)}</h3>;
          }
          if (trim.startsWith('- ') || trim.startsWith('* ')) {
            return (
              <div key={idx} className="flex items-start gap-2 pl-2">
                <span className="text-amber-500/80 mt-1.5 text-[9px]">●</span>
                <div className="flex-1 min-w-0">{renderInline(trim.slice(2), `li-${idx}`)}</div>
              </div>
            );
          }
          return <p key={idx}>{renderInline(line, `p-${idx}`)}</p>;
        })}
      </div>
    </div>
  );
};

export const MemoriaUniverse: React.FC<MemoriaUniverseProps> = ({
  onClose
}) => {
  const [vault, setVault] = useState<VaultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('blackhole');
  const [linkMode, setLinkMode] = useState<'vivid' | 'max' | 'focus'>('vivid');

  // Búsqueda y carpetas abiertas en la sidebar estilo Obsidian
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  // Nota / bloque de memoria seleccionado
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [selectedBhNode, setSelectedBhNode] = useState<BlackHoleNode | null>(null);
  const [selectedBhIdea, setSelectedBhIdea] = useState<string | null>(null);

  // Detalle .md y editor
  const [noteDetail, setNoteDetail] = useState<NoteDetail | null>(null);
  const [mdTab, setMdTab] = useState<'preview' | 'edit'>('preview');
  const [draftContent, setDraftContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Nueva nota .md modal inline
  const [newNoteOpen, setNewNoteOpen] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteFolder, setNewNoteFolder] = useState('Notas');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [newNoteTags, setNewNoteTags] = useState('');

  // Grafo Local Obsidian
  const [localFilters, setLocalFilters] = useState<LocalGraphFilters>({
    profundidad: 1,
    incluirSalientes: true,
    incluirEntrantes: true,
    incluirInterconexiones: false,
    incluirTags: false,
    ocultarSinResolver: false
  });
  const [localGraph, setLocalGraph] = useState<{ nodos: LocalGraphNode[]; aristas: LocalGraphEdge[] }>({
    nodos: [],
    aristas: []
  });

  // Referencia y estado del Agujero Negro WebGL2
  const bhContainerRef = useRef<HTMLDivElement | null>(null);
  const bhControllerRef = useRef<BlackHoleController | null>(null);
  const [activeRegion, setActiveRegion] = useState<string | null>(null);
  const [bhMotion, setBhMotion] = useState(true);
  const [bhFps, setBhFps] = useState<number | null>(null);
  const [webglOk, setWebglOk] = useState(true);

  // Tecla Escape vuelve al Studio (salvo que esté abierto el modal de nueva nota)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !newNoteOpen && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newNoteOpen, onClose]);

  const cargarVault = useCallback(async (sincronizar = false) => {
    if (sincronizar) setSyncing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const r = await fetch(
        sincronizar ? `${API}/api/memoria/sincronizar` : `${API}/api/memoria/vault`,
        sincronizar ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) } : undefined
      );
      const d = await r.json();
      if (!r.ok || !d?.success) throw new Error(d?.error || 'No se pudo cargar la bóveda de memoria.');
      setVault(d as VaultData);
    } catch (e: any) {
      setErrorMsg(e.message || 'Error conectando con la bóveda de memoria.');
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    void cargarVault(false);
  }, [cargarVault]);

  const cargarNota = useCallback(async (path: string) => {
    try {
      const r = await fetch(`${API}/api/memoria/nota?path=${encodeURIComponent(path)}`);
      const d = await r.json();
      if (d?.success && d.nota) {
        setNoteDetail(d.nota as NoteDetail);
        setDraftContent(d.nota.contenido || '');
      }
    } catch {}
  }, []);

  const cargarGrafoLocal = useCallback(async (path: string, f: LocalGraphFilters) => {
    try {
      const q = new URLSearchParams({
        path,
        profundidad: String(f.profundidad),
        salientes: f.incluirSalientes ? '1' : '0',
        entrantes: f.incluirEntrantes ? '1' : '0',
        interconexiones: f.incluirInterconexiones ? '1' : '0',
        tags: f.incluirTags ? '1' : '0',
        ocultarSinResolver: f.ocultarSinResolver ? '1' : '0'
      });
      const r = await fetch(`${API}/api/memoria/grafo-local?${q.toString()}`);
      const d = await r.json();
      if (d?.success) {
        setLocalGraph({ nodos: d.nodos || [], aristas: d.aristas || [] });
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    void cargarNota(selectedPath);
    void cargarGrafoLocal(selectedPath, localFilters);
  }, [selectedPath, localFilters, cargarNota, cargarGrafoLocal]);

  // Montar / actualizar motor WebGL2 del Agujero Negro (second-brain-black-hole)
  useEffect(() => {
    if (viewMode !== 'blackhole' || !vault || !bhContainerRef.current) return;
    const el = bhContainerRef.current;

    if (!supportsWebGL2(document)) {
      setWebglOk(false);
      return;
    }
    setWebglOk(true);

    if (bhControllerRef.current) {
      bhControllerRef.current.update(vault.blackHoleGraph);
      bhControllerRef.current.resize();
      return;
    }

    const ctrl = createBlackHole(el, vault.blackHoleGraph, {
      readingPanel: true,
      coreLabel: 'Índice TRAMA',
      onSelect: (node, info) => {
        if (!node) {
          setSelectedBhNode(null);
          setSelectedBhIdea(null);
          return;
        }
        setSelectedBhNode(node);
        const rawIdea: any = info?.idea;
        const ideaTitle = typeof rawIdea === 'string'
          ? rawIdea
          : (rawIdea && typeof rawIdea === 'object' ? String(rawIdea.title || '') : '');
        setSelectedBhIdea(ideaTitle || null);
        setSelectedPath(node.path);
      },
      onRegionChange: (name) => {
        setActiveRegion(name);
      },
      onCoreClick: () => {
        setSelectedPath('_INDICE.md');
        setViewMode('markdown');
        setMdTab('preview');
      },
      onFps: (fps) => setBhFps(fps),
      onMotionChange: (enabled) => setBhMotion(enabled)
    });

    bhControllerRef.current = ctrl;
    return () => {
      ctrl.destroy();
      bhControllerRef.current = null;
    };
  }, [viewMode, vault]);

  // Reajustar tamaño del Agujero Negro cuando cambia sidebar
  useEffect(() => {
    if (viewMode !== 'blackhole') return;
    const t = window.setTimeout(() => {
      bhControllerRef.current?.resize();
    }, 60);
    return () => window.clearTimeout(t);
  }, [sidebarOpen, viewMode]);

  useEffect(() => {
    bhControllerRef.current?.setLinkVisibility(linkMode);
  }, [linkMode]);

  // Selección desde sidebar: abre la vista de Grafo Local de ese bloque específico (o sigue en .md si estaba editando .md)
  const handleSelectFromSidebar = (path: string) => {
    setSelectedPath(path);
    const bhNode = vault?.blackHoleGraph.nodes.find((n) => n.path === path) || null;
    setSelectedBhNode(bhNode);
    setSelectedBhIdea(null);
    if (viewMode === 'blackhole') {
      setViewMode('local');
    }
  };

  // Navegar a un [[wikilink]] desde el renderizador Markdown
  const handleNavigateWikilink = (target: string) => {
    if (!vault) return;
    const clean = target.replace(/\.md$/i, '').toLowerCase();
    const match = vault.blackHoleGraph.nodes.find((n) => {
      const pNoExt = n.path.replace(/\.md$/i, '').toLowerCase();
      const base = pNoExt.split('/').pop() || '';
      return pNoExt === clean || base === clean || n.title.toLowerCase() === clean;
    });
    if (match) {
      setSelectedPath(match.path);
      setSelectedBhNode(match);
      setMdTab('preview');
    }
  };

  const handleSaveNote = async () => {
    if (!selectedPath) return;
    setSavingNote(true);
    try {
      const r = await fetch(`${API}/api/memoria/nota`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: selectedPath, contenido: draftContent })
      });
      const d = await r.json();
      if (!r.ok || !d?.success) throw new Error(d?.error || 'No se pudo guardar.');
      if (d.nota) setNoteDetail(d.nota);
      if (d.vault) setVault(d.vault);
      setSaveToast('Nota .md guardada y grafo actualizado');
      setTimeout(() => setSaveToast(null), 2600);
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateNote = async () => {
    if (!newNoteTitle.trim()) return;
    setSavingNote(true);
    try {
      const r = await fetch(`${API}/api/memoria/nota`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          carpeta: newNoteFolder,
          titulo: newNoteTitle.trim(),
          contenido: newNoteBody.trim(),
          tags: newNoteTags.split(',').map((t) => t.trim()).filter(Boolean),
          enlaces: selectedPath ? [selectedPath] : ['_INDICE']
        })
      });
      const d = await r.json();
      if (!r.ok || !d?.success) throw new Error(d?.error || 'No se pudo crear la nota.');
      if (d.vault) setVault(d.vault);
      if (d.nota) {
        setSelectedPath(d.nota.path);
        setNoteDetail(d.nota);
        setDraftContent(d.nota.contenido);
        setViewMode('markdown');
        setMdTab('edit');
      }
      setNewNoteOpen(false);
      setNewNoteTitle('');
      setNewNoteBody('');
      setNewNoteTags('');
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async () => {
    if (!selectedPath) return;
    if (!window.confirm(`¿Eliminar definitivamente «${selectedPath}» de memoria-vault?`)) return;
    try {
      const r = await fetch(`${API}/api/memoria/nota?path=${encodeURIComponent(selectedPath)}`, { method: 'DELETE' });
      const d = await r.json();
      if (d?.success && d.vault) {
        setVault(d.vault);
        setSelectedPath(null);
        setNoteDetail(null);
        setSelectedBhNode(null);
        setViewMode('blackhole');
      }
    } catch {}
  };

  const ubicarEnAgujeroNegro = (path: string) => {
    setViewMode('blackhole');
    setSelectedPath(path);
    const idx = vault?.blackHoleGraph.nodes.findIndex((n) => n.path === path) ?? -1;
    if (idx >= 0 && vault) {
      setSelectedBhNode(vault.blackHoleGraph.nodes[idx]);
      window.setTimeout(() => {
        bhControllerRef.current?.select(idx);
      }, 120);
    }
  };

  // Filtrar carpetas de la sidebar según búsqueda
  const carpetasFiltradas = useMemo(() => {
    if (!vault) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vault.carpetas;
    return vault.carpetas
      .map((c) => ({
        ...c,
        notas: c.notas.filter(
          (n) =>
            n.titulo.toLowerCase().includes(q) ||
            n.path.toLowerCase().includes(q) ||
            n.carpeta.toLowerCase().includes(q) ||
            n.estilo.toLowerCase().includes(q)
        )
      }))
      .filter((c) => c.notas.length > 0);
  }, [vault, searchQuery]);

  const regionesDisponibles = useMemo(
    () => Object.keys(vault?.blackHoleGraph.regions || {}),
    [vault]
  );

  // Grafo completo de toda la bóveda en formato Obsidian 2D (nodos ponderados por grado + aristas dirigidas)
  const fullObsidianGraph = useMemo(() => {
    if (!vault) return { nodos: [] as LocalGraphNode[], aristas: [] as LocalGraphEdge[] };
    if (vault.notas && vault.notas.length > 0) {
      const nodos: LocalGraphNode[] = vault.notas.map((n) => ({
        id: n.path,
        path: n.path,
        titulo: n.titulo,
        carpeta: n.carpeta,
        tipo: n.tipo,
        grado: n.grado || 0,
        tokens: n.tokens || 0,
        distancia: 0,
        esCentro: n.path === '_INDICE.md',
        sinResolver: false,
        esTag: false,
        updated: n.updated
      }));
      const aristas: LocalGraphEdge[] = (vault.aristas || []).map((e) => ({
        origen: e.origen,
        destino: e.destino,
        dirigida: true
      }));
      return { nodos, aristas };
    }
    const nodos: LocalGraphNode[] = vault.blackHoleGraph.nodes.map((n) => ({
      id: n.path,
      path: n.path,
      titulo: n.title,
      carpeta: n.path === '_INDICE.md' ? 'Raíz' : n.region,
      tipo: n.tipo || 'nota',
      grado: n.degree || 0,
      tokens: n.tokens || 0,
      distancia: 0,
      esCentro: n.path === '_INDICE.md',
      sinResolver: false,
      esTag: false,
      updated: n.updated
    }));
    const aristas: LocalGraphEdge[] = vault.blackHoleGraph.edges
      .map(([a, b]) => {
        const na = vault.blackHoleGraph.nodes[a];
        const nb = vault.blackHoleGraph.nodes[b];
        if (!na || !nb) return null;
        return { origen: na.path, destino: nb.path, dirigida: false };
      })
      .filter(Boolean) as LocalGraphEdge[];
    return { nodos, aristas };
  }, [vault]);

  const abrirConNotaPorDefecto = (modoDestino: 'local' | 'markdown') => {
    const fallbackPath =
      selectedPath ||
      vault?.notas?.find((n) => n.path === '_INDICE.md')?.path ||
      vault?.blackHoleGraph.nodes[0]?.path ||
      null;
    if (fallbackPath) {
      if (!selectedPath) setSelectedPath(fallbackPath);
      setViewMode(modoDestino);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] w-screen h-screen flex flex-col bg-[#05060a] text-slate-100 overflow-hidden">
      {/* BARRA SUPERIOR DEL MÓDULO (h-14 + pl-[84px] para dejar libres los botones de semáforo nativos de macOS) */}
      <header className="h-14 flex-shrink-0 pl-[84px] pr-4 border-b border-white/[0.08] bg-[#0b0d14] flex items-center justify-between gap-3 z-30 app-drag select-none">
        <div className="flex items-center gap-2.5 min-w-0 no-drag">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Ocultar barra lateral (100% lienzo)' : 'Mostrar barra lateral de bóveda'}
            className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white inline-flex items-center justify-center flex-shrink-0"
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500/30 to-purple-600/30 border border-amber-400/40 flex items-center justify-center flex-shrink-0">
              <Orbit className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate flex items-center gap-2">
                <span>Bóveda de Memoria · Agujero Negro</span>
                {selectedPath && viewMode !== 'blackhole' && (
                  <span className="text-[11px] font-normal text-zinc-400 truncate hidden lg:inline">
                    / {selectedPath}
                  </span>
                )}
              </div>
              {vault && (
                <div className="text-[10px] text-zinc-400 flex items-center gap-2 truncate">
                  <span>{vault.totalNotas} notas .md</span>
                  <span>·</span>
                  <span>{vault.totalEnlaces} enlaces</span>
                  <span>·</span>
                  <span className="text-emerald-400 font-medium">
                    Ahorro ~{vault.ahorroTokensPct}% tokens (~{vault.tokensPromedioPrompt} tok/video)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Selector de vistas: Agujero Negro 3D · Grafo Completo (Obsidian) · Grafo Local · Documento .md */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] no-drag flex-shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('blackhole')}
            className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              viewMode === 'blackhole'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Orbit className="w-3.5 h-3.5" />
            <span>Agujero Negro</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('obsidian')}
            className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              viewMode === 'obsidian'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
            }`}
            title="Ver toda la bóveda completa con la estética interactiva de Obsidian"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Grafo Completo</span>
          </button>
          <button
            type="button"
            onClick={() => abrirConNotaPorDefecto('local')}
            className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              viewMode === 'local'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
            }`}
            title={selectedPath ? 'Ver grafo local de este bloque (estilo Obsidian)' : 'Abrir grafo local de _INDICE.md'}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Grafo Local</span>
          </button>
          <button
            type="button"
            onClick={() => abrirConNotaPorDefecto('markdown')}
            className={`h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-all ${
              viewMode === 'markdown'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
            }`}
            title={selectedPath ? 'Ver o editar el archivo .md real' : 'Abrir _INDICE.md'}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Documento .md</span>
          </button>
        </div>

        {/* Acciones derechas: Sincronizar + Volver al Studio */}
        <div className="flex items-center gap-1.5 flex-shrink-0 no-drag">
          <button
            type="button"
            disabled={syncing}
            onClick={() => cargarVault(true)}
            title="Sincronizar todos los videos de TRAMA Studio y TikTok a archivos .md"
            className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin text-amber-400' : ''}`} />
            <span className="hidden md:inline">{syncing ? 'Sincronizando…' : 'Sincronizar'}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              title="Volver a TRAMA Studio (Esc)"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Volver al Studio</span>
            </button>
          )}
        </div>
      </header>

      {/* CUERPO: SIDEBAR OBSIDIAN + ESCENARIO PRINCIPAL */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* SIDEBAR DE TODOS LOS BLOQUES DE MEMORIA Y GRAFOS (.md) */}
        {sidebarOpen && (
          <aside className="w-72 flex-shrink-0 border-r border-white/[0.08] bg-[#090b11] flex flex-col min-h-0 select-none">
            {/* Accesos directos a vistas globales (Agujero Negro 3D + Grafo Completo Obsidian) + Buscador */}
            <div className="p-3 space-y-2 border-b border-white/[0.07]">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('blackhole');
                    setSelectedBhNode(null);
                    bhControllerRef.current?.resetCamera();
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                    viewMode === 'blackhole'
                      ? 'bg-gradient-to-br from-amber-500/20 via-orange-500/15 to-purple-500/20 border-amber-400/50 text-amber-200 shadow-lg shadow-amber-500/10'
                      : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/[0.08] text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <Orbit className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                    <span className="text-[9.5px] font-mono px-1 rounded bg-black/40 text-amber-300 border border-amber-400/25">
                      {vault?.totalNotas ?? 0}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold truncate mt-1">Agujero Negro</div>
                  <div className="text-[9.5px] text-zinc-400 truncate">Galaxia 3D</div>
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode('obsidian')}
                  className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                    viewMode === 'obsidian'
                      ? 'bg-gradient-to-br from-sky-500/20 via-purple-500/15 to-amber-500/20 border-amber-400/50 text-amber-200 shadow-lg shadow-amber-500/10'
                      : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/[0.08] text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <Share2 className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
                    <span className="text-[9.5px] font-mono px-1 rounded bg-black/40 text-sky-300 border border-sky-400/25">
                      2D
                    </span>
                  </div>
                  <div className="text-[11px] font-bold truncate mt-1">Grafo Completo</div>
                  <div className="text-[9.5px] text-zinc-400 truncate">Estilo Obsidian</div>
                </button>
              </div>

              {/* Buscador instantáneo de bloques .md */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar bloques .md y grafos…"
                  className="w-full h-8 pl-8 pr-7 rounded-lg bg-white/[0.04] border border-white/[0.09] text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/50"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Árbol de carpetas y notas .md */}
            <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1.5">
              {loading && !vault ? (
                <div className="p-4 text-center text-xs text-zinc-500">Indexando bóveda .md…</div>
              ) : carpetasFiltradas.length === 0 ? (
                <div className="p-4 text-center text-xs text-zinc-500">
                  {searchQuery ? 'Sin coincidencias en la bóveda.' : 'Pulsa «Sincronizar» para construir la bóveda .md.'}
                </div>
              ) : (
                carpetasFiltradas.map((folder) => {
                  const isCollapsed = Boolean(collapsedFolders[folder.nombre]) && !searchQuery;
                  const dotCls = DOT_POR_CARPETA[folder.nombre] || 'bg-zinc-400';
                  return (
                    <div key={folder.nombre} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedFolders((prev) => ({ ...prev, [folder.nombre]: !prev[folder.nombre] }))
                        }
                        className="w-full px-2 py-1.5 rounded-lg hover:bg-white/[0.05] flex items-center justify-between text-[11px] font-semibold text-zinc-300"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-zinc-500" /> : <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />}
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${dotCls}`} />
                          <Folder className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                          <span className="truncate">{folder.nombre}</span>
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500">{folder.notas.length}</span>
                      </button>

                      {!isCollapsed && (
                        <div className="pl-3 space-y-0.5">
                          {folder.notas.map((nota) => {
                            const active = selectedPath === nota.path;
                            return (
                              <div
                                key={nota.path}
                                onClick={() => handleSelectFromSidebar(nota.path)}
                                className={`group px-2.5 py-1.5 rounded-lg cursor-pointer flex items-center justify-between gap-2 transition-colors border ${
                                  active
                                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                                    : 'border-transparent text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12px] font-medium truncate" title={nota.titulo}>
                                    {nota.titulo}
                                  </div>
                                  <div className="text-[10px] text-zinc-500 flex items-center gap-1.5">
                                    <span>{nota.grado} enlaces</span>
                                    <span>·</span>
                                    <span className="font-mono">{nota.tokens}t</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPath(nota.path);
                                      setViewMode('local');
                                    }}
                                    title="Abrir Grafo Local"
                                    className="p-1 rounded hover:bg-white/10 text-zinc-300 hover:text-amber-300"
                                  >
                                    <Network className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPath(nota.path);
                                      setViewMode('markdown');
                                    }}
                                    title="Abrir documento .md"
                                    className="p-1 rounded hover:bg-white/10 text-zinc-300 hover:text-sky-300"
                                  >
                                    <FileText className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Pie de sidebar: Ahorro de tokens + Nueva Nota .md */}
            <div className="p-2.5 border-t border-white/[0.08] space-y-2 bg-[#07090f]">
              {vault && (
                <div className="px-2.5 py-2 rounded-lg bg-emerald-500/[0.07] border border-emerald-500/20 text-[10.5px] space-y-0.5">
                  <div className="flex items-center justify-between text-emerald-300 font-semibold">
                    <span className="inline-flex items-center gap-1"><Cpu className="w-3 h-3" /> Memoria .md compartida</span>
                    <span>-{vault.ahorroTokensPct}% tok</span>
                  </div>
                  <div className="text-zinc-400">
                    Bóveda: {vault.totalTokensBoveda.toLocaleString('es')} tok · Prompt: ~{vault.tokensPromedioPrompt} tok
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setNewNoteOpen(true)}
                className="w-full h-8 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva nota .md</span>
              </button>
            </div>
          </aside>
        )}

        {/* ÁREA PRINCIPAL (AGUJERO NEGRO / GRAFO LOCAL OBSIDIAN / DOCUMENTO .md) */}
        <div className="flex-1 relative min-w-0 min-h-0 flex flex-col overflow-hidden">
          {errorMsg && (
            <div className="px-4 py-2 bg-rose-950/80 border-b border-rose-500/30 text-xs text-rose-200 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {/* VISTA 1: AGUJERO NEGRO 3D (TODOS LOS GRAFOS — second-brain-black-hole WebGL2) */}
          {viewMode === 'blackhole' && (
            <div className="relative flex-1 w-full h-full bg-[#04050a] overflow-hidden">
              {!webglOk ? (
                <div className="h-full flex items-center justify-center p-8 text-center text-sm text-zinc-400">
                  WebGL2 no está disponible en este visor. Selecciona cualquier nota en la sidebar para ver su Grafo Local 2D o su archivo .md.
                </div>
              ) : (
                <div ref={bhContainerRef} className="absolute inset-0 w-full h-full" />
              )}

              {/* Selector de Sectores Galácticos arriba a la izquierda (sin backdrop-blur para 60 FPS fluidos) */}
              {regionesDisponibles.length > 0 && (
                <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[65%] pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRegion(null);
                      bhControllerRef.current?.resetCamera();
                    }}
                    className={`h-7 px-2.5 rounded-full border text-[11px] font-medium transition-colors inline-flex items-center gap-1 ${
                      !activeRegion
                        ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
                        : 'bg-[#090c14]/90 border-white/12 text-zinc-300 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <Compass className="w-3 h-3" />
                    <span>Toda la galaxia</span>
                  </button>
                  {regionesDisponibles.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => bhControllerRef.current?.focusRegion(activeRegion === reg ? null : reg)}
                      className={`h-7 px-2.5 rounded-full border text-[11px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                        activeRegion === reg
                          ? 'bg-white/18 border-white/45 text-white'
                          : 'bg-[#090c14]/90 border-white/12 text-zinc-300 hover:text-white hover:border-white/25'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${DOT_POR_CARPETA[reg] || 'bg-amber-400'}`} />
                      <span>{reg}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Controles de cámara y conexiones del Agujero Negro abajo a la izquierda */}
              <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => bhControllerRef.current?.zoomBy(1.25)}
                  title="Acercar"
                  className="w-8 h-8 rounded-lg bg-[#090c14]/90 border border-white/14 text-zinc-300 hover:text-white inline-flex items-center justify-center"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => bhControllerRef.current?.zoomBy(0.8)}
                  title="Alejar"
                  className="w-8 h-8 rounded-lg bg-[#090c14]/90 border border-white/14 text-zinc-300 hover:text-white inline-flex items-center justify-center"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBhNode(null);
                    setActiveRegion(null);
                    bhControllerRef.current?.resetCamera();
                  }}
                  title="Restablecer órbita"
                  className="w-8 h-8 rounded-lg bg-[#090c14]/90 border border-white/14 text-zinc-300 hover:text-white inline-flex items-center justify-center"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !bhMotion;
                    setBhMotion(next);
                    bhControllerRef.current?.setMotion(next);
                  }}
                  title={bhMotion ? 'Pausar órbita y acreción' : 'Reanudar órbita'}
                  className="h-8 px-2.5 rounded-lg bg-[#090c14]/90 border border-white/14 text-zinc-300 hover:text-white text-[11px] inline-flex items-center gap-1.5"
                >
                  {bhMotion ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{bhMotion ? 'Órbita' : 'Pausado'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode((m) => (m === 'vivid' ? 'max' : m === 'max' ? 'focus' : 'vivid'))}
                  title="Cambiar intensidad de conexiones del grafo"
                  className={`h-8 px-2.5 rounded-lg border text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                    linkMode === 'max'
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                      : 'bg-[#090c14]/90 border-white/14 text-zinc-200 hover:text-white'
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5 text-sky-400" />
                  <span>Conexiones: {linkMode === 'max' ? 'Máximas' : linkMode === 'vivid' ? 'Nítidas' : 'Solo foco'}</span>
                </button>
                {bhFps !== null && (
                  <span className="px-2 py-1 rounded-lg bg-[#090c14]/90 border border-white/[0.1] font-mono text-[10px] text-emerald-400">
                    {bhFps} FPS
                  </span>
                )}
              </div>

              {/* Tarjeta inspectora flotante al hacer clic en una estrella del Agujero Negro */}
              {selectedBhNode && (
                <div className="absolute top-3 right-3 z-20 w-80 max-h-[calc(100%-24px)] overflow-y-auto rounded-2xl bg-[#0c0f18]/95 border border-white/15 shadow-2xl p-4 space-y-3 pointer-events-auto">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        <span className={`w-2 h-2 rounded-full ${DOT_POR_CARPETA[selectedBhNode.region] || 'bg-amber-400'}`} />
                        <span>{selectedBhNode.category}</span>
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5 leading-snug">{selectedBhNode.title}</h3>
                      <div className="text-[11px] text-zinc-400 font-mono truncate mt-0.5">{selectedBhNode.path}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBhNode(null)}
                      className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {selectedBhIdea && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200">
                      Orbita seleccionada: <strong>{selectedBhIdea}</strong>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                    <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-zinc-200">{selectedBhNode.degree} conexiones</span>
                    {selectedBhNode.tokens ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono">{selectedBhNode.tokens} tokens</span>
                    ) : null}
                    {selectedBhNode.updated && (
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400">{selectedBhNode.updated}</span>
                    )}
                  </div>

                  {selectedBhNode.resumen && (
                    <p className="text-xs text-zinc-300 leading-relaxed">{selectedBhNode.resumen}</p>
                  )}

                  {selectedBhNode.ideas && selectedBhNode.ideas.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Secciones en órbita (## / ###)</div>
                      <div className="flex flex-wrap gap-1">
                        {selectedBhNode.ideas.slice(0, 6).map((idea, idx) => (
                          <span key={idx} className="text-[10.5px] px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-400/20 text-sky-200">
                            {idea}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPath(selectedBhNode.path);
                        setViewMode('local');
                      }}
                      className="h-8 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Network className="w-3.5 h-3.5" />
                      <span>Grafo Local</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPath(selectedBhNode.path);
                        setViewMode('markdown');
                        setMdTab('preview');
                      }}
                      className="h-8 px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Ver .md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPath(selectedBhNode.path);
                        setViewMode('obsidian');
                      }}
                      className="col-span-2 h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-200 hover:text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-3 h-3 text-sky-400" />
                      <span>Ver en Grafo Completo (Obsidian)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ayuda sutil abajo a la derecha cuando no hay estrella seleccionada (oculta en anchos pequeños para no chocar con controles) */}
              {!selectedBhNode && (
                <div className="hidden xl:block absolute bottom-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-[#090c14]/88 border border-white/10 text-[11px] text-zinc-400 pointer-events-none">
                  Arrastra para rotar · Rueda para zoom · Pasa el cursor sobre cualquier estrella para iluminar sus conexiones
                </div>
              )}
            </div>
          )}

          {/* VISTA 2: GRAFO COMPLETO ESTILO OBSIDIAN (TODA LA BÓVEDA EN 2D CON NODOS PONDERADOS POR GRADO) */}
          {viewMode === 'obsidian' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 min-h-0">
                <ObsidianLocalGraph
                  modo="global"
                  centroPath={selectedPath}
                  nodos={fullObsidianGraph.nodos}
                  aristas={fullObsidianGraph.aristas}
                  onSelectNote={(p) => setSelectedPath(p)}
                  onOpenLocal={(p) => {
                    setSelectedPath(p);
                    setViewMode('local');
                  }}
                  onOpenMarkdown={(p) => {
                    setSelectedPath(p);
                    setViewMode('markdown');
                    setMdTab('preview');
                  }}
                  onLocateBlackHole={(p) => ubicarEnAgujeroNegro(p)}
                />
              </div>
            </div>
          )}

          {/* VISTA 3: GRAFO LOCAL ESTILO OBSIDIAN (DEL BLOQUE SELECCIONADO) */}
          {viewMode === 'local' && selectedPath && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-2 border-b border-white/[0.07] bg-[#0c0e16] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="font-semibold text-white truncate">{noteDetail?.titulo || selectedPath}</span>
                  <span className="text-[11px] text-zinc-500 font-mono hidden md:inline">{selectedPath}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('obsidian')}
                    className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>Grafo Completo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => ubicarEnAgujeroNegro(selectedPath)}
                    className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1.5"
                  >
                    <Orbit className="w-3.5 h-3.5 text-amber-400" />
                    <span>Agujero Negro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('markdown')}
                    className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ver como .md</span>
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <ObsidianLocalGraph
                  modo="local"
                  centroPath={selectedPath}
                  nodos={localGraph.nodos}
                  aristas={localGraph.aristas}
                  filtros={localFilters}
                  onChangeFiltros={setLocalFilters}
                  onSelectNote={(p) => setSelectedPath(p)}
                  onOpenMarkdown={(p) => {
                    setSelectedPath(p);
                    setViewMode('markdown');
                    setMdTab('preview');
                  }}
                />
              </div>
            </div>
          )}

          {/* VISTA 3: DOCUMENTO .md REAL + EDITOR + PANEL OBSIDIAN DE BACKLINKS */}
          {viewMode === 'markdown' && selectedPath && (
            <div className="flex-1 flex min-h-0 overflow-hidden bg-[#0a0c12]">
              {/* Columna principal del documento .md */}
              <div className="flex-1 flex flex-col min-w-0 min-h-0">
                <div className="px-4 py-2 border-b border-white/[0.08] bg-[#0e111a] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => setMdTab('preview')}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                          mdTab === 'preview' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lectura</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMdTab('edit')}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
                          mdTab === 'edit' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar .md</span>
                      </button>
                    </div>
                    {noteDetail && (
                      <span className="text-[11px] font-mono text-emerald-400 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25">
                        ~{noteDetail.tokens} tokens
                      </span>
                    )}
                    {saveToast && (
                      <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> {saveToast}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('local')}
                      className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Network className="w-3.5 h-3.5 text-amber-400" />
                      <span>Grafo Local</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => ubicarEnAgujeroNegro(selectedPath)}
                      className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Orbit className="w-3.5 h-3.5 text-amber-400" />
                      <span>Agujero Negro</span>
                    </button>
                    {mdTab === 'edit' && (
                      <button
                        type="button"
                        disabled={savingNote}
                        onClick={handleSaveNote}
                        className="h-7 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingNote ? 'Guardando…' : 'Guardar .md'}</span>
                      </button>
                    )}
                    {selectedPath !== '_INDICE.md' && (
                      <button
                        type="button"
                        onClick={handleDeleteNote}
                        title="Eliminar archivo .md"
                        className="w-7 h-7 rounded-lg hover:bg-rose-500/20 text-zinc-500 hover:text-rose-400 inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto">
                  {mdTab === 'preview' ? (
                    <div className="max-w-3xl mx-auto p-6">
                      <MarkdownObsidianPreview
                        contenido={noteDetail?.contenido || ''}
                        onNavigateLink={handleNavigateWikilink}
                      />
                    </div>
                  ) : (
                    <textarea
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      spellCheck={false}
                      className="w-full h-full p-5 bg-[#07090e] text-zinc-100 font-mono text-[12.5px] leading-relaxed outline-none resize-none"
                    />
                  )}
                </div>
              </div>

              {/* Panel derecho estilo Obsidian: Backlinks + Enlaces salientes + Idea Orbs */}
              <aside className="w-72 flex-shrink-0 border-l border-white/[0.08] bg-[#0d1018] overflow-y-auto p-3.5 space-y-4 hidden lg:block">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1"><ArrowDownLeft className="w-3 h-3 text-emerald-400" /> Backlinks (entrantes)</span>
                    <span className="font-mono">{noteDetail?.backlinks.length || 0}</span>
                  </div>
                  {noteDetail?.backlinks.length ? (
                    <div className="space-y-1.5">
                      {noteDetail.backlinks.map((bl, idx) => (
                        <button
                          key={`${bl.path}-${idx}`}
                          type="button"
                          onClick={() => setSelectedPath(bl.path)}
                          className="w-full text-left p-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] space-y-1 transition-colors"
                        >
                          <div className="text-xs font-semibold text-zinc-100 truncate">{bl.titulo}</div>
                          <div className="text-[10px] text-zinc-500 truncate">{bl.carpeta} · L{bl.linea}</div>
                          {bl.contexto && (
                            <div className="text-[10.5px] text-zinc-400 line-clamp-2 font-mono opacity-80">{bl.contexto}</div>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">Sin menciones entrantes todavía.</p>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1"><ArrowUpRight className="w-3 h-3 text-amber-400" /> Enlaces salientes</span>
                    <span className="font-mono">{noteDetail?.forelinks.length || 0}</span>
                  </div>
                  {noteDetail?.forelinks.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {noteDetail.forelinks.map((fl) => (
                        <button
                          key={fl.path}
                          type="button"
                          onClick={() => setSelectedPath(fl.path)}
                          className="text-[11px] px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-200 truncate max-w-full"
                        >
                          {fl.titulo}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-zinc-500">Sin enlaces [[wikilink]] salientes.</p>
                  )}
                </div>

                {noteDetail && noteDetail.ideas.length > 0 && (
                  <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Idea Orbs en el Agujero Negro ({noteDetail.ideas.length})
                    </div>
                    <div className="space-y-1">
                      {noteDetail.ideas.map((idea, idx) => (
                        <div key={idx} className="text-[11px] px-2 py-1 rounded bg-sky-500/10 border border-sky-400/15 text-sky-200 truncate">
                          ## {idea}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {noteDetail?.absPath && (
                  <div className="border-t border-white/[0.08] pt-3 text-[10px] text-zinc-500 font-mono break-all">
                    Archivo en disco: {noteDetail.absPath}
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>

      {/* MODAL PARA CREAR NUEVA NOTA .md */}
      {newNoteOpen && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#11141e] border border-white/15 shadow-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                Crear bloque de memoria (.md)
              </h3>
              <button type="button" onClick={() => setNewNoteOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Las notas .md creadas aquí se comparten automáticamente con <strong>todos los videos de TRAMA Studio</strong> (ahorrando tokens) y aparecen al instante como estrellas en el Agujero Negro.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="Título del bloque .md…"
                className="sm:col-span-2 h-9 px-3 rounded-lg bg-black/40 border border-white/12 text-xs text-white outline-none focus:border-amber-400"
              />
              <select
                value={newNoteFolder}
                onChange={(e) => setNewNoteFolder(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-black/40 border border-white/12 text-xs text-zinc-200 outline-none focus:border-amber-400"
              >
                <option value="Notas">Notas</option>
                <option value="Temas">Temas</option>
                <option value="Entidades">Entidades</option>
                <option value="Formulas">Formulas</option>
                <option value="Referencias">Referencias</option>
              </select>
            </div>

            <textarea
              rows={5}
              value={newNoteBody}
              onChange={(e) => setNewNoteBody(e.target.value)}
              placeholder="Escribe tu conocimiento, reglas de estilo, notas o enlaces [[Nombre de otra nota]]…"
              className="w-full p-3 rounded-lg bg-black/40 border border-white/12 text-xs text-zinc-100 font-mono outline-none focus:border-amber-400 resize-none"
            />

            <input
              type="text"
              value={newNoteTags}
              onChange={(e) => setNewNoteTags(e.target.value)}
              placeholder="Etiquetas separadas por coma (ej. tono-bity, guion, ia)"
              className="w-full h-9 px-3 rounded-lg bg-black/40 border border-white/12 text-xs text-white outline-none focus:border-amber-400"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewNoteOpen(false)}
                className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!newNoteTitle.trim() || savingNote}
                onClick={handleCreateNote}
                className="h-8 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
              >
                {savingNote ? 'Creando…' : 'Crear archivo .md'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
