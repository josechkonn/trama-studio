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
  CheckCircle2,
  Image as ImageIcon,
  ZoomIn,
  X,
  Copy,
  Check
} from 'lucide-react';
import { RenderedVideo, GalleryImage } from '../types';

interface GalleryViewProps {
  darkMode: boolean;
  onPlayInMonitor: (video: RenderedVideo) => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({ darkMode, onPlayInMonitor }) => {
  const [activeSubTab, setActiveSubTab] = useState<'videos' | 'images'>('videos');
  const [filterFormat, setFilterFormat] = useState<'all' | '16:9' | '9:16'>('all');
  const [filterImageType, setFilterImageType] = useState<'all' | 'portada' | 'recorte' | 'referencia' | 'fotograma'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedImage, setSelectedImage] = useState<GalleryImage | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  // Lista de imágenes generadas y utilizadas (portadas inyectadas, recortes de personajes, capturas y referencias)
  const [images] = useState<GalleryImage[]>([
    {
      id: 'img_01',
      titulo: 'Portada Inyectada: Memoria de Agentes (Frame 0)',
      tipo: 'portada',
      url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&auto=format&fit=crop&q=80',
      fecha: 'Hoy, 21:38',
      resolucion: '1920 × 1080',
      tamanoKb: 1420,
      asociadoA: 'vid_01'
    },
    {
      id: 'img_02',
      titulo: 'Recorte Personaje: Presentador Diff Alpha',
      tipo: 'recorte',
      url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80',
      fecha: 'Ayer, 18:05',
      resolucion: '1080 × 1440 (PNG Alpha)',
      tamanoKb: 890,
      asociadoA: 'vid_02'
    },
    {
      id: 'img_03',
      titulo: 'Fotograma Clave: Shader Metal Procedural',
      tipo: 'fotograma',
      url: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=1200&auto=format&fit=crop&q=80',
      fecha: '29 Oct 2026',
      resolucion: '1920 × 1080',
      tamanoKb: 2150,
      asociadoA: 'vid_03'
    },
    {
      id: 'img_04',
      titulo: 'Referencia UI: Dashboard Glass CleanMyMac',
      tipo: 'referencia',
      url: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=80',
      fecha: '28 Oct 2026',
      resolucion: '2560 × 1440',
      tamanoKb: 1820
    },
    {
      id: 'img_05',
      titulo: 'Portada Inyectada: WebCodecs Hardware (Frame 0)',
      tipo: 'portada',
      url: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&auto=format&fit=crop&q=80',
      fecha: '28 Oct 2026',
      resolucion: '1920 × 1080',
      tamanoKb: 1350,
      asociadoA: 'vid_03'
    },
    {
      id: 'img_06',
      titulo: 'Recorte Sticker: Mascota Perezoso en Neon',
      tipo: 'recorte',
      url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=800&auto=format&fit=crop&q=80',
      fecha: '27 Oct 2026',
      resolucion: '800 × 800 (Alpha)',
      tamanoKb: 540
    }
  ]);

  const filteredVideos = videos.filter(v => {
    const matchesFormat = filterFormat === 'all' || v.formato === filterFormat;
    const matchesSearch = v.titulo.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          v.estilo.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFormat && matchesSearch;
  });

