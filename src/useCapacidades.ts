import { useMemo } from 'react';
import { capacidadesNativas, type Capacidades } from '../resources/motor/interfaz/capacidades.mjs';
import type { VideoProject } from './types';

export interface EstiloUsuarioConCapacidades { id: string; capacidades?: Capacidades }

/** Studio capabilities of a project: the published style's resolved ones, else the native style's. */
export function capacidadesDeProyecto(
  project: Pick<VideoProject, 'estilo' | 'estiloUsuarioId'>,
  estilosUsuario?: EstiloUsuarioConCapacidades[]
): Capacidades {
  if (project.estiloUsuarioId) {
    const cap = estilosUsuario?.find((e) => e.id === project.estiloUsuarioId)?.capacidades;
    if (cap) return cap;
  }
  return capacidadesNativas(project.estilo);
}

export function useCapacidades(
  project: Pick<VideoProject, 'estilo' | 'estiloUsuarioId'>,
  estilosUsuario?: EstiloUsuarioConCapacidades[]
): Capacidades {
  return useMemo(
    () => capacidadesDeProyecto(project, estilosUsuario),
    [project.estilo, project.estiloUsuarioId, estilosUsuario]
  );
}
