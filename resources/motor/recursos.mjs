// Gestor automático de recursos visuales y elementos 3D para FOCAL Studio.
// Inspecciona el guion y la dirección visual de cada escena, busca y descarga logos reales de marcas/empresas,
// recupera material contextual B-roll (Wikimedia Commons) y genera configuraciones de modelos 3D y transiciones.

import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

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
 * Enriquece un conjunto de escenas con recursos descargados automáticamente:
 * logos de marcas, B-roll de Wikimedia, configuración 3D y transiciones cinematográficas.
 */
export async function enrichScenesWithAssets(scenes, {publicDir, style = 'el-diff', format = 'horizontal'} = {}) {
  if (!Array.isArray(scenes) || !publicDir) return scenes;

  const transitions = ['fade', 'slide', 'zoom', 'parallax'];
  const enriched = [];

  for (let i = 0; i < scenes.length; i++) {
    const scene = {...scenes[i]};
    const {brands, keywords} = extractEntities(scene.text, scene.visual);

    // 1. Asignar transición dinámica si no tiene una explícita
    if (!scene.transition || scene.transition === 'fade') {
      if (i === 0) {
        scene.transition = 'zoom';
      } else {
        scene.transition = transitions[i % transitions.length];
      }
    }

    // 2. Si la escena menciona una marca conocida, descargar su logo oficial
    if (brands.length > 0) {
      const primaryBrand = brands[0];
      const logoRel = await fetchBrandLogo(primaryBrand, publicDir);
      if (logoRel) {
        scene.logo = logoRel;
        // Si no tiene medio asignado y el estilo es explicativo o noticias, incorporar el logo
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

    // 3. Para escenas explicativas o con layout 'diagrama', configurar elemento 3D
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

    // 4. Si la escena tiene layout 'medio' o pide visual documental y no tiene media cargado, buscar B-roll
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
