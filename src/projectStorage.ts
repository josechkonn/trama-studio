import type { VideoProject } from './types';
const KEY = 'focal_projects_v1';
let database: Promise<IDBDatabase> | undefined;
function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('focal-projects', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
  return database;
}
export async function loadProjects(): Promise<VideoProject[] | null> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('state').objectStore('state').get(KEY);
    request.onsuccess = () => {
      const saved = request.result;
      resolve(Array.isArray(saved) && saved.length && saved.every(p => typeof p.id === 'string' && Array.isArray(p.messages) && Array.isArray(p.etapas)) ? saved : null);
    };
    request.onerror = () => reject(request.error);
  });
}
export async function saveProjects(projects: VideoProject[]) {
  // IndexedDB retains attachments without localStorage's small string quota.
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('state', 'readwrite');
    transaction.objectStore('state').put(projects, KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  // Keep a compact recovery copy for startup or unavailable IndexedDB.
  try {
    localStorage.setItem(KEY, JSON.stringify(projects.map(p => ({...p, imagenesAdjuntas:[],
      messages:p.messages.map(m => ({...m,attachments:m.attachments?.filter(a => !a.startsWith('data:'))}))}))));
  } catch { /* The complete project was already persisted in IndexedDB. */ }
}
