// Cómo está un elemento en el segundo `t`: su entrada, sus acciones (en la palabra que las nombra), su salida y la
// «vida» que lo mantiene en movimiento mientras no hace nada. Devuelve números; los componentes solo pintan.
import type { Accion, Elemento } from '../tipos'
import { blurPorVelocidad, campana, entrada, expo, limitar, mezclar, resorte, ruido, salida, semilla, suave, tramo } from './movimiento'

export interface Estado {
  visible: boolean
  opacidad: number
  x: number // fracción del lienzo (centro del elemento)
  y: number
  tx: number // px extra
  ty: number
  escala: number
  rotX: number
  rotY: number
  rotZ: number
  blur: number
  recorte: number // 0 = sin recortar, 1 = recortado entero (máscara)
  revelado: number // 0–1 para letra, palabra, dibuja, escribe
  resalte: number // 0–1 brillo/subrayado del acento
  color?: string
  mezclaColor: number
}

export const DURA_ENTRADA: Record<string, number> = {
  desenfoque: 0.55, sube: 0.5, baja: 0.5, escala: 0.6, mascara: 0.55, letra: 0.7, palabra: 0.8, dibuja: 0.9,
  gira3d: 0.75, rebote: 0.8, punto: 0.5, escribe: 1.0, desliza: 0.55, aparece: 0.35, morph: 0.6
}

// MEDIDAS.md: en las referencias un texto vive ~0,4 s y siempre hay algo llegando (algo se mueve rápido el 60 % del
// tiempo). La tipografía cinética dura según el texto: ~0,25 s por palabra, ~0,045 s por letra; no un tiempo fijo.
export function duraCinetica(el: { texto?: string }, como: string): number | undefined {
  const txt = (el.texto ?? '').trim()
  if (!txt) return undefined
  if (como === 'palabra') return Math.max(0.5, Math.min(2.2, 0.25 * txt.split(/\s+/).length))
  if (como === 'letra') return Math.max(0.5, Math.min(1.6, 0.045 * txt.replace(/\s/g, '').length))
  return undefined
}

const lado = (d?: string) => (d === 'izquierda' ? [-1, 0] : d === 'derecha' ? [1, 0] : d === 'arriba' ? [0, -1] : [0, 1])

/** Lo que aporta la entrada (p: 0 → 1) o la salida (p: 1 → 0, mismo dibujo al revés). */
function aplicarMomento(e: Estado, como: string, p: number, desde: string | undefined, ancho: number, alto: number, pVel: number) {
  const q = limitar(p)
  switch (como) {
    case 'sube':
    case 'baja': {
      const s = como === 'sube' ? 1 : -1
      // MEDIDAS.md: en las referencias lo que entra recorre de verdad (lo que más se mueve: 1,3–1,5 % del lado por cuadro)
      e.ty += s * 150 * (1 - q)
      e.blur += 10 * (1 - q)
      e.opacidad *= q
      break
    }
    case 'escala':
    case 'punto':
      e.escala *= Math.max(0, q)
      e.blur += (como === 'punto' ? 10 : 4) * (1 - limitar(q))
      e.opacidad *= limitar(q * 3)
      break
    case 'mascara':
      e.recorte = Math.max(e.recorte, 1 - q)
      e.ty += 30 * (1 - q)
      break
    case 'gira3d': {
      const [dx] = lado(desde ?? 'derecha')
      e.rotY += 75 * (1 - q) * (dx || 1)
      e.rotZ += -10 * (1 - q)
      e.tx += (dx || 1) * ancho * 0.18 * (1 - q)
      e.escala *= mezclar(0.82, 1, q)
      e.blur += 16 * (1 - q)
      e.opacidad *= limitar(q * 2.5)
      break
    }
    case 'rebote':
      e.ty += -alto * 0.35 * (1 - q)
      e.opacidad *= limitar(q * 4)
      break
    case 'desliza': {
      const [dx, dy] = lado(desde ?? 'derecha')
      e.tx += dx * ancho * 0.55 * (1 - q)
      e.ty += dy * alto * 0.4 * (1 - q)
      e.blur += blurPorVelocidad(pVel * ancho * 0.55)
      e.opacidad *= limitar(q * 2)
      break
    }
    case 'letra':
    case 'palabra':
    case 'escribe':
    case 'dibuja':
      e.revelado = Math.min(e.revelado, q)
      break
    case 'aparece':
      e.opacidad *= q
      break
    case 'desenfoque':
    default:
      e.blur += 18 * (1 - q)
      e.escala *= mezclar(1.18, 1, q)
      e.ty += 40 * (1 - q)
      e.opacidad *= q
  }
}

