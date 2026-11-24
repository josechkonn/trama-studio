import React from 'react';
import { 
  Sparkles, 
  Settings2, 
  Plus, 
  FolderGit2,
  Trash2,
  MessageSquare,
  Film,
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
      badge: runningCount > 0 ? `${runningCount} activo${runningCount > 1 ? 's' : ''}` : null
    },
    {
      id: 'gallery' as TabId,
      label: 'Galería',
      subtext: 'Videos & Imágenes',
      icon: Layers,
      badge: galleryCount > 0 ? `${galleryCount}` : null
    },
    {
      id: 'models3d' as TabId,
      label: 'Modelos 3D',
      subtext: 'Vitrina & Shaders Metal',
      icon: Box,
      badge: modelsCount > 0 ? `${modelsCount}` : null
    },
    {
      id: 'laboratorio' as TabId,
      label: 'Laboratorio',
      subtext: 'Evalúa, mejora & decide',
      icon: FlaskConical,
      badge: null
    },
    {
      id: 'memoria' as TabId,
      label: 'Memoria 3D',
      subtext: 'Agujero Negro & Bóveda .md',
      icon: Orbit,
      badge: memoriaCount > 0 ? `${memoriaCount}` : null
    }
  ];

  return (
    <aside className={`w-[260px] flex-shrink-0 flex flex-col justify-between border-r select-none transition-colors duration-200 z-30 ${
      darkMode 
        ? 'bg-[#141416]/90 border-slate-800 text-slate-200' 
        : 'bg-[#F8FAFC]/95 border-slate-200 text-slate-800'
    } backdrop-blur-2xl`}>
      {/* Parte Superior: Branding + Herramientas */}
      <div className="p-4 space-y-4 flex-1 min-h-0 flex flex-col">
        {/* Brand Header con el Logo Oficial TRAMA Studio */}
        <div className="px-2 pt-1 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="flex-shrink-0 shadow-lg shadow-amber-500/10">
              <TramaLogo className="w-9 h-9" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wider flex items-center space-x-1.5">
                <span>TRAMA</span>
                <span className="font-normal text-slate-400">Studio</span>
              </h1>
              <p className="text-xs text-slate-400 font-medium">Suite Audiovisual</p>
            </div>
          </div>
        </div>

        {/* Módulos de Herramientas */}
        <div className="space-y-1.5 flex-shrink-0">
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
        <div className="flex flex-col flex-1 min-h-0 pt-3 border-t border-slate-800/60">
          <div className="px-2.5 pb-2 flex items-center justify-between flex-shrink-0">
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

          <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1 space-y-3 pb-2">
            {grupos.map((grupo) => (
              <div key={grupo.nombre} className="space-y-1">
                <div className="px-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-widest">
                  {grupo.nombre}
                </div>
                {grupo.items.map((proj) => {
                  const isSelected = activeProjectId === proj.id;
                  const isRunning = Boolean(generatingProjectIds[proj.id]);
                  return (
                    <div
                      key={proj.id}
                      onClick={() => onSelectProject(proj.id)}
                      className={`group w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between cursor-pointer border transition-all ${
                        isSelected
                          ? 'bg-slate-800/90 border-slate-700 text-amber-400 shadow-sm'
                          : isRunning
                            ? 'bg-amber-500/5 border-amber-500/25 text-amber-200 hover:bg-amber-500/10'
                            : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200 border-transparent'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 truncate min-w-0">
                        {isRunning ? (
                          <span className="relative flex h-2.5 w-2.5 flex-shrink-0" title="Ejecutándose en segundo plano">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                          </span>
                        ) : (
                          <MessageSquare className={`w-4 h-4 flex-shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`} />
                        )}
                        <span className="text-sm font-medium truncate" title={isRunning ? `${proj.titulo} (ejecutándose)` : proj.titulo}>{proj.titulo}</span>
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
            ))}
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
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
        </button>
      </div>
    </aside>
  );
};
