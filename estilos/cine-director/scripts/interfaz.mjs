// Builds interfaz.json (studio UI for Cine de Director). Run: node scripts/interfaz.mjs
import fs from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const op = (valor, etiqueta) => ({valor, etiqueta});
const interfaz = {
  version: 1,
  etapas: {idea: true, guion: true},
  voz: {origen: 'sintetica', requerida: 'opcional'},
  entradas: {grabacionesVideo: 'opcional', grabacionesWeb: 'ia-decide'},
  controles: {modoCreador: true, personaje: true, tripo3d: true},
  camposPropios: [
    {id: 'modo-cine', tipo: 'select', etiqueta: 'Modo', ayuda: 'Fija el ritmo base del video (skills/modos.md).',
      opciones: [op('auto', 'Auto'), op('pulso', 'Pulso'), op('tension', 'Tensión'), op('contemplativo', 'Contemplativo')], defecto: 'auto', destino: 'ambos'},
    {id: 'punto-partida', tipo: 'select', etiqueta: 'Inicio', ayuda: 'Quién define el guion y qué material ya existe.',
      opciones: [op('ia-propone', 'IA propone'), op('guion-propio', 'Guion propio'), op('grabaciones-previas', 'Con grabaciones')], defecto: 'ia-propone', destino: 'director'},
    {id: 'rodaje', tipo: 'select', etiqueta: 'Rodaje', ayuda: 'Limita los planos a lo que puedes grabar.',
      opciones: [op('solo', 'Solo'), op('con-ayuda', 'Con ayuda')], defecto: 'solo', destino: 'director'}
  ],
  paneles: {progreso: true, documentos: true, guionTecnico: true, tomas: true, fondos: true, color: true, material: true, narracion: true, archivos: true, mesa: true}
};

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
fs.writeFileSync(join(raiz, 'interfaz.json'), JSON.stringify(interfaz, null, 2));
console.log('interfaz.json escrito');
