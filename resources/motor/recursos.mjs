// Gestor automático de recursos visuales y elementos 3D para FOCAL Studio.
// Inspecciona el guion y la dirección visual de cada escena, busca y descarga logos reales de marcas/empresas,
// recupera material contextual B-roll (Wikimedia Commons) y genera configuraciones de modelos 3D y transiciones.

import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join, basename, extname, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';

const exec = promisify(execFile);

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
      headers: {'User-Agent': 'FOCALStudio/1.0 (contact@focalstudio.ai)'},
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
    '/Volumes/Externo/Proyectos de diseño',
    '/Volumes/Externo/Proyectos de diseño',
    '/Volumes/Externo',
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

  // Puntuación de relevancia
  const scored = [];
  for (const p of found) {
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
export async function resolveCharacterAssets(publicDir, characterQuery = 'bity', customHint = null) {
  try {
    const destDir = join(publicDir, 'character');
    await fs.mkdir(destDir, { recursive: true });

    let inspection = null;

    // 1. Probar pista explícita si el usuario la proporcionó
    if (customHint && existsSync(customHint)) {
      inspection = await inspectResourceDirectory(customHint);
    }

    // 2. Si no hay pista o no funcionó, buscar en el sistema usando el query
    if (!inspection) {
      const candidates = await findSystemResources(characterQuery || 'bity');
      for (const cand of candidates) {
        inspection = await inspectResourceDirectory(cand);
        if (inspection && Object.keys(inspection.poses).length > 0) break;
      }
    }

    if (!inspection || Object.keys(inspection.poses).length === 0) return null;

    const resolvedPoses = {};
    const skills = resolve(dirname(fileURLToPath(import.meta.url)),'..','skills');
    const sticker = join(skills,'video-explicativo','plantilla','scripts','sticker.py');
    const python = process.env.FOCAL_PYTHON_BIN || (existsSync(join(os.homedir(),'.venv','bin','python3')) ? join(os.homedir(),'.venv','bin','python3') : 'python3');
    for (const [pose, info] of Object.entries(inspection.poses)) {
      const safePose=pose.replace(/[^a-z0-9_-]/g,'_');
      const destFile=join(destDir,`${safePose}.png`);
      const temp=join(destDir,`.${safePose}-${randomUUID()}.png`);
      try {
        await exec(python,['-B',sticker,info.fullPath,temp,'--lado','840'],{env:{...process.env,SLOTH_SKILLS:skills},maxBuffer:4*1024*1024});
        await exec(python,['-B','-c',
          'from PIL import Image, ImageOps; import sys; p=sys.argv[1]; im=Image.open(p).convert("RGBA"); im=ImageOps.contain(im,(920,920)); out=Image.new("RGBA",(960,960)); out.alpha_composite(im,((960-im.width)//2,(960-im.height)//2)); out.save(p)',temp]);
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
 * personaje Bity con poses por escena, logos de marcas, B-roll de Wikimedia, configuración 3D y transiciones.
 */
export async function enrichScenesWithAssets(scenes, {publicDir, style = 'el-diff', format = 'horizontal', character = null, characterQuery = null, characterHint = null} = {}) {
  if (!Array.isArray(scenes) || !publicDir) return scenes;

  const transitions = ['fade', 'slide', 'zoom', 'parallax'];
  const resolvedChar = character || await resolveCharacterAssets(publicDir, characterQuery || 'bity', characterHint);
  const enriched = [];

  for (let i = 0; i < scenes.length; i++) {
    const scene = {...scenes[i]};
    const {brands, keywords} = extractEntities(scene.text, scene.visual);

    // 1. Asignar personaje si existe con la pose adecuada para esta escena
    if (resolvedChar && resolvedChar.poses && Object.keys(resolvedChar.poses).length > 0) {
      let matchedPose = scene.pose;
      if (!matchedPose || !resolvedChar.poses[matchedPose]) {
        const textLower = `${scene.nombre || scene.title || ''} ${scene.locucion || scene.text || ''} ${scene.direccionVisual || scene.visual || ''}`.toLowerCase();
        if (textLower.includes('detective') || textLower.includes('investiga') || textLower.includes('analiz') || textLower.includes('métric') || textLower.includes('problema') || textLower.includes('gancho')) {
          matchedPose = resolvedChar.poses.detective ? 'detective' : Object.keys(resolvedChar.poses)[0];
        } else if (textLower.includes('lupa') || textLower.includes('detalle') || textLower.includes('cifra') || textLower.includes('número') || textLower.includes('por ciento')) {
          matchedPose = resolvedChar.poses.lupa ? 'lupa' : (resolvedChar.poses.detective ? 'detective' : Object.keys(resolvedChar.poses)[0]);
        } else if (textLower.includes('mentor') || textLower.includes('explica') || textLower.includes('enseña') || textLower.includes('guía') || textLower.includes('sabías')) {
          matchedPose = resolvedChar.poses.mentor ? 'mentor' : Object.keys(resolvedChar.poses)[0];
        } else if (textLower.includes('lentes') || textLower.includes('técnic') || textLower.includes('código') || textLower.includes('chip') || textLower.includes('hardware') || textLower.includes('procesador')) {
          matchedPose = resolvedChar.poses.lentes ? 'lentes' : Object.keys(resolvedChar.poses)[0];
        } else if (textLower.includes('magia') || textLower.includes('transforma') || textLower.includes('increíble') || textLower.includes('choque') || textLower.includes('futuro') || textLower.includes('clímax')) {
          matchedPose = resolvedChar.poses.magia ? 'magia' : Object.keys(resolvedChar.poses)[0];
        } else if (textLower.includes('feliz') || textLower.includes('éxito') || textLower.includes('victoria') || textLower.includes('cierre') || textLower.includes('suscríb') || textLower.includes('adiós') || textLower.includes('próximo')) {
          matchedPose = resolvedChar.poses.feliz ? 'feliz' : Object.keys(resolvedChar.poses)[0];
        } else {
          const available = Object.keys(resolvedChar.poses);
          matchedPose = available[i % available.length];
        }
      }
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
    if (brands.length > 0) {
      const primaryBrand = brands[0];
      const logoRel = await fetchBrandLogo(primaryBrand, publicDir);
      if (logoRel) {
        scene.logo = logoRel;
        if (!scene.media) {
          scene.model3d = {
            type: 'coin',
            brand: primaryBrand,
            logo: logoRel,
            spin: i % 2 === 0 ? 'clockwise' : 'counter'
          };
        }
      }
    }

    // 4. Para escenas explicativas o con layout 'diagrama', configurar elemento 3D
    if (style === 'explicativo-3d' || scene.layout === 'diagrama') {
      if (!scene.model3d) {
        scene.model3d = {
          type: brands.length > 0 ? 'coin' : 'diagram',
          brand: brands[0] || 'focal',
          logo: scene.logo,
          wireframe: true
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
