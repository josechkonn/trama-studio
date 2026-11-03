import React from 'react';
import { 
  Bot, 
  MonitorPlay, 
  Mic2, 
  Radar, 
  Settings2, 
  Layers, 
  ChevronRight,
  Flame
} from 'lucide-react';

export type TabId = 'director' | 'monitor' | 'voices' | 'radar' | 'core';

interface NavigationRailProps {
  darkMode: boolean;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  radarCount: number;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({ 
  darkMode, 
  activeTab, 
  setActiveTab,
  radarCount
}) => {
  const items = [
    {
      id: 'director' as TabId,
      label: 'Estudio Director',
      subtext: 'Chat & Etapas de Guion',
      icon: Bot,
      badge: null
    },
    {
      id: 'monitor' as TabId,
      label: 'Monitor en Vivo',
      subtext: 'Player & Escenas 3D',
      icon: MonitorPlay,
      badge: '60 fps'
    },
    {
      id: 'voices' as TabId,
      label: 'Estación de Voces',
      subtext: 'Gemini 3.8 Flash TTS',
      icon: Mic2,
      badge: null
    },
    {
      id: 'radar' as TabId,
      label: 'Radar de Noticias',
      subtext: 'Tendencias & FTS5',
      icon: Radar,
      badge: radarCount > 0 ? `${radarCount} nuevos` : null,
      badgeHighlight: true
    },
    {
      id: 'core' as TabId,
      label: 'Núcleo & Motores',
      subtext: 'Antigravity / CDP / GPU',
      icon: Settings2,
      badge: null
    }
  ];

  return (
    <aside className={`w-[240px] flex-shrink-0 flex flex-col justify-between border-r select-none transition-colors duration-200 z-40 ${
      darkMode 
        ? 'bg-dark-surface/60 border-dark-border' 
        : 'bg-light-surface/70 border-light-border'
    } acrylic-blur`}>
      {/* Parte Superior: Branding + Menús */}
      <div className="p-3 space-y-6">
        {/* Brand Hero Badge */}
        <div className="px-3 pt-2 pb-1 flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-focal-700 via-focal-500 to-focal-cyan p-0.5 shadow-mac-button flex items-center justify-center">
            <div className="w-full h-full bg-[#0B0F19] rounded-[10px] flex items-center justify-center">
              <Layers className="w-5 h-5 text-focal-300" />
            </div>
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-100 flex items-center space-x-1.5">
              <span>FOCAL</span>
              <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.2 bg-focal-500/20 text-focal-300 rounded font-semibold border border-focal-500/30">PRO</span>
            </h1>
            <p className="text-[11px] text-slate-400 font-medium">Director Audiovisual</p>
          </div>
        </div>

        {/* Grupo de Navegación Bespoke CleanMyMac */}
        <div className="space-y-1">
          <div className="px-3 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Producción
          </div>
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full group px-3 py-2.5 rounded-xl text-left flex items-center justify-between transition-all duration-150 relative ${
                  isActive
                    ? darkMode
                      ? 'bg-focal-600/20 text-focal-200 border border-focal-500/40 shadow-sm'
                      : 'bg-focal-50 text-focal-700 border border-focal-200 shadow-sm'
                    : darkMode
                      ? 'text-slate-400 hover:bg-dark-hover hover:text-slate-200 border border-transparent'
                      : 'text-slate-600 hover:bg-light-hover hover:text-slate-900 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className={`p-1.5 rounded-lg transition-colors ${
                    isActive 
                      ? 'bg-focal-500 text-white shadow-sm' 
                      : darkMode ? 'bg-dark-card text-slate-400 group-hover:text-slate-200' : 'bg-slate-200 text-slate-600'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className={`text-xs font-semibold leading-tight truncate ${isActive ? 'text-white' : ''}`}>
                      {item.label}
                    </p>
                    <p className="text-[10px] text-slate-400 leading-tight truncate">
                      {item.subtext}
                    </p>
                  </div>
                </div>

                {item.badge && (
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap ml-1 ${
                    item.badgeHighlight
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-slate-700/40 text-slate-300'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tarjeta Inferior de Motor */}
      <div className="p-3 border-t border-inherit">
        <div className={`p-2.5 rounded-xl border text-xs ${
          darkMode ? 'bg-dark-card/40 border-dark-border text-slate-300' : 'bg-light-card border-light-border text-slate-700'
        }`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
              <Flame className="w-3 h-3 text-amber-400" />
              <span>Agente Activo</span>
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <p className="font-semibold text-[11px] text-slate-200 truncate">Claude Opus 5.5</p>
          <p className="text-[10px] text-slate-400 truncate">Antigravity ACP · Mode YOLO</p>
        </div>
      </div>
    </aside>
  );
};
