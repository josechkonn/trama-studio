// Gestor automático de recursos visuales y elementos 3D para TRAMA Studio.
// Inspecciona el guion y la dirección visual de cada escena, busca y descarga logos reales de marcas/empresas,
// recupera material contextual B-roll (Wikimedia Commons) y genera configuraciones de modelos 3D y transiciones.

import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import { appDataDir, resolverPython } from './plataforma.mjs';
import { volumenesMontados } from './plataforma.mjs';
import {join, basename, extname, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';

const exec = promisify(execFile);

/**
 * Python with rembg (plus numpy/Pillow) for cutouts and stickers: TRAMA's own one with the `recorte`
 * group is installed on first use when no Python has it; if that fails, the usual Python is tried.
 * Shared by concurrent calls; a failure is not cached so the next use retries.
 */
let pythonRecorte = null;
export function pythonParaRecorte() {
  pythonRecorte ??= import('./python-piezas.mjs')
    .then((m) => m.asegurarPython({ grupos: ['recorte'] }))
    .then((r) => r.python)
    .catch(() => { pythonRecorte = null; return process.env.TRAMA_PYTHON_BIN || resolverPython(); });
  return pythonRecorte;
}
import {poseMasCercana,elegirReferencias,generarPoseNanoBanana,quitarFondo,slugPersonaje,describirPose} from './poses-ia.mjs';

// Diccionario de marcas y dominios de referencia para resolución inmediata de logos vectoriales / alta resolución
const BRAND_DOMAINS = {
  apple: 'apple.com',
  google: 'google.com',
  openai: 'openai.com',
  chatgpt: 'openai.com',
  microsoft: 'microsoft.com',
  tesla: 'tesla.com',
  nvidia: 'nvidia.com',
  meta: 'meta.com',
  facebook: 'meta.com',
  instagram: 'instagram.com',
  twitter: 'x.com',
  x: 'x.com',
  tiktok: 'tiktok.com',
  youtube: 'youtube.com',
  netflix: 'netflix.com',
  amazon: 'amazon.com',
  anthropic: 'anthropic.com',
  claude: 'anthropic.com',
  bitcoin: 'bitcoin.org',
  btc: 'bitcoin.org',
  ethereum: 'ethereum.org',
  eth: 'ethereum.org',
  solana: 'solana.com',
  binance: 'binance.com',
  coinbase: 'coinbase.com',
  berachain: 'berachain.com',
  reddit: 'reddit.com',
  telegram: 'telegram.org',
  discord: 'discord.com',
  github: 'github.com',
  spotify: 'spotify.com',
  uber: 'uber.com',
  airbnb: 'airbnb.com',
  stripe: 'stripe.com',
  figma: 'figma.com',
  remotion: 'remotion.dev',
  threejs: 'threejs.org',
  python: 'python.org',
  linux: 'kernel.org',
  android: 'android.com',
  gemini: 'deepmind.google'
};

const STOP_WORDS = new Set([
  'este', 'esta', 'estos', 'estas', 'para', 'como', 'cuando', 'donde', 'pero', 'porque',
  'sobre', 'entre', 'desde', 'hasta', 'hacia', 'segun', 'contra', 'todos', 'todas',
  'video', 'escena', 'canal', 'tema', 'historia', 'proyecto', 'modelo', 'imagen'
]);

/**
 * Detecta menciones a marcas o conceptos clave en el texto y dirección visual.
 */
export function extractEntities(text = '', visual = '') {
  const combined = `${text} ${visual}`.toLowerCase();
  const words = combined.match(/[a-záéíóúñ0-9_$-]+/g) || [];
  const foundBrands = new Set();
  const keywords = [];

  for (const raw of words) {
    const w = raw.replace(/^[$#]/, '');
    if (BRAND_DOMAINS[w]) {
      foundBrands.add(w);
    } else if (w.length >= 5 && !STOP_WORDS.has(w) && !foundBrands.has(w)) {
      keywords.push(w);
    }
  }

  return {
    brands: Array.from(foundBrands),
    keywords: Array.from(new Set(keywords)).slice(0, 5)
  };
}

/**
 * Descarga el logo oficial en PNG a través de Google Favicon / Unavatar y lo guarda en public/assets/logos/
 */
export async function fetchBrandLogo(brandKey, publicDir) {
  try {
    const domain = BRAND_DOMAINS[brandKey.toLowerCase()];
    if (!domain) return null;

    const logosDir = join(publicDir, 'assets', 'logos');
    await fs.mkdir(logosDir, {recursive: true});

    const slug = brandKey.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const localRel = `assets/logos/${slug}.png`;
    const localPath = join(publicDir, localRel);

    if (existsSync(localPath)) {
      return localRel;
    }

    // Probar primero Google Favicons a 256px
    const urls = [
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`,
      `https://unavatar.io/x/${encodeURIComponent(brandKey)}?fallback=false`,
      `https://unavatar.io/${encodeURIComponent(domain)}?fallback=false`
    ];

    for (const url of urls) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(url, {
          headers: {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'},
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          // Evitar favicons vacíos o 1x1
          if (buf.length > 300) {
            await fs.writeFile(localPath, buf);
            return localRel;
          }
        }
      } catch {}
    }
    return null;
  } catch (err) {
    return null;
  }
}

/**
 * Busca y descarga una imagen de archivo contextual B-Roll desde Wikimedia Commons.
 */
export async function fetchContextualMedia(query, publicDir) {
  try {
    if (!query || typeof query !== 'string' || query.trim().length < 3) return null;
    const mediaDir = join(publicDir, 'assets', 'media');
    await fs.mkdir(mediaDir, {recursive: true});

    const cleanQuery = query.toLowerCase().replace(/[^a-záéíóúñ0-9]/g, ' ').trim();
    const slug = cleanQuery.replace(/\s+/g, '_').slice(0, 32);
    const localRel = `assets/media/${slug}.jpg`;
    const localPath = join(publicDir, localRel);

    if (existsSync(localPath)) {
      return localRel;
    }

    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=3&gsrsearch=${encodeURIComponent(cleanQuery + ' filetype:bitmap')}&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280`;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(apiUrl, {
      headers: {'User-Agent': 'TRAMAStudio/1.0'},
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data.query?.pages || {});
    if (!pages.length) return null;

    const firstImage = pages[0].imageinfo?.[0];
    const imgUrl = firstImage?.thumburl || firstImage?.url;
    if (!imgUrl) return null;

    const imgRes = await fetch(imgUrl, {
      headers: {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'}
    });
    if (!imgRes.ok) return null;

    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length > 2000) {
      await fs.writeFile(localPath, buf);
      return localRel;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Busca recursos en el sistema de archivos del usuario mediante mdfind (Spotlight) y find
 * para localizar carpetas de imágenes, poses, mascotas o cualquier activo solicitado dinámicamente.
 */
export async function findSystemResources(query) {
  if (!query || typeof query !== 'string') return [];
  const terms = query
    .toLowerCase()
    .replace(/[^\w\sáéíóúñ-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t));
  
  if (!terms.length) return [];
  const found = new Set();
  
  // 1. mdfind (Spotlight nativo en macOS)
  for (const t of terms) {
    try {
      const { stdout } = await exec('mdfind', [`kMDItemFSName == "*${t}*"c`], { timeout: 3500 });
      for (const line of stdout.split('\n')) {
        const tr = line.trim();
        if (tr && existsSync(tr)) found.add(tr);
      }
    } catch {}
  }

  // 2. find en volúmenes montados y carpetas comunes de usuario
  const roots = [
    ...volumenesMontados(),
    join(os.homedir(), 'Documents'),
    join(os.homedir(), 'Downloads'),
    join(os.homedir(), 'Desktop'),
    join(os.homedir(), 'Pictures'),
    os.homedir()
  ].filter(existsSync);

  for (const r of roots) {
    try {
      const nameArgs = [];
      for (const t of terms) {
        if (nameArgs.length) nameArgs.push('-o');
        nameArgs.push('-iname', `*${t}*`);
      }
      const { stdout } = await exec('find', [r, '-maxdepth', '4', '(', ...nameArgs, ')'], { timeout: 4500 });
      for (const line of stdout.split('\n')) {
        const tr = line.trim();
        if (tr && existsSync(tr)) found.add(tr);
      }
    } catch {}
  }

  // Puntuación de relevancia (nunca se usan activos de la instalación antigua de FOCAL Studio)
  const scored = [];
  for (const p of found) {
    if (/\/(FOCAL Studio|focal-studio)(\/|$)/i.test(p)) continue;
    let score = 0;
    const lower = p.toLowerCase();
    for (const t of terms) {
      if (lower.includes(t)) score += 15;
    }
    try {
      const st = await fs.stat(p);
      if (st.isDirectory()) {
        const entries = await fs.readdir(p, { withFileTypes: true });
        const files = entries.filter(e => e.isFile()).map(e => e.name);
        const subdirs = entries.filter(e => e.isDirectory()).map(e => e.name);
        const images = files.filter(f => /\.(png|webp|jpe?g)$/i.test(f));
        if (images.length) score += 20 + images.length * 2;
        if (subdirs.some(s => /stickers|recortes|poses/i.test(s))) score += 40;
      } else if (/\.(png|webp|jpe?g|glb|gltf|mp3|wav)$/i.test(p)) {
        score += 10;
      }
    } catch {}
    scored.push({ path: p, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.filter(s => s.score > 15).map(s => s.path);
}

/**
 * Inspecciona un directorio en busca de archivos de imagen y subcarpetas de recortes/stickers.
 */
export async function inspectResourceDirectory(dir) {
  if (!dir || !existsSync(dir)) return null;
  try {
    const st = await fs.stat(dir);
    if (!st.isDirectory()) return null;

    const entries = await fs.readdir(dir, { withFileTypes: true });
    const subdirs = entries.filter(e => e.isDirectory()).map(e => e.name);
    let targetDir = dir;

    // Preferir subcarpetas dedicadas a stickers / recortes / poses si existen
    const stickerSub = subdirs.find(s => /stickers|recortes|poses/i.test(s));
    if (stickerSub) {
      targetDir = join(dir, stickerSub);
    }

    const files = await fs.readdir(targetDir);
    const imageFiles = files.filter(f => /\.(png|webp|jpe?g)$/i.test(f));
    if (!imageFiles.length) return null;

    const poses = {};
    for (const file of imageFiles) {
      const ext = extname(file).slice(1).toLowerCase();
      const rawStem = basename(file, extname(file));
      const cleanPose = rawStem
        .replace(/_sticker$/i, '')
        .replace(/^pose_/i, '')
        .replace(/_cutout$/i, '')
        .toLowerCase();
      
      if (!poses[cleanPose] || ext === 'webp') {
        poses[cleanPose] = {
          file,
          ext,
          fullPath: join(targetDir, file)
        };
        // Registrar también alias sin prefijo de personaje (personaje_hero → hero)
        // para que el AI pueda usar nombres cortos canónicos
        const withoutPrefix = cleanPose.replace(/^[a-z]+_/, '');
        if (withoutPrefix && withoutPrefix !== cleanPose && !poses[withoutPrefix]) {
          poses[withoutPrefix] = poses[cleanPose];
        }
      }
    }

    return {
      dir: targetDir,
      poses
    };
  } catch (err) {
    return null;
  }
}

/**
 * Resuelve y copia dinámicamente los activos/poses del personaje o recurso solicitado
 * desde cualquier ubicación encontrada en el sistema hacia public/character/ del proyecto.
 */
/** Carpetas cuyo nombre coincide (sin importar mayúsculas, espacios, guiones ni guiones bajos) con el que dijo el usuario. */
export async function buscarCarpetaPorNombre(nombre) {
  const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  const objetivo = norm(nombre);
  if (objetivo.length < 3) return [];
  const palabras = String(nombre).toLowerCase().split(/[^a-z0-9áéíóúñ]+/).filter(w => w.length > 2);
  const encontrados = new Set();
  const consultas = [palabras.sort((a, b) => b.length - a.length)[0] || objetivo];
  for (const t of consultas) {
    try {
      const { stdout } = await exec('mdfind', [`kMDItemFSName == "*${t}*"c`], { timeout: 4000 });
      for (const l of stdout.split('\n')) if (l.trim()) encontrados.add(l.trim());
    } catch {}
  }
  const raices = [...volumenesMontados(), join(os.homedir(), 'Documents'), join(os.homedir(), 'Downloads'), join(os.homedir(), 'Desktop'), join(os.homedir(), 'Pictures'), join(os.homedir(), 'Movies')].filter(existsSync);
  for (const r of raices) {
    try {
      const { stdout } = await exec('find', [r, '-maxdepth', '5', '-type', 'd', '-iname', `*${consultas[0]}*`], { timeout: 5000 });
      for (const l of stdout.split('\n')) if (l.trim()) encontrados.add(l.trim());
    } catch {}
  }
  return [...encontrados]
    .filter(p => !/\/(FOCAL Studio|focal-studio)(\/|$)/i.test(p) && norm(basename(p)).includes(objetivo))
    .sort((a, b) => a.length - b.length);
}

export async function resolveCharacterAssets(publicDir, characterQuery = null, customHint = null, requestedPoses = [], poseAssets = {}, opciones = {}) {
  const {onEvent = () => {}, obtenerApiKey = () => null, bibliotecaDir = null, signal, carpetaHint = null, pedido = false, descripcion = ''} = opciones;
  try {
    const destDir = join(publicDir, 'character');
    await fs.mkdir(destDir, { recursive: true });

    let inspection = null;

    async function crearPersonajeNuevo() {
      const apiKey = await Promise.resolve(obtenerApiKey()).catch(() => null);
      const nombre = characterQuery.charAt(0).toUpperCase() + characterQuery.slice(1);
      const toolId = `personaje_nuevo_${Date.now()}`;
      const dir = join(bibliotecaDir, slugPersonaje(characterQuery) || 'personaje');
      // Ya creado en otro video: se reutiliza el mismo personaje.
      const previo = existsSync(dir) ? await inspectResourceDirectory(dir) : null;
      if (previo && Object.keys(previo.poses).length) return previo;
      if (!apiKey) {
        onEvent({type: 'tool_start', tool: {id: toolId, name: 'Personaje', target: `«${nombre}» no existe`, status: 'running', input: {personaje: nombre}}});
        onEvent({type: 'tool_complete', toolId, output: `«${nombre}» no existe en tu equipo y no hay API key de Gemini para crearlo con Nano Banana: el video va sin presentador.`});
        return null;
      }
      onEvent({type: 'tool_start', tool: {id: toolId, name: 'Nano Banana', target: `Creando al personaje nuevo «${nombre}»`, status: 'running', input: {personaje: nombre, descripcion}}});
      try {
        await fs.mkdir(dir, {recursive: true});
        const destino = join(dir, 'normal.png');
        const {ruta, modelo} = await generarPoseNanoBanana({apiKey, personaje: nombre, pose: 'normal', salida: destino, signal, descripcion});
        await quitarFondo(await pythonParaRecorte(), ruta, destino);
        await fs.rm(ruta, {force: true});
        const url = `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(destino)}&t=${Date.now()}`;
        onEvent({type: 'tool_complete', toolId, output: `Personaje «${nombre}» creado con ${modelo}. Guardado en ${dir}; sus demás poses se generan a partir de esta imagen.`, images: [url]});
        onEvent({type: 'imagen_generada', url, titulo: `Personaje nuevo: ${nombre}`, detalle: `Creado con Nano Banana (${modelo}). Se reutilizará en próximos videos.`, ruta: destino});
        return await inspectResourceDirectory(dir);
      } catch (error) {
        onEvent({type: 'tool_complete', toolId, output: `No se pudo crear a «${nombre}» (${error.message}): el video va sin presentador.`});
        return null;
      }
    }

    // 1. Probar pista explícita si el usuario la proporcionó
    if (customHint && existsSync(customHint)) {
      inspection = await inspectResourceDirectory(customHint);
    }

    // 1b. Carpeta que el usuario nombró en su mensaje («las imágenes están en gifrey cat mascot»)
    if (!inspection && carpetaHint) {
      for (const cand of await buscarCarpetaPorNombre(carpetaHint)) {
        const insp = await inspectResourceDirectory(cand);
        if (insp && Object.keys(insp.poses).length > 0) { inspection = insp; break; }
      }
    }

    // 2. Si no hay pista o no funcionó, buscar en el sistema usando el query
    if (!inspection && characterQuery) {
      const candidates = await findSystemResources(characterQuery);
      for (const cand of candidates) {
        inspection = await inspectResourceDirectory(cand);
        if (inspection && Object.keys(inspection.poses).length > 0) break;
      }
    }

    // 3. El usuario pidió un personaje que no existe en ningún sitio: se crea uno nuevo con Nano Banana.
    if ((!inspection || Object.keys(inspection.poses).length === 0) && pedido && characterQuery && bibliotecaDir) {
      inspection = await crearPersonajeNuevo();
    }

    if (!inspection || Object.keys(inspection.poses).length === 0) return null;

    const resolvedPoses = {};
    const skillsCandidates = [
      process.resourcesPath ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'skills') : null,
      join(appDataDir(), 'resources', 'skills'),
      join(dirname(appDataDir()), 'Sloth', 'skills'),
      resolve(dirname(fileURLToPath(import.meta.url)).replace(/\.asar(?:\/.*)?$/, ''), '..', 'skills')
    ].filter(Boolean);
    const skills = skillsCandidates.find(s => existsSync(s) && !s.includes('.asar/')) || skillsCandidates[0];

    const stickerCandidates = [
      process.resourcesPath ? join(process.resourcesPath, 'app.asar.unpacked', 'scripts', 'sticker.py') : null,
      fileURLToPath(new URL('../../scripts/sticker.py', import.meta.url)),
      join(skills, 'video-explicativo', 'plantilla', 'scripts', 'sticker.py'),
      join(dirname(appDataDir()), 'Sloth', 'skills', 'video-explicativo', 'plantilla', 'scripts', 'sticker.py')
    ].filter(Boolean);
    const sticker = stickerCandidates.find(s => existsSync(s) && !s.includes('.asar/')) || stickerCandidates[0];
    const available = {...inspection.poses};
    // Poses generadas antes con Nano Banana para este personaje (biblioteca del workspace).
    const slug = slugPersonaje(characterQuery || basename(inspection.dir));
    const dirGeneradas = bibliotecaDir ? join(bibliotecaDir, slug || 'personaje') : null;
    if (dirGeneradas && existsSync(dirGeneradas)) {
      for (const f of await fs.readdir(dirGeneradas)) {
        if (!/\.png$/i.test(f) || f.includes('.cruda.')) continue;
        const key = f.replace(/\.png$/i, '').toLowerCase();
        if (!available[key]) available[key] = {file: f, fullPath: join(dirGeneradas, f), generada: true};
      }
    }
    const selected = [...new Set(requestedPoses.filter(Boolean))];
    if (!selected.length) selected.push(available.normal ? 'normal' : Object.keys(available)[0]);

    /**
     * Resuelve el nombre de una pose con fallback fuzzy:
     * 1. Exacto: available["hero"]
     * 2. Con prefijo del personaje: available["personaje_hero"]
     * 3. Sufijo: cualquier key que termine en "_hero"
     * 4. Contiene: cualquier key que contenga "hero"
     * 5. Auto-corrección con IA (Antigravity) si aún no encuentra
     */
    async function resolvePoseName(pose, availablePoses, characterName) {
      const poseKeys = Object.keys(availablePoses);
      // 1. Exacto
      if (availablePoses[pose]) return pose;
      // 2. Con prefijo del personaje (personaje_hero, perro_hero, etc.)
      if (characterName) {
        const withPrefix = `${characterName.toLowerCase()}_${pose}`;
        if (availablePoses[withPrefix]) return withPrefix;
      }
      // 3. Sufijo: termina en _<pose>
      const bySuffix = poseKeys.find(k => k === `_${pose}` || k.endsWith(`_${pose}`));
      if (bySuffix) return bySuffix;
      // 4. Contiene la palabra
      const byContains = poseKeys.find(k => k.includes(pose));
      if (byContains) return byContains;
      // 5. (desactivado) la elección de la pose más parecida ahora es local y determinista: poseMasCercana()
      if (false) try {
        const { GoogleGenAI } = await import('@google/genai');
        const aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '' });
        const aiResp = await aiClient.models.generateContent({
          model: 'gemini-2.0-flash',
          contents: [{
            role: 'user',
            parts: [{ text: `Eres un asistente de producción de video. El sistema solicitó la pose "${pose}" para el personaje "${characterName || 'personaje'}". Las poses disponibles son: ${poseKeys.join(', ')}. Responde ÚNICAMENTE con el nombre exacto de la pose disponible que mejor corresponda semánticamente. Sin explicaciones, sin comillas, solo el nombre.` }]
          }]
        });
        const suggested = aiResp.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toLowerCase();
        if (suggested && availablePoses[suggested]) {
          console.warn(`[recursos] Auto-corrección IA: pose "${pose}" → "${suggested}" para ${characterName}`);
          return suggested;
        }
      } catch (aiErr) {
        console.warn(`[recursos] Auto-corrección IA falló: ${aiErr.message}`);
      }
      // Sin match: lanzar error claro
      return null;
    }

    const nombreVisible = characterQuery ? characterQuery.charAt(0).toUpperCase() + characterQuery.slice(1) : 'el personaje';
    /** Pose que no existe: Nano Banana con referencias → si no se puede, la pose más parecida. Nunca lanza. */
    async function obtenerPoseFaltante(pose) {
      const toolId = `pose_${slugPersonaje(pose)}_${Date.now().toString(36)}`;
      const apiKey = await Promise.resolve(obtenerApiKey()).catch(() => null);
      const referencias = elegirReferencias(available, 3);
      if (apiKey && referencias.length && dirGeneradas) {
        onEvent({type: 'tool_start', tool: {id: toolId, name: 'Nano Banana', target: `Generando la pose «${pose}» de ${nombreVisible} con ${referencias.length} referencias`, status: 'running', input: {pose, descripcion: describirPose(pose), referencias: referencias.map(r => basename(r))}}});
        try {
          await fs.mkdir(dirGeneradas, {recursive: true});
          const destino = join(dirGeneradas, `${slugPersonaje(pose)}.png`);
          const {ruta, modelo} = await generarPoseNanoBanana({apiKey, referencias, personaje: nombreVisible, pose, salida: destino, signal});
          await quitarFondo(await pythonParaRecorte(), ruta, destino);
          await fs.rm(ruta, {force: true});
          const key = slugPersonaje(pose);
          available[key] = {file: basename(destino), fullPath: destino, generada: true};
          if (key !== pose) available[pose] = available[key];
          const url = `http://localhost:4949/api/workspace/file?path=${encodeURIComponent(destino)}&t=${Date.now()}`;
          onEvent({type: 'tool_complete', toolId, output: `Pose «${pose}» generada con ${modelo} a partir de ${referencias.length} poses existentes. Guardada en ${destino} para reutilizarla en próximos videos.`, images: [url]});
          onEvent({type: 'imagen_generada', url, titulo: `Nueva pose de ${nombreVisible}: «${pose}»`, detalle: `Generada con Nano Banana (${modelo}) usando ${referencias.length} poses como referencia.`, ruta: destino});
          return pose;
        } catch (error) {
          const sustituta = poseMasCercana(pose, available);
          onEvent({type: 'tool_complete', toolId, output: `No se pudo generar la pose «${pose}» (${error.message}). Se usa «${sustituta}».`});
          console.warn(`[recursos] Nano Banana no generó la pose ${pose}:`, error.message);
          return sustituta;
        }
      }
      const sustituta = poseMasCercana(pose, available);
      const motivo = !referencias.length ? 'no hay imágenes de referencia del personaje' : !apiKey ? 'no hay API key de Gemini para Nano Banana' : 'no hay carpeta de biblioteca';
      console.warn(`[recursos] La pose «${pose}» no existe para ${nombreVisible}; se usa «${sustituta}» (${motivo}).`);
      onEvent({type: 'tool_start', tool: {id: toolId, name: 'Poses', target: `Pose «${pose}» → «${sustituta}»`, status: 'running', input: {pose, sustituta, motivo}}});
      onEvent({type: 'tool_complete', toolId, output: `La pose «${pose}» no existe para ${nombreVisible}; se usa la más parecida, «${sustituta}» (${motivo}).`});
      return sustituta;
    }

    for (const pose of selected) {
      let resolvedPose = await resolvePoseName(pose, available, characterQuery);
      if (!resolvedPose) resolvedPose = await obtenerPoseFaltante(pose);
      if (!resolvedPose) continue;
      const info = available[resolvedPose];
      const safePose=pose.replace(/[^a-z0-9_-]/g,'_');
      const destFile=join(destDir,`${safePose}.png`);
      const temp=join(destDir,`.${safePose}-${randomUUID()}.png`);
      try {
        const mode = poseAssets[pose]?.mode || 'auto';
        if (!['auto', 'reuse', 'sticker'].includes(mode)) throw new Error(`Modo de pose inválido: ${mode}`);
        const ready = mode === 'reuse' || (mode === 'auto' && /(?:_sticker|_cutout)\.(?:png|webp)$/i.test(info.file));
        if (ready) await fs.copyFile(info.fullPath,temp);
        else await exec(await pythonParaRecorte(),['-B',sticker,info.fullPath,temp,'--lado','840'],{env:{...process.env,SLOTH_SKILLS:skills},maxBuffer:4*1024*1024});
        await exec(await pythonParaRecorte(),['-B','-c',
          'from PIL import Image, ImageOps; import sys; p=sys.argv[1]; im=Image.open(p).convert("RGBA"); im=ImageOps.contain(im,(940,940)); out=Image.new("RGBA",(960,960)); out.alpha_composite(im,((960-im.width)//2,960-im.height)); out.save(p)',temp]);
        await fs.rename(temp,destFile);
      } finally { await fs.rm(temp,{force:true}); }
      resolvedPoses[pose]=`character/${safePose}.png`;
    }
    await fs.writeFile(join(destDir,'poses.json'),JSON.stringify(resolvedPoses,null,2));
    const dataDir=resolve(publicDir,'..','src','datos');
    await fs.mkdir(dataDir,{recursive:true});
    const brandFile=join(dataDir,'marca.json');
    let brand={};
    if(existsSync(brandFile))brand=JSON.parse(await fs.readFile(brandFile,'utf8'));
    const temporary=`${brandFile}.${randomUUID()}.tmp`;
    await fs.writeFile(temporary,JSON.stringify({...brand,personaje:{nombre:characterQuery,poses:resolvedPoses}},null,2));
    await fs.rename(temporary,brandFile);

    if (Object.keys(resolvedPoses).length === 0) return null;

    const displayName = characterQuery
      ? characterQuery.charAt(0).toUpperCase() + characterQuery.slice(1)
      : 'Personaje';

    return {
      name: displayName,
      sourcePath: inspection.dir,
      defaultPose: resolvedPoses.normal ? 'normal' : Object.keys(resolvedPoses)[0],
      src: resolvedPoses.normal || Object.values(resolvedPoses)[0],
      poses: resolvedPoses
    };
  } catch (err) {
    throw new Error(`No se pudieron procesar los stickers: ${err.message}`);
  }
}

