// Estilo «Cartoon 3D» (skill claude-animated-shorts): arma la carpeta de Remotion de un corto.
//   src/      la plantilla del corto del puente (plantilla/) y encima lo que escribió la IA (<investigación>/cartoon/)
//   src/datos palabras.json (la voz palabra por palabra) y formato.json (vertical u horizontal)
//   public/   los modelos Kenney (CC0) en kenney/
// La usan montaje.mjs (la app), probar.mjs y fotos.mjs (las comprobaciones sin la app).
import fs from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { candidatosNavegador, tipoEnlaceCarpeta, fueraDelAsar } from '../plataforma.mjs'
import { candidatosPython } from '../plataforma.mjs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizarSubtitulos } from './subtitulos.mjs'

export const AQUI = fueraDelAsar(dirname(fileURLToPath(import.meta.url)))
export const PLANTILLA = join(AQUI, 'plantilla')
export const COMPOSICION = 'CartoonShort'
export const FPS = 30
export const CHROME = candidatosNavegador()

/** El runtime de video (node_modules con remotion, three y postprocessing). */
export function buscarRuntime(motorDir = resolve(AQUI, '..')) {
  // en desarrollo resources/video-runtime; en la app empaquetada Resources/video-runtime (junto a app.asar.unpacked)
  return [process.env.TRAMA_VIDEO_RUNTIME, resolve(motorDir, '..', 'video-runtime'), resolve(motorDir, '..', '..', '..', 'video-runtime')]
    .find((p) => p && existsSync(join(p, 'node_modules', 'remotion')) && existsSync(join(p, 'node_modules', 'postprocessing')))
}

/** Lee palabras con tiempo en cualquiera de las formas de TRAMA ({w|word|text, s|start, e|end}) → [{w,s,e}]. */
export function normalizarPalabras(lista) {
  const arr = Array.isArray(lista) ? lista : lista?.words ?? []
  return arr.map((p) => ({
    w: String(p.w ?? p.word ?? p.text ?? '').trim(),
    s: Number(p.s ?? p.start ?? p.inicio),
    e: Number(p.e ?? p.end ?? p.fin)
  })).filter((p) => p.w && Number.isFinite(p.s) && Number.isFinite(p.e))
}

