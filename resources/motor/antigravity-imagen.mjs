// Antigravity as the spare for pictures: it looks at them and paints them with the user's Google account when Codex
// and the Google AI Studio key have no quota left.
import { existsSync, promises as fs, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { runAcpSession } from './acp-engine.mjs'
import { GestorCuentasAntigravity } from './cuentas-antigravity.mjs'
import { appDataDir } from './plataforma.mjs'

/** Without a signed-in account the session waits minutes for a login nobody asked for. Antigravity deletes the active
 *  session when Google turns its account down, so the saved accounts count too. */
export function hayAntigravity(datos = appDataDir()) {
  const dir = join(datos, 'data', 'antigravity')
  if (existsSync(join(dir, 'antigravity-acp', 'acp_token.json'))) return true
  try { return JSON.parse(readFileSync(join(dir, 'cuentas.json'), 'utf8')).cuentas.some((c) => c.token) } catch { return false }
}

// An account that Google wants verified first cannot work either: that is for its owner to do.
const SIN_CUOTA = /usage limit reached|quota|resource_exhausted|limit reached|\b429\b|not eligible|ineligible/i
let cambio = Promise.resolve()
/** Leaves the account that has no quota for the next one of the user, as the chat does. Two pictures at once change it only once. */
const cambiarCuenta = (cuentas, usada, motivo) => (cambio = cambio.catch(() => {}).then(async () => {
  const { activa } = await cuentas.listarCuentas()
  if (activa !== usada) return true
  cuentas.marcarAgotada(usada, motivo)
  const otra = cuentas.siguienteDisponible([usada])
  if (otra) await cuentas.seleccionarCuenta(otra.email)
  return Boolean(otra)
}))

async function turno({ cwd, texto, imagenes, signal, plazo, sesion, cuentas = new GestorCuentasAntigravity() }) {
  // Puts the active session back in its place if it was deleted.
  if (sesion === runAcpSession) await cuentas.listarCuentas()
  for (let i = 0; ; i++) {
    const limite = AbortSignal.timeout(plazo), usada = cuentas.cargarCuentasData?.().activa ?? cuentas.activa
    try {
      return String((await sesion({ cwd, effort: 'low', userPrompt: texto, images: imagenes, signal: signal ? AbortSignal.any([signal, limite]) : limite }))?.chatText || '').trim()
    } catch (e) {
      if (limite.aborted && !signal?.aborted) throw new Error('Antigravity tardó demasiado.')
      if (signal?.aborted || i >= 8 || !usada || !SIN_CUOTA.test(e.message) || !(await cambiarCuenta(cuentas, usada, e.message))) throw e
    }
  }
}

export async function mirarConAntigravity({ imagenes, texto, signal, sesion = runAcpSession, cuentas }) {
  const cwd = await fs.mkdtemp(join(tmpdir(), 'trama-agy-'))
  try { return await turno({ cwd, imagenes, signal, sesion, cuentas, plazo: 120_000, texto: `Look at the attached pictures and answer. Do not run commands or read files.\n${texto}` }) } finally { await fs.rm(cwd, { recursive: true, force: true }) }
}

export async function pintarConAntigravity({ prompt, imagenes, dir, signal, sesion = runAcpSession, cuentas }) {
  const cwd = join(dir, 'antigravity'), salida = join(cwd, 'clave.png'), nombres = imagenes.map((f, i) => `picture-${i + 1}${extname(f).toLowerCase() || '.png'}`)
  await fs.mkdir(cwd, { recursive: true })
  await fs.rm(salida, { force: true })
  await Promise.all(imagenes.map((f, i) => fs.copyFile(f, join(cwd, nombres[i]))))
  const dicho = await turno({ cwd, imagenes, signal, sesion, cuentas, plazo: 5 * 60_000, texto: `Use your image generation tool once. Its reference pictures are the attached ones, in this order: ${nombres.map((n, i) => `Picture ${i + 1} is ${join(cwd, n)}`).join('; ')}. Pass them all, in order, and the text below as it is. Save the result as ${salida}. Do not draw it with code.\n\n${prompt}` })
  if (!existsSync(salida)) throw new Error(`Antigravity no dejó la imagen. ${dicho.replace(/\s+/g, ' ').slice(-400)}`)
  return salida
}