/**
 * Enriquece un conjunto de escenas con recursos descargados automáticamente:
 * personaje con poses por escena, logos de marcas, B-roll de Wikimedia, configuración 3D y transiciones.
 */
export async function enrichScenesWithAssets(scenes, {publicDir, style = 'el-diff', format = 'horizontal', character = null, characterQuery = null, characterHint = null} = {}) {
  if (!Array.isArray(scenes) || !publicDir) return scenes;

  const transitions = ['fade', 'slide', 'zoom', 'parallax'];
  const resolvedChar = character || (characterQuery || characterHint ? await resolveCharacterAssets(publicDir, characterQuery, characterHint) : null);
  const enriched = [];

  for (let i = 0; i < scenes.length; i++) {
    const scene = {...scenes[i]};
    const {brands, keywords} = extractEntities(scene.text, scene.visual);

    // 1. Asignar personaje si existe con la pose adecuada para esta escena
    if (resolvedChar && resolvedChar.poses && Object.keys(resolvedChar.poses).length > 0) {
      const matchedPose = scene.pose && resolvedChar.poses[scene.pose]
        ? scene.pose
        : (resolvedChar.defaultPose || Object.keys(resolvedChar.poses)[0]);
      scene.pose = matchedPose;
      scene.character = {
        name: resolvedChar.name,
        pose: matchedPose,
        src: resolvedChar.poses[matchedPose] || resolvedChar.src,
        poses: resolvedChar.poses
      };
    }

    // 2. Asignar transición dinámica si no tiene una explícita
    if (!scene.transition || scene.transition === 'fade') {
      if (i === 0) {
        scene.transition = 'zoom';
      } else {
        scene.transition = transitions[i % transitions.length];
      }
    }

    // 3. Si la escena menciona una marca conocida, descargar su logo oficial
    if (brands.length > 0 && !scene.logo) {
      const primaryBrand = brands[0];
      const logoRel = await fetchBrandLogo(primaryBrand, publicDir);
      if (logoRel) {
        scene.logo = logoRel;
      }
    }

    // 4. La IA materializa el objeto solicitado por esta escena.
    if (style === 'explicativo-3d' || scene.layout === 'diagrama') {
      if (!scene.model3d) {
        scene.model3d = {
          type: 'generated',
          elemento: scene.elemento3D || scene.visual || scene.title || scene.text
        };
      }
    }

    // 5. Si la escena tiene layout 'medio' o pide visual documental y no tiene media cargado, buscar B-roll
    if ((scene.layout === 'medio' || style === 'documental-ev1') && !scene.media) {
      const searchTerm = brands[0] || keywords[0] || scene.title;
      if (searchTerm) {
        const mediaRel = await fetchContextualMedia(searchTerm, publicDir);
        if (mediaRel) {
          scene.media = {
            type: 'image',
            path: mediaRel
          };
        }
      }
    }

    enriched.push(scene);
  }

  return enriched;
}
