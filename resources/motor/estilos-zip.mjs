// Empaquetador y desempacador ZIP puro en Node.js (sin dependencias externas, usando node:zlib).
// Valida rutas relativas seguras al extraer para evitar path traversal y archivos sobredimensionados.
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const MAX_ENTRADAS_DEF = 250;
const MAX_BYTES_DEF = 30 * 1024 * 1024; // 30 MB descomprimidos

const TABLA_CRC32 = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABLA_CRC32[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Normaliza y valida que una ruta dentro del ZIP sea relativa y segura. */
export function validarRutaZip(ruta) {
  const s = String(ruta ?? '');
  if (!s || s.includes('\0')) throw new Error(`Ruta inválida en el paquete: "${s}"`);
  const norm = s.replace(/\\/g, '/');
  if (norm.startsWith('/') || /^[a-zA-Z]:/.test(norm)) {
    throw new Error(`Ruta insegura (absoluta) en el paquete: "${s}"`);
  }
  const partes = norm.split('/').filter((p) => p.length > 0);
  if (!partes.length) throw new Error(`Ruta vacía en el paquete: "${s}"`);
  for (const p of partes) {
    if (p === '.' || p === '..') {
      throw new Error(`Ruta insegura (traversal) en el paquete: "${s}"`);
    }
  }
  return partes.join('/');
}

/**
 * Crea un Buffer ZIP estándar a partir de [{ ruta, datos }].
 * Usa flag UTF-8 (0x0800) y compresión DEFLATE cuando reduce tamaño.
 */
export function crearZip(entradas = [], opciones = {}) {
  const omitirValidacion = Boolean(opciones.omitirValidacionRuta);
  const locales = [];
  const centrales = [];
  let offset = 0;

  for (const item of entradas) {
    const ruta = omitirValidacion ? String(item.ruta) : validarRutaZip(item.ruta);
    const nombreBuf = Buffer.from(ruta, 'utf8');
    const datos = Buffer.isBuffer(item.datos) ? item.datos : Buffer.from(String(item.datos ?? ''), 'utf8');
    const crc = crc32(datos);

    const comprimido = deflateRawSync(datos);
    const usarDeflate = comprimido.length < datos.length;
    const metodo = usarDeflate ? 8 : 0;
    const payload = usarDeflate ? comprimido : datos;

    // Local File Header (30 bytes + nombre)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4); // version needed
    lh.writeUInt16LE(0x0800, 6); // UTF-8
    lh.writeUInt16LE(metodo, 8);
    lh.writeUInt16LE(0, 10); // mod time
    lh.writeUInt16LE(0x5421, 12); // mod date
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(payload.length, 18);
    lh.writeUInt32LE(datos.length, 22);
    lh.writeUInt16LE(nombreBuf.length, 26);
    lh.writeUInt16LE(0, 28); // extra len

    locales.push(lh, nombreBuf, payload);

    // Central Directory Header (46 bytes + nombre)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4); // version made by
    ch.writeUInt16LE(20, 6); // version needed
    ch.writeUInt16LE(0x0800, 8); // UTF-8
    ch.writeUInt16LE(metodo, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0x5421, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(payload.length, 20);
    ch.writeUInt32LE(datos.length, 24);
    ch.writeUInt16LE(nombreBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);

    centrales.push(ch, nombreBuf);
    offset += lh.length + nombreBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centrales);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entradas.length, 8);
  eocd.writeUInt16LE(entradas.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locales, centralBuf, eocd]);
}

/**
 * Extrae entradas [{ ruta, datos }] de un Buffer ZIP validando integridad, límites y rutas seguras.
 */
export function extraerZip(buffer, opciones = {}) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const maxEntradas = opciones.maxEntradas ?? MAX_ENTRADAS_DEF;
  const maxBytes = opciones.maxBytes ?? MAX_BYTES_DEF;

  // Buscar End of Central Directory (0x06054b50) desde el final
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Archivo ZIP inválido o corrupto (sin directorio central).');

  const totalEntradas = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntradas > maxEntradas) {
    throw new Error(`El paquete supera el límite permitido de ${maxEntradas} archivos.`);
  }

  const resultados = [];
  let cursor = cdOffset;
  let bytesAcumulados = 0;

  for (let i = 0; i < totalEntradas; i++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Entrada del directorio central ZIP corrupta.');
    }
    const metodo = buf.readUInt16LE(cursor + 10);
    const crcEsperado = buf.readUInt32LE(cursor + 16);
    const compSize = buf.readUInt32LE(cursor + 20);
    const uncompSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);

    const nombreCrudo = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    // Ignorar entradas de directorio puras
    if (nombreCrudo.endsWith('/')) continue;

    const ruta = validarRutaZip(nombreCrudo);
    bytesAcumulados += uncompSize;
    if (bytesAcumulados > maxBytes) {
      throw new Error(`El paquete supera el tamaño máximo descomprimido permitido (${Math.round(maxBytes / (1024 * 1024))} MB).`);
    }

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Cabecera local inválida para "${ruta}".`);
    }
    const lhNameLen = buf.readUInt16LE(localOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) throw new Error(`Datos truncados para "${ruta}".`);

    const comprimido = buf.subarray(dataStart, dataEnd);
    let datos;
    if (metodo === 0) datos = Buffer.from(comprimido);
    else if (metodo === 8) datos = inflateRawSync(comprimido, { maxOutputLength: maxBytes });
    else throw new Error(`Método de compresión ZIP no soportado (${metodo}) en "${ruta}".`);

    if (datos.length !== uncompSize || crc32(datos) !== crcEsperado) {
      throw new Error(`Error de integridad CRC32 en "${ruta}".`);
    }
    resultados.push({ ruta, datos });
  }

  return resultados;
}
