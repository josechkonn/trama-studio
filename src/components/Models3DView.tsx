import React, { useState, useEffect, useRef } from 'react';
import { 
  Box, 
  RotateCw, 
  Sparkles, 
  Copy, 
  Check, 
  Search, 
  Compass, 
  X,
  ArrowRight,
  Maximize2
} from 'lucide-react';
import { Model3DItem } from '../types';

interface Models3DViewProps {
  darkMode: boolean;
  models: Model3DItem[];
  onUseModelInProject?: (modelName: string) => void;
  onNavigateToDirector: () => void;
}

// Subcomponente de Mini-Canvas 3D individual para cada Card de la Galería
const Model3DCardCanvas: React.FC<{
  geometria: string;
  color: string;
  isHovered: boolean;
}> = ({ geometria, color, isHovered }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let angleY = 0;
    let angleX = 0.25;

    // Generar vértices según geometría
    const vertices: [number, number, number][] = [];
    const edges: [number, number][] = [];

    if (geometria === 'glb-model') {
      // Malla compleja estilizada tipo Tripo AI (Icosaedro subdividido con relieve)
      const phi = (1 + Math.sqrt(5)) / 2;
      const a = 1.0;
      const b = 1.0 / phi;
      const basePts = [
        [0, b, a], [0, -b, a], [0, b, -a], [0, -b, -a],
        [b, a, 0], [-b, a, 0], [b, -a, 0], [-b, -a, 0],
        [a, 0, b], [-a, 0, b], [a, 0, -b], [-a, 0, -b]
      ];
      basePts.forEach(p => vertices.push([p[0] * 1.1, p[1] * 1.1, p[2] * 1.1]));
      const icosaEdges: [number, number][] = [
        [0,1],[0,4],[0,5],[0,8],[0,9],
        [1,6],[1,7],[1,8],[1,9],
        [2,3],[2,4],[2,5],[2,10],[2,11],
        [3,6],[3,7],[3,10],[3,11],
        [4,5],[4,8],[4,10],[5,9],[5,11],
        [6,7],[6,8],[6,10],[7,9],[7,11],
        [8,10],[9,11]
      ];
      icosaEdges.forEach(e => edges.push(e));
    } else if (geometria === 'cube-quantum') {
      const s = 1.1;
      const pts = [
        [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
        [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]
      ];
      pts.forEach(p => vertices.push([p[0], p[1], p[2]]));
      const edg: [number, number][] = [
        [0,1],[1,2],[2,3],[3,0],
        [4,5],[5,6],[6,7],[7,4],
        [0,4],[1,5],[2,6],[3,7]
      ];
      edg.forEach(e => edges.push(e));
    } else if (geometria === 'cylinder-server') {
      const rings = 4;
      const segs = 10;
      const r = 1.1;
      const h = 2.0;
      for (let i = 0; i < rings; i++) {
        const y = -h/2 + (h / (rings - 1)) * i;
        for (let j = 0; j < segs; j++) {
          const theta = (j / segs) * Math.PI * 2;
          vertices.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
        }
      }
      for (let i = 0; i < rings; i++) {
        for (let j = 0; j < segs; j++) {
          const cur = i * segs + j;
          const next = i * segs + ((j + 1) % segs);
          edges.push([cur, next]);
          if (i < rings - 1) {
            edges.push([cur, cur + segs]);
          }
        }
      }
    } else {
      // Torus Knot o cluster
      const p = 2;
      const q = 3;
      const total = 60;
      for (let i = 0; i < total; i++) {
        const u = (i / total) * Math.PI * 2 * q;
        const r = 0.75 + 0.35 * Math.cos(q * u);
        const x = r * Math.cos(p * u) * 1.3;
        const y = r * Math.sin(p * u) * 1.3;
        const z = 0.5 * Math.sin(q * u) * 1.3;
        vertices.push([x, y, z]);
        if (i > 0) edges.push([i - 1, i]);
      }
      edges.push([total - 1, 0]);
    }

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      angleY += isHovered ? 0.03 : 0.012;
      angleX = 0.25 + Math.sin(angleY * 0.4) * 0.1;

      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      const fov = 170;
      const cx = w / 2;
      const cy = h / 2;

      const projected = vertices.map(([vx, vy, vz]) => {
        const x1 = vx * cosY + vz * sinY;
        const y1 = vy;
        const z1 = -vx * sinY + vz * cosY;

        const x2 = x1;
        const y2 = y1 * cosX - z1 * sinX;
        const z2 = y1 * sinX + z1 * cosX + 3.8;

        const scale = fov / Math.max(z2, 0.1);
        return { x: cx + x2 * scale, y: cy + y2 * scale, z: z2 };
      });

      // Dibujar líneas
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = color;
      edges.forEach(([i1, i2]) => {
        const p1 = projected[i1];
        const p2 = projected[i2];
        if (!p1 || !p2) return;

        const alpha = Math.max(0.2, Math.min(0.9, 1.8 - (p1.z + p2.z) / 7.5));
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });

      // Dibujar vértices
      projected.forEach((p) => {
        const alpha = Math.max(0.3, Math.min(1.0, 1.9 - p.z / 3.2));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.globalAlpha = 1.0;
      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [geometria, color, isHovered]);

  return (
    <canvas 
      ref={canvasRef} 
      width={320} 
      height={200} 
      className="w-full h-full object-cover"
    />
  );
};

export const Models3DView: React.FC<Models3DViewProps> = ({ 
  darkMode, 
  models, 
  onUseModelInProject,
  onNavigateToDirector 
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModel, setSelectedModel] = useState<Model3DItem | null>(null);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const filteredModels = models.filter(m => {
    const matchesCat = activeCategory === 'all' || m.categoria === activeCategory;
    const matchesSearch = m.nombre.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          m.descripcion.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleCopyCode = (id: string, code?: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 1800);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto select-none p-8">
      <div className="max-w-6xl mx-auto w-full space-y-6">
        {/* Cabecera Principal de Modelos 3D */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight flex items-center space-x-2.5 text-slate-100">
              <Box className="w-6 h-6 text-amber-400" />
              <span>Galería de Modelos 3D</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                {models.length} objetos
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Objetos procedurales Three.js, shaders Metal y mallas GLTF generadas para tus videos 3D
            </p>
          </div>

          {/* Categorías: Botones simétricos en UNA SOLA LÍNEA */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            {[
              { id: 'all', label: `Todos (${models.length})` },
              { id: 'Tripo AI 3D', label: 'Tripo 3D AI' },
              { id: 'Shaders Metal', label: 'Shaders' },
              { id: 'Nodos & Redes', label: 'Nodos' },
              { id: 'Hardware', label: 'Hardware' },
              { id: 'Logos & Procedural', label: 'Logos' }
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap leading-none border transition-all ${
                  activeCategory === cat.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-[#0D121F] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Buscador Rápido */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar modelo 3D por nombre o descripción..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs bg-slate-900/80 border border-slate-800 text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400 transition-all"
          />
        </div>

        {/* Galería de Cards con Vista Previa 3D */}
        {models.length === 0 ? (
          /* Estado Vacío Sin Contenido Inventado */
          <div className="flex flex-col items-center justify-center p-12 text-center rounded-3xl bg-[#090C15] border border-slate-800/80 my-4 space-y-4 animate-fadeIn">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 shadow-inner">
              <Box className="w-8 h-8 text-amber-500/70" />
            </div>
            <div className="max-w-md">
              <h3 className="text-base font-bold text-slate-200">
                Sin modelos 3D generados
              </h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Los objetos procedurales Three.js, mallas GLTF y shaders Metal generados por el Director para el estilo 3D Explicativo aparecerán aquí en forma de tarjetas interactivas.
              </p>
            </div>
            <button
              onClick={onNavigateToDirector}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center space-x-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Generar Escena 3D en Studio Director</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-fadeIn">
            {filteredModels.map((m) => {
              const isHovered = hoveredCardId === m.id;
              return (
                <div
                  key={m.id}
                  onMouseEnter={() => setHoveredCardId(m.id)}
                  onMouseLeave={() => setHoveredCardId(null)}
                  className={`rounded-2xl border overflow-hidden flex flex-col justify-between group transition-all duration-200 ${
                    darkMode 
                      ? 'bg-[#0B0F19] border-slate-800/80 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/10' 
                      : 'bg-white border-slate-200 hover:border-amber-400 hover:shadow-lg'
                  }`}
                >
                  {/* Vista Previa 3D Interactiva en la Cabecera de la Card */}
                  <div 
                    className="relative aspect-video w-full bg-[#07090E] border-b border-slate-800/80 cursor-pointer overflow-hidden group"
                    onClick={() => setSelectedModel(m)}
                  >
                    <Model3DCardCanvas 
                      geometria={m.geometria} 
                      color={m.colorPrimario} 
                      isHovered={isHovered} 
                    />

                    {/* Badge de Categoría y Formato */}
                    <div className="absolute top-2.5 left-2.5 flex items-center space-x-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-amber-400 font-mono shadow-md backdrop-blur-md">
                        {m.formato}
                      </span>
                    </div>

                    {/* Botón de Inspección */}
                    <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="p-1.5 rounded-xl bg-slate-900/90 text-white border border-slate-700 shadow-md">
                        <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      </div>
                    </div>

                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono text-slate-400 bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded-md border border-white/5">
                      <span>{m.vertices.toLocaleString()} vértices</span>
                      <span className="text-emerald-400">Metal 60 FPS</span>
                    </div>
                  </div>

                  {/* Cuerpo de la Card */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center space-x-1.5 mb-1">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.colorPrimario }} />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{m.categoria}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-100 group-hover:text-amber-400 transition-colors leading-snug line-clamp-1">
                        {m.nombre}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                        {m.descripcion}
                      </p>
                    </div>

                    {/* Acciones de la Card */}
                    <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-xs">
                      <button
                        onClick={() => handleCopyCode(m.id, m.codigoSnippet)}
                        className="px-2.5 py-1 rounded-lg font-semibold bg-slate-800/80 hover:bg-slate-700 text-slate-300 text-[11px] border border-slate-700 flex items-center space-x-1 transition-all"
                        title="Copiar código R3F"
                      >
                        {copiedCodeId === m.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Código</span>
                          </>
                        )}
                      </button>

                      {onUseModelInProject && (
                        <button
                          onClick={() => onUseModelInProject(m.nombre)}
                          className="px-3 py-1 rounded-lg font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] transition-all shadow-sm"
                        >
                          Usar en Video
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal de Inspección 3D Completa para el Modelo Seleccionado */}
        {selectedModel && (
          <div 
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-6 animate-fadeIn"
            onClick={() => setSelectedModel(null)}
          >
            <div 
              className="max-w-2xl w-full bg-[#0D121F] border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                    <span>{selectedModel.nombre}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase font-mono">
                      {selectedModel.formato}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {selectedModel.categoria} · {selectedModel.vertices.toLocaleString()} vértices · {selectedModel.caras.toLocaleString()} polígonos
                  </p>
                </div>

                <button
                  onClick={() => setSelectedModel(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="h-64 bg-[#07090E] flex items-center justify-center relative">
                <Model3DCardCanvas 
                  geometria={selectedModel.geometria} 
                  color={selectedModel.colorPrimario} 
                  isHovered={true} 
                />
                <div className="absolute bottom-3 left-4 text-[11px] font-mono text-slate-500 flex items-center space-x-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Rotación continua orbital Metal 60 FPS</span>
                </div>
              </div>

              {selectedModel.codigoSnippet && (
                <div className="p-4 bg-[#080B13] border-t border-slate-800 max-h-40 overflow-y-auto font-mono text-xs text-amber-300">
                  <pre>{selectedModel.codigoSnippet}</pre>
                </div>
              )}

              <div className="p-4 border-t border-slate-800 flex items-center justify-between bg-[#0B0F19]">
                <button
                  onClick={() => handleCopyCode(selectedModel.id, selectedModel.codigoSnippet)}
                  className="px-4 py-2 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center space-x-1.5 border border-slate-700"
                >
                  {copiedCodeId === selectedModel.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Código Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Fragment Shader / R3F</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setSelectedModel(null)}
                  className="px-5 py-2 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs shadow-md shadow-amber-500/20"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
