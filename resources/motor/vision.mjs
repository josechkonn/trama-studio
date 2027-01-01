// One question about some pictures, answered as JSON: Google first, with the user's key (Opciones), then Codex, then Antigravity.
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { hayAntigravity, mirarConAntigravity } from './antigravity-imagen.mjs'
import { findCodexBinary } from './codex-engine.mjs'

const MODELOS = ['gemini-3.8-flash', 'gemini-4-neon']
const TIPO = { '.png': 'image/png', '.webp': 'image/webp' }

const enJson = (t) => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))

async function conCodex({ bin, imagenes, texto, signal }) {
  const dir = await fs.mkdtemp(join(tmpdir(), 'trama-vision-')), salida = join(dir, 'respuesta.txt')
  try {
    await new Promise((ok, mal) => {
      const p = spawn(bin, ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'read-only', '-C', dir, '-o', salida, ...imagenes.flatMap((i) => ['-i', i]), '-'], { stdio: ['pipe', 'ignore', 'ignore'], signal, timeout: 120_000 })
      p.stdin.on('error', () => {}); p.on('error', mal); p.on('close', ok)
      p.stdin.end(`Look at the attached pictures and answer. Do not run commands or read files.\n${texto}`)
    })
    return await fs.readFile(salida, 'utf8').catch(() => { throw new Error('no respondió') })
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
}

/** `valida(json)` throws when the answer is not usable. A model that is retired, busy, slow or unclear leaves its turn to the next. */
export async function preguntarConImagenes({ imagenes, texto, apiKey, valida = () => {}, signal, fetchImpl = fetch, codex = findCodexBinary(), pedirACodex = conCodex, antigravity = hayAntigravity(), pedirAAntigravity = mirarConAntigravity }) {
  const parts = [...await Promise.all(imagenes.map(async (f) => ({ inlineData: { mimeType: TIPO[extname(f).toLowerCase()] || 'image/jpeg', data: (await fs.readFile(f)).toString('base64') } }))), { text: texto }]
  const motivos = apiKey ? [] : ['Google: falta la clave (Opciones)']
  for (const modelo of apiKey ? MODELOS : []) {
    try {
      const limite = AbortSignal.timeout(45_000)
      const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST', signal: signal ? AbortSignal.any([signal, limite]) : limite, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } })
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const dice = ((await r.json()).candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('')
      const j = enJson(dice)
      valida(j)
      return j
    } catch (e) { if (signal?.aborted) throw e; motivos.push(`${modelo}: ${e.name === 'TimeoutError' ? 'tardó demasiado' : e.name === 'SyntaxError' ? 'respuesta ilegible' : e.message}`) }
  }
  for (const [nombre, pedir] of [codex && ['Codex', () => pedirACodex({ bin: codex, imagenes, texto, signal })], antigravity && ['Antigravity', () => pedirAAntigravity({ imagenes, texto, signal })]].filter(Boolean)) try {
    const j = enJson(await pedir())
    valida(j)
    return j
  } catch (e) { if (signal?.aborted) throw e; motivos.push(`${nombre}: ${e.name === 'SyntaxError' ? 'respuesta ilegible' : e.message}`) }
  throw new Error(motivos.join(', '))
}
