import React, { useState } from 'react';
import { 
  Box, 
  Copy, 
  Check, 
  Search, 
  Compass, 
  X,
  ArrowRight,
  Maximize2
} from 'lucide-react';
import { Model3DItem } from '../types';
import { FEATURE_FLAGS } from '../featureFlags';

interface Models3DViewProps {
  darkMode: boolean;
  models: Model3DItem[];
  onUseModelInProject?: (modelName: string) => void;
  onNavigateToDirector: () => void;
}

// Solo muestra una captura asociada al modelo. Una forma geométrica genérica daba
// la falsa impresión de ser una vista previa del contenido generado.
const Model3DPreview: React.FC<{ model: Model3DItem }> = ({ model }) => (
  model.thumbnailUrl ? (
    <img src={model.thumbnailUrl} alt={`Vista previa de ${model.nombre}`} className="w-full h-full object-contain" />
  ) : (
    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-500">
      <Box className="w-9 h-9 text-amber-500/60" />
      <span className="text-[11px]">Vista previa no disponible</span>
    </div>
  )
);

export const Models3DView: React.FC<Models3DViewProps> = ({ 
  darkMode, 
  models, 
  onUseModelInProject,
  onNavigateToDirector 
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModel, setSelectedModel] = useState<Model3DItem | null>(null);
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
              ...(FEATURE_FLAGS.tripoAi ? [{ id: 'Tripo AI 3D', label: 'Tripo 3D AI' }] : []),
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
                    ? 'bg-trama-500 text-[#F4F1EC] border-amber-400 shadow-md'
                    : 'bg-dark-card border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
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
          <div className="flex flex-col items-center justify-center p-12 text-center rounded-3xl bg-light-surface dark:bg-dark-base border border-slate-800/80 my-4 space-y-4 animate-fadeIn">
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
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] flex items-center space-x-2 shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              <span>Generar Escena 3D en Studio Director</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-fadeIn">
            {filteredModels.map((m) => {
              return (
                <div
                  key={m.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col justify-between group transition-all duration-200 ${
                    darkMode 
                      ? 'bg-dark-base border-slate-800/80 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/10' 
                      : 'bg-white border-slate-200 hover:border-amber-400 hover:shadow-lg'
                  }`}
                >
                  {/* Vista Previa 3D Interactiva en la Cabecera de la Card */}
                  <div 
                    className="relative aspect-video w-full bg-dark-base border-b border-slate-800/80 cursor-pointer overflow-hidden group"
                    onClick={() => setSelectedModel(m)}
                  >
                    <Model3DPreview model={m} />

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

                    <div className={`absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono backdrop-blur-sm px-2 py-0.5 rounded-clip border ${
                      darkMode
                        ? 'text-[#A1A1AA] bg-black/70 border-white/10'
                        : 'text-[#575760] bg-light-surface/95 border-light-border'
                    }`}>
                      <span>{m.vertices ? `${m.vertices.toLocaleString()} vértices` : m.formato}</span>
                      <span>{m.fecha}</span>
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
                          className="px-3 py-1 rounded-lg font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] text-[11px] transition-all shadow-sm"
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
              className="max-w-2xl w-full bg-dark-card border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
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
                    {selectedModel.categoria}{selectedModel.vertices ? ` · ${selectedModel.vertices.toLocaleString()} vértices` : ''}{selectedModel.caras ? ` · ${selectedModel.caras.toLocaleString()} polígonos` : ''}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedModel(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="h-64 bg-dark-base flex items-center justify-center relative">
                <Model3DPreview model={selectedModel} />
                <div className="absolute bottom-3 left-4 text-[11px] font-mono text-slate-500 flex items-center space-x-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Vista previa asociada al modelo</span>
                </div>
              </div>

              {selectedModel.codigoSnippet && (
                <div className="p-4 bg-light-surface dark:bg-dark-base border-t border-slate-800 max-h-40 overflow-y-auto font-mono text-xs text-amber-300">
                  <pre>{selectedModel.codigoSnippet}</pre>
                </div>
              )}

              <div className="p-4 border-t border-slate-800 flex items-center justify-between bg-dark-base">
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
                  className="px-5 py-2 rounded-xl font-bold bg-trama-500 hover:bg-trama-400 text-[#F4F1EC] text-xs shadow-md shadow-amber-500/20"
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
