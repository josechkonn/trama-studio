import type { VideoProject } from './types';
import { crearGuardadoSerializado } from './guardadoSerializado';
import { aligerarProyectos, unirCopias } from './proyectosGuardados';
import { migrarProyecto } from '../resources/motor/estilos/proyecto.mjs';
const KEY = 'trama_projects_v1';
const PENDIENTE = 'trama_projects_pendiente';
let database: Promise<IDBDatabase> | undefined;
function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('trama-projects', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}
const API = 'http://localhost:4949/api/workspace/proyectos';
const valid = (saved: unknown): saved is VideoProject[] =>
  Array.isArray(saved) && saved.length > 0 && saved.every(p => typeof p.id === 'string' && Array.isArray(p.messages) && Array.isArray(p.etapas));

// The workspace folder chosen in Settings is the source of truth; IndexedDB is the local fallback, and it completes
// the projects whose last changes never reached the folder.
export async function loadProjects(): Promise<VideoProject[] | null> {
  return (await leerProyectos())?.map(migrarProyecto) ?? null;
}
async function leerProyectos(): Promise<VideoProject[] | null> {
  try {
    const data = await (await fetch(API)).json();
    if (valid(data.proyectos)) return unirCopias(data.proyectos, await loadLocal().catch(() => null), localStorage.getItem(PENDIENTE) === '1');
  } catch { /* server not ready: fall back to the local copy */ }
  return loadLocal();
}
async function loadLocal(): Promise<VideoProject[] | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('state').objectStore('state').get(KEY);
    request.onsuccess = () => {
      const saved = request.result;
      resolve(valid(saved) ? saved : null);
    };
    request.onerror = () => reject(request.error);
  });
}
async function guardarAhora(completos: VideoProject[]) {
  const projects = aligerarProyectos(completos);
  // IndexedDB retains attachments without localStorage's small string quota.
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('state', 'readwrite');
    transaction.objectStore('state').put(projects, KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  localStorage.setItem(PENDIENTE, '1');
  const response = await fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ proyectos: projects }) });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error
    || (response.status === 413 ? 'pesa demasiado para guardarse de una vez' : 'la carpeta de trabajo no está disponible'));
  localStorage.removeItem(PENDIENTE);
  // Keep a compact recovery copy for startup or unavailable IndexedDB.
  try {
    localStorage.setItem(KEY, JSON.stringify(projects.map(p => ({...p, imagenesAdjuntas:[],
      messages:p.messages.map(m => ({...m,attachments:m.attachments?.filter(a => !a.startsWith('data:'))}))}))));
  } catch { /* The complete project was already persisted in IndexedDB. */ }
}

// One save at a time; while one runs, the next changes collapse into a single save of the newest state.
export const saveProjects = crearGuardadoSerializado(guardarAhora);
