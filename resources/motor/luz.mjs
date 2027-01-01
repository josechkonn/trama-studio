// The light of a picture, written the way an offline 3D film is lit: one layer over another. Image and video models do not
// trace light; they copy what the words describe. So each layer says where light comes from, what stays dark and what it touches.
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { resolverBinario } from './plataforma.mjs'

/** [field, heading in the prompt, what it asks of whoever writes the plan], in the order a lighting artist works. */
export const CAPAS = [
  ['materiales', 'Materials', 'cómo responde cada superficie: rugosa o pulida, mojada, pelo hebra por hebra, luz que atraviesa nieve, piel u orejas'],
  ['principal', 'Key light', 'la única fuente que manda: qué es, de qué lado y altura viene, dura o suave, su color'],
  ['relleno', 'Fill', 'la luz ambiente, más débil: de dónde sale, su color y qué lado queda en sombra, siempre visible'],
  ['contraluz', 'Rim light', 'qué fuente dibuja el borde del personaje y lo separa del fondo'],
  ['practicas', 'Practical lights', 'las luces que se ven en el cuadro y hasta dónde alcanza cada una'],
  ['rebote', 'Bounce', 'qué superficie tiñe a cuál al rebotar la luz'],
  ['oclusion', 'Ambient occlusion', 'dónde se oscurece suave por contacto o rincón: juntas, pliegues, debajo de cada mueble, entre los dedos y el pelo, donde la pared toca el suelo'],
  ['reflejos', 'Reflections', 'qué se refleja y dónde: el suelo, los ojos, un metal'],
  ['aire', 'Air', 'qué hay en el aire y qué luz lo revela: polvo, vaho, niebla, un rayo'],
  ['camara', 'Camera', 'lente, para qué se expone, qué queda fuera de foco'],
  ['color', 'Colour grade', 'color de las sombras, de los medios y de las luces']
]
export const CONTRASTES = { bajo: '2:1, soft, bright and open', medio: '3:1, bright and modelled: clear light and shadow sides, everything visible', alto: '5:1, dramatic: strong shadow areas, with the subject and the place still easy to see' }

/** What makes light look real whatever the scene. */
export const LUZ_REAL = 'Light behaves physically, as in an offline path-traced feature film: every light has a visible or implied source, fades with distance, bounces and tints what is near. Dark contact shadows and occlusion wherever things touch, in folds, joints and corners. Shadows give volume, they do not hide: exposed so that the whole scene reads at first sight on a phone, with faces, hands and characters bright and clear, the place recognizable, and visible detail and colour in every shadow. Never murky or underexposed. Never flat, even, sourceless ambient light; walls and floor are not lit equally.'

/** Without this a model answers «realistic» with a render: everything sharp, crunchy and new. */
export const FILMADO = 'It looks filmed with a real camera in a real place, never rendered: one plane in focus and the rest melting softly out of it, gentle highlights, a trace of haze between near and far, natural fine texture with no sharpening, no HDR, no crunchy detail. Snow and ice let light through and look powdery or wet, never like stone. Things are used and imperfect. Whoever is alive has weight, breathes, and looks with wet, curved eyes that have depth and a catch light.'

/** Asked for a shaft of light, a model paints the window it needs. */
const SIN_INVENTAR = 'A source that this view does not show stays out of the frame: only its effect is seen. Never add a window, lamp, fire, beam or object to justify the light. Characters keep the true colours of their design, readable even in shadow.'

const dicho = (v) => typeof v === 'string' && v.trim().length > 0
const frase = (v) => v.trim().replace(/[.\s]*$/, '.')
const lleva = (v) => dicho(v) && !/^no\b\s*:/i.test(v.trim())

export function textoDeLuz(luz, momento = '') {
  if (!luz || typeof luz !== 'object') return ''
  return [
    `LIGHTING, built in layers. Key to fill ratio ${CONTRASTES[luz.contraste] || CONTRASTES.medio}.`,
    ...CAPAS.filter(([k]) => lleva(luz[k])).map(([k, titulo]) => `${titulo}: ${frase(luz[k])}`),
    dicho(momento) ? `Light at this moment, which wins over the layers above: ${frase(momento)}` : '', LUZ_REAL, SIN_INVENTAR
  ].filter(Boolean).join(' ')
}

export function revisarLuz(plan) {
  const luz = plan.iluminacion
  if (luz === undefined) return { errores: [], avisos: ['Falta «iluminacion» (skill direccion-cine, «La luz por capas»): sin ella el modelo alumbra todo por igual y se ve plano.'] }
  if (!luz || typeof luz !== 'object' || Array.isArray(luz)) return { errores: [`«iluminacion» lleva «contraste» y las capas ${CAPAS.map(([k]) => k).join(', ')}.`], avisos: [] }
  const errores = CAPAS.filter(([k]) => !dicho(luz[k])).map(([k, , que]) => `«iluminacion.${k}», en inglés: ${que}. Si no hay, "no: el motivo".`)
  if (!Object.hasOwn(CONTRASTES, luz.contraste ?? '')) errores.push(`«iluminacion.contraste» es ${Object.keys(CONTRASTES).join(', ')}.`)
  const largo = CAPAS.reduce((s, [k]) => s + String(luz[k] || '').length, 0)
  if (largo > 2200) errores.push(`«iluminacion» suma ${largo} caracteres; el máximo es 2200: una frase por capa.`)
  return { errores, avisos: [] }
}