const curvaEntrada = (como: string, p: number) =>
  como === 'escala' || como === 'punto' || como === 'rebote' ? resorte(p, como === 'rebote' ? 0.6 : 0.35)
    : como === 'letra' || como === 'palabra' || como === 'escribe' || como === 'dibuja' ? p
    : salida(p)

/** El estado del elemento en `t`. `ancho`/`alto` del lienzo en px. */
export function estadoEn(el: Elemento, t: number, ancho: number, alto: number): Estado {
  const e: Estado = {
    visible: true, opacidad: 1, x: el.x, y: el.y, tx: 0, ty: 0, escala: 1, rotX: 0, rotY: 0, rotZ: el.rot ?? 0, blur: 0,
    recorte: 0, revelado: 1, resalte: 0, mezclaColor: 0
  }
  const comoE = el.entra.como || 'desenfoque'
  const duraE = el.entra.dura ?? duraCinetica(el, comoE) ?? DURA_ENTRADA[comoE] ?? 0.55
  if (t < el.entra.t) return { ...e, visible: false, opacidad: 0 }
  if (el.sale && t > el.sale.t + (el.sale.dura ?? 0.45)) return { ...e, visible: false, opacidad: 0 }

  // Acciones en orden: las de posición se encadenan (cada una parte de donde dejó la anterior).
  let x = el.x, y = el.y, esc = 1, rot = el.rot ?? 0, apagado = 0
  for (const a of el.acciones) {
    const d = a.dura ?? duraAccion(a)
    const p = tramo(t, a.t, d)
    if (t < a.t) continue
    switch (a.hace) {
      case 'mueve': {
        const k = suave(p)
        const nx = a.x ?? x, ny = a.y ?? y
        // Velocidad para el desenfoque de movimiento (derivada de suave ≈ 2 en el centro).
        const vel = Math.hypot((nx - x) * ancho, (ny - y) * alto) / d * campana(p) * 1.6
        e.blur += blurPorVelocidad(vel, 0.006)
        x = mezclar(x, nx, k)
        y = mezclar(y, ny, k)
        break
      }
      case 'escala':
        esc = mezclar(esc, a.escala ?? 1, resorte(p, 0.25))
        break
      case 'gira':
        rot = mezclar(rot, rot + (a.grados ?? 360), suave(p))
        break
      case 'pulso':
        esc *= 1 + 0.1 * campana(p)
        break
      case 'salta':
        e.ty -= 70 * campana(p)
        esc *= 1 + 0.05 * campana(Math.min(1, p * 2))
        break
      case 'sacude':
        e.tx += Math.sin(p * Math.PI * 9) * 16 * (1 - p)
        e.rotZ += Math.sin(p * Math.PI * 7) * 3 * (1 - p)
        break
      case 'resalta':
      case 'subraya': {
        const hold = a.dura ?? 1.4
        const sube = expo(tramo(t, a.t, 0.25))
        const baja = 1 - tramo(t, a.t + hold, 0.4)
        e.resalte = Math.max(e.resalte, sube * baja)
        break
      }
      case 'colorea':
        e.color = a.color
        e.mezclaColor = salida(tramo(t, a.t, 0.35))
        break
      case 'aparta':
        // Se apaga y se desenfoca: deja el foco a otro (como la tarjeta de fondo de las referencias).
        apagado = mezclar(apagado, 1, suave(p))
        break
      case 'vuelve':
        apagado = mezclar(apagado, 0, suave(p))
        break
    }
  }
  e.opacidad *= mezclar(1, 0.35, apagado)
  e.blur += 7 * apagado
  esc *= mezclar(1, 0.92, apagado)
  e.x = x
  e.y = y
  e.escala *= esc
  e.rotZ = rot + (e.rotZ - (el.rot ?? 0))

  // Entrada.
  const pE = tramo(t, el.entra.t, duraE)
  if (pE < 1) {
    const vel = (tramo(t + 1 / 60, el.entra.t, duraE) - pE) * 60 * (1 - pE)
    aplicarMomento(e, comoE, curvaEntrada(comoE, pE), el.entra.desde, ancho, alto, vel)
    if (comoE !== 'letra' && comoE !== 'palabra' && comoE !== 'escribe' && comoE !== 'dibuja') e.revelado = 1
  }
  // Salida (mismo dibujo, al revés).
  if (el.sale && t >= el.sale.t) {
    const comoS = el.sale.como || 'desenfoque'
    const duraS = el.sale.dura ?? 0.45
    const pS = tramo(t, el.sale.t, duraS)
    aplicarMomento(e, comoS === 'sube' ? 'baja' : comoS === 'baja' ? 'sube' : comoS, 1 - entrada(pS), el.sale.desde, ancho, alto, pS * 2)
  }

  // Vida: nada se queda quieto. Flota, respira y se inclina apenas, cada uno con su fase.
  const v = el.vida ?? 1
  if (v > 0) {
    const s = semilla(el.id)
    e.tx += ruido(t, s, 0.16) * 7 * v
    e.ty += ruido(t, s + 3.1, 0.13) * 9 * v
    e.rotZ += ruido(t, s + 5.7, 0.11) * 0.7 * v
    e.escala *= 1 + ruido(t, s + 8.3, 0.2) * 0.008 * v
    if (el.tipo === 'tarjeta' || el.tipo === 'ui' || el.profundidad) {
      e.rotX += ruido(t, s + 1.3, 0.09) * 3.5 * v
      e.rotY += ruido(t, s + 2.9, 0.08) * 4.5 * v
    }
  }
  e.opacidad = limitar(e.opacidad)
  e.blur = Math.max(0, e.blur)
  return e
}

