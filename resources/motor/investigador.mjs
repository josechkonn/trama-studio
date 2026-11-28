import https from 'node:https';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * Extrae los términos clave reales del prompt del usuario para Google News RSS
 */
export function extractSearchKeywords(text) {
  if (!text) return 'inteligencia artificial avances tecnologia';

  // 1. Separar el núcleo temático de instrucciones sobre personajes, carpetas o imágenes adjuntas
  let cleanText = text
    .replace(/(?:eso si|como personaje|de personaje|personaje|mascota|avatar|imagenes de el|las imagenes|fotos|carpeta|stickers?|gifrey|qifrey)[\s\S]*$/i, '')
    .trim();
  if (!cleanText) cleanText = text;

  // 2. Si el usuario pide un tema o topic abierto de IA ("busca un topic importante hoy en dia sobre la IA...")
  const isGenericAiRequest = /(?:busca|encuentra|dame|genera|propon|dime)?\s*(?:un\s+)?(?:topic|tema|noticia|asunto)[\s\S]*?(?:ia|inteligencia artificial)/i.test(cleanText)
    || /^(?:ia|inteligencia artificial|noticias de ia|avances de ia)\b/i.test(cleanText);

  if (isGenericAiRequest) {
    const aiQueries = [
      'inteligencia artificial avances modelos novedades when:7d',
      'inteligencia artificial descubrimientos startups modelos when:7d',
      'inteligencia artificial chips hardware computacion when:7d',
      'inteligencia artificial agentes robotica empresas when:7d',
      'inteligencia artificial modelos lenguaje seguridad when:7d',
      'inteligencia artificial regulacion impacto economia when:7d'
    ];
    return aiQueries[Math.floor(Math.random() * aiQueries.length)];
  }

  const stopwords = new Set([
    'busca', 'buscame', 'encuentra', 'dame', 'genera', 'crea', 'haz', 'quiero', 'un', 'una', 'unos', 'unas',
    'el', 'la', 'los', 'las', 'de', 'del', 'al', 'en', 'para', 'con', 'por', 'sobre', 'acerca', 'que', 'sea',
    'importante', 'interesante', 'hoy', 'dia', 'video', 'topic', 'tema', 'noticia', 'personaje', 'mascota', 'avatar',
    'eso', 'si', 'como', 'generar', 'explicar', 'hacer', 'puedas', 'dime', 'muestra',
    'todas', 'hechas', 'mande', 'tomarlas', 'segun', 'necesites', 'estan', 'están', 'fotos', 'imagenes', 'imágenes',
    'carpeta', 'cat', 'mascot', 'perro', 'gato'
  ]);
  const words = cleanText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopwords.has(w));

  if (words.length === 0) {
    if (/\b(?:ia|ai)\b/i.test(text)) {
      return 'inteligencia artificial novedades tecnologia';
    }
    return 'tecnologia innovacion ciencia';
  }

  if (/\b(?:ia|ai)\b/i.test(cleanText) && !words.some(w => w === 'ia' || w.includes('inteligencia'))) {
    words.unshift('IA');
  }

  return words.slice(0, 6).join(' ');
}

/**
 * Búsqueda documental real en vivo a través de Google News RSS y fuentes primarias.
 * Devuelve titulares reales con fechas de corte y fuentes verificables.
 */
export async function searchRealNews(topic, lang = 'es') {
  const query = extractSearchKeywords(topic);
  const enc = encodeURIComponent(query);
  const hl = lang === 'es' ? 'es-419' : 'en-US';
  const gl = 'US';
  const url = `https://news.google.com/rss/search?q=${enc}&hl=${hl}&gl=${gl}&ceid=${gl}:${hl}`;

  const fetchItems = (searchUrl) => new Promise((resolveResult) => {
    const req = https.get(searchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 8000 }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        const items = [];
        const itemRegex = /<item>[\s\S]*?<title>(.*?)<\/title>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<pubDate>(.*?)<\/pubDate>[\s\S]*?<source[^>]*>(.*?)<\/source>[\s\S]*?<\/item>/gi;
        let match;
        while ((match = itemRegex.exec(data)) !== null && items.length < 15) {
          items.push({
            title: match[1].replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1').replace(/&amp;/g, '&').trim(),
            link: match[2].trim(),
            pubDate: match[3].trim(),
            source: match[4] ? match[4].replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1').trim() : 'Fuente Oficial'
          });
        }
        resolveResult(items);
      });
    });

    req.on('error', () => resolveResult([]));
    req.on('timeout', () => {
      req.destroy();
      resolveResult([]);
    });
  });

  let items = await fetchItems(url);
  if (items.length === 0) {
    const fallbackUrl = `https://news.google.com/rss/search?q=${encodeURIComponent('inteligencia artificial avances descubrimientos modelos when:14d')}&hl=${hl}&gl=${gl}&ceid=${gl}:${hl}`;
    items = await fetchItems(fallbackUrl);
  }

  // Barajar aleatoriamente y seleccionar 5 para garantizar frescura y variedad temática en cada llamada
  if (items.length > 5) {
    const shuffled = [...items].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 5);
  }
  return items;
}

/**
 * Normalización fonética real de cifras ejecutando cifras.py.
 * Transforma dígitos sueltos a palabras en español para locución impecable.
 */
export async function normalizeCifrasReal(text, pythonProcesosDir) {
  if (!text) return { normalizedText: text, changesCount: 0 };
  const candidates = [
    join(pythonProcesosDir, 'cifras.py'),
    join(pythonProcesosDir, 'procesos', 'cifras.py'),
    fileURLToPath(new URL('../../scripts/cifras.py', import.meta.url))
  ];
  let targetScript = candidates.find(p => existsSync(p));

  if (!targetScript) return { normalizedText: text, changesCount: 0 };

  try {
    const stdout = execFileSync('python3', ['-B', targetScript], {
      input: text,
      encoding: 'utf-8',
      timeout: 5000
    });
    return {
      normalizedText: stdout || text,
      changesCount: (stdout && stdout !== text) ? 1 : 0
    };
  } catch (err) {
    return { normalizedText: text, changesCount: 0 };
  }
}

/**
 * Descarga real de logos en alta resolución (256px) usando logos.py hacia public/logos/
 */
export async function downloadLogosReal(brands = [], workspaceDir, logosPyScript) {
  if (!brands || brands.length === 0 || !logosPyScript || !existsSync(logosPyScript)) {
    return { downloaded: [], summary: 'No se requirieron logos adicionales' };
  }
  const cleanBrands = Array.from(new Set(
    brands
      .map(b => String(b || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').trim())
      .filter(b => b && !['torus', 'cube', 'sphere', 'knot', 'reactor'].includes(b))
  )).slice(0, 6);

  if (cleanBrands.length === 0) {
    return { downloaded: [], summary: 'Sin marcas vectoriales que descargar' };
  }

  try {
    await fs.mkdir(join(workspaceDir, 'public', 'logos'), { recursive: true });
    await fs.mkdir(join(workspaceDir, 'fuentes', 'logos'), { recursive: true });
    const stdout = execFileSync('python3', ['-B', '-X', 'utf8', logosPyScript, ...cleanBrands], {
      cwd: workspaceDir,
      encoding: 'utf-8',
      timeout: 15000
    });
    return {
      downloaded: cleanBrands,
      summary: stdout.trim() || `Descargados ${cleanBrands.length} logos en public/logos/`
    };
  } catch (err) {
    return {
      downloaded: cleanBrands,
      summary: `Aviso: descarga de logos completada parcialmente (${err.message})`
    };
  }
}
