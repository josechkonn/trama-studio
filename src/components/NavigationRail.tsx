import React from 'react';
import { 
  Bot, 
  MonitorPlay, 
  Mic2, 
  Radar, 
  Settings2, 
  Layers, 
  Flame,
  Sparkles,
  Camera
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
  interface NavItem {
    id: TabId;
    label: string;
    subtext: string;
    icon: any;
    badge: string | null;
    badgeHighlight?: boolean;
  }

  interface NavSection {
    title: string;
    items: NavItem[];
  }

  const sections: NavSection[] = [
    {
      title: 'Dirección & Creación',
      items: [
        {
          id: 'director' as TabId,
          label: 'Studio Director',
          subtext: 'Centro Maestro & Copiloto',
          icon: Sparkles,
          badge: null
        },
        {
          id: 'monitor' as TabId,
          label: 'Monitor en Vivo',
          subtext: 'Lienzo GPU 16:9 / 9:16',
          icon: MonitorPlay,
          badge: '60 fps'
        }
      ]
    },
    {
      title: 'Laboratorio de Recursos',
      items: [
        {
          id: 'voices' as TabId,
          label: 'Estación de Voces',
          subtext: 'Google AI Studio · -16 LUFS',
          icon: Mic2,
          badge: '24 kHz'
        },
        {
          id: 'radar' as TabId,
          label: 'Radar de Noticias',
          subtext: 'Virales & SQLite FTS5',
          icon: Radar,
          badge: radarCount > 0 ? `${radarCount} nuevos` : null,
          badgeHighlight: true
        }
      ]
    },
    {
      title: 'Sistema & Hardware',
      items: [
        {
          id: 'core' as TabId,
          label: 'Núcleo & Motores',
          subtext: 'ACP Zed · CDP 9336 · Metal',
          icon: Settings2,
          badge: null
        }
      ]
    }
  ];

  return (
    <aside className={`w-[245px] flex-shrink-0 flex flex-col justify-between border-r select-none transition-colors duration-200 z-40 ${
      darkMode 
        ? 'bg-[#0A0E17]/80 border-dark-border text-slate-200' 
        : 'bg-[#F8FAFC]/90 border-light-border text-slate-800'
    } backdrop-blur-2xl`}>
      {/* Cabecera de la Marca */}
      <div className="p-4 space-y-5">
        <div className="px-2 pt-1 pb-2 flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-600 p-0.5 shadow-md shadow-amber-500/20 flex items-center justify-center">
            <div className="w-full h-full bg-[#0B0F19] rounded-[10px] flex items-center justify-center">
              <Camera className="w-5 h-5 text-amber-400" />
            </div>
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-tight flex items-center space-x-1.5">
              <span className={darkMode ? 'text-white' : 'text-slate-900'}>FOCAL</span>
              <span className="text-[9px] uppercase px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded-md font-bold border border-amber-500/30">STUDIO</span>
            </h1>
            <p className="text-[11px] text-slate-400 font-medium truncate">Dirección Audiovisual</p>
          </div>
        </div>

        {/* Secciones de Navegación CleanMyMac */}
        <div className="space-y-4">
          {sections.map((sec, secIdx) => (
            <div key={secIdx} className="space-y-1">
              <div className="px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {sec.title}
              </div>
              {sec.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full group px-2.5 py-2 rounded-xl text-left flex items-center justify-between transition-all duration-150 border ${
                      isActive
                        ? darkMode
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-sm'
                          : 'bg-amber-50 text-amber-900 border-amber-200 shadow-sm'
                        : darkMode
                          ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border-transparent'
                          : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 border-transparent'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className={`p-1.5 rounded-lg transition-colors ${
                        isActive 
                          ? 'bg-amber-500 text-slate-950 shadow-sm' 
                          : darkMode ? 'bg-slate-800 text-slate-400 group-hover:text-slate-200' : 'bg-slate-200 text-slate-600'
                      }`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="truncate">
                        <p className={`text-xs font-semibold leading-tight truncate ${isActive ? (darkMode ? 'text-white' : 'text-slate-950') : ''}`}>
                          {item.label}
                        </p>
                        <p className="text-[10px] text-slate-400 leading-tight truncate">
                          {item.subtext}
                        </p>
                      </div>
                    </div>

                    {item.badge && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ml-1 ${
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
          ))}
        </div>
      </div>

      {/* Tarjeta de Estado Inferior */}
      <div className="p-3 border-t border-inherit">
        <div className={`p-3 rounded-2xl border text-xs ${
          darkMode ? 'bg-dark-card/60 border-dark-border text-slate-300' : 'bg-light-card border-light-border text-slate-700'
        }`}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
              <Flame className="w-3 h-3 text-amber-400" />
              <span>Agente Central</span>
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <p className="font-bold text-[11px] truncate">Claude Opus 5.5</p>
          <p className="text-[10px] text-slate-400 truncate">Spoofing Zed 0.0.0 · YOLO</p>
        </div>
      </div>
    </aside>
  );
};
