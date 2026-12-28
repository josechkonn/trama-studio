// Subtítulos del corto (opcionales, apagados por defecto): <investigación>/cartoon/subtitulos.json. Los dibuja
// plantilla/Subtitulos.tsx con las palabras de la voz. Aquí se leen, se validan y se entienden los pedidos del chat
// («añádele subtítulos», «ponlos amarillos y más grandes», «quita los subtítulos») sin gastar un turno de IA.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const SUBTITULOS_DEFECTO = { activo: false, color: '#FFFFFF', destacado: '#FFD23F', posicion: 'abajo', tamano: 'normal' }
const POSICIONES = ['abajo', 'centro', 'arriba']
const TAMANOS = ['pequeno', 'normal', 'grande']
const COLORES = [
  [/blanc[oa]s?/, '#FFFFFF'], [/amarill[oa]s?/, '#FFD23F'], [/naranjas?|anaranjad[oa]s?/, '#FF9A3D'], [/roj[oa]s?/, '#FF5A4F'],
  [/verdes?/, '#6FE08A'], [/azul(?:es)?|celestes?/, '#6CC6FF'], [/rosas?|rosad[oa]s?/, '#FF8FC7'], [/morad[oa]s?|violetas?/, '#B99BFF']
]
const limpia = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const hex = (v, defecto) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : defecto)

export function normalizarSubtitulos(v = {}) {
  return {
    activo: v?.activo === true,
    color: hex(v?.color, SUBTITULOS_DEFECTO.color),
    destacado: hex(v?.destacado, SUBTITULOS_DEFECTO.destacado),
    posicion: POSICIONES.includes(v?.posicion) ? v.posicion : SUBTITULOS_DEFECTO.posicion,
    tamano: TAMANOS.includes(v?.tamano) ? v.tamano : SUBTITULOS_DEFECTO.tamano
  }
}

export function leerSubtitulos(investigacion) {
  try { return normalizarSubtitulos(JSON.parse(readFileSync(join(investigacion, 'cartoon', 'subtitulos.json'), 'utf8'))) } catch { return { ...SUBTITULOS_DEFECTO } }
}

/**
 * Lo que un pedido del chat dice de los subtítulos → { cambio, solo }. `cambio` es null si no habla de ellos; `solo`
 * dice que no pide nada más (entonces no hace falta que la IA toque la historia).
 */
export function pedidoDeSubtitulos(nota) {
  const t = limpia(nota)
  if (!/\bsubtitul\w*/.test(t)) return { cambio: null, solo: false }
  // Cada frase por separado: «quita la nube y ponle subtítulos» no quita los subtítulos.
  const partes = t.split(/[.;,\n]+|\s+(?:y|e|pero|ademas|tambien)\s+/).map((p) => p.trim()).filter(Boolean)
  const suyas = []
  let ajenas = 0
  let anterior = false
  for (const p of partes) {
    const continua = anterior && /^(?:que (?:sean|esten|vayan|tengan)|en |con |mas |pon(?:los)?\b|hazlos|de color|arriba|abajo|al centro|grandes?|pequen)/.test(p) && !/\b(?:escenas?|fondos?|personajes?|musica|camara|casas?|arboles)\b/.test(p)
    anterior = /\bsubtitul/.test(p) || continua
    if (anterior) suyas.push(p)
    else if (!/^(?:por ?fa(?:vor)?|gracias|ok|vale|bueno|oye|mira|hola|sin problemas?)$/.test(p)) ajenas++
  }
  const s = suyas.join(' ')
  const cambio = { activo: !/\b(?:quit\w*|sac\w*|elimin\w*|borr\w*|sin|desactiv\w*|no quiero|no (?:le )?pongas)\b[^.]{0,25}\bsubtitul/.test(s) }
  if (cambio.activo) {
    const colores = COLORES.map(([re, valor]) => ({ i: s.search(new RegExp(`\\b(?:${re.source})\\b`)), valor })).filter((c) => c.i >= 0).sort((a, b) => a.i - b.i)
    const resalte = s.search(/\b(?:resalt\w*|destac\w*|palabra)/)
    for (const c of colores) cambio[resalte >= 0 && c.i > resalte ? 'destacado' : 'color'] = c.valor
    if (/\barriba\b/.test(s)) cambio.posicion = 'arriba'
    else if (/\b(?:centro|centrad\w*|medio)\b/.test(s)) cambio.posicion = 'centro'
    else if (/\babajo\b/.test(s)) cambio.posicion = 'abajo'
    if (/\b(?:grandes?|grandotes?)\b/.test(s)) cambio.tamano = 'grande'
    else if (/\bpequen\w*|\bchic[oa]s?\b/.test(s)) cambio.tamano = 'pequeno'
  }
  return { cambio, solo: ajenas === 0 }
}

/** Guarda en la carpeta del video lo que las notas piden de los subtítulos → { cambiado, solo }. */
export function aplicarPedidoSubtitulos(investigacion, notas = []) {
  const pedidos = notas.map(pedidoDeSubtitulos)
  const cambios = pedidos.map((p) => p.cambio).filter(Boolean)
  if (!cambios.length || !existsSync(join(investigacion, 'cartoon'))) return { cambiado: false, solo: false }
  const nuevo = normalizarSubtitulos(Object.assign(leerSubtitulos(investigacion), ...cambios))
  const destino = join(investigacion, 'cartoon', 'subtitulos.json')
  const tmp = `${destino}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(nuevo, null, 2))
  renameSync(tmp, destino)
  return { cambiado: true, solo: pedidos.every((p) => p.solo), subtitulos: nuevo }
}