  const filteredImages = images.filter(img => {
    const matchesType = filterImageType === 'all' || img.tipo === filterImageType;
    const matchesSearch = img.titulo.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  const handleCopyPath = (id: string, path: string) => {
    navigator.clipboard.writeText(path);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto select-none p-8">
      <div className="max-w-6xl mx-auto w-full space-y-6">
        {/* Cabecera Principal de Galería con Selector de Recursos */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight flex items-center space-x-2.5 text-slate-100">
              <Layers className="w-6 h-6 text-amber-400" />
              <span>Galería de Recursos</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/30">
                {videos.length + images.length} assets
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Almacén de videos renderizados en Remotion e imágenes de fotogramas, portadas y recortes
            </p>
          </div>

          {/* Sub-Tabs de Separación: Videos vs Imágenes */}
          <div className="flex items-center space-x-1 p-1 bg-slate-900/90 rounded-2xl border border-slate-800">
            <button
              onClick={() => setActiveSubTab('videos')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all ${
                activeSubTab === 'videos'
                  ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Videos ({videos.length})</span>
            </button>

            <button
              onClick={() => setActiveSubTab('images')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all ${
                activeSubTab === 'images'
                  ? 'bg-amber-500 text-slate-950 shadow-md font-extrabold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Imágenes ({images.length})</span>
            </button>
          </div>
        </div>

        {/* Barra de Filtros y Búsqueda contextual según el sub-tab activo */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Buscador Rápido */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeSubTab === 'videos' ? "Buscar video por título o estilo..." : "Buscar imagen por nombre o tipo..."}
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-xs outline-none border transition-all ${
                darkMode 
                  ? 'bg-slate-900/80 border-slate-800 text-slate-100 placeholder-slate-500 focus:border-amber-400' 
                  : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-amber-400'
              }`}
            />
          </div>

          {/* Filtros específicos para VIDEOS */}
          {activeSubTab === 'videos' && (
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setFilterFormat('all')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterFormat === 'all'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Todos ({videos.length})
              </button>
              <button
                onClick={() => setFilterFormat('16:9')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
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
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
                  filterFormat === '9:16'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>9:16 Shorts</span>
              </button>
            </div>
          )}

          {/* Filtros específicos para IMÁGENES */}
          {activeSubTab === 'images' && (
            <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
              <button
                onClick={() => setFilterImageType('all')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterImageType === 'all'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Todas ({images.length})
              </button>
              <button
                onClick={() => setFilterImageType('portada')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterImageType === 'portada'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Portadas
              </button>
              <button
                onClick={() => setFilterImageType('recorte')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterImageType === 'recorte'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Recortes (PNG)
              </button>
              <button
                onClick={() => setFilterImageType('fotograma')}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                  filterImageType === 'fotograma'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                Fotogramas
              </button>
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* SECCIÓN 1: VISTA DE VIDEOS                               */}
        {/* ======================================================== */}
        {activeSubTab === 'videos' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-fadeIn">
            {filteredVideos.map((video) => (
              <div
                key={video.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between group transition-all duration-200 ${
                  darkMode 
                    ? 'bg-[#0B0F19] border-slate-800/80 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/10' 
                    : 'bg-white border-slate-200 hover:border-amber-400 hover:shadow-lg'
                }`}
              >
                {/* Contenedor del Thumbnail */}
                <div 
                  className="relative aspect-video w-full overflow-hidden bg-slate-950 cursor-pointer" 
                  onClick={() => onPlayInMonitor(video)}
                >
                  <img 
                    src={video.thumbnail} 
                    alt={video.titulo} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-85 group-hover:opacity-100" 
                  />

                  {/* Overlay con Botón de Play */}
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 flex items-center justify-center transition-colors">
                    <div className="w-12 h-12 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-xl transform group-hover:scale-110 transition-transform">
                      <Play className="w-5 h-5 ml-0.5 fill-current" />
                    </div>
                  </div>

                  {/* Badges de Formato y Duración */}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-bold text-white">
                    <span className="px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/10 font-mono">
                      {video.duracion}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/10 flex items-center space-x-1">
                      {video.formato === '16:9' ? <Monitor className="w-3 h-3 text-amber-400" /> : <Smartphone className="w-3 h-3 text-amber-400" />}
                      <span>{video.formato} · {video.fps} fps</span>
                    </span>
                  </div>
                </div>

                {/* Info del Video */}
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

                  {/* Footer de Tarjeta con botón a Monitor */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono text-[11px]">
                      {video.tamanoMb} MB · MP4
                    </span>

                    <button
                      onClick={() => onPlayInMonitor(video)}
                      className="px-3 py-1.5 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all flex items-center space-x-1.5 text-xs shadow-md shadow-amber-500/10 active:scale-95"
                    >
                      <span>Ver en Director</span>
                      <Play className="w-3 h-3 fill-current" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ======================================================== */}
        {/* SECCIÓN 2: VISTA DE IMÁGENES                             */}
        {/* ======================================================== */}
        {activeSubTab === 'images' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 animate-fadeIn">
            {filteredImages.map((img) => (
              <div
                key={img.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between group transition-all duration-200 ${
                  darkMode 
                    ? 'bg-[#0B0F19] border-slate-800/80 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/10' 
                    : 'bg-white border-slate-200 hover:border-amber-400 hover:shadow-lg'
                }`}
              >
                {/* Contenedor de la Imagen */}
                <div 
                  className="relative aspect-video w-full overflow-hidden bg-slate-950 cursor-pointer"
                  onClick={() => setSelectedImage(img)}
                >
                  <img 
                    src={img.url} 
                    alt={img.titulo} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90 group-hover:opacity-100" 
                  />

                  {/* Hover Overlay para Zoom */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <div className="p-3 rounded-full bg-slate-900/90 text-white border border-slate-700 shadow-xl flex items-center space-x-1.5 text-xs font-bold">
                      <ZoomIn className="w-4 h-4 text-amber-400" />
                      <span>Inspeccionar</span>
                    </div>
                  </div>

                  {/* Badge de Tipo */}
                  <div className="absolute top-2.5 left-2.5">
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border shadow-md uppercase tracking-wider backdrop-blur-md ${
                      img.tipo === 'portada'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : img.tipo === 'recorte'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : img.tipo === 'fotograma'
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                            : 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                    }`}>
                      {img.tipo}
                    </span>
                  </div>

                  <div className="absolute bottom-2.5 right-2.5">
                    <span className="px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/10 text-[10px] font-mono text-slate-300">
                      {img.resolucion}
                    </span>
                  </div>
                </div>

                {/* Info de la Imagen */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {img.fecha}
                    </span>
                    <h3 className="text-xs font-bold text-slate-100 group-hover:text-amber-400 transition-colors mt-1 leading-snug line-clamp-2">
                      {img.titulo}
                    </h3>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono text-[11px]">
                      {(img.tamanoKb / 1024).toFixed(1)} MB
                    </span>

                    <button
                      onClick={() => handleCopyPath(img.id, img.url)}
                      className="px-2.5 py-1 rounded-lg font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all flex items-center space-x-1 text-xs border border-slate-700"
                      title="Copiar URL del asset"
                    >
                      {copiedId === img.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar URL</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal Lightbox de Imagen Full-Screen */}
        {selectedImage && (
          <div 
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-6 animate-fadeIn"
            onClick={() => setSelectedImage(null)}
          >
            <div 
              className="max-w-4xl w-full bg-[#0D121F] border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
                    <span>{selectedImage.titulo}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase font-mono">
                      {selectedImage.tipo}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {selectedImage.resolucion} · {(selectedImage.tamanoKb / 1024).toFixed(1)} MB · {selectedImage.fecha}
                  </p>
                </div>

                <button
                  onClick={() => setSelectedImage(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 bg-slate-950/80 flex items-center justify-center max-h-[70vh] overflow-hidden">
                <img 
                  src={selectedImage.url} 
                  alt={selectedImage.titulo} 
                  className="max-h-full max-w-full object-contain rounded-xl shadow-2xl border border-slate-800" 
                />
              </div>

              <div className="p-4 border-t border-slate-800 flex items-center justify-between bg-[#0B0F19]">
                <button
                  onClick={() => handleCopyPath(selectedImage.id, selectedImage.url)}
                  className="px-4 py-2 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center space-x-1.5 border border-slate-700"
                >
                  {copiedId === selectedImage.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Enlace Copiado al Portapapeles</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Enlace del Asset</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setSelectedImage(null)}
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
