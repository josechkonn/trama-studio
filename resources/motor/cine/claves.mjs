// Key images of a film in sequence: a grey 3D block-out decides the frame and the poses, and an image model paints it with
// the same cast and look as the others.
import { medirLuz, FILMADO, revisarFuente, tenirFuente, textoDeLuz } from '../luz.mjs'
import { esLugar, originalesDelPlan } from './comprobar-personajes.mjs'
import { spawn } from 'node:child_process'
import { createReadStream, existsSync, promises as fs, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import os from 'node:os'
import { extname, join, relative, resolve, sep } from 'node:path'
import { escucharMusica } from './escucha.mjs'
import { hayAntigravity, pintarConAntigravity } from '../antigravity-imagen.mjs'
import { buscarNavegador, fueraDelAsar, resolverBinario } from '../plataforma.mjs'
import { buscarRuntime } from '../cartoon/proyecto.mjs'
import { findCodexBinary } from '../codex-engine.mjs'
import { generarImagenDemo } from '../laboratorio/demos.mjs'
import { claveDe } from './montaje.mjs'
import { pasosDe } from './secuencia.mjs'
import { fileURLToPath } from 'node:url'

const ID = /^[A-Za-z0-9][\w-]{0,30}$/
const PAGINA = fueraDelAsar(fileURLToPath(new URL('./guia.html', import.meta.url)))
export const tamano = (formato) => (formato === 'vertical' ? [720, 1280] : [1280, 720])
const idValido = (id) => { if (!ID.test(String(id || ''))) throw new Error('La clave lleva solo letras, números, guiones y guion bajo.'); return id }

/** Renders cine/guias/<clave>.js to cine/guias/<clave>.png. */
export async function dibujarGuia({ carpeta, clave, formato = 'horizontal' }) {
  const escena = join(carpeta, 'cine', 'guias', `${idValido(clave)}.js`), salida = escena.replace(/\.js$/, '.png')
  if (!existsSync(escena)) throw new Error(`Falta la guía cine/guias/${clave}.js.`)
  const runtime = buscarRuntime(), navegador = buscarNavegador()
  if (!runtime || !navegador) throw new Error(!runtime ? 'Falta el runtime de video (three.js).' : 'Hace falta Google Chrome.')
  const three = join(runtime, 'node_modules', 'three', 'build')
  const srv = createServer((q, a) => {
    const u = q.url.split('?')[0], f = u === '/' ? PAGINA : u === '/escena.js' ? escena : u === '/decorado.js' ? join(carpeta, 'cine', 'guias', 'decorado.js') : /^\/three[\w.]*\.js$/.test(u) ? join(three, u.slice(1)) : null
    if (!f || !existsSync(f)) { a.statusCode = 404; return a.end() }
    a.setHeader('content-type', f === PAGINA ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8'); createReadStream(f).pipe(a)
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const { chromium } = createRequire(import.meta.url)('playwright-core'), [width, height] = tamano(formato)
  const origen = `http://127.0.0.1:${srv.address().port}`, sinTarjeta = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  const dibujar = async (args) => {
    const b = await chromium.launch({ executablePath: navegador, args })
    try {
      const pg = await b.newPage({ viewport: { width, height } })
      // The scene is code written by a model: it draws, and has no business with the network.
      await pg.route('**/*', (r) => (r.request().url().startsWith(`${origen}/`) ? r.continue() : r.abort()))
      await pg.goto(origen); await pg.waitForFunction('window.listo || window.fallo', null, { timeout: 30_000 })
      // When the graphics card drops the page, the canvas is read as an empty picture and nothing else complains.
      const { imagen, perdida, fallo } = await pg.evaluate(async () => {
        const lienzo = document.querySelector('canvas'), datos = lienzo.toDataURL('image/png')
        await new Promise((ok) => setTimeout(ok, 100))
        return { imagen: datos, perdida: (lienzo.getContext('webgl2') || lienzo.getContext('webgl')).isContextLost(), fallo: window.fallo }
      })
      if (perdida) return null
      if (fallo) throw new Error(`La guía ${clave} no se pudo dibujar: ${fallo}`)
      return Buffer.from(imagen.split(',')[1], 'base64')
    } finally { await b.close().catch(() => {}) }
  }
  try {
    const imagen = await dibujar(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader']) || await dibujar(sinTarjeta)
    if (!imagen) throw new Error(`La guía ${clave} no se pudo dibujar: la tarjeta gráfica dejó de responder. Vuelve a intentarlo.`)
    await fs.writeFile(salida, imagen)
  } finally { srv.close() }
  return salida
}

export function promptDeClave({ plan, clave, referencias, juntas = false, originales = [], formato, cambios = '', sobre = false, sombras = false, reiluminar = false }) {
  const d = plan.claves.find((c) => c.id === clave), decorado = pasosDe(plan).find((p) => p.desde === clave || p.hasta === clave)?.decorado
  return [
    reiluminar ? 'Picture 1 is a finished frame of the film. RELIGHT it as a lighting artist would: the camera, the framing, the set, every object and every character (design, colours of their matter, pose, expression, size and place) stay exactly the same. Change only light, shadow, air and colour grade, and change them clearly: put out the even light it has now and light it again from black, layer by layer, as described below.' : sobre ? 'Picture 1 is a real frame of the film. EDIT it: the camera, the lens, the framing, the light, the set and the place and size of every character and object stay exactly the same, pixel for pixel where nothing changes. Change only what the scene below asks for and the design of the characters.' : `Picture 1 is a grey 3D block-out: keep its composition exactly (camera angle, tilt, lens, and the position, size and pose of every figure and shape).${sombras ? ' Its light is real too: the shadows fall on that side and those dark areas stay dark.' : ''}`,
    ...originales.map((o, i) => (esLugar(o) ? `${o.foto || `Picture ${i + 2}`} is the REAL LOOK of ${o.quien}, ${o.tipo === 'lugar' ? 'the place where this happens' : 'an object of the set'}. Whoever knows it must recognize it at first sight: copy its architecture and shape, what it is built of, the design, colour and place of its door, windows and openings, and the details that make it unique. Do not replace it with another building or a generic version. Only its material becomes real: real matter, lit by the scene. Ignore the drawing's outline, viewpoint, background and any text: the camera and the light are those of the scene. It wins over the description of the set.` : `${o.foto || `Picture ${i + 2}`} is the ORIGINAL design of ${o.quien}. It must be recognized at first sight: copy its silhouette and proportions, the exact shape, size, colour and place of its eyes (white of the eye and pupil), beak or mouth, limbs and colours. Do not redesign it and do not give it the anatomy of a real animal. Its matter becomes real: a living being with weight, whose eyes keep that shape, size and pupils but are wet and curved, with depth and a catch light, never printed, felt or plastic. Ignore the drawing's outline, background, pose and any text; its mood too: the face it makes here is the one the scene asks for, drawn with those same eyes and mouth. It wins over the cast description.`)),
    referencias ? `The ${originales.length ? 'last' : 'other'} ${juntas ? `picture shows ${referencias} frames, side by side, of` : referencias === 1 ? 'picture shows' : `${referencias} pictures show`} the same film: keep exactly the same cast (faces, hair, clothes, bodies), the same light, colour and film texture, and the same set: every object that both views can see has the same design, number and place. Do not copy their composition.` : sobre ? '' : 'It is the first frame of the film: it decides how the cast looks from here on.',
    `Cast: ${plan.reparto}`, decorado ? `The set, identical in every picture: ${decorado} Add no other object.` : '', `${sobre ? 'What this frame must show' : 'Replace the blocks with this scene'}: ${d.descripcion}`, sobre && !reiluminar ? '' : textoDeLuz(plan.iluminacion, d.luz), `Look: ${plan.look}`, FILMADO, cambios ? `Also: ${cambios}` : '',
    `A real photograph, one frame of a film. ${formato === 'vertical' ? 'Portrait 9:16' : 'Landscape 16:9'}. No text, no border, no illustration, no 3D render look.`
  ].filter(Boolean).join('\n')
}

/** The image tool of Codex refuses more than five pictures. */
const TOPE = 5
async function juntar(archivos, salida) {
  await new Promise((ok, mal) => { const p = spawn(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', ...archivos.flatMap((f) => ['-i', f]), '-filter_complex', `${archivos.map((_, i) => `[${i}]scale=1000:1000:force_original_aspect_ratio=decrease,pad=iw+40:1000:20:(oh-ih)/2:white,setsar=1[v${i}]`).join(';')};${archivos.map((_, i) => `[v${i}]`).join('')}hstack=${archivos.length}`, '-frames:v', '1', salida]); p.on('error', mal); p.on('close', (c) => (c ? mal(new Error('Las imágenes de referencia no se pudieron juntar.')) : ok())) })
  return salida
}
/** Pictures of the same kind share a sheet only when they do not fit: places first, then the film, the faces last. */
async function repartir(grupos, dir) {
  const hojas = new Set(), total = () => 1 + grupos.reduce((s, g, i) => s + (hojas.has(i) ? 1 : g.length), 0)
  for (const i of [1, 2, 0]) if (total() > TOPE && grupos[i].length > 1) hojas.add(i)
  const imagenes = [], fotos = []
  for (const [i, g] of grupos.entries()) {
    if (hojas.has(i)) { imagenes.push(await juntar(g, join(dir, `hoja${i}.png`))); g.forEach((_, k) => fotos.push(`Picture ${imagenes.length + 1}, number ${k + 1} from the left,`)) } else for (const f of g) { imagenes.push(f); fotos.push(`Picture ${imagenes.length + 1}`) }
  }
  return { imagenes, fotos, juntas: hojas.has(2) }
}

/** Codex paints with the user's ChatGPT subscription. */
export function pintarConCodex({ bin, prompt, imagenes, dir, signal }) {
  const salida = join(dir, 'clave.png')
  return new Promise((ok, mal) => {
    const p = spawn(bin, ['exec', '--skip-git-repo-check', '--ephemeral', '-s', 'workspace-write', '-C', dir, ...imagenes.flatMap((i) => ['-i', i]), '-'], { stdio: ['pipe', 'pipe', 'pipe'], signal, timeout: 6 * 60_000 })
    let error = '', dicho = ''
    // Its last words say why there is no picture (a refusal, the plan's limit); stderr only ends with the tokens used.
    p.stdout.on('data', (d) => { dicho = (dicho + d).slice(-600) })
    p.stderr.on('data', (d) => { error = (error + d).slice(-600) }); p.stdin.on('error', () => {})
    p.on('error', mal)
    p.on('close', () => (existsSync(salida) ? ok(salida) : mal(new Error(`Codex no dejó la imagen. ${dicho.trim().replace(/\s+/g, ' ').slice(-400) || error.trim().split('\n').at(-1) || ''}`))))
    p.stdin.end(`Use your built-in image generation tool exactly once. Then copy the generated file, unmodified, to ${salida} and stop.\n${prompt}`)
  })
}

/** Paints cine/claves/<clave>.png over its guide. `referencias`: images of the project with the cast already painted. */
export async function pintarClave({ carpeta, clave, referencias = [], sobre = '', reiluminar = false, cambios = '', formato = 'horizontal', apiKey = '', codex = findCodexBinary(), signal, conCodex = pintarConCodex, antigravity = hayAntigravity(), conAntigravity = pintarConAntigravity, conGemini = generarImagenDemo }) {
  const guia = join(carpeta, 'cine', 'guias', `${idValido(clave)}.png`)
  const plan = JSON.parse(await fs.readFile(join(carpeta, 'cine', 'secuencia.json'), 'utf8').catch(() => 'null'))
  if (!plan?.claves?.some((c) => c.id === clave)) throw new Error(`La clave «${clave}» no está en cine/secuencia.json.`)
  if (!sobre && !reiluminar && !existsSync(guia)) throw new Error(`Primero dibuja su guía 3D: dibujar_guia con clave «${clave}».`)
  if (reiluminar && !plan.iluminacion) throw new Error('Para reiluminar hace falta «iluminacion» en cine/secuencia.json.')
  if (reiluminar && !sobre) sobre = relative(carpeta, claveDe(carpeta, clave))
  const raiz = await fs.realpath(carpeta)
  // Without a reference the model invents the place again: the key painted before this one shows it.
  if (!referencias.length && !sobre) {
    const orden = pasosDe(plan).flatMap((p) => [p.desde, p.hasta]).filter(Boolean), antes = orden.slice(0, Math.max(0, orden.indexOf(clave))).filter((id) => id !== clave && existsSync(claveDe(carpeta, id)))
    referencias = [...new Set([antes.at(-1), antes[0]])].filter(Boolean).map((id) => relative(carpeta, claveDe(carpeta, id)))
  }
  const propios = originalesDelPlan(plan), deImagen = async (r) => {
    const f = await fs.realpath(resolve(carpeta, String(r))).catch(() => null)
    if (!f || !f.startsWith(raiz + sep) || !['.png', '.jpg', '.jpeg', '.webp'].includes(extname(f).toLowerCase())) throw new Error(`La referencia ${r} no es una imagen del proyecto.`)
    return f
  }
  // The originals go in every picture: a copy of a copy drifts away from the character.
  const originales = await Promise.all(propios.map((o) => deImagen(o.imagen))), refs = await Promise.all(referencias.filter((r) => !propios.some((o) => o.imagen === r)).slice(0, 2).map(deImagen))
  const base = sobre ? await deImagen(sobre) : guia, dir = await fs.mkdtemp(join(os.tmpdir(), 'trama-clave-')), avisos = []
  try {
    const quienes = propios.filter((o) => !esLugar(o)).length, { imagenes: extra, fotos, juntas } = await repartir([originales.slice(0, quienes), originales.slice(quienes), refs], dir)
    const imagenes = [base, ...extra], prompt = promptDeClave({ plan, clave, referencias: refs.length, juntas, originales: propios.map((o, i) => ({ ...o, foto: fotos[i] })), formato, cambios, sobre: Boolean(sobre), reiluminar: Boolean(reiluminar), sombras: /\bluz\s*\(/.test(await fs.readFile(guia.replace(/png$/, 'js'), 'utf8').catch(() => '')) })
    let cruda = null
    if (codex) try { cruda = await conCodex({ bin: codex, prompt, imagenes, dir, signal }) } catch (e) { if (signal?.aborted) throw e; avisos.push(e.message) }
    if (!cruda && antigravity) try { cruda = await conAntigravity({ prompt, imagenes, dir, signal }) } catch (e) { if (signal?.aborted) throw e; avisos.push(e.message) }
    if (!cruda && apiKey) cruda = (await conGemini({ apiKey, prompt, referencias: imagenes, literal: true, aspecto: formato === 'vertical' ? '9:16' : '16:9', salida: join(dir, 'gemini.png'), signal })).ruta
    if (!cruda) throw new Error(`No hay con qué pintar la imagen: conecta Codex con tu cuenta de ChatGPT, Antigravity con tu cuenta de Google, o pon una clave de Google AI Studio en Opciones.${avisos.length ? ` (${avisos.join(' ')})` : ''}`)
    const [w, h] = tamano(formato), salida = claveDe(carpeta, clave), final = join(dir, 'final.png')
    await new Promise((ok, mal) => { const p = spawn(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-y', '-i', cruda, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`, '-frames:v', '1', final]); p.on('error', mal); p.on('close', (c) => (c ? mal(new Error('La imagen pintada no se pudo leer.')) : ok())) })
    // A touch-up starts from a picture that already has its warm pass: a second one would burn it.
    const { fuente } = plan.claves.find((c) => c.id === clave)
    if (fuente && !revisarFuente({ id: clave, fuente }).length && !(sobre && !reiluminar)) await tenirFuente(final, fuente)
    await fs.mkdir(join(carpeta, 'cine', 'claves'), { recursive: true })
    // The previous painting is kept: going back to it also brings back the clips already paid with it.
    if (existsSync(salida)) await fs.copyFile(salida, salida.replace(/\.png$/, `-${Math.round(statSync(salida).mtimeMs)}.png`))
    await fs.copyFile(final, salida)
    const { aviso } = await medirLuz(salida, plan.iluminacion)
    if (aviso) avisos.push(aviso)
    return { archivo: relative(carpeta, salida), avisos }
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
}

/** Painting goes through the server because the Google key never leaves it. */
export function registrarCine(app, { obtenerApiKey }) {
  app.post('/api/cine/musica', async (req, res) => {
    try { res.json({ success: true, texto: await escucharMusica({ carpeta: String(req.body?.proyecto || ''), archivo: req.body?.archivo, apiKey: obtenerApiKey() }) }) } catch (e) { res.json({ success: false, error: e.message }) }
  })
  app.post('/api/cine/clave', async (req, res) => {
    const { proyecto, clave, referencias, sobre, reiluminar, cambios, formato } = req.body || {}, corte = new AbortController()
    res.on('close', () => corte.abort())
    try {
      if (!proyecto || !existsSync(join(String(proyecto), 'cine', 'secuencia.json'))) throw new Error('Ese proyecto no tiene cine/secuencia.json.')
      res.json({ success: true, ...(await pintarClave({ carpeta: String(proyecto), clave, referencias: Array.isArray(referencias) ? referencias : [], sobre: String(sobre || ''), reiluminar: reiluminar === true, cambios: String(cambios || '').slice(0, 800), formato, apiKey: obtenerApiKey(), signal: corte.signal })) })
    } catch (e) { if (!res.destroyed) res.json({ success: false, error: e.message }) }
  })
}
