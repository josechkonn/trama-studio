import React from 'react';
import { Sparkles, Settings2, Plus, Trash2, Layers, Box, Orbit, FlaskConical, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { VideoProject } from '../types';
import { TramaLogo } from './TramaLogo';
import { SaldoOmni } from './SaldoOmni';


/** Última actividad de un proyecto: el mayor instante que se pueda leer de sus ids (`proj_<ms>`, `msg_..._<ms>`) y de sus tiempos de trabajo. */
export function actividadDe(p: VideoProject): number {
  const ahora = Date.now();
  let mejor = 0;
  const probar = (n: number) => { if (Number.isFinite(n) && n > 1e12 && n <= ahora + 86400000 && n > mejor) mejor = n; };
  for (const hit of p.id.match(/\d{13}/g) || []) probar(Number(hit));
  for (const m of p.messages || []) for (const hit of m.id.match(/\d{13}/g) || []) probar(Number(hit));
  for (const w of p.workTimeEntries || []) probar((w.startedAt || 0) + (w.durationMs || 0));
  return mejor;
}

const GRUPOS = ['Hoy', 'Ayer', 'Última semana', 'Último mes', 'Otros'] as const;

export function grupoDe(ts: number, ahora = new Date()): typeof GRUPOS[number] {
  if (!ts) return 'Otros';
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime();
  const dia = 86400000;
  if (ts >= inicioHoy) return 'Hoy';
  if (ts >= inicioHoy - dia) return 'Ayer';
  if (ts >= inicioHoy - 7 * dia) return 'Última semana';
  if (ts >= inicioHoy - 30 * dia) return 'Último mes';
  return 'Otros';
}

export type TabId = 'director' | 'gallery' | 'models3d' | 'memoria' | 'laboratorio';

interface NavigationRailProps {
  darkMode: boolean;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  galleryCount?: number;
  modelsCount?: number;
  memoriaCount?: number;
  projects: VideoProject[];
  activeProjectId: string;
  generatingProjectIds?: Record<string, boolean>;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onDeleteProject?: (id: string) => void;
  onOpenSettings: () => void;
  onOpenOmni: () => void;
  /** Plegado a un riel de iconos de 56px. Mismo botón y mismo sitio en todas las secciones. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  darkMode,
  activeTab,
  setActiveTab,
  galleryCount = 0,
  modelsCount = 0,
  memoriaCount = 0,
  projects,
  activeProjectId,
  generatingProjectIds = {},
  onSelectProject,
  onNewProject,
  onDeleteProject,
  onOpenSettings,
  onOpenOmni,
  collapsed = false,
  onToggleCollapsed
}) => {
  const runningCount = Object.values(generatingProjectIds).filter(Boolean).length;
  const grupos = React.useMemo(() => {
    const ahora = new Date();
    const mapa = new Map<string, { proj: VideoProject; ts: number }[]>();
    for (const proj of projects) {
      const ts = actividadDe(proj);
      const g = grupoDe(ts, ahora);
      if (!mapa.has(g)) mapa.set(g, []);
      mapa.get(g)!.push({ proj, ts });
    }
    return GRUPOS.filter(g => mapa.has(g)).map(g => ({
      nombre: g,
      items: mapa.get(g)!.sort((a, b) => b.ts - a.ts).map(x => x.proj)
    }));
  }, [projects]);

  const tools = [
    { id: 'director' as TabId, label: 'Studio Director', icon: Sparkles, count: runningCount || null, live: runningCount > 0 },
    { id: 'gallery' as TabId, label: 'Galería', icon: Layers, count: galleryCount || null, live: false },
    { id: 'models3d' as TabId, label: 'Modelos 3D', icon: Box, count: modelsCount || null, live: false },
    { id: 'laboratorio' as TabId, label: 'Laboratorio', icon: FlaskConical, count: null, live: false },
    { id: 'memoria' as TabId, label: 'Memoria 3D', icon: Orbit, count: memoriaCount || null, live: false }
  ];

  const muted = darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]';
  const idle = darkMode
    ? 'text-[#A1A1AA] hover:bg-dark-elevated/70 hover:text-[#F4F1EC]'
    : 'text-[#575760] hover:bg-light-elevated hover:text-[#141417]';
  const current = darkMode ? 'bg-dark-elevated text-[#F4F1EC]' : 'bg-light-elevated text-[#141417]';
  const accent = darkMode ? 'text-trama-400' : 'text-trama-600';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      className={`${collapsed ? 'w-14' : 'w-[232px]'} flex-shrink-0 flex flex-col border-r select-none transition-[width] duration-150 z-30 ${
        darkMode ? 'bg-dark-surface border-dark-border-subtle text-[#F4F1EC]' : 'bg-light-surface border-light-border-subtle text-[#141417]'
      }`}
    >
      {/* Marca + plegar: el mismo control en el mismo sitio en todas las secciones */}
      <div className={`h-12 flex-shrink-0 flex items-center ${collapsed ? 'justify-center' : 'justify-between pl-3.5 pr-2'}`}>
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <TramaLogo className="w-6 h-6 flex-shrink-0" />
            <span className="text-[13px] font-semibold truncate">TRAMA <span className={`font-normal ${darkMode ? 'text-[#A1A1AA]' : 'text-[#575760]'}`}>Studio</span></span>
          </div>
        )}
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            title={collapsed ? 'Mostrar menú' : 'Plegar menú'}
            aria-label={collapsed ? 'Mostrar menú' : 'Plegar menú'}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-control transition-colors ${idle}`}
          >
            <ToggleIcon className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className={`flex-shrink-0 space-y-0.5 ${collapsed ? 'px-2' : 'px-2.5'}`} aria-label="Secciones">
        {tools.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={collapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative w-full h-9 rounded-control flex items-center transition-colors duration-150 ${
                collapsed ? 'justify-center' : 'gap-2.5 px-2.5'
              } ${isActive ? current : idle}`}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? accent : ''}`} />
              {!collapsed && <span className={`flex-1 text-left text-[13px] truncate ${isActive ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>}
              {!collapsed && item.count !== null && (
                <span className={`text-[11px] tabular-nums ${item.live ? accent : muted}`}>{item.count}</span>
              )}
              {collapsed && item.live && <span className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${darkMode ? 'bg-trama-400' : 'bg-trama-600'}`} />}
            </button>
          );
        })}
      </nav>

      {/* Proyectos: cada chat es un proyecto */}
      <div className={`mt-4 pt-3 flex-1 min-h-0 flex flex-col border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
        {collapsed ? (
          <div className="px-2">
            <button
              type="button"
              onClick={onNewProject}
              title="Nuevo proyecto"
              aria-label="Nuevo proyecto"
              className={`w-full h-9 rounded-control inline-flex items-center justify-center transition-colors ${idle}`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <div className="pl-5 pr-2.5 pb-1.5 flex items-center justify-between flex-shrink-0">
              <span className={`text-[12px] font-medium ${muted}`}>Proyectos</span>
              <button
                type="button"
                onClick={onNewProject}
                title="Nuevo proyecto"
                aria-label="Nuevo proyecto"
                className={`w-7 h-7 inline-flex items-center justify-center rounded-control transition-colors ${idle}`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-2 space-y-3">
              {grupos.map((grupo) => (
                <div key={grupo.nombre}>
                  <div className={`px-2.5 py-1 text-[11px] ${muted}`}>{grupo.nombre}</div>
                  {grupo.items.map((proj) => {
                    const isSelected = activeProjectId === proj.id;
                    const isRunning = Boolean(generatingProjectIds[proj.id]);
                    return (
                      <div
                        key={proj.id}
                        onClick={() => onSelectProject(proj.id)}
                        className={`group w-full h-8 px-2.5 rounded-control flex items-center gap-2 cursor-pointer transition-colors duration-150 ${
                          isSelected ? current : idle
                        }`}
                      >
                        <span className="flex-1 text-[13px] truncate" title={isRunning ? `${proj.titulo} (ejecutándose)` : proj.titulo}>
                          {proj.titulo}
                        </span>
                        {isRunning && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${darkMode ? 'bg-trama-400' : 'bg-trama-600'}`} title="Ejecutándose" />}
                        {projects.length > 1 && onDeleteProject && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onDeleteProject(proj.id); }}
                            className={`opacity-0 group-hover:opacity-100 p-0.5 rounded-clip transition-opacity ${muted} ${darkMode ? 'hover:text-trama-400' : 'hover:text-trama-600'}`}
                            title="Eliminar proyecto"
                            aria-label="Eliminar proyecto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className={`p-2 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
        <SaldoOmni darkMode={darkMode} collapsed={collapsed} className={idle} onClick={onOpenOmni} />
        <button
          type="button"
          onClick={onOpenSettings}
          title={collapsed ? 'Opciones' : undefined}
          aria-label="Opciones"
          className={`w-full h-9 rounded-control flex items-center transition-colors ${collapsed ? 'justify-center' : 'gap-2.5 px-2.5'} ${idle}`}
        >
          <Settings2 className="w-4 h-4 flex-shrink-0" />
          {!collapsed && <span className="text-[13px] font-medium">Opciones</span>}
        </button>
      </div>
    </aside>
  );
};
