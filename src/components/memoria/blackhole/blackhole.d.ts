export interface BlackHoleNode {
  title: string;
  path: string;
  category: string;
  region: string;
  tipo?: string;
  origen?: string;
  estilo?: string;
  degree: number;
  tokens?: number;
  ideas?: string[];
  tags?: string[];
  resumen?: string;
  updated?: string;
  modified?: number;
  vistas?: number | null;
  forelinksCount?: number;
  backlinksCount?: number;
}

export interface BlackHoleRegionSlot {
  center: [number, number, number];
  spread: [number, number, number];
  density: number;
}

export interface BlackHoleGraph {
  owner: string;
  method?: string;
  nodes: BlackHoleNode[];
  edges: [number, number][];
  regions: Record<string, BlackHoleRegionSlot>;
}

export interface BlackHoleOptions {
  onSelect?: (
    node: BlackHoleNode | null,
    info?: { index?: number; idea?: string | { page: number; k: number; title: string } | null; event?: Event }
  ) => void;
  onRegionChange?: (name: string | null, source: string) => void;
  onCoreClick?: () => void;
  onFps?: (fps: number) => void;
  onMotionChange?: (enabled: boolean) => void;
  readingPanel?: boolean;
  coreLabel?: string;
  linkVisibility?: 'vivid' | 'max' | 'focus';
  label?: string;
}

export interface BlackHoleController {
  update: (next: BlackHoleGraph) => void;
  resize: () => void;
  destroy: () => void;
  resetCamera: () => void;
  select: (index: number | null) => void;
  focusRegion: (name: string | null) => void;
  zoomBy: (factor: number) => void;
  flyHome: () => void;
  setOverlayOpen: (open: boolean) => void;
  setMotion: (enabled: boolean) => void;
  setLinkVisibility: (mode: 'vivid' | 'max' | 'focus') => void;
  hubButton: (name: string) => HTMLButtonElement | undefined;
  readonly region: string | null;
  readonly selected: number | null;
  readonly motion: boolean;
  readonly moving: boolean;
}

export function supportsWebGL2(doc: Document): boolean;
export function createBlackHole(
  container: HTMLElement,
  graph: BlackHoleGraph,
  options?: BlackHoleOptions
): BlackHoleController;
