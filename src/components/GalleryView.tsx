import React, { useState } from 'react';
import { 
  Film, 
  Play, 
  ExternalLink, 
  Clock, 
  Monitor, 
  Smartphone, 
  Sparkles, 
  Download, 
  Search, 
  Folder,
  Layers,
  Calendar,
  CheckCircle2
} from 'lucide-react';
import { RenderedVideo } from '../types';

interface GalleryViewProps {
  darkMode: boolean;
  onPlayInMonitor: (video: RenderedVideo) => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({ darkMode, onPlayInMonitor }) => {
  const [filterFormat, setFilterFormat] = useState<'all' | '16:9' | '9:16'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<RenderedVideo | null>(null);

  // Lista de videos renderizados en FOCAL Studio
  const [videos] = useState<RenderedVideo[]>([
    {
      id: 'vid_01',
      titulo: 'El Núcleo y la Memoria de los Agentes 2026',
      estilo: '3D Explicativo',
      formato: '16:9',
      duracion: '02:27',
      duracionSegundos: 147,
      fecha: 'Hoy, 21:40',
      resolucion: '1920 × 1080 (FHD)',
      thumbnail: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80',
      fps: 60,
      tamanoMb: 68.4
    },
    {
      id: 'vid_02',
      titulo: 'La Gran Parodia del Código Limpio',
      estilo: 'El Diff',
      formato: '9:16',
      duracion: '00:58',
      duracionSegundos: 58,
      fecha: 'Ayer, 18:15',
      resolucion: '1080 × 1920 (Vertical)',
      thumbnail: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=800&auto=format&fit=crop&q=80',
      fps: 60,
      tamanoMb: 32.1
    },
    {
      id: 'vid_03',
      titulo: 'WebCodecs GPU: El Fin del Render CPU',
      estilo: 'Documental Rápido',
      formato: '16:9',
      duracion: '03:12',
      duracionSegundos: 192,
      fecha: '28 Oct 2026',
      resolucion: '1920 × 1080 (FHD)',
      thumbnail: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=800&auto=format&fit=crop&q=80',
      fps: 60,
      tamanoMb: 89.2
    }
  ]);

  const filtered = videos.filter(v => {
    const matchesFormat = filterFormat === 'all' || v.formato === filterFormat;
    const matchesSearch = v.titulo.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          v.estilo.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFormat && matchesSearch;
  });

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto select-none p-8">
      <div className="max-w-6xl mx-auto w-full space-y-6">
        {/* Cabecera Principal */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight flex items-center space-x-2.5 text-slate-100">
              <Film className="w-6 h-6 text-amber-400" />
              <span>Mis Videos Renderizados</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                {videos.length} videos
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Exportaciones maestras generadas en Remotion GPU Metal con audio EBU R128 (-16 LUFS)
            </p>
          </div>

          {/* Filtros de Formato */}
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setFilterFormat('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                filterFormat === 'all'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              Todos ({videos.length})
            </button>
            <button
              onClick={() => setFilterFormat('16:9')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
                filterFormat === '16:9'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>16:9 Horizontal</span>
            </button>
            <button
              onClick={() => setFilterFormat('9:16')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
                filterFormat === '9:16'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>9:16 Shorts</span>
            </button>
          </div>
        </div>

        {/* Buscador Rápido */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por título o estilo..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-xs outline-none border transition-all ${
              darkMode 
                ? 'bg-slate-900/80 border-slate-800 text-slate-100 placeholder-slate-500 focus:border-amber-400' 
                : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-amber-400'
            }`}
          />
        </div>

        {/* Cuadrícula de Videos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((video) => (
            <div
              key={video.id}
              className={`rounded-2xl border overflow-hidden flex flex-col justify-between group transition-all duration-200 ${
                darkMode 
                  ? 'bg-[#0B0F19] border-slate-800/80 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/10' 
                  : 'bg-white border-slate-200 hover:border-amber-400 hover:shadow-lg'
              }`}
            >
              {/* Contenedor del Thumbnail */}
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950 cursor-pointer" onClick={() => onPlayInMonitor(video)}>
                <img 
                  src={video.thumbnail} 
                  alt={video.titulo} 
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-80 group-hover:opacity-100" 
                />

                {/* Overlay Oscuro con Botón de Play */}
                <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 flex items-center justify-center transition-colors">
                  <div className="w-12 h-12 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-xl transform group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                  </div>
                </div>

                {/* Badge de Duración y Formato */}
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-bold text-white">
                  <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/10 font-mono">
                    {video.duracion}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/10 flex items-center space-x-1">
                    {video.formato === '16:9' ? <Monitor className="w-3 h-3" /> : <Smartphone className="w-3 h-3" />}
                    <span>{video.formato} · {video.fps} fps</span>
                  </span>
                </div>
              </div>

              {/* Información y Acciones del Video */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center space-x-2 mb-1.5">
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 uppercase tracking-wider">
                      {video.estilo}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {video.fecha}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-100 group-hover:text-amber-400 transition-colors leading-snug line-clamp-2">
                    {video.titulo}
                  </h3>
                </div>

                {/* Footer de la Tarjeta */}
                <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                  <span className="font-mono text-[11px]">
                    {video.tamanoMb} MB · MP4
                  </span>

                  <button
                    onClick={() => onPlayInMonitor(video)}
                    className="px-3 py-1.5 rounded-xl font-bold bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 transition-colors flex items-center space-x-1.5 text-xs border border-slate-700/80"
                  >
                    <span>Ver en Monitor</span>
                    <Play className="w-3 h-3 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
