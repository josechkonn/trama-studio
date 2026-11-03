import React, { useState, useEffect, useRef } from 'react';
import { 
  Box, 
  RotateCw, 
  Maximize2, 
  Sparkles, 
  Copy, 
  Check, 
  Layers, 
  Search, 
  Cpu, 
  Eye, 
  Code, 
  Download,
  Activity,
  Compass,
  Play
} from 'lucide-react';
import { Model3DItem } from '../types';

interface Models3DViewProps {
  darkMode: boolean;
  onUseModelInProject?: (modelName: string) => void;
}

export const Models3DView: React.FC<Models3DViewProps> = ({ darkMode, onUseModelInProject }) => {
  const [selectedModelId, setSelectedModelId] = useState<string>('m3d_01');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isWireframe, setIsWireframe] = useState(false);
  const [isAutoRotating, setIsAutoRotating] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Catálogo de modelos 3D generados con Three.js / Metal Shaders
  const [models] = useState<Model3DItem[]>([
    {
      id: 'm3d_01',
      nombre: 'Nodo de Razonamiento Orbital',
      categoria: 'Nodos & Redes',
      formato: 'React Three Fiber',
      vertices: 18450,
      caras: 28900,
      fecha: 'Hoy, 20:10',
      descripcion: 'Torus knot hiperdimensional con pulsos emisivos y shaders de cámara orbital continua sin cortes.',
      colorPrimario: '#F59E0B',
      geometria: 'torus-knot',
      codigoSnippet: `// R3F: Nodo Orbital de Pensamiento
<mesh ref={meshRef} position={[0, 0, 0]}>
  <torusKnotGeometry args={[1.4, 0.45, 128, 32, 2, 3]} />
  <meshStandardMaterial 
    color="#F59E0B" 
    metalness={0.85} 
    roughness={0.15} 
    wireframe={false} 
  />
</mesh>`
    },
    {
      id: 'm3d_02',
      nombre: 'Servidor Rack Metal GPU',
      categoria: 'Hardware',
      formato: 'GLTF / GLB',
      vertices: 32600,
      caras: 48200,
      fecha: 'Ayer, 17:40',
      descripcion: 'Chasis de servidor en Metal Apple Silicon con LEDs parpadeantes para representar renderizado local.',
      colorPrimario: '#10B981',
      geometria: 'cylinder-server',
      codigoSnippet: `// Three.js: Servidor GPU Metal
const rackGeo = new THREE.BoxGeometry(2.0, 3.2, 1.8);
const metalMat = new THREE.MeshPhysicalMaterial({
  color: 0x1E293B,
  metalness: 0.95,
  roughness: 0.08,
  clearcoat: 1.0
});`
    },
    {
      id: 'm3d_03',
      nombre: 'Cubo Cuántico de Contexto',
      categoria: 'Shaders Metal',
      formato: 'Shader Metal',
      vertices: 9600,
      caras: 14400,
      fecha: '29 Oct 2026',
      descripcion: 'Cubo con fragment shader dispersivo que visualiza el búfer de tokens y la memoria de trabajo del agente.',
      colorPrimario: '#EC4899',
      geometria: 'cube-quantum',
      codigoSnippet: `// Metal Shading Language (MSL) Fragment Shader
fragment float4 quantumFragment(RasterizerData in [[stage_in]]) {
  float dist = length(in.uv - float2(0.5));
  float wave = sin(dist * 30.0 - in.time * 4.0);
  return float4(float3(0.9, 0.2, 0.6) * wave, 1.0);
}`
    },
    {
      id: 'm3d_04',
      nombre: 'Cluster Neuronal Multimodal',
      categoria: 'Nodos & Redes',
      formato: 'React Three Fiber',
      vertices: 24100,
      caras: 36800,
      fecha: '28 Oct 2026',
      descripcion: 'Enjambre esférico de partículas interconectadas por haces de luz para flujos de Gemini 3.8 Flash.',
      colorPrimario: '#38BDF8',
      geometria: 'neural-network',
      codigoSnippet: `// R3F: Esfera de Conexiones Neuronales
<points ref={pointsRef}>
  <sphereGeometry args={[2.2, 64, 64]} />
  <pointsMaterial size={0.06} color="#38BDF8" transparent opacity={0.8} />
</points>`
    },
    {
      id: 'm3d_05',
      nombre: 'Monolito FOCAL Tridimensional',
      categoria: 'Logos & Procedural',
      formato: 'GLTF / GLB',
      vertices: 12200,
      caras: 19800,
      fecha: '27 Oct 2026',
      descripcion: 'Logotipo extruido con biseles cinemáticos para transiciones de apertura de documentales.',
      colorPrimario: '#F59E0B',
      geometria: 'sphere-cluster',
      codigoSnippet: `// ExtrudeGeometry con bevel cinemático
const extrudeSettings = { depth: 0.6, bevelEnabled: true, bevelSegments: 12 };
const geom = new THREE.ExtrudeGeometry(focalShape, extrudeSettings);`
    }
  ]);

  const activeModel = models.find(m => m.id === selectedModelId) || models[0];

  const filteredModels = models.filter(m => {
    const matchesCat = activeCategory === 'all' || m.categoria === activeCategory;
    const matchesSearch = m.nombre.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          m.descripcion.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  // Render interactivo 3D en tiempo real mediante Canvas WebGL/Matrix Math
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let angleX = 0.3;
    let angleY = 0;
    let isMouseDown = false;
    let lastMouseX = 0;
    let lastMouseY = 0;

    const handleCanvasMouseDown = (e: MouseEvent) => {
      isMouseDown = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const handleCanvasMouseMove = (e: MouseEvent) => {
      if (!isMouseDown) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      angleY += dx * 0.01;
      angleX += dy * 0.01;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    const handleCanvasMouseUp = () => {
      isMouseDown = false;
    };

    canvas.addEventListener('mousedown', handleCanvasMouseDown);
    window.addEventListener('mousemove', handleCanvasMouseMove);
    window.addEventListener('mouseup', handleCanvasMouseUp);

    // Generador de vértices según geometría
    const generateGeometryVertices = (geom: string) => {
      const vertices: [number, number, number][] = [];
      const edges: [number, number][] = [];

      if (geom === 'cube-quantum') {
        const s = 1.3;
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
      } else if (geom === 'cylinder-server') {
        const rings = 5;
        const segs = 14;
        const r = 1.3;
        const h = 2.4;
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
        // Torus Knot o cluster esférico
        const p = 2;
        const q = 3;
        const total = 90;
        for (let i = 0; i < total; i++) {
          const u = (i / total) * Math.PI * 2 * q;
          const r = 0.9 + 0.45 * Math.cos(q * u);
          const x = r * Math.cos(p * u) * 1.5;
          const y = r * Math.sin(p * u) * 1.5;
          const z = 0.6 * Math.sin(q * u) * 1.5;
          vertices.push([x, y, z]);
          if (i > 0) edges.push([i - 1, i]);
        }
        edges.push([total - 1, 0]);
      }

      return { vertices, edges };
    };

    const { vertices, edges } = generateGeometryVertices(activeModel.geometria);

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Fondo del viewport con cuadrícula tecnológica
      const cx = width / 2;
      const cy = height / 2;

      // Rotación automática si está activa
      if (isAutoRotating && !isMouseDown) {
        angleY += 0.012;
        angleX = 0.25 + Math.sin(angleY * 0.5) * 0.15;
      }

      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);
      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      // Proyección perspectiva 3D
      const fov = 340;
      const projected = vertices.map(([vx, vy, vz]) => {
        // Rotación Y
        const x1 = vx * cosY + vz * sinY;
        const y1 = vy;
        const z1 = -vx * sinY + vz * cosY;

        // Rotación X
        const x2 = x1;
        const y2 = y1 * cosX - z1 * sinX;
        const z2 = y1 * sinX + z1 * cosX + 4.5; // Distancia de cámara

        const scale = fov / Math.max(z2, 0.1);
        return {
          x: cx + x2 * scale,
          y: cy + y2 * scale,
          z: z2,
          scale
        };
      });

      // Dibujar Aristas / Malla
      ctx.lineWidth = isWireframe ? 1.5 : 2.5;
      edges.forEach(([i1, i2]) => {
        const p1 = projected[i1];
        const p2 = projected[i2];
        if (!p1 || !p2) return;

        const alpha = Math.max(0.2, Math.min(1.0, 1.8 - (p1.z + p2.z) / 8));
        ctx.strokeStyle = activeModel.colorPrimario;
        ctx.globalAlpha = isWireframe ? alpha * 0.75 : alpha;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });

      // Dibujar Nodos / Vértices brillantes
      projected.forEach((p) => {
        const radius = isWireframe ? 2.5 : 3.5;
        const glow = Math.max(0.3, Math.min(1.0, 2.0 - p.z / 3.5));

        ctx.globalAlpha = glow;
        ctx.fillStyle = activeModel.colorPrimario;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Aura de luz
        if (!isWireframe && glow > 0.6) {
          ctx.globalAlpha = 0.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.globalAlpha = 1.0;
      animationFrameId = requestAnimationFrame(renderFrame);
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener('mousedown', handleCanvasMouseDown);
      window.removeEventListener('mousemove', handleCanvasMouseMove);
      window.removeEventListener('mouseup', handleCanvasMouseUp);
    };
  }, [activeModel, isWireframe, isAutoRotating]);

  const handleCopyCode = () => {
    if (activeModel.codigoSnippet) {
      navigator.clipboard.writeText(activeModel.codigoSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto select-none p-8">
      <div className="max-w-6xl mx-auto w-full space-y-6">
        {/* Cabecera Principal */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight flex items-center space-x-2.5 text-slate-100">
              <Box className="w-6 h-6 text-amber-400" />
              <span>Modelos & Escenas 3D</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                {models.length} objetos
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Geometrías procedurales Three.js, shaders Metal y assets GLTF generados para el estilo 3D Explicativo
            </p>
          </div>

          {/* Categorías */}
          <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar py-1">
            {['all', 'Shaders Metal', 'Nodos & Redes', 'Hardware', 'Logos & Procedural'].map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  activeCategory === cat
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {cat === 'all' ? 'Todos' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Layout en 2 Columnas: Visualizador 3D Maestro + Catálogo */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Columna Izquierda: Viewport 3D Interactivo (7 cols) */}
          <div className="lg:col-span-7 flex flex-col space-y-4">
            <div className="relative w-full aspect-[4/3] rounded-3xl bg-[#090C15] border border-slate-800/90 overflow-hidden shadow-2xl flex items-center justify-center group">
              {/* Canvas 3D */}
              <canvas
                ref={canvasRef}
                width={700}
                height={525}
                className="w-full h-full cursor-grab active:cursor-grabbing"
              />

              {/* HUD Superior del Viewport */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
                <div className="flex items-center space-x-2 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-xs text-slate-200 font-semibold shadow-lg">
                  <span className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: activeModel.colorPrimario }} />
                  <span>{activeModel.nombre}</span>
                </div>

                <div className="flex items-center space-x-2 pointer-events-auto">
                  <button
                    onClick={() => setIsWireframe(!isWireframe)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isWireframe
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                    title="Alternar modo Wireframe"
                  >
                    Malla
                  </button>

                  <button
                    onClick={() => setIsAutoRotating(!isAutoRotating)}
                    className={`p-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isAutoRotating
                        ? 'bg-slate-800 border-slate-700 text-amber-400'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                    title="Pausar/Reanudar rotación automática"
                  >
                    <RotateCw className={`w-4 h-4 ${isAutoRotating ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
                  </button>
                </div>
              </div>

              {/* Indicador inferior: Arrastrar para rotar */}
              <div className="absolute bottom-3 left-4 text-[11px] font-mono text-slate-500 pointer-events-none flex items-center space-x-1.5">
                <Compass className="w-3.5 h-3.5" />
                <span>Haz clic y arrastra con el ratón para orbitar en 3D</span>
              </div>
            </div>

            {/* Detalles Técnicos y Código del Modelo Seleccionado */}
            <div className="p-5 rounded-2xl bg-[#0B0F19] border border-slate-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                    <span>{activeModel.nombre}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 uppercase font-mono">
                      {activeModel.formato}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {activeModel.descripcion}
                  </p>
                </div>

                <button
                  onClick={handleCopyCode}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1.5 flex-shrink-0 transition-all active:scale-95 shadow-md"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar R3F</span>
                    </>
                  )}
                </button>
              </div>

              {/* Estadísticas de Malla */}
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-800/80 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/60">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Vértices</span>
                  <span className="text-sm font-mono font-bold text-slate-200">{activeModel.vertices.toLocaleString()}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/60">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Polígonos</span>
                  <span className="text-sm font-mono font-bold text-slate-200">{activeModel.caras.toLocaleString()}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/60">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Render GPU</span>
                  <span className="text-sm font-mono font-bold text-emerald-400">Metal 60 FPS</span>
                </div>
              </div>
            </div>
          </div>

          {/* Columna Derecha: Lista de Modelos (5 cols) */}
          <div className="lg:col-span-5 flex flex-col space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar modelo 3D..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-900/80 border border-slate-800 text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400 transition-all"
              />
            </div>

            <div className="space-y-2.5 overflow-y-auto max-h-[560px] pr-1">
              {filteredModels.map((m) => {
                const isSelected = m.id === selectedModelId;
                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedModelId(m.id)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 shadow-md ring-1 ring-amber-400/40'
                        : 'bg-[#0B0F19] border-slate-800 hover:border-slate-700 hover:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-extrabold text-slate-100 flex items-center space-x-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.colorPrimario }} />
                        <span>{m.nombre}</span>
                      </span>
                      <span className="text-[10px] px-2 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                        {m.formato}
                      </span>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {m.descripcion}
                    </p>

                    <div className="mt-2.5 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                      <span>{m.vertices.toLocaleString()} vértices</span>
                      <span className="text-amber-400 font-semibold">{m.categoria}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
