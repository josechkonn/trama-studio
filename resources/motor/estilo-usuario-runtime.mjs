// Turns a Laboratorio style package (estilos-usuario/<id>) into the director's binding instructions for a production.
import { join } from 'node:path';
import { CARPETA_ESTILOS_USUARIO, leerEstiloUsuario } from './estilos-paquete.mjs';

const INTERPRETES = { '.mjs': 'node', '.js': 'node', '.py': 'python3' };

const lineaSeccion = (dir, s) => {
  const interprete = s.tipo === 'check' && s.archivo ? INTERPRETES[s.archivo.slice(s.archivo.lastIndexOf('.'))] : null;
  const fuente = interprete
    ? ` → ejecuta: ${interprete} "${join(dir, s.archivo)}" desde la carpeta del proyecto y corrige hasta que pase`
    : (s.archivo ? ` → lee ${join(dir, s.archivo)}` : '');
  const extra = s.instrucciones ? `: ${s.instrucciones}` : '';
  const listo = s.listo ? ` (listo cuando exista ${s.listo})` : '';
  return `     - [${s.tipo}] ${s.nombre}${fuente}${extra}${listo}`;
};

export async function seccionEstiloUsuario({ workspace, id, motorDir, skillsDir }) {
  const estilo = await leerEstiloUsuario(workspace, id).catch(() => null);
  if (!estilo) return '';
  const { manifest, archivos } = estilo;
  const dir = join(workspace, CARPETA_ESTILOS_USUARIO, manifest.id);
  const etapas = manifest.etapas.map((e, i) => [
    `  ${i + 1}. ${e.nombre} (fase ${e.fase}; listo cuando exista ${e.listo})${e.espera ? ` — espera: ${e.espera}` : ''}`,
    ...(e.secciones || []).map((s) => lineaSeccion(dir, s))
  ].join('\n')).join('\n');
  const usaCroquis = manifest.etapas.some((e) => (e.secciones || []).some((s) => s.tipo === 'croquis') || /croquis/i.test(e.nombre));
  const croquis = usaCroquis
    ? `\nCROQUIS: escribe guiones/croquis.json con el formato de ${join(skillsDir, 'video-propio', 'SKILL.md')} y genera las láminas con:\n  node "${join(motorDir, 'video-propio', 'croquis.mjs')}" guiones/croquis.json croquis --formato <vertical|horizontal>\n`
    : '';
  return `

ESTILO DEL CREADOR (PRIORIDAD SOBRE LAS REGLAS GENÉRICAS DEL MOTOR): «${manifest.nombre}»
${manifest.descripcion}
Paquete: ${dir}
Antes de empezar lee ${join(dir, 'SKILL.md')}. Antes de cada etapa lee los archivos de sus secciones. El motor ${manifest.motorBase} solo pone la técnica de render; la dirección, el ritmo, el color y la composición salen de este paquete. Si una regla del paquete choca con la del motor, gana el paquete.
Archivos del paquete: ${archivos.filter((a) => a !== 'manifest.json').join(', ')}
ETAPAS DEL ESTILO (en este orden; no saltes ninguna, no inventes otras):
${etapas}
${croquis}`;
}
