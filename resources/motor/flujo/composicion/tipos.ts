// La partitura ya resuelta: lo que deja montaje.mjs en src/datos/partitura.json. Todos los tiempos en segundos del
// video (no de la escena) y todas las posiciones en fracciones del lienzo (0–1), los tamaños en px de un lienzo cuyo
// lado corto mide 1080 (los dos formatos lo miden: 1080×1920 y 1920×1080).

export type Formato = 'vertical' | 'horizontal'

export interface Paleta {
  fondo: string
  texto: string
  acento: string
  secundario?: string
  suave?: string
}

export interface Momento {
  t: number
  como?: string
  dura?: number
  desde?: 'arriba' | 'abajo' | 'izquierda' | 'derecha'
}

export interface Accion {
  t: number
  hace: string
  dura?: number
  x?: number
  y?: number
  escala?: number
  grados?: number
  color?: string
  pose?: string
  desde?: number
  hasta?: number
  orden?: number[]
  zoom?: number
  texto?: string
  fila?: number
  direccion?: 'izquierda' | 'derecha'
  parte?: string
}

export interface Elemento {
  id: string
  tipo:
    | 'texto' | 'imagen' | 'logo' | 'icono' | 'tarjeta' | 'contador' | 'lista' | 'forma'
    | 'personaje' | 'ui' | 'grafico' | 'linea' | 'video' | 'componente' | 'chip' | 'buscador' | 'lottie'
  x: number
  y: number
  ancho?: number
  alto?: number
  capa?: number
  rot?: number
  profundidad?: number
  // Contenido
  texto?: string
  destacar?: string[]
  tam?: number
  peso?: number
  color?: string
  alinear?: 'izquierda' | 'centro' | 'derecha'
  src?: string
  ajuste?: 'cubre' | 'contiene'
  redondeo?: number
  trato?: string | string[]
  tonos?: string[]
  contorno?: boolean
  sombra?: boolean
  brillo?: boolean
  vidrio?: boolean
  marco?: 'telefono' | 'ventana' | 'ninguno'
  titulo?: string
  subtitulo?: string
  filas?: { texto: string; valor?: string; icono?: string; color?: string; yo?: boolean }[]
  desde?: number
  hasta?: number
  prefijo?: string
  sufijo?: string
  decimales?: number
  forma?: 'circulo' | 'pildora' | 'rect' | 'anillo' | 'mancha'
  relleno?: string
  trazo?: string
  puntos?: [number, number][]
  datos?: number[]
  etiquetas?: string[]
  grafico?: 'barras' | 'linea' | 'anillo'
  nombre?: string
  props?: Record<string, unknown>
  hijos?: Elemento[]
  // Personaje
  poses?: Record<string, string>
  pose?: string
  boca?: { cerrada: string; abierta: string }
  partes?: { id: string; src: string; x: number; y: number; ancho: number; pivote?: [number, number]; capa?: number; vaiven?: number }[]
  habla?: boolean
  mira?: 'izquierda' | 'derecha'
  vida?: number
  // Tiempo
  entra: Momento
  sale?: Momento
  acciones: Accion[]
}

export interface Camara {
  x: number
  y: number
  zoom: number
  rot: number
}

export interface Fondo {
  tipo: 'vivo' | 'plano' | 'malla' | 'imagen' | 'video' | 'rejilla' | 'degradado' | 'rayos' | 'anillos' | 'particulas' | 'lineas' | 'papel' | 'blanco' | 'negro' | 'textura'
  colores: string[]
  centro?: [number, number]
  trato?: string | string[]
  tonos?: string[]
  posicion?: string
  aclarar?: number
  /** Fondo claro: los textos pasan a oscuros. Se deduce del color de base si no se dice. */
  claro?: boolean
  /** Colores que cambian solo en esta escena (texto, acento…), p. ej. un acento más oscuro sobre papel. */
  paleta?: Partial<Paleta>
  src?: string
  grano?: number
  velocidad?: number
  oscurecer?: number
}

export interface Transicion {
  tipo: 'morph' | 'hilo' | 'zoom' | 'forma' | 'giro' | 'barrido' | 'paneo' | 'foco' | 'color' | 'corte' | 'fundido'
  dura: number
  de?: string
  a?: string
  direccion?: 'arriba' | 'abajo' | 'izquierda' | 'derecha'
  forma?: 'circulo' | 'pildora' | 'rect'
  sentido?: 'abre' | 'cierra'
  color?: string
  motivo?: string
}

export interface Hilo {
  puntos: [number, number][]
  t: number
  dura: number
  color?: string
}

export interface Escena {
  id: string
  inicio: number
  fin: number
  locucion?: string
  fondo: Fondo
  camara: { desde: Camara; hasta: Camara; sigue?: boolean }
  elementos: Elemento[]
  transicion?: Transicion
  hilo?: Hilo
  lectura: { desde: number; hasta: number }[]
  /** Escena de autor: un componente propio a pantalla completa que diseña la IA (flujo/componentes/<nombre>.tsx). */
  lienzo?: {
    nombre: string
    props: Record<string, unknown>
    /** Momentos con nombre, ya en segundos absolutos (de «momentos»: {"golpe": "cien mil"}). */
    momentos: Record<string, number>
    /** Cada palabra de la locución (normalizada) con el segundo absoluto en que se dice. */
    palabras: { p: string; t: number }[]
    camara?: boolean
    delante?: boolean
  }
}

/**
 * La identidad visual propia de ESTE video, la decide la IA a partir del tema (no se copia de los ejemplos ni de
 * videos anteriores). El kit la aplica a todo: tipografía, esquinas, sombras, bordes, texto y acabado de la imagen.
 */
export interface Identidad {
  nombre?: string
  porque?: string
  tipografiaTitulos?: string
  esquinas?: number
  sombra?: 'suave' | 'dura' | 'ninguna' | 'brillo'
  borde?: number
  mayusculas?: boolean
  espaciado?: number
  peso?: number
  alinear?: 'izquierda' | 'centro' | 'derecha'
  movimiento?: 'elastico' | 'seco' | 'flotante' | 'mecanico'
  acabado?: 'grano' | 'escaneo' | 'papel' | 'vineta' | 'ninguno'
  superficie?: 'blanca' | 'vidrio' | 'tinta' | 'oscura'
}

export interface Partitura {
  titulo: string
  formato: Formato
  fps: number
  ancho: number
  alto: number
  duracion: number
  paleta: Paleta
  tipografia?: string
  identidad?: Identidad
  hilo?: { color: string; grosor: number; brillo: number } | null
  audio?: string | null
  amplitud?: number[]
  escenas: Escena[]
  /** Tipografías propias (recursos/fuentes/…): se cargan antes del primer cuadro. */
  fuentes?: { familia: string; src: string; peso: string; estilo: 'normal' | 'italic' }[]
}
