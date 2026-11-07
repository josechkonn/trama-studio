// Curvas y relojes del estilo Flujo. Todo es función del tiempo (segundos), sin estado: Remotion pinta cada cuadro
// por separado y en cualquier orden.

export const limitar = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mezclar = (a: number, b: number, p: number) => a + (b - a) * p

/** Progreso lineal 0→1 de `t` dentro de [desde, desde + dura]. */
export const tramo = (t: number, desde: number, dura: number) => (dura <= 0 ? (t >= desde ? 1 : 0) : limitar((t - desde) / dura))

// Las curvas de los motion graphics de referencia: arrancan rápido y llegan suave (nada lineal, nada robótico).
export const salida = (p: number) => 1 - Math.pow(1 - p, 4) // ease-out quart: entradas
export const entrada = (p: number) => p * p * p // ease-in cubic: salidas
export const suave = (p: number) => (p < 0.5 ? 8 * p ** 4 : 1 - Math.pow(-2 * p + 2, 4) / 2) // in-out quart: viajes y cámara
export const expo = (p: number) => (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)) // ease-out expo: golpes secos

/** Resorte amortiguado sin estado: 0→1 con un pequeño sobrepaso (rebote de llegada). */
export function resorte(p: number, rebote = 0.35) {
  if (p <= 0) return 0
  if (p >= 1) return 1
  const amort = 5.2 - rebote * 3
  const freq = 9 + rebote * 6
  return 1 - Math.exp(-amort * p) * Math.cos(freq * p) * (1 - p * 0.15)
}

/** Ida y vuelta 0→1→0 (pulsos, sacudidas). */
export const campana = (p: number) => (p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p))

/** Ruido suave determinista (suma de senos con fases del id): la «vida» que no deja nada quieto. */
export function ruido(t: number, semilla: number, frecuencia = 0.25) {
  const s = semilla * 12.9898
  return (
    Math.sin(t * frecuencia * 2 * Math.PI + s) * 0.6 +
    Math.sin(t * frecuencia * 2 * Math.PI * 1.73 + s * 1.7) * 0.3 +
    Math.sin(t * frecuencia * 2 * Math.PI * 2.91 + s * 2.3) * 0.1
  )
}

/** Semilla numérica estable a partir de un id. */
export function semilla(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000 + 0.1
}

/** Desenfoque de movimiento aproximado: px de blur según la velocidad (px por segundo). */
export const blurPorVelocidad = (velocidad: number, factor = 0.012, max = 28) => Math.min(max, Math.abs(velocidad) * factor)

/** Escala de los tamaños: los px de la partitura son de un lienzo con lado corto 1080. */
export const unidad = (ancho: number, alto: number) => Math.min(ancho, alto) / 1080
