import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  SlidersHorizontal,
  Play,
  Pause,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  FileText,
  Sparkles,
  X,
  Network,
  Orbit,
  Search
} from 'lucide-react';

export interface LocalGraphNode {
  id: string;
  path: string | null;
  titulo: string;
  carpeta: string;
  tipo: string;
  grado: number;
  tokens: number;
  distancia: number;
  esCentro: boolean;
  sinResolver: boolean;
  esTag: boolean;
  updated?: string;
}

export interface LocalGraphEdge {
  origen: string;
  destino: string;
  dirigida: boolean;
}

export interface LocalGraphFilters {
  profundidad: number;
  incluirSalientes: boolean;
  incluirEntrantes: boolean;
  incluirInterconexiones: boolean;
  incluirTags: boolean;
  ocultarSinResolver: boolean;
}

interface ObsidianLocalGraphProps {
  modo?: 'global' | 'local';
  centroPath?: string | null;
  nodos: LocalGraphNode[];
  aristas: LocalGraphEdge[];
  filtros?: LocalGraphFilters;
  onChangeFiltros?: (next: LocalGraphFilters) => void;
  onSelectNote: (path: string) => void;
  onOpenLocal?: (path: string) => void;
  onOpenMarkdown: (path: string) => void;
  onLocateBlackHole?: (path: string) => void;
}

interface SimNode extends LocalGraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  pinned?: boolean;
}

const COLOR_POR_CARPETA: Record<string, string> = {
  'Videos TRAMA': '#f59e0b',
  'TikTok Propio': '#fb7185',
  Entidades: '#38bdf8',
  Temas: '#34d399',
  Formulas: '#c084fc',
  Referencias: '#fb923c',
  Notas: '#e2e8f0',
  'Raíz': '#fde047',
  Tags: '#818cf8',
  'Sin resolver': '#64748b'
};

const ORDEN_LEYENDA = [
  'Videos TRAMA',
  'TikTok Propio',
  'Entidades',
  'Temas',
  'Formulas',
  'Referencias',
  'Notas',
  'Raíz'
];

function colorDeNodo(n: LocalGraphNode): string {
  if (n.esTag) return '#818cf8';
  if (n.sinResolver) return '#64748b';
  if (n.path === '_INDICE.md') return '#fde047';
  return COLOR_POR_CARPETA[n.carpeta] || '#a78bfa';
}

/**
 * Motor de Grafo fiel a Obsidian 1.14.5 (analizado con craft-anything sobre obsidian.asar):
 *   - Soporta modo 'global' (toda la bóveda .md con grupos de color y tamaño proporcional al grado)
 *     y modo 'local' (subgrafo 1–3 saltos con filtros vZ).
 *   - Fuerzas W2: centerStrength, repelStrength, linkStrength, linkDistance + colisión de radios + dragNode.
 *   - Visualización: nodos ponderados por conexiones, showArrow, nodeSizeMultiplier, lineSizeMultiplier,
 *     textFadeMultiplier, hover dimming, zoom al cursor y timelapse cronológico (renderProgression).
 */
