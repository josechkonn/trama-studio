import React from 'react';
import { 
  Sparkles, 
  MonitorPlay, 
  Mic2, 
  Radar, 
  Settings2, 
  Plus, 
  Camera, 
  FolderGit2,
  Trash2,
  MessageSquare,
  Film
} from 'lucide-react';
import { VideoProject } from '../types';

export type TabId = 'director' | 'monitor' | 'voices' | 'radar' | 'gallery';

interface NavigationRailProps {
  darkMode: boolean;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  radarCount: number;
  galleryCount?: number;
  projects: VideoProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onDeleteProject?: (id: string) => void;
  onOpenSettings: () => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({ 
  darkMode, 
  activeTab, 
  setActiveTab,
  radarCount,
  galleryCount = 3,
  projects,
  activeProjectId,
  onSelectProject,
  onNewProject,
  onDeleteProject,
  onOpenSettings
}) => {
  const tools = [
    {
      id: 'director' as TabId,
      label: 'Studio Director',
      subtext: 'Dirección & Guion IA',
      icon: Sparkles
    },
    {
      id: 'gallery' as TabId,
      label: 'Mis Videos',
      subtext: 'Galería de Renders',
      icon: Film,
      badge: galleryCount > 0 ? `${galleryCount}` : null
    },
    {
      id: 'monitor' as TabId,
      label: 'Monitor en Vivo',
      subtext: 'Lienzo GPU 16:9 / 9:16',
      icon: MonitorPlay,
      badge: '60 fps'
    },
    {
      id: 'voices' as TabId,
      label: 'Estación de Voces',
      subtext: 'Gemini 3.8 Flash TTS',
      icon: Mic2
    },
    {
      id: 'radar' as TabId,
      label: 'Radar de Noticias',
      subtext: 'Tendencias & FTS5',
      icon: Radar,
      badge: radarCount > 0 ? `${radarCount}` : null
    }
  ];

  return (
    <aside className={`w-[260px] flex-shrink-0 flex flex-col justify-between border-r select-none transition-colors duration-200 z-30 ${
      darkMode 
        ? 'bg-[#080B12]/90 border-slate-800 text-slate-200' 
        : 'bg-[#F8FAFC]/95 border-slate-200 text-slate-800'
    } backdrop-blur-2xl`}>
      {/* Parte Superior: Branding + Herramientas */}
      <div className="p-4 space-y-6 flex-1 overflow-y-auto">
        {/* Brand Header */}
        <div className="px-2 pt-1 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-600 p-0.5 shadow-md shadow-amber-500/20 flex items-center justify-center">
              <div className="w-full h-full bg-[#0B0F19] rounded-[10px] flex items-center justify-center">
                <Camera className="w-5 h-5 text-amber-400" />
              </div>
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wider flex items-center space-x-1.5">
                <span>FOCAL</span>
                <span className="text-[10px] uppercase px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded-md font-bold border border-amber-500/30">STUDIO</span>
              </h1>
              <p className="text-xs text-slate-400 font-medium">Suite Audiovisual</p>
            </div>
          </div>
        </div>

        {/* Módulos de Herramientas */}
        <div className="space-y-1.5">
          <div className="px-2.5 text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
            Herramientas
          </div>
          {tools.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full group px-3 py-2.5 rounded-xl text-left flex items-center justify-between transition-all duration-150 border ${
                  isActive
                    ? darkMode
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-sm'
                      : 'bg-amber-50 text-amber-900 border-amber-200 shadow-sm'
                    : darkMode
                      ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border-transparent'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`p-2 rounded-lg transition-colors ${
                    isActive 
                      ? 'bg-amber-500 text-slate-950 shadow-sm' 
                      : darkMode ? 'bg-slate-800 text-slate-400 group-hover:text-slate-200' : 'bg-slate-200 text-slate-600'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className={`text-sm font-bold leading-tight truncate ${isActive ? (darkMode ? 'text-white' : 'text-slate-950') : ''}`}>
                      {item.label}
                    </p>
                    <p className="text-xs text-slate-400 leading-tight truncate mt-0.5">
                      {item.subtext}
                    </p>
                  </div>
                </div>

                {item.badge && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sección de Proyectos (Cada Chat es un Proyecto) */}
        <div className="space-y-2 pt-3 border-t border-slate-800/60">
          <div className="px-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center space-x-1.5">
              <FolderGit2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Proyectos ({projects.length})</span>
            </span>

            <button
              onClick={onNewProject}
              className="p-1 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors"
              title="Nuevo Proyecto / Chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1 max-h-52 overflow-y-auto">
            {projects.map((proj) => {
              const isSelected = activeProjectId === proj.id;
              return (
                <div
                  key={proj.id}
                  onClick={() => onSelectProject(proj.id)}
                  className={`group w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between cursor-pointer border transition-all ${
                    isSelected
                      ? 'bg-slate-800/90 border-slate-700 text-amber-400 shadow-sm'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200 border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 truncate min-w-0">
                    <MessageSquare className={`w-4 h-4 flex-shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`} />
                    <span className="text-sm font-medium truncate">{proj.titulo}</span>
                  </div>

                  {projects.length > 1 && onDeleteProject && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(proj.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-red-400 transition-opacity"
                      title="Eliminar proyecto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pie Inferior: Botón Opciones / Settings de Conexión */}
      <div className="p-4 border-t border-inherit">
        <button
          onClick={onOpenSettings}
          className={`w-full p-3 rounded-2xl border flex items-center justify-between transition-all ${
            darkMode 
              ? 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800 text-slate-300' 
              : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
          }`}
        >
          <div className="flex items-center space-x-3">
            <Settings2 className="w-5 h-5 text-amber-400" />
            <div className="text-left">
              <p className="text-sm font-bold leading-tight">Opciones & Motores</p>
              <p className="text-xs text-slate-400 leading-tight mt-0.5">Antigravity · CDP · GPU</p>
            </div>
          </div>
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
        </button>
      </div>
    </aside>
  );
};
