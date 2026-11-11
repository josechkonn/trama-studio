// Las claves de las APIs de recursos que usa la dirección de motion graphics (skill motion-video-director dentro del
// estilo Flujo): bancos de fotos y clips, efectos de sonido, investigación web y generación de sonidos. Se guardan en
// la carpeta de datos de TRAMA, fuera del proyecto y de git; nunca van en un prompt: el buscador de recursos las lee
// de aquí. Ninguna es obligatoria: sin ellas, Flujo sigue usando Openverse, Wikimedia, Iconify y LottieFiles.
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs'
import { dirname, join } from 'node:path'
import os from 'node:os'

export const RUTA_APIS = process.env.TRAMA_APIS_RECURSOS || join(os.homedir(), 'Library', 'Application Support', 'TRAMA Studio', 'data', 'apis-recursos.json')

/** Cada API: para qué la usa la IA, dónde se saca la clave y cómo se comprueba. */
export const APIS = [
  { id: 'pexels', nombre: 'Pexels', para: 'Fotos y clips de video en alta calidad, gratis para uso comercial.', donde: 'https://www.pexels.com/api/', campo: 'API key' },
  { id: 'pixabay', nombre: 'Pixabay', para: 'Fotos, ilustraciones y clips de video libres de derechos.', donde: 'https://pixabay.com/api/docs/', campo: 'API key' },
  { id: 'unsplash', nombre: 'Unsplash', para: 'Fotografía editorial de alta gama (pide crédito al fotógrafo).', donde: 'https://unsplash.com/oauth/applications', campo: 'Access Key' },
  { id: 'freesound', nombre: 'Freesound', para: 'Efectos de sonido reales (whooshes, impactos, clics, ambientes), preferentemente CC0.', donde: 'https://freesound.org/apiv2/apply', campo: 'API key (Client secret)' },
  { id: 'firecrawl', nombre: 'Firecrawl', para: 'Investigación web: busca y lee páginas completas para sacar datos y referencias.', donde: 'https://www.firecrawl.dev/app/api-keys', campo: 'API key (fc-…)' },
  { id: 'elevenlabs', nombre: 'ElevenLabs', para: 'Genera efectos de sonido a medida (un golpe cinematográfico, un riser, un clic de cristal). Gasta tus créditos.', donde: 'https://elevenlabs.io/app/settings/api-keys', campo: 'API key (sk_…)' }
]

export function leerApis() {
  try { return JSON.parse(readFileSync(RUTA_APIS, 'utf8')) || {} } catch { return {} }
}

/** Guarda las claves que lleguen; una cadena vacía la borra. Devuelve el resumen sin valores. */
export function guardarApis(parcial = {}) {
  const actual = leerApis()
  for (const { id } of APIS) {
    if (!(id in parcial)) continue
    const v = String(parcial[id] ?? '').trim()
    if (v) actual[id] = v; else delete actual[id]
  }
  mkdirSync(dirname(RUTA_APIS), { recursive: true })
  writeFileSync(RUTA_APIS, JSON.stringify(actual, null, 2))
  try { chmodSync(RUTA_APIS, 0o600) } catch {}
  return resumenApis()
}

const enmascarar = (v) => (v.length <= 8 ? '••••' : `${v.slice(0, 3)}••••${v.slice(-3)}`)

/** Lo que ve la interfaz: qué hay puesto, nunca la clave entera. */
export function resumenApis() {
  const c = leerApis()
  return APIS.map((a) => ({ ...a, configurada: Boolean(c[a.id]), muestra: c[a.id] ? enmascarar(c[a.id]) : '' }))
}

export const apisActivas = () => APIS.filter((a) => leerApis()[a.id]).map((a) => a.id)

/** Hace una llamada mínima a la API para ver si la clave sirve. */
export async function probarApi(id, clave = leerApis()[id]) {
  if (!clave) return { ok: false, error: 'No hay clave guardada.' }
  const q = 'ocean'
  const pruebas = {
    pexels: () => fetch(`https://api.pexels.com/v1/search?query=${q}&per_page=1`, { headers: { Authorization: clave } }),
    pixabay: () => fetch(`https://pixabay.com/api/?key=${encodeURIComponent(clave)}&q=${q}&per_page=3`),
    unsplash: () => fetch(`https://api.unsplash.com/search/photos?query=${q}&per_page=1`, { headers: { Authorization: `Client-ID ${clave}` } }),
    freesound: () => fetch(`https://freesound.org/apiv2/search/text/?query=whoosh&page_size=1&token=${encodeURIComponent(clave)}`),
    firecrawl: () => fetch('https://api.firecrawl.dev/v1/team/credit-usage', { headers: { Authorization: `Bearer ${clave}` } }),
    elevenlabs: () => fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': clave } })
  }
  if (!pruebas[id]) return { ok: false, error: 'API desconocida.' }
  try {
    const r = await pruebas[id]()
    if (r.ok) return { ok: true }
    const texto = (await r.text().catch(() => '')).slice(0, 160)
    return { ok: false, error: r.status === 401 || r.status === 403 ? 'La clave no es válida o no tiene permiso.' : `Respondió ${r.status}${texto ? `: ${texto}` : ''}` }
  } catch (e) {
    return { ok: false, error: `Sin conexión con ${id} (${e.message}).` }
  }
}

export const existeArchivoApis = () => existsSync(RUTA_APIS)
