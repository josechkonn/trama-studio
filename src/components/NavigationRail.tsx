import React from 'react';
import { 
  Sparkles, 
  Settings2, 
  Plus, 
  FolderGit2,
  Trash2,
  MessageSquare,
  Layers,
  Box,
  Orbit,
  FlaskConical
} from 'lucide-react';
import { VideoProject } from '../types';
import { TramaLogo } from './TramaLogo';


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
  onOpenSettings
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
    {
      id: 'director' as TabId,
      label: 'Studio Director',
      subtext: 'Dirección, Voces & Monitor',
      icon: Sparkles,
      badge: runningCount > 0 ? `${runningCount}` : null,
      isLive: runningCount > 0,
    },
    {
      id: 'gallery' as TabId,
      label: 'Galería',
      subtext: 'Videos & Imágenes',
      icon: Layers,
      badge: galleryCount > 0 ? `${galleryCount}` : null,
      isLive: false,
    },
    {
      id: 'models3d' as TabId,
      label: 'Modelos 3D',
      subtext: 'Vitrina & Shaders Metal',
      icon: Box,
      badge: modelsCount > 0 ? `${modelsCount}` : null,
      isLive: false,
    },
    {
      id: 'laboratorio' as TabId,
      label: 'Laboratorio',
      subtext: 'Evalúa, mejora & decide',
      icon: FlaskConical,
      badge: null,
      isLive: false,
    },
    {
      id: 'memoria' as TabId,
      label: 'Memoria 3D',
      subtext: 'Agujero Negro & Bóveda .md',
      icon: Orbit,
      badge: memoriaCount > 0 ? `${memoriaCount}` : null,
      isLive: false,
    }
  ];

  return (
    <aside className={`w-[252px] flex-shrink-0 flex flex-col justify-between border-r select-none transition-colors duration-150 z-30 ${
      darkMode 
        ? 'bg-dark-surface border-dark-border-subtle text-[#F4F1EC]' 
        : 'bg-light-surface border-light-border-subtle text-[#141417]'
    }`}>
      {/* Parte Superior: Branding + Herramientas */}
      <div className="p-3.5 space-y-4 flex-1 min-h-0 flex flex-col">
        {/* Brand Header con el Logo Oficial TRAMA Studio */}
        <div className="px-1.5 pt-0.5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="flex-shrink-0">
              <TramaLogo className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-[13px] font-semibold tracking-tight flex items-center space-x-1">
                <span className="tracking-wider font-bold">TRAMA</span>
                <span className={darkMode ? 'text-[#A1A1AA] font-normal' : 'text-[#575760] font-normal'}>Studio</span>
              </h1>
              <p className={`text-[11px] font-medium ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>Suite Audiovisual</p>
            </div>
          </div>
        </div>

        {/* Módulos de Herramientas */}
        <div className="space-y-1 flex-shrink-0">
          <div className={`px-2 text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
            Herramientas
          </div>
          {tools.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full group px-2.5 py-2 rounded-control text-left flex items-center justify-between gap-2 transition-colors duration-150 border ${
                  isActive
                    ? darkMode
                      ? 'bg-trama-500/15 text-[#F4F1EC] border-trama-500/35'
                      : 'bg-trama-600/10 text-[#141417] border-trama-600/25'
                    : darkMode
                      ? 'text-[#A1A1AA] hover:bg-dark-elevated/70 hover:text-[#F4F1EC] border-transparent'
                      : 'text-[#575760] hover:bg-light-elevated hover:text-[#141417] border-transparent'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div className={`p-1.5 rounded-clip transition-colors ${
                    isActive 
                      ? darkMode
                        ? 'bg-trama-500 text-[#F4F1EC]'
                        : 'bg-trama-600 text-white'
                      : darkMode
                        ? 'bg-dark-card text-[#A1A1AA] group-hover:text-[#F4F1EC]'
                        : 'bg-light-elevated text-[#575760] group-hover:text-[#141417]'
                  }`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="truncate">
                    <p className={`text-[13px] font-medium leading-tight truncate ${isActive ? 'font-semibold' : ''}`}>
                      {item.label}
                    </p>
                    <p className={`text-[11px] leading-tight truncate mt-0.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
                      {item.subtext}
                    </p>
                  </div>
                </div>

                {item.badge && (
                  <span
                    title={item.isLive ? `${runningCount} proyecto${runningCount > 1 ? 's' : ''} activo${runningCount > 1 ? 's' : ''}` : undefined}
                    className={`flex-shrink-0 whitespace-nowrap text-[11px] font-mono font-medium tabular-nums flex items-center gap-1.5 ${
                      item.isLive
                        ? darkMode
                          ? 'text-trama-400'
                          : 'text-trama-600'
                        : darkMode
                          ? 'text-[#63636E]'
                          : 'text-[#8A8A94]'
                    }`}
                  >
                    {item.isLive && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${darkMode ? 'bg-trama-400' : 'bg-trama-600'}`} />}
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sección de Proyectos (Cada Chat es un Proyecto) */}
        <div className={`flex flex-col flex-1 min-h-0 pt-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
          <div className="px-2 pb-2 flex items-center justify-between flex-shrink-0">
            <span className={`text-[11px] font-semibold uppercase tracking-[0.06em] flex items-center space-x-1.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
              <FolderGit2 className={`w-3.5 h-3.5 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
              <span className="tabular-nums">Proyectos ({projects.length})</span>
            </span>

            <button
              onClick={onNewProject}
              className={`p-1 rounded-clip transition-colors ${
                darkMode
                  ? 'text-[#A1A1AA] hover:text-trama-400 hover:bg-dark-elevated'
                  : 'text-[#575760] hover:text-trama-600 hover:bg-light-elevated'
              }`}
              title="Nuevo Proyecto / Chat"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1 space-y-3 pb-2">
            {grupos.map((grupo) => (
              <div key={grupo.nombre} className="space-y-0.5">
                <div className={`px-2 text-[10px] font-semibold uppercase tracking-[0.06em] mb-1 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>
                  {grupo.nombre}
                </div>
                {grupo.items.map((proj) => {
                  const isSelected = activeProjectId === proj.id;
                  const isRunning = Boolean(generatingProjectIds[proj.id]);
                  return (
                    <div
                      key={proj.id}
                      onClick={() => onSelectProject(proj.id)}
                      className={`group w-full px-2.5 py-2 rounded-control text-left flex items-center justify-between cursor-pointer border transition-colors duration-150 ${
                        isSelected
                          ? darkMode
                            ? 'bg-dark-elevated border-dark-border-strong text-[#F4F1EC]'
                            : 'bg-light-card border-light-border-strong text-[#141417]'
                          : isRunning
                            ? darkMode
                              ? 'bg-trama-500/10 border-trama-500/30 text-[#F4F1EC] hover:bg-trama-500/15'
                              : 'bg-trama-600/10 border-trama-600/25 text-[#141417] hover:bg-trama-600/15'
                            : darkMode
                              ? 'text-[#A1A1AA] hover:bg-dark-card hover:text-[#F4F1EC] border-transparent'
                              : 'text-[#575760] hover:bg-light-elevated hover:text-[#141417] border-transparent'
                      }`}
                    >
                      <div className="flex items-center space-x-2 truncate min-w-0">
                        {isRunning ? (
                          <span className="relative flex h-2 w-2 flex-shrink-0" title="Ejecutándose en segundo plano">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-trama-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-trama-400" />
                          </span>
                        ) : (
                          <MessageSquare className={`w-3.5 h-3.5 flex-shrink-0 ${
                            isSelected
                              ? darkMode ? 'text-trama-400' : 'text-trama-600'
                              : darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'
                          }`} />
                        )}
                        <span className="text-[13px] font-medium truncate" title={isRunning ? `${proj.titulo} (ejecutándose)` : proj.titulo}>
                          {proj.titulo}
                        </span>
                      </div>

                      {projects.length > 1 && onDeleteProject && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProject(proj.id);
                          }}
                          className={`opacity-0 group-hover:opacity-100 p-1 rounded-clip transition-opacity ${
                            darkMode ? 'text-[#63636E] hover:text-trama-400' : 'text-[#8A8A94] hover:text-trama-600'
                          }`}
                          title="Eliminar proyecto"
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
        </div>
      </div>

      {/* Pie Inferior: Botón Opciones / Settings de Conexión */}
      <div className={`p-3 border-t ${darkMode ? 'border-dark-border-subtle' : 'border-light-border-subtle'}`}>
        <button
          onClick={onOpenSettings}
          className={`w-full px-3 py-2.5 rounded-panel border flex items-center justify-between transition-colors duration-150 ${
            darkMode 
              ? 'bg-dark-card hover:bg-dark-elevated border-dark-border text-[#F4F1EC]' 
              : 'bg-light-card hover:bg-light-elevated border-light-border text-[#141417]'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            <Settings2 className={`w-4 h-4 ${darkMode ? 'text-trama-400' : 'text-trama-600'}`} />
            <div className="text-left">
              <p className="text-[13px] font-semibold leading-tight">Opciones & Motores</p>
              <p className={`text-[11px] leading-tight mt-0.5 ${darkMode ? 'text-[#63636E]' : 'text-[#8A8A94]'}`}>Antigravity · CDP · GPU</p>
            </div>
          </div>
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
        </button>
      </div>
    </aside>
  );
};