export function duraAccion(a: Accion) {
  switch (a.hace) {
    case 'mueve': return 0.7
    case 'escala': return 0.5
    case 'gira': return 0.8
    case 'pulso': return 0.35
    case 'salta': return 0.45
    case 'sacude': return 0.5
    case 'cuenta': return 1.4
    case 'reordena': return 0.8
    case 'resalta': case 'subraya': return 1.4
    case 'enfoca': case 'aleja': return 0.8
    case 'escribe': return 1.0
    default: return 0.5
  }
}

/** La última acción de un tipo que ya empezó en `t` (pose, mira, escribe…). */
export function ultima(el: Elemento, hace: string, t: number): Accion | undefined {
  let r: Accion | undefined
  for (const a of el.acciones) if (a.hace === hace && a.t <= t) r = a
  return r
}

/** Valor de un contador en `t`: rueda de `desde` a `hasta` con frenado al final (como los de las referencias). */
export function valorContador(el: Elemento, t: number) {
  let valor = el.desde ?? 0
  const llegada = el.hasta ?? valor
  const cuentas = el.acciones.filter((a) => a.hace === 'cuenta')
  if (!cuentas.length) {
    // Sin acción: cuenta en su entrada.
    const p = expo(tramo(t, el.entra.t, 1.4))
    return mezclar(valor, llegada, p)
  }
  for (const a of cuentas) {
    if (t < a.t) break
    const p = expo(tramo(t, a.t, a.dura ?? 1.4))
    const destino = a.hasta ?? llegada
    valor = mezclar(a.desde ?? valor, destino, p)
  }
  return valor
}