/** Shadows, middle and lights of a picture, 0 to 255. The deepest 5% says if it was lit flat for the contrast the plan asks. */
export async function medirLuz(imagen, luz) {
  const { stdout } = await promisify(execFile)(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', '-i', imagen, '-vf', 'scale=160:160:flags=area,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer' })
  const y = Uint8Array.from(stdout).sort(), en = (p) => y[Math.floor((y.length - 1) * p)]
  const m = { sombras: en(0.05), medios: en(0.5), luces: en(0.95) }, numeros = `(sombras ${m.sombras}, medios ${m.medios}, luces ${m.luces} de 255)`
  const [negro, max, min, brillo] = { alto: [30, 100, 42, 120], medio: [40, 130, 55, 135], bajo: [256, 256, 80, 160] }[luz?.contraste] || [256, 256, 0, 0]
  const aviso = m.medios < min || m.luces < brillo ? `La imagen salió demasiado oscura ${numeros}: no se ve bien en un teléfono. Repinta con «cambios» pidiendo más exposición, relleno más alto y el sujeto claro.`
    : m.sombras > negro || m.medios > max ? `La luz salió plana para un contraste ${luz.contraste} ${numeros}: repinta con «cambios» diciendo qué lado queda en sombra.` : ''
  return { ...m, aviso }
}

/** «fuente» of a key: where the lamp or fire is in the picture (0 to 1) and how far it reaches (1 = the width of the frame). */
export function revisarFuente(clave) {
  const f = clave.fuente, entre = (v, a, b) => typeof v === 'number' && v >= a && v <= b
  if (f === undefined) return []
  return entre(f?.x, -0.2, 1.2) && entre(f?.y, -0.2, 1.2) && entre(f?.alcance, 0.1, 1.5) && (f.fuerza === undefined || entre(f.fuerza, 0, 1.5)) ? []
    : [`La clave «${clave.id}»: «fuente» lleva x e y (0 a 1, dónde está el fuego o la lámpara), alcance (0.1 a 1.5) y, si acaso, fuerza (0 a 1.5).`]
}

const ff = (args, entrada) => new Promise((ok, mal) => {
  const p = spawn(resolverBinario('ffmpeg'), ['-nostdin', '-v', 'error', ...args]), out = []; let err = ''
  p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err += d }); p.on('error', mal); p.stdin.on('error', () => {})
  p.on('close', (c) => (c ? mal(new Error(`ffmpeg: ${err.slice(0, 200)}`)) : ok(Buffer.concat(out)))); p.stdin.end(entrada)
})
/** Three box blurs, close enough to a gaussian and quick at any radius. */
function difuminar(a, w, h, r) {
  let de = a, en = new Float32Array(a.length)
  const linea = (n, pasos, inicio, salto) => { for (let i = 0; i < n; i++) { const o = inicio(i); let s = 0; const v = (k) => de[o + Math.min(pasos - 1, Math.max(0, k)) * salto]
    for (let k = -r; k <= r; k++) s += v(k)
    for (let k = 0; k < pasos; k++) { en[o + k * salto] = s / (2 * r + 1); s += v(k + r + 1) - v(k - r) } } }
  for (let i = 0; i < 3; i++) { linea(h, w, (y) => y * w, 1); [de, en] = [en, i ? de : new Float32Array(a.length)]; linea(w, h, (x) => x, w); [de, en] = [en, de] }
  return de
}
/** Image models paint a fire that lights nothing around it. This pass does what compositing does: warm near the source, cool far
 *  from it, a soft halo and deeper contact shadows. It never darkens the picture as a whole. */
export async function tenirFuente(imagen, { x, y, alcance, fuerza = 1 }) {
  const { stdout: medida } = await promisify(execFile)(resolverBinario('ffmpeg'), ['-nostdin', '-i', imagen, '-vf', 'showinfo', '-frames:v', '1', '-f', 'null', '-']).then((r) => ({ stdout: r.stderr }))
  const [, w, h] = medida.match(/ s:(\d+)x(\d+)/).map(Number), px = await ff(['-i', imagen, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), n = w * h
  const lin = Float32Array.from(px, (v) => (v / 255) ** 2.2), lum = new Float32Array(n)
  for (let i = 0; i < n; i++) lum[i] = lin[i * 3] * 0.2126 + lin[i * 3 + 1] * 0.7152 + lin[i * 3 + 2] * 0.0722
  const e = w / 720, fino = difuminar(lum, w, h, Math.max(1, Math.round(3 * e))), ancho = difuminar(lum, w, h, Math.max(2, Math.round(22 * e)))
  const tinte = [1.15, 0.38, -0.32], frio = [-0.1, -0.04, 0.1], suma = [0.03, 0.013, 0.002], halo = [1, 0.75, 0.45], canales = [0, 1, 2].map(() => new Float32Array(n))
  for (let i = 0; i < n; i++) {
    const m = Math.exp(-((Math.hypot((i % w) / w - x, ((Math.floor(i / w) / h - y) * h * 0.8) / w) / alcance) ** 2)), ao = Math.min(1, Math.max(0.55, (fino[i] + 0.02) / (ancho[i] + 0.02))) ** 0.55
    for (let c = 0; c < 3; c++) canales[c][i] = lin[i * 3 + c] * (1 + m * fuerza * tinte[c]) * (1 + (1 - m) * fuerza * frio[c]) * ao + m * m * fuerza * suma[c]
  }
  const sale = Buffer.alloc(n * 3)
  for (let c = 0; c < 3; c++) {
    const brillo = difuminar(canales[c].map((v) => Math.min(0.45, Math.max(0, v - 0.55)) * halo[c]), w, h, Math.max(2, Math.round(26 * e)))
    for (let i = 0; i < n; i++) { let v = canales[c][i] + brillo[i] * 0.7 * fuerza; v /= 1 + Math.max(0, v - 0.75) * 0.6; sale[i * 3 + c] = Math.round(Math.min(1, Math.max(0, v)) ** (1 / 2.2) * 255) }
  }
  await ff(['-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', imagen], sale)
}
