export type Composicion = 'CAM' | 'CAM+TARJETA' | 'BROLL' | 'PANTALLA' | 'STICKER'
export type Golpe = 'bn' | 'palabra' | 'sacudida' | 'polaroid' | 'tachado'
export type Transicion = 'auto' | 'corte' | 'deslizar' | 'zoom' | 'fundido'

export interface Plano { tramo: number; pieza?: number; t0: number; t1: number; desde: number; encuadre: 'base' | 'cerrado'; punch: boolean; movimiento?: 'fijo' | 'zoom-in' | 'zoom-out' | 'punch-in' | 'punch-out' }

export interface MovimientoCamara {
  f0: number
  f1: number
  escala0: number
  escala1: number
  x0: number
  y0: number
  x1: number
  y1: number
  easing?: 'linear' | 'easeOut' | 'easeInOut' | 'step'
  tipo: 'fijo' | 'zoom-in' | 'zoom-out' | 'punch-in' | 'punch-out'
}

export interface PiezaCamara {
  pieza: number
  tramo: number
  f0: number
  f1: number
  desdeFrame: number
  movimientos: MovimientoCamara[]
}

export interface Tarjeta {
  tipo: 'lista' | 'codigo' | 'numero' | 'sello' | 'etiqueta'
  etiqueta?: string
  texto?: string
  titulo?: string
  items?: string[]
  lineas?: string[]
  valor?: number
  prefijo?: string
  sufijo?: string
  decimales?: number
}

export interface Tramo {
  indice: number
  composicion: Composicion
  t0: number
  t1: number
  f0?: number
  f1?: number
  golpe: Golpe | null
  palabraGolpe: string | null
  transicion?: Transicion | null
  tarjeta: Tarjeta | null
  zoom: { x: number; y: number; escala?: number } | null
  posicion: 'arriba-der' | 'arriba-izq' | 'arriba' | null
  recurso: { src: string; video: boolean } | null
}

export interface Palabra { texto: string; inicio: number; fin: number }
export interface Bloque { inicio: number; fin: number; palabras: Palabra[] }

export interface Montaje {
  formato: 'vertical' | 'horizontal'
  ancho: number
  alto: number
  fps: number
  duracion: number
  camara: string
  cara: { x: number; y: number }
  escalaCerrado: number
  marca: { acento: string; fuente: string | null }
  gancho: { titulo: string; hasta: number } | null
  planos: Plano[]
  camaraPiezas?: PiezaCamara[]
  tramos: Tramo[]
  subtitulos: Bloque[]
}
