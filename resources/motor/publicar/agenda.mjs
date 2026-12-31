// Dates to publish in the networks that TRAMA prepares. The app reminds the user; nothing goes out by itself.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { escribirPrivado, leerJson } from '../json-privado.mjs';

export function crearAgenda({ dir, ahora = () => Date.now() }) {
  const ruta = join(dir, 'publicaciones.json');
  const leer = () => leerJson(ruta, []);
  const guardar = (lista) => { mkdirSync(dir, { recursive: true }); escribirPrivado(ruta, lista); };
  const estado = (p) => (p.publicada ? 'publicada' : Date.parse(p.cuando) <= ahora() ? 'toca' : 'pendiente');

  return {
    listar: () => leer().map((p) => ({ ...p, estado: estado(p) })).sort((a, b) => a.cuando.localeCompare(b.cuando)),
    obtener(id) {
      const p = leer().find((x) => x.id === id);
      if (!p) throw new Error('Esa publicación ya no está en la agenda.');
      return p;
    },
    anadir({ proyecto, titulo, video, texto, red, cuenta, cuando }) {
      const fecha = Date.parse(cuando);
      if (!Number.isFinite(fecha)) throw new Error('Elige la fecha y la hora.');
      if (fecha <= ahora()) throw new Error('Esa hora ya pasó. Elige otra o prepárala ahora.');
      const nueva = { id: randomUUID(), proyecto, titulo, video, texto, red, cuenta, cuando: new Date(fecha).toISOString(), publicada: null };
      // One date for each video and network: a new one replaces the previous.
      guardar([...leer().filter((p) => p.publicada || p.video !== video || p.red !== red || p.cuenta !== cuenta), nueva]);
      return nueva;
    },
    marcarPublicada(id) {
      this.obtener(id);
      guardar(leer().map((p) => (p.id === id ? { ...p, publicada: new Date(ahora()).toISOString() } : p)));
    },
    quitar: (id) => guardar(leer().filter((p) => p.id !== id))
  };
}