/** Voz estimada a partir del texto (antes de que exista la voz): ~ppm palabras por minuto, pausas en los puntos. */
export function vozEstimada(texto, { ppm = 180 } = {}) {
  const tokens = String(texto).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const paso = 60 / ppm
  let t = 0.25
  const words = tokens.map((tok) => {
    const largo = Math.max(0.6, Math.min(1.8, tok.replace(/[^\p{L}\p{N}]/gu, '').length / 5))
    const p = { w: tok.replace(/[^\p{L}\p{N}'-]/gu, ''), s: +t.toFixed(3), e: +(t + paso * largo * 0.9).toFixed(3) }
    t += paso * largo + (/[.!?…]$/.test(tok) ? 0.35 : /[,;:]$/.test(tok) ? 0.15 : 0)
    return p
  }).filter((p) => p.w)
  return { words, total: +(t + 0.2).toFixed(3) }
}

/** La locución de un guion.md: sin títulos, ni acotaciones entre corchetes, ni marcas de markdown. */
export function locucion(md) {
  return md.split('\n').filter((l) => !/^\s*(#|>|---|\|)/.test(l)).join(' ').replace(/\[[^\]]*\]|\([^)]*\)|[*_`]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Las palabras con tiempo de un video: las de la voz real si ya están (voz/palabras.json: la deja el montaje al
 * preparar con la voz aprobada), si no una voz estimada con guiones/guion.md. → { words, total, estimada }
 */
export function palabrasDe(base, { estimada = false, ppm = 180 } = {}) {
  if (!estimada) {
    for (const p of ['voz/palabras.json']) {
      const f = join(base, p)
      if (!existsSync(f)) continue
      const v = JSON.parse(readFileSync(f, 'utf8'))
      const w = normalizarPalabras(v)
      if (w.length) return { words: w, total: Number(v.total) || w.at(-1).e + 0.3, estimada: false }
    }
  }
  const guion = ['guiones/guion.md', 'guion.md'].map((p) => join(base, p)).find(existsSync)
  if (!guion) throw new Error('No hay voz ni guion (guiones/guion.md) para cronometrar el corto.')
  return { ...vozEstimada(locucion(readFileSync(guion, 'utf8')), { ppm }), estimada: true }
}

/**
 * Prepara `dir` para Remotion. `fuente` es la carpeta cartoon/ de la investigación (o null: la plantilla tal cual).
 * Devuelve las rutas que importan.
 */
export async function prepararCarpeta({ dir, fuente = null, formato = 'vertical', words, total, runtime, subtitulos = null }) {
  const src = join(dir, 'src')
  await fs.rm(src, { recursive: true, force: true })
  await fs.mkdir(join(src, 'datos'), { recursive: true })
  await fs.cp(PLANTILLA, src, { recursive: true, force: true })
  if (fuente && existsSync(fuente)) {
    // Lo que escribió la IA pisa la plantilla; nunca sus datos (los pone el montaje) ni basura de compilación.
    await fs.cp(fuente, src, { recursive: true, force: true, filter: (p) => !/\/(datos|node_modules|out)(\/|$)/.test(p.slice(fuente.length)) })
  }
  // La entrada y los subtítulos son del motor: la carpeta de la IA puede traer una copia vieja de la plantilla.
  for (const f of ['index.tsx', 'Subtitulos.tsx', 'rotulos.ts']) await fs.copyFile(join(PLANTILLA, f), join(src, f))
  await fs.writeFile(join(src, 'datos', 'subtitulos.json'), JSON.stringify(normalizarSubtitulos(subtitulos)))
  await fs.writeFile(join(src, 'datos', 'palabras.json'), JSON.stringify({ total: +Number(total).toFixed(3), words: normalizarPalabras(words) }))
  await fs.writeFile(join(src, 'datos', 'formato.json'), JSON.stringify({ formato: formato === 'horizontal' ? 'horizontal' : 'vertical' }))
  const publico = join(dir, 'public')
  await fs.mkdir(publico, { recursive: true })
  await fs.cp(join(AQUI, 'kenney'), join(publico, 'kenney'), { recursive: true, force: true })
  if (subtitulos?.activo) {
    await fs.mkdir(join(publico, 'fuentes'), { recursive: true })
    await fs.copyFile(resolve(AQUI, '..', 'montaje-material', 'fuentes', 'Poppins-ExtraBold.ttf'), join(publico, 'fuentes', 'Poppins-ExtraBold.ttf'))
  }
  if (fuente && existsSync(join(fuente, 'public'))) await fs.cp(join(fuente, 'public'), publico, { recursive: true, force: true })
  await fs.writeFile(join(dir, 'package.json'), JSON.stringify({ name: 'trama-cartoon', private: true }))
  if (runtime) {
    const deps = join(runtime, 'node_modules')
    const enlace = join(dir, 'node_modules')
    let rehacer = true
    try { const l = await fs.lstat(enlace); rehacer = l.isSymbolicLink() ? (await fs.readlink(enlace)) !== deps : false } catch {}
    if (rehacer) { await fs.rm(enlace, { force: true }).catch(() => {}); await fs.symlink(deps, enlace, tipoEnlaceCarpeta()) }
  }
  return { src, publico, entrada: join(src, 'index.tsx') }
}

/** Bundle de Remotion de un proyecto ya preparado (los bundles van a una carpeta propia, no al tmp del sistema). */
export async function empaquetar({ dir, runtime, salida, onProgress }) {
  const { createRequire } = await import('node:module')
  const req = createRequire(join(runtime, 'package.json'))
  const { bundle } = req('@remotion/bundler')
  return bundle({ entryPoint: join(dir, 'src', 'index.tsx'), rootDir: dir, publicDir: join(dir, 'public'), outDir: salida, onProgress })
}

/** Compila src/story.ts (y palabras.ts) con esbuild y la importa: { historia, voz }. Para las comprobaciones. */
export async function cargarHistoria({ src, runtime }) {
  const { createRequire } = await import('node:module')
  const { pathToFileURL } = await import('node:url')
  const req = createRequire(join(runtime, 'package.json'))
  const esbuild = req('esbuild')
  const entrada = join(src, '_comprobar.ts')
  const salida = join(src, '..', `_historia-${process.pid}-${Date.now()}.mjs`)
  await fs.writeFile(entrada, "export * as historia from './story';\nexport * as voz from './palabras';\n")
  try {
    await esbuild.build({ entryPoints: [entrada], bundle: true, format: 'esm', platform: 'node', outfile: salida, logLevel: 'silent', loader: { '.json': 'json' } })
    return await import(pathToFileURL(salida).href)
  } finally {
    await fs.rm(entrada, { force: true })
    await fs.rm(salida, { force: true })
  }
}

const limpia = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim()
/** Índice de la k-ésima vez que la voz dice `texto` (la misma regla que pal() de palabras.ts), o -1. */
export function indicePalabra(words, texto, k = 1) {
  const W = words.map((p) => limpia(p.w))
  const q = limpia(texto).split(' ').filter(Boolean)
  let n = 0
  for (let i = 0; i + q.length <= W.length; i++) {
    if (q.every((x, j) => W[i + j] === x || (x.length > 3 && W[i + j].startsWith(x)))) { n++; if (n === k) return i }
  }
  return -1
}
/**
 * Un momento de sonido.json en segundos: número (s), {t}, {f} (cuadro), "palabra", {en, k, dt}, "inicio" o "fin".
 * Devuelve null si la palabra no está.
 */
export function resolverTiempo(ref, words, total) {
  if (ref === undefined || ref === null || ref === 'inicio') return 0
  if (ref === 'fin') return total
  if (typeof ref === 'number') return ref
  if (typeof ref === 'string') ref = { en: ref }
  if (Number.isFinite(Number(ref.t))) return Number(ref.t) + Number(ref.dt || 0)
  if (Number.isFinite(Number(ref.f))) return Number(ref.f) / FPS + Number(ref.dt || 0)
  if (ref.en) {
    const i = indicePalabra(words, ref.en, Number(ref.k) || 1)
    if (i < 0) return null
    return (ref.fin ? words[i].e : words[i].s) + Number(ref.dt || 0)
  }
  return null
}

const pythonCache = new Map()
/** Un Python con numpy, scipy y PIL (y los `extra` que pida el script, p. ej. cv2): los de TRAMA primero, luego el del sistema. */
export async function pythonConNumpy(extra = []) {
  const clave = extra.join(',')
  if (pythonCache.has(clave)) return pythonCache.get(clave)
  const { execFileSync } = await import('node:child_process')
  let propios = []
  try { propios = (await import('../medicion.mjs')).findTranscriptionPython() } catch {}
  for (const bin of [process.env.TRAMA_PYTHON, ...candidatosPython(undefined, propios)].filter(Boolean)) {
    try { execFileSync(bin, ['-c', ['import numpy, scipy, PIL', ...extra.map((m) => `import ${m}`)].join('; ')], { stdio: 'ignore', timeout: 30000 }); pythonCache.set(clave, bin); return bin } catch {}
  }
  // No Python on this machine has them: install TRAMA's own Python with the needed groups (first use only).
  try {
    const { asegurarPython, gruposParaModulos } = await import('../python-piezas.mjs')
    const { python } = await asegurarPython({ grupos: gruposParaModulos(['numpy', 'scipy', 'PIL', ...extra]) })
    pythonCache.set(clave, python)
    return python
  } catch (err) {
    throw new Error(`Hace falta Python 3 con numpy, scipy y Pillow${extra.length ? ` (y ${extra.join(', ')})` : ''} para el sonido y las comprobaciones. No se pudo instalar: ${err.message}`)
  }
}

/**
 * «Corrige a mano los tiempos de las palabras» (skill, paso 3), automático: pone el guion sobre la transcripción. Cada
 * palabra del guion hereda el tiempo de la que se oyó; las que el transcriptor oyó mal o escribió con cifras («verbo»
 * por «perno», «1831» por «mil ochocientos treinta y uno») se reparten el tramo de las que no emparejaron. Así pal()
 * busca las palabras del guion. → { words, emparejadas } (emparejadas = parte del guion que se oyó tal cual)
 */
export async function alinearGuion(texto, oidas) {
  const { matchTokens, normalizeWord } = await import('../medicion.mjs')
  const guion = String(texto).split(/\s+/).map((w) => w.trim()).filter((w) => normalizeWord(w))
  const voz = normalizarPalabras(oidas)
  if (!guion.length || !voz.length) return { words: voz, emparejadas: 0 }
  const m = matchTokens(guion.map(normalizeWord), voz.map((p) => normalizeWord(p.w)))
  const out = guion.map((w, i) => (m[i] >= 0 ? { w, s: voz[m[i]].s, e: voz[m[i]].e } : { w, s: null, e: null }))
  // tramos de palabras del guion sin pareja: se reparten el hueco entre la anterior y la siguiente emparejadas
  for (let i = 0; i < out.length;) {
    if (out[i].s !== null) { i++; continue }
    let j = i
    while (j < out.length && out[j].s === null) j++
    const prevJ = i > 0 ? m[i - 1] : -1, nextJ = j < out.length ? m[j] : voz.length
    const huecos = voz.slice(prevJ + 1, nextJ)
    const a = huecos.length ? huecos[0].s : (i > 0 ? out[i - 1].e : 0)
    const b = huecos.length ? huecos.at(-1).e : (j < out.length ? out[j].s : (out[i - 1]?.e ?? 0) + 0.3 * (j - i))
    const pesos = out.slice(i, j).map((p) => Math.max(1, normalizeWord(p.w).length))
    const sum = pesos.reduce((x, y) => x + y, 0)
    let t = a
    for (let k = i; k < j; k++) {
      const d = ((b - a) * pesos[k - i]) / sum
      out[k].s = +t.toFixed(3); out[k].e = +(t + d * 0.92).toFixed(3); t += d
    }
    i = j
  }
  return { words: out, emparejadas: [...m].filter((x) => x >= 0).length / guion.length }
}