export const ObsidianLocalGraph: React.FC<ObsidianLocalGraphProps> = ({
  modo = 'local',
  centroPath = null,
  nodos,
  aristas,
  filtros,
  onChangeFiltros,
  onSelectNote,
  onOpenLocal,
  onOpenMarkdown,
  onLocateBlackHole
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  const esGlobal = modo === 'global';

  // Parámetros de fuerzas y visualización estilo Obsidian (W2 / setRenderOptions)
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [centerStrength, setCenterStrength] = useState(esGlobal ? 0.42 : 0.52);
  const [repelStrength, setRepelStrength] = useState(esGlobal ? 14 : 10);
  const [linkStrength, setLinkStrength] = useState(esGlobal ? 0.72 : 0.85);
  const [linkDistance, setLinkDistance] = useState(esGlobal ? 170 : 150);
  const [nodeSizeMul, setNodeSizeMul] = useState(1.1);
  const [lineThicknessMul, setLineThicknessMul] = useState(1.0);
  const [textFade, setTextFade] = useState(esGlobal ? -0.1 : 0.0);
  const [showArrow, setShowArrow] = useState(true);

  // Filtros interactivos del modo global (estilo Obsidian Graph View)
  const [globalSearch, setGlobalSearch] = useState('');
  const [showOrphans, setShowOrphans] = useState(true);
  const [hiddenGroups, setHiddenGroups] = useState<Record<string, boolean>>({});
  const [selectedGlobalNode, setSelectedGlobalNode] = useState<LocalGraphNode | null>(null);

  // Timelapse cronológico (Obsidian renderProgression)
  const [timelapseOn, setTimelapseOn] = useState(false);
  const [timelapseProgress, setTimelapseProgress] = useState(1);

  const [hoveredNode, setHoveredNode] = useState<LocalGraphNode | null>(null);

  // Conteo por carpeta para los grupos de color interactivos
  const gruposPresentes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodos) {
      const k = n.path === '_INDICE.md' ? 'Raíz' : n.carpeta;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => {
      const ia = ORDEN_LEYENDA.indexOf(a[0]);
      const ib = ORDEN_LEYENDA.indexOf(b[0]);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0], 'es');
    });
  }, [nodos]);

  // Subconjunto visible tras filtros globales (carpeta, búsqueda, huérfanos)
  const { nodosVisibles, aristasVisibles } = useMemo(() => {
    if (!esGlobal) {
      return { nodosVisibles: nodos, aristasVisibles: aristas };
    }
    const q = globalSearch.trim().toLowerCase();
    const keptIds = new Set<string>();
    const filteredNodes: LocalGraphNode[] = [];
    for (const n of nodos) {
      const grupo = n.path === '_INDICE.md' ? 'Raíz' : n.carpeta;
      if (hiddenGroups[grupo]) continue;
      if (!showOrphans && (n.grado || 0) === 0) continue;
      if (q && !n.titulo.toLowerCase().includes(q) && !grupo.toLowerCase().includes(q) && !(n.path || '').toLowerCase().includes(q)) {
        continue;
      }
      keptIds.add(n.id);
      filteredNodes.push(n);
    }
    const filteredEdges = aristas.filter((e) => keptIds.has(e.origen) && keptIds.has(e.destino));
    return { nodosVisibles: filteredNodes, aristasVisibles: filteredEdges };
  }, [esGlobal, nodos, aristas, globalSearch, showOrphans, hiddenGroups]);

  // Ajustar valores por defecto al alternar entre global y local
  useEffect(() => {
    setCenterStrength(esGlobal ? 0.42 : 0.52);
    setRepelStrength(esGlobal ? 14 : 10);
    setLinkStrength(esGlobal ? 0.72 : 0.85);
    setLinkDistance(esGlobal ? 170 : 150);
    setTextFade(esGlobal ? -0.1 : 0.0);
    setTimelapseOn(false);
    setTimelapseProgress(1);
    if (!esGlobal) {
      setSelectedGlobalNode(null);
      setHiddenGroups({});
      setGlobalSearch('');
    }
  }, [esGlobal]);

  // Estado mutable de física y cámara para 60fps sin re-renders de React
  const simRef = useRef<{
    nodes: SimNode[];
    nodeMap: Map<string, SimNode>;
    edges: { a: SimNode; b: SimNode; dirigida: boolean }[];
    neighbors: Map<string, Set<string>>;
    maxDegree: number;
    alpha: number;
    camX: number;
    camY: number;
    targetCamX: number | null;
    targetCamY: number | null;
    zoom: number;
    hoverId: string | null;
    selectedId: string | null;
    dragNode: SimNode | null;
    panning: boolean;
    pointerMoved: boolean;
    lastX: number;
    lastY: number;
    lastClickId: string | null;
    lastClickTime: number;
  }>({
    nodes: [],
    nodeMap: new Map(),
    edges: [],
    neighbors: new Map(),
    maxDegree: 12,
    alpha: 0.9,
    camX: 0,
    camY: 0,
    targetCamX: null,
    targetCamY: null,
    zoom: 1,
    hoverId: null,
    selectedId: null,
    dragNode: null,
    panning: false,
    pointerMoved: false,
    lastX: 0,
    lastY: 0,
    lastClickId: null,
    lastClickTime: 0
  });

  const paramsRef = useRef({
    esGlobal,
    centerStrength,
    repelStrength,
    linkStrength,
    linkDistance,
    nodeSizeMul,
    lineThicknessMul,
    textFade,
    showArrow,
    timelapseProgress
  });
  paramsRef.current = {
    esGlobal,
    centerStrength,
    repelStrength,
    linkStrength,
    linkDistance,
    nodeSizeMul,
    lineThicknessMul,
    textFade,
    showArrow,
    timelapseProgress
  };

  // Orden cronológico para el timelapse de Obsidian
  const ordenCronologico = useMemo(() => {
    const ordenados = [...nodosVisibles].sort((a, b) => {
      if (!esGlobal && a.esCentro) return -1;
      if (!esGlobal && b.esCentro) return 1;
      return (a.updated || '9999').localeCompare(b.updated || '9999') || b.grado - a.grado;
    });
    const m = new Map<string, number>();
    ordenados.forEach((n, idx) => m.set(n.id, idx));
    return m;
  }, [nodosVisibles, esGlobal]);
  const ordenRef = useRef(ordenCronologico);
  ordenRef.current = ordenCronologico;

  // Sincronizar selección externa (desde sidebar) en modo global: resaltar y enfocar suavemente sin reiniciar física
  useEffect(() => {
    if (!esGlobal) {
      simRef.current.selectedId = null;
      return;
    }
    if (!centroPath) {
      simRef.current.selectedId = null;
      setSelectedGlobalNode(null);
      return;
    }
    const alreadySelected = simRef.current.selectedId === centroPath;
    const found = simRef.current.nodeMap.get(centroPath) || null;
    simRef.current.selectedId = found ? found.id : null;
    setSelectedGlobalNode(found ? nodosVisibles.find((n) => n.id === found.id) || null : null);
    // Solo mover cámara suavemente cuando viene desde la sidebar externa (no al hacer clic directo en el lienzo)
    if (found && !alreadySelected) {
      simRef.current.targetCamX = -found.x * simRef.current.zoom;
      simRef.current.targetCamY = -found.y * simRef.current.zoom;
    }
    wakeRef.current();
  }, [centroPath, esGlobal, nodosVisibles]);

  // Inicializar nodos y aristas de física + precalentamiento inmediato para una constelación orgánica instantánea
  useEffect(() => {
    const prevMap = simRef.current.nodeMap;
    const total = Math.max(1, nodosVisibles.length);
    const maxDeg = Math.max(12, ...nodosVisibles.map((n) => n.grado || 0));

    // Asignar ángulo base por carpeta en modo global para agrupar orgánicamente sin explosión inicial
    const folderList = [...new Set(nodosVisibles.map((n) => (n.path === '_INDICE.md' ? 'Raíz' : n.carpeta)))];
    const folderAngle = new Map<string, number>();
    folderList.forEach((f, idx) => folderAngle.set(f, (idx / Math.max(1, folderList.length)) * Math.PI * 2));

    const simNodes: SimNode[] = nodosVisibles.map((n, idx) => {
      const prev = prevMap.get(n.id);
      if (prev && prevMap.size > 0 && Math.abs(prevMap.size - total) < 35) {
        return { ...n, x: prev.x, y: prev.y, vx: prev.vx * 0.2, vy: prev.vy * 0.2, pinned: prev.pinned };
      }
      if (!esGlobal && n.esCentro) {
        return { ...n, x: 0, y: 0, vx: 0, vy: 0 };
      }
      if (esGlobal) {
        const degNorm = Math.min(1, (n.grado || 0) / maxDeg);
        const fKey = n.path === '_INDICE.md' ? 'Raíz' : n.carpeta;
        const baseAng = folderAngle.get(fKey) ?? 0;
        const golden = idx * 2.399963229728653;
        const ang = baseAng + ((golden % 1.4) - 0.7);
        // Los grandes hubs nacen más cerca del centro gravitacional, las hojas hacia la periferia
        const rad = (1 - degNorm * 0.68) * (150 + Math.sqrt(total) * 26) + ((idx % 5) * 18);
        return {
          ...n,
          x: Math.cos(ang) * rad,
          y: Math.sin(ang) * rad,
          vx: 0,
          vy: 0
        };
      }
      const ang = (idx / total) * Math.PI * 2 + n.distancia * 0.65;
      const rad = 115 * Math.max(1, n.distancia) + (idx % 4) * 26;
      return {
        ...n,
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        vx: 0,
        vy: 0
      };
    });

    const nodeMap = new Map(simNodes.map((n) => [n.id, n]));
    const neighbors = new Map<string, Set<string>>();
    for (const n of simNodes) neighbors.set(n.id, new Set([n.id]));

    const simEdges: { a: SimNode; b: SimNode; dirigida: boolean }[] = [];
    for (const e of aristasVisibles) {
      const a = nodeMap.get(e.origen);
      const b = nodeMap.get(e.destino);
      if (!a || !b || a === b) continue;
      simEdges.push({ a, b, dirigida: e.dirigida });
      neighbors.get(a.id)?.add(b.id);
      neighbors.get(b.id)?.add(a.id);
    }

    // Precalentar 45 pasos en modo global (o 20 en local) para mostrar el grafo ya estructurado al instante
    const warmSteps = esGlobal ? 45 : 18;
    const cs = esGlobal ? 0.42 : 0.52;
    const rs = esGlobal ? 14 : 10;
    const ls = esGlobal ? 0.72 : 0.85;
    const ld = esGlobal ? 170 : 150;
    const repK = rs * (esGlobal ? 540 : 360);
    let warmAlpha = 0.9;

    const estRadius = (n: SimNode) => {
      const ratio = Math.min(1, Math.pow(Math.max(0, n.grado || 0) / maxDeg, 0.72));
      return 4.0 + ratio * 19.0;
    };

    for (let step = 0; step < warmSteps; step++) {
      for (let i = 0; i < simNodes.length; i++) {
        const a = simNodes[i];
        const rA = estRadius(a);
        for (let j = i + 1; j < simNodes.length; j++) {
          const b = simNodes[j];
          const rB = estRadius(b);
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let dist2 = dx * dx + dy * dy;
          if (dist2 < 4) {
            dx = ((i * 7 + j * 13) % 5) - 2 || 1;
            dy = ((i * 11 + j * 3) % 5) - 2 || -1;
            dist2 = dx * dx + dy * dy + 1;
          }
          const dist = Math.sqrt(dist2);
          const sizeWeight = 1 + (rA + rB) * 0.045;
          let force = (repK * sizeWeight / (dist2 + 160)) * warmAlpha;
          const minSep = rA + rB + 12;
          if (dist < minSep) {
            force += (minSep - dist) * 0.16;
          }
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          a.vx -= fx; a.vy -= fy;
          b.vx += fx; b.vy += fy;
        }
      }
      for (const e of simEdges) {
        const dx = e.b.x - e.a.x;
        const dy = e.b.y - e.a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (dist - ld) * ls * (esGlobal ? 0.018 : 0.03) * warmAlpha;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        e.a.vx += fx; e.a.vy += fy;
        e.b.vx -= fx; e.b.vy -= fy;
      }
      const pull = cs * 0.024 * warmAlpha;
      for (const n of simNodes) {
        const mult = !esGlobal && n.esCentro ? 3.2 : 1;
        n.vx -= n.x * pull * mult;
        n.vy -= n.y * pull * mult;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.x += n.vx;
        n.y += n.vy;
      }
      warmAlpha *= 0.985;
    }

    // Calcular encuadre automático para que quepa todo el grafo cómodamente en pantalla
    let maxSpan = 260;
    for (const n of simNodes) {
      maxSpan = Math.max(maxSpan, Math.abs(n.x) + 40, Math.abs(n.y) + 40);
    }
    const rect = containerRef.current?.getBoundingClientRect();
    const viewW = rect?.width || 1000;
    const viewH = rect?.height || 680;
    const autoZoom = esGlobal
      ? Math.max(0.32, Math.min(0.95, (Math.min(viewW, viewH) * 0.44) / maxSpan))
      : (simNodes.length > 28 ? 0.76 : simNodes.length > 14 ? 0.92 : 1.05);

    simRef.current.nodes = simNodes;
    simRef.current.nodeMap = nodeMap;
    simRef.current.edges = simEdges;
    simRef.current.neighbors = neighbors;
    simRef.current.maxDegree = maxDeg;
    simRef.current.alpha = 0.42;
    simRef.current.camX = 0;
    simRef.current.camY = 0;
    simRef.current.targetCamX = null;
    simRef.current.targetCamY = null;
    simRef.current.zoom = autoZoom;
    wakeRef.current();
  }, [nodosVisibles, aristasVisibles, esGlobal]);

  // Recalentar física al mover sliders de fuerza
  useEffect(() => {
    simRef.current.alpha = Math.max(simRef.current.alpha, 0.45);
    wakeRef.current();
  }, [centerStrength, repelStrength, linkStrength, linkDistance]);

  // Redibujar bajo demanda cuando cambian controles visuales o timelapse (0% CPU en reposo)
  useEffect(() => {
    wakeRef.current();
  }, [nodeSizeMul, lineThicknessMul, textFade, showArrow, timelapseProgress]);

  // Animación de Timelapse cronológico (Obsidian renderProgression)
  useEffect(() => {
    if (!timelapseOn) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTimelapseProgress((prev) => {
        const next = prev + dt * 0.22;
        if (next >= 1) {
          setTimelapseOn(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [timelapseOn]);

  // Bucle principal de física + renderizado Canvas 2D Retina
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = 800;
    let height = 560;

    function wake() {
      if (raf) return;
      raf = requestAnimationFrame(draw);
    }
    wakeRef.current = wake;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(260, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, width * height > 900000 ? 1.0 : 1.25);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      wake();
    };

    const radiusOf = (n: SimNode) => {
      const mul = paramsRef.current.nodeSizeMul;
      if (n.esTag) return 4.6 * mul;
      if (n.sinResolver) return 4.2 * mul;
      const maxD = Math.max(12, simRef.current.maxDegree || 12);
      const deg = Math.max(0, n.grado || 0);
      // Jerarquía fiel a Obsidian: hojas ~4.5px, medianos ~8.5px, mega-hubs ~20-23px!
      const ratio = Math.min(1, Math.pow(deg / maxD, 0.72));
      const base = 4.0 + ratio * 19.0;
      if (!paramsRef.current.esGlobal && n.esCentro) return Math.max(14, base * 1.12) * mul;
      return base * mul;
    };

    const stepPhysics = () => {
      const s = simRef.current;
      const {
        esGlobal: isGlob,
        centerStrength: cs,
        repelStrength: rs,
        linkStrength: ls,
        linkDistance: ld
      } = paramsRef.current;
      const arr = s.nodes;
      if (!arr.length) return;

      // Interpolación suave de cámara si se solicitó enfocar un nodo desde la sidebar
      if (s.targetCamX !== null && s.targetCamY !== null) {
        s.camX += (s.targetCamX - s.camX) * 0.14;
        s.camY += (s.targetCamY - s.camY) * 0.14;
        if (Math.hypot(s.targetCamX - s.camX, s.targetCamY - s.camY) < 0.8) {
          s.camX = s.targetCamX;
          s.camY = s.targetCamY;
          s.targetCamX = null;
          s.targetCamY = null;
        }
      }

      const alpha = s.alpha;
      if (alpha > 0.006 || s.dragNode) {
        const effAlpha = Math.max(alpha, s.dragNode ? 0.18 : 0);

        // 1. Repulsión par-a-par + separación suave anti-solape para hubs grandes
        const repK = rs * (isGlob ? 540 : 360);
        for (let i = 0; i < arr.length; i++) {
          const a = arr[i];
          const rA = radiusOf(a);
          for (let j = i + 1; j < arr.length; j++) {
            const b = arr[j];
            const rB = radiusOf(b);
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let dist2 = dx * dx + dy * dy;
            if (dist2 < 4) {
              dx = (Math.random() - 0.5) * 2;
              dy = (Math.random() - 0.5) * 2;
              dist2 = dx * dx + dy * dy + 1;
            }
            const dist = Math.sqrt(dist2);
            const sizeWeight = 1 + (rA + rB) * 0.042;
            let force = (repK * sizeWeight / (dist2 + 150)) * effAlpha;
            const minSep = rA + rB + 10;
            if (dist < minSep) {
              force += (minSep - dist) * 0.14;
            }
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            if (!a.pinned && a !== s.dragNode) { a.vx -= fx; a.vy -= fy; }
            if (!b.pinned && b !== s.dragNode) { b.vx += fx; b.vy += fy; }
          }
        }

        // 2. Resortes de enlace (linkStrength & linkDistance)
        const kSpring = ls * (isGlob ? 0.018 : 0.032) * effAlpha;
        for (const e of s.edges) {
          const dx = e.b.x - e.a.x;
          const dy = e.b.y - e.a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const diff = dist - ld;
          const f = diff * kSpring;
          const fx = (dx / dist) * f;
          const fy = (dy / dist) * f;
          if (!e.a.pinned && e.a !== s.dragNode) { e.a.vx += fx; e.a.vy += fy; }
          if (!e.b.pinned && e.b !== s.dragNode) { e.b.vx -= fx; e.b.vy -= fy; }
        }

        // 3. Atracción al centro (centerStrength)
        const pull = cs * 0.024 * effAlpha;
        for (const n of arr) {
          if (n.pinned || n === s.dragNode) continue;
          const mult = !isGlob && n.esCentro ? 3.2 : 1;
          n.vx -= n.x * pull * mult;
          n.vy -= n.y * pull * mult;
          n.vx *= 0.84;
          n.vy *= 0.84;
          n.x += n.vx;
          n.y += n.vy;
        }

        s.alpha *= 0.985;
      }
    };

    function draw() {
      if (!ctx) return;
      raf = 0;
      stepPhysics();
      const s = simRef.current;
      const {
        esGlobal: isGlob,
        showArrow: arrows,
        lineThicknessMul: lineMul,
        textFade: tf,
        timelapseProgress: tp
      } = paramsRef.current;
      const total = Math.max(1, s.nodes.length);
      const maxOrdenVisible = Math.max(1, Math.ceil(tp * total));

      ctx.clearRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width / 2 + s.camX, height / 2 + s.camY);
      ctx.scale(s.zoom, s.zoom);

      const focusId = s.hoverId || s.selectedId;
      const focusNeighbors = focusId ? s.neighbors.get(focusId) : null;
      const esVisible = (n: SimNode) => (ordenRef.current.get(n.id) ?? 0) < maxOrdenVisible;

      // Aristas agrupadas en 3 Path2D (ultra-rápido incluso con 1,200 enlaces)
      const idlePath = new Path2D();
      const dimPath = new Path2D();
      const activePath = new Path2D();
      let hasActiveEdge = false;
      for (const e of s.edges) {
        if (!esVisible(e.a) || !esVisible(e.b)) continue;
        const activa = focusId ? (e.a.id === focusId || e.b.id === focusId) : false;
        const atenuada = Boolean(focusId && !activa);
        const p = activa ? activePath : atenuada ? dimPath : idlePath;
        p.moveTo(e.a.x, e.a.y);
        p.lineTo(e.b.x, e.b.y);
        if (activa) hasActiveEdge = true;
      }

      const invSqrtZoom = 1 / Math.sqrt(Math.max(0.25, s.zoom));
      if (focusId) {
        ctx.strokeStyle = isGlob ? 'rgba(100, 116, 139, 0.09)' : 'rgba(100, 116, 139, 0.14)';
        ctx.lineWidth = 0.9 * lineMul * invSqrtZoom;
        ctx.stroke(dimPath);
      }
      ctx.strokeStyle = isGlob ? 'rgba(148, 163, 196, 0.28)' : 'rgba(125, 211, 252, 0.48)';
      ctx.lineWidth = (isGlob ? 1.05 : 1.3) * lineMul * invSqrtZoom;
      ctx.stroke(idlePath);

      if (hasActiveEdge) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.lineWidth = 2.1 * lineMul * invSqrtZoom;
        ctx.stroke(activePath);
      }

      // Flechas direccionales agrupadas (Obsidian showArrow)
      if (arrows && (!isGlob || s.zoom >= 0.55 || hasActiveEdge)) {
        const idleArrow = new Path2D();
        const activeArrow = new Path2D();
        for (const e of s.edges) {
          if (!e.dirigida || !esVisible(e.a) || !esVisible(e.b)) continue;
          const activa = focusId ? (e.a.id === focusId || e.b.id === focusId) : false;
          if (focusId && !activa) continue;
          if (isGlob && !activa && s.zoom < 0.7) continue;
          const dx = e.b.x - e.a.x;
          const dy = e.b.y - e.a.y;
          const dist = Math.hypot(dx, dy);
          const rDest = radiusOf(e.b) + 3.5;
          if (dist <= rDest + 10) continue;
          const tipX = e.b.x - (dx / dist) * rDest;
          const tipY = e.b.y - (dy / dist) * rDest;
          const arrowLen = (isGlob ? 6.5 : 7.5) * Math.min(1.2, invSqrtZoom);
          const angle = Math.atan2(dy, dx);
          const ap = activa ? activeArrow : idleArrow;
          ap.moveTo(tipX, tipY);
          ap.lineTo(tipX - arrowLen * Math.cos(angle - 0.42), tipY - arrowLen * Math.sin(angle - 0.42));
          ap.lineTo(tipX - arrowLen * Math.cos(angle + 0.42), tipY - arrowLen * Math.sin(angle + 0.42));
          ap.closePath();
        }
        ctx.fillStyle = isGlob ? 'rgba(148, 163, 196, 0.55)' : 'rgba(125, 211, 252, 0.72)';
        ctx.fill(idleArrow);
        if (hasActiveEdge) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.96)';
          ctx.fill(activeArrow);
        }
      }

      // Nodos ordenados por tamaño ascendente para que grandes hubs y nodo foco brillen limpios encima
      const sortedNodes = [...s.nodes].sort((a, b) => {
        const aFocus = a.id === focusId ? 1 : 0;
        const bFocus = b.id === focusId ? 1 : 0;
        if (aFocus !== bFocus) return aFocus - bFocus;
        return (a.grado || 0) - (b.grado || 0);
      });

      const placedLabels: [number, number, number][] = [];
      const maxDeg = Math.max(12, s.maxDegree || 12);

      for (const n of sortedNodes) {
        if (!esVisible(n)) continue;
        const r = radiusOf(n);
        const esFocus = focusId === n.id;
        const esCentroLocal = !isGlob && n.esCentro;
        const esVecino = Boolean(focusNeighbors?.has(n.id));
        const atenuado = Boolean(focusId && !esVecino);
        const col = colorDeNodo(n);

        // Halo suave del nodo central, activo o gran hub
        if (esCentroLocal || esFocus) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, r + (esCentroLocal ? 7 : 6), 0, Math.PI * 2);
          ctx.fillStyle = esCentroLocal ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 191, 36, 0.18)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, esFocus ? r * 1.12 : r, 0, Math.PI * 2);
        if (n.sinResolver) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fill();
          ctx.setLineDash([3, 2]);
          ctx.strokeStyle = atenuado ? 'rgba(100,116,139,0.2)' : '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.globalAlpha = atenuado ? 0.13 : 0.96;
          ctx.fillStyle = col;
          ctx.fill();
          ctx.lineWidth = (esCentroLocal || esFocus ? 2.2 : 1.15) * Math.min(1.3, invSqrtZoom);
          ctx.strokeStyle = esCentroLocal || esFocus ? '#fef3c7' : 'rgba(10, 12, 20, 0.85)';
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // Etiquetas estilo Obsidian (priorizando nodo foco, vecinos y grandes hubs, con anti-solape en modo global)
      const labelNodes = [...s.nodes].sort((a, b) => {
        const score = (n: SimNode) =>
          (n.id === focusId ? 10000 : 0) +
          (!isGlob && n.esCentro ? 9000 : 0) +
          (focusNeighbors?.has(n.id) ? 5000 : 0) +
          (n.grado || 0);
        return score(b) - score(a);
      });

      const baseFontPx = Math.max(9.5, Math.min(13.5, 11 * invSqrtZoom));
      for (const n of labelNodes) {
        if (!esVisible(n)) continue;
        const r = radiusOf(n);
        const esFocus = focusId === n.id;
        const esCentroLocal = !isGlob && n.esCentro;
        const esVecino = Boolean(focusNeighbors?.has(n.id));
        const atenuado = Boolean(focusId && !esVecino);
        const degRatio = Math.min(1, (n.grado || 0) / maxDeg);

        // Umbral progresivo fiel a Obsidian: hubs aparecen antes, hojas al acercar zoom
        const threshold = (isGlob ? 0.82 : 0.48) - degRatio * (isGlob ? 0.52 : 0.25) - tf * 0.42;
        const autoAlpha = Math.max(0, Math.min(1, (s.zoom - threshold) * 2.4));

        const mostrar = esCentroLocal || esFocus || (esVecino && Boolean(focusId)) || autoAlpha > 0.08;
        if (!mostrar) continue;

        const ty = n.y + r + 5 * invSqrtZoom;
        const fontSize = esCentroLocal || esFocus ? baseFontPx * 1.14 : baseFontPx * (0.94 + degRatio * 0.16);
        const texto = n.titulo.length > 32 ? `${n.titulo.slice(0, 31)}…` : n.titulo;
        const estHalfW = (texto.length * fontSize * 0.3) / s.zoom * s.zoom;

        // Evitar amontonamiento de texto en modo global (excepto foco y centro)
        if (isGlob && !esFocus && !esCentroLocal) {
          const minDy = fontSize * 1.35;
          if (placedLabels.some(([lx, ly, lw]) => Math.abs(lx - n.x) < (lw + estHalfW) * 0.82 && Math.abs(ly - ty) < minDy)) {
            continue;
          }
        }
        placedLabels.push([n.x, ty, estHalfW]);

        const alpha = esCentroLocal || esFocus ? 1 : atenuado ? 0.1 : esVecino && focusId ? 0.96 : autoAlpha;
        ctx.globalAlpha = alpha;
        ctx.font = `${esCentroLocal || esFocus || degRatio > 0.45 ? '600' : '500'} ${fontSize.toFixed(1)}px -apple-system, BlinkMacSystemFont, "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(8, 10, 16, 0.88)';
        ctx.fillText(texto, n.x + 1 * invSqrtZoom, ty + 1 * invSqrtZoom);
        ctx.fillStyle = esCentroLocal || esFocus ? '#fef3c7' : esVecino && focusId ? '#ffffff' : '#cbd5e1';
        ctx.fillText(texto, n.x, ty);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      const needsMore =
        s.alpha > 0.006 ||
        Boolean(s.dragNode) ||
        s.panning ||
        s.targetCamX !== null ||
        s.targetCamY !== null;
      if (needsMore) {
        raf = requestAnimationFrame(draw);
      }
    }

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Eventos de puntero: hit-test, drag-to-pin, pan y zoom al cursor
    const toWorld = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const s = simRef.current;
      return {
        wx: (sx - width / 2 - s.camX) / s.zoom,
        wy: (sy - height / 2 - s.camY) / s.zoom
      };
    };

    const hitTest = (wx: number, wy: number): SimNode | null => {
      const arr = simRef.current.nodes;
      let best: SimNode | null = null;
      let bestDist = Infinity;
      for (let i = arr.length - 1; i >= 0; i--) {
        const n = arr[i];
        const r = radiusOf(n) + 6 / Math.max(0.35, simRef.current.zoom);
        const d = Math.hypot(n.x - wx, n.y - wy);
        if (d <= r && d < bestDist) {
          best = n;
          bestDist = d;
        }
      }
      return best;
    };

    const onPointerDown = (e: PointerEvent) => {
      const { wx, wy } = toWorld(e.clientX, e.clientY);
      const hit = hitTest(wx, wy);
      const s = simRef.current;
      s.targetCamX = null;
      s.targetCamY = null;
      s.pointerMoved = false;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      if (hit) {
        s.dragNode = hit;
        hit.pinned = true;
      } else {
        s.panning = true;
      }
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = simRef.current;
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      if (Math.hypot(dx, dy) > 3) s.pointerMoved = true;
      s.lastX = e.clientX;
      s.lastY = e.clientY;

      if (s.dragNode) {
        const { wx, wy } = toWorld(e.clientX, e.clientY);
        s.dragNode.x = wx;
        s.dragNode.y = wy;
        s.dragNode.vx = 0;
        s.dragNode.vy = 0;
        s.alpha = Math.max(s.alpha, 0.25);
        wake();
        return;
      }
      if (s.panning) {
        s.camX += dx;
        s.camY += dy;
        wake();
        return;
      }

      const { wx, wy } = toWorld(e.clientX, e.clientY);
      const hit = hitTest(wx, wy);
      const nextHover = hit?.id || null;
      if (nextHover !== s.hoverId) {
        s.hoverId = nextHover;
        setHoveredNode(hit || null);
        canvas.style.cursor = hit ? 'pointer' : 'grab';
        wake();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = simRef.current;
      const dragged = s.dragNode;
      if (dragged) {
        if (!s.pointerMoved && dragged.path) {
          const now = performance.now();
          const isDbl = s.lastClickId === dragged.id && now - s.lastClickTime < 360;
          s.lastClickId = dragged.id;
          s.lastClickTime = now;

          if (paramsRef.current.esGlobal) {
            s.selectedId = dragged.id;
            setSelectedGlobalNode(dragged);
            onSelectNote(dragged.path);
            if (isDbl) {
              onOpenMarkdown(dragged.path);
            }
          } else {
            if (dragged.esCentro) onOpenMarkdown(dragged.path);
            else onSelectNote(dragged.path);
          }
        }
        if (!s.pointerMoved) dragged.pinned = false;
        s.dragNode = null;
      } else if (!s.pointerMoved && paramsRef.current.esGlobal) {
        // Clic en el vacío limpia el foco en modo global
        s.selectedId = null;
        setSelectedGlobalNode(null);
      }
      s.panning = false;
      wake();
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = simRef.current;
      s.targetCamX = null;
      s.targetCamY = null;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wx = (sx - width / 2 - s.camX) / s.zoom;
      const wy = (sy - height / 2 - s.camY) / s.zoom;
      const factor = Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.0022);
      const nextZoom = Math.max(0.2, Math.min(3.5, s.zoom * factor));
      s.camX = sx - width / 2 - wx * nextZoom;
      s.camY = sy - height / 2 - wy * nextZoom;
      s.zoom = nextZoom;
      wake();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [onSelectNote, onOpenMarkdown]);

  const resetView = () => {
    const s = simRef.current;
    s.camX = 0;
    s.camY = 0;
    s.targetCamX = null;
    s.targetCamY = null;
    s.selectedId = null;
    setSelectedGlobalNode(null);
    let maxSpan = 260;
    for (const n of s.nodes) {
      n.pinned = false;
      maxSpan = Math.max(maxSpan, Math.abs(n.x) + 40, Math.abs(n.y) + 40);
    }
    const rect = containerRef.current?.getBoundingClientRect();
    const minSide = Math.min(rect?.width || 1000, rect?.height || 680);
    s.zoom = esGlobal ? Math.max(0.32, Math.min(0.95, (minSide * 0.44) / maxSpan)) : 1;
    s.alpha = 0.65;
    wakeRef.current();
  };

  const toggleTimelapse = () => {
    if (timelapseOn) {
      setTimelapseOn(false);
    } else {
      setTimelapseProgress(0.03);
      setTimelapseOn(true);
    }
  };

  const toggleGroup = (grupo: string) => {
    setHiddenGroups((prev) => ({ ...prev, [grupo]: !prev[grupo] }));
  };

  const inspectorNode = esGlobal ? (selectedGlobalNode || null) : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden select-none"
      style={{
        backgroundColor: '#0c0e14',
        backgroundImage:
          'radial-gradient(circle at 50% 50%, rgba(30, 36, 56, 0.36), rgba(10, 12, 18, 0.98) 74%), radial-gradient(rgba(148, 163, 184, 0.08) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 36px 36px'
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Buscador rápido flotante arriba a la izquierda en modo Grafo Completo (Obsidian) */}
      {esGlobal && (
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Filtrar nodos del grafo…"
              className="h-8 w-56 pl-8 pr-7 rounded-lg bg-[#0d1018]/94 border border-white/12 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-amber-400/50"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {Object.values(hiddenGroups).some(Boolean) && (
            <button
              type="button"
              onClick={() => setHiddenGroups({})}
              className="h-8 px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
            >
              Mostrar todos los grupos
            </button>
          )}
        </div>
      )}

      {/* Controles flotantes superiores derechos (estilo Obsidian Graph View) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleTimelapse}
          title="Timelapse cronológico del grafo (estilo Obsidian)"
          className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            timelapseOn
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
              : 'bg-[#0c0f18]/94 border-white/12 text-zinc-300 hover:text-white hover:border-white/20'
          }`}
        >
          {timelapseOn ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>Timelapse</span>
        </button>

        <button
          type="button"
          onClick={() => { simRef.current.zoom = Math.min(3.5, simRef.current.zoom * 1.22); wakeRef.current(); }}
          title="Acercar"
          className="w-8 h-8 rounded-lg bg-[#0c0f18]/94 border border-white/12 text-zinc-300 hover:text-white inline-flex items-center justify-center"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => { simRef.current.zoom = Math.max(0.2, simRef.current.zoom / 1.22); wakeRef.current(); }}
          title="Alejar"
          className="w-8 h-8 rounded-lg bg-[#0c0f18]/94 border border-white/12 text-zinc-300 hover:text-white inline-flex items-center justify-center"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title="Encuadrar todo el grafo y soltar nodos fijados"
          className="w-8 h-8 rounded-lg bg-[#0c0f18]/94 border border-white/12 text-zinc-300 hover:text-white inline-flex items-center justify-center"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setPanelAbierto((v) => !v)}
          className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            panelAbierto
              ? 'bg-trama-500 text-[#F4F1EC] border-amber-400 font-semibold'
              : 'bg-[#0c0f18]/94 border-white/12 text-zinc-200 hover:border-white/25'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Ajustes Obsidian</span>
        </button>
      </div>

      {/* Tarjeta inspectora rápida al seleccionar un nodo en Grafo Completo (Obsidian) */}
      {esGlobal && inspectorNode && !panelAbierto && (
        <div className="absolute top-14 right-3 z-20 w-72 rounded-2xl bg-[#10131d]/96 border border-white/14 shadow-2xl p-3.5 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: colorDeNodo(inspectorNode) }}
                />
                <span>{inspectorNode.carpeta}</span>
              </div>
              <div className="text-sm font-bold text-white leading-snug mt-0.5">{inspectorNode.titulo}</div>
              {inspectorNode.path && (
                <div className="text-[10.5px] text-zinc-400 font-mono truncate mt-0.5">{inspectorNode.path}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                simRef.current.selectedId = null;
                setSelectedGlobalNode(null);
                wakeRef.current();
              }}
              className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10.5px]">
            <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-zinc-200">{inspectorNode.grado} conexiones</span>
            {inspectorNode.tokens > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono">{inspectorNode.tokens} tok</span>
            )}
          </div>

          {inspectorNode.path && (
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {onOpenLocal && (
                <button
                  type="button"
                  onClick={() => onOpenLocal(inspectorNode.path!)}
                  className="h-8 px-2 rounded-xl bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] font-bold text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <Network className="w-3.5 h-3.5" />
                  <span>Grafo Local</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenMarkdown(inspectorNode.path!)}
                className="h-8 px-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/14 text-white font-semibold text-[11px] inline-flex items-center justify-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Abrir .md</span>
              </button>
              {onLocateBlackHole && (
                <button
                  type="button"
                  onClick={() => onLocateBlackHole(inspectorNode.path!)}
                  className="col-span-2 h-7 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-zinc-300 hover:text-amber-200 text-[11px] inline-flex items-center justify-center gap-1.5"
                >
                  <Orbit className="w-3 h-3 text-amber-400" />
                  <span>Ubicar en Agujero Negro 3D</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Panel lateral derecho desplegable: Filtros + Grupos + Visualización + Fuerzas (Obsidian 1.14.5) */}
      {panelAbierto && (
        <div className="absolute top-13 right-3 z-30 w-72 max-h-[calc(100%-64px)] overflow-y-auto rounded-xl bg-[#11131b]/96 border border-white/12 shadow-2xl p-3.5 space-y-4 text-xs text-zinc-200">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-semibold text-zinc-100 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              {esGlobal ? 'Grafo Completo · Obsidian' : 'Grafo Local · Obsidian'}
            </span>
            <button type="button" onClick={() => setPanelAbierto(false)} className="p-0.5 text-zinc-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Filtros específicos del modo Local (vZ) */}
          {!esGlobal && filtros && onChangeFiltros && (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Filtros</div>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>Profundidad (saltos)</span>
                  <span className="font-mono text-amber-400">{filtros.profundidad}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={1}
                  value={filtros.profundidad}
                  onChange={(e) => onChangeFiltros({ ...filtros, profundidad: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </label>

              {[
                ['incluirSalientes', 'Enlaces salientes ([[...]])'],
                ['incluirEntrantes', 'Backlinks (entrantes)'],
                ['incluirInterconexiones', 'Enlaces entre vecinos'],
                ['incluirTags', 'Mostrar nodos #tags'],
                ['ocultarSinResolver', 'Ocultar sin resolver']
              ].map(([key, label]) => (
                <label key={key} className="flex items-center justify-between cursor-pointer py-0.5">
                  <span className="text-zinc-300">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean((filtros as any)[key])}
                    onChange={(e) => onChangeFiltros({ ...filtros, [key]: e.target.checked })}
                    className="accent-amber-500 rounded"
                  />
                </label>
              ))}
            </div>
          )}

          {/* Filtros y Grupos de Color del modo Global */}
          {esGlobal && (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Filtros y Grupos</div>
              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-zinc-300">Mostrar nodos huérfanos</span>
                <input
                  type="checkbox"
                  checked={showOrphans}
                  onChange={(e) => setShowOrphans(e.target.checked)}
                  className="accent-amber-500 rounded"
                />
              </label>
              <div className="space-y-1 pt-1">
                {gruposPresentes.map(([grupo, count]) => {
                  const hidden = Boolean(hiddenGroups[grupo]);
                  return (
                    <label key={grupo} className="flex items-center justify-between cursor-pointer py-0.5">
                      <span className={`inline-flex items-center gap-2 ${hidden ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: COLOR_POR_CARPETA[grupo] || '#a78bfa' }}
                        />
                        <span>{grupo}</span>
                        <span className="text-[10px] font-mono text-zinc-500">({count})</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={!hidden}
                        onChange={() => toggleGroup(grupo)}
                        className="accent-amber-500 rounded"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Visualización */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Visualización</div>
            <label className="flex items-center justify-between cursor-pointer py-0.5">
              <span className="text-zinc-300">Flechas direccionales</span>
              <input type="checkbox" checked={showArrow} onChange={(e) => setShowArrow(e.target.checked)} className="accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Tamaño de nodos</span>
                <span className="font-mono text-zinc-400">{nodeSizeMul.toFixed(1)}×</span>
              </div>
              <input type="range" min={0.6} max={2.0} step={0.1} value={nodeSizeMul} onChange={(e) => setNodeSizeMul(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Grosor de enlaces</span>
                <span className="font-mono text-zinc-400">{lineThicknessMul.toFixed(1)}×</span>
              </div>
              <input type="range" min={0.5} max={2.2} step={0.1} value={lineThicknessMul} onChange={(e) => setLineThicknessMul(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Umbral de texto</span>
                <span className="font-mono text-zinc-400">{textFade.toFixed(1)}</span>
              </div>
              <input type="range" min={-1} max={1} step={0.1} value={textFade} onChange={(e) => setTextFade(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
          </div>

          {/* Fuerzas físicas (Obsidian W2) */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Fuerzas</div>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Fuerza central</span>
                <span className="font-mono text-zinc-400">{centerStrength.toFixed(2)}</span>
              </div>
              <input type="range" min={0.05} max={1} step={0.05} value={centerStrength} onChange={(e) => setCenterStrength(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Fuerza de repulsión</span>
                <span className="font-mono text-zinc-400">{repelStrength}</span>
              </div>
              <input type="range" min={2} max={24} step={1} value={repelStrength} onChange={(e) => setRepelStrength(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Fuerza de enlace</span>
                <span className="font-mono text-zinc-400">{linkStrength.toFixed(2)}</span>
              </div>
              <input type="range" min={0.1} max={1} step={0.05} value={linkStrength} onChange={(e) => setLinkStrength(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span>Distancia de enlace</span>
                <span className="font-mono text-zinc-400">{linkDistance}px</span>
              </div>
              <input type="range" min={70} max={320} step={10} value={linkDistance} onChange={(e) => setLinkDistance(Number(e.target.value))} className="w-full accent-amber-500" />
            </label>
          </div>
        </div>
      )}

      {/* Barra inferior de grupos de color interactivos + telemetría del nodo bajo cursor */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-2.5 py-1.5 rounded-xl bg-[#0b0d14]/94 border border-white/10 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-300 pointer-events-auto">
          {gruposPresentes.map(([grupo, count]) => {
            const hidden = esGlobal && Boolean(hiddenGroups[grupo]);
            return (
              <button
                key={grupo}
                type="button"
                disabled={!esGlobal}
                onClick={() => esGlobal && toggleGroup(grupo)}
                title={esGlobal ? (hidden ? `Mostrar ${grupo}` : `Ocultar ${grupo}`) : grupo}
                className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 transition-colors ${
                  hidden
                    ? 'opacity-35 line-through bg-white/[0.02]'
                    : esGlobal
                      ? 'hover:bg-white/[0.08]'
                      : ''
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: COLOR_POR_CARPETA[grupo] || '#a78bfa' }}
                />
                <span>{grupo}</span>
                {esGlobal && <span className="text-[10px] font-mono text-zinc-500">{count}</span>}
              </button>
            );
          })}
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-[#0b0d14]/94 border border-white/10 text-[11px] text-zinc-300 flex items-center gap-2 pointer-events-auto">
          {hoveredNode ? (
            <>
              <span className="font-semibold text-white truncate max-w-[220px]">{hoveredNode.titulo}</span>
              <span className="text-zinc-500">·</span>
              <span className="text-amber-300 font-mono">{hoveredNode.grado} enlaces</span>
              <span className="text-zinc-500">·</span>
              <span className="text-zinc-400">{hoveredNode.carpeta}</span>
              {hoveredNode.tokens > 0 && (
                <>
                  <span className="text-zinc-500">·</span>
                  <span className="font-mono text-emerald-400">{hoveredNode.tokens} tok</span>
                </>
              )}
              {hoveredNode.path && (
                <button
                  type="button"
                  onClick={() => onOpenMarkdown(hoveredNode.path!)}
                  className="ml-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 inline-flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" /> .md
                </button>
              )}
            </>
          ) : (
            <span className="text-zinc-400">
              {nodosVisibles.length} nodos · {aristasVisibles.length} enlaces ·{' '}
              {esGlobal
                ? 'Clic para enfocar constelación · Doble clic para abrir .md · Rueda para zoom'
                : 'Clic en vecino para centrar · Clic en centro para ver .md'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
