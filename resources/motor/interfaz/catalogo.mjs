// Catalog of the studio controls a style can turn on or off. Pure data: imported by the server (Node) and the studio (Vite).
// `base` is the full default; `nativos` reproduces what each built-in style shows today.

const MODOS_VOZ = ['ai-studio', 'elevenlabs', 'voicestudio', 'custom-upload'];
const EDICIONES_GRABACION = ['tal-cual', 'limpiar', 'editar-y-alinear'];
const TRANSCRIPCIONES = ['automatica', 'whisper'];
const TIPOS_ADJUNTO = ['imagen', 'video', 'audio', 'documento'];
const DURACIONES = [30, 60, 90, 120, 180, 300, 480, 600, 720, 900];

export const CATALOGO_INTERFAZ = {
  version: 1,
  motorAEstilo: {
    flujo: 'motion-flujo',
    'cartoon-3d': 'cartoon-3d',
    'cine-secuencia': 'cine-secuencia',
    explicativo: 'explicativo-3d',
    'tutorial-web': 'tutorial-web',
    'video-propio': 'video-propio',
    personalizado: 'libre',
    compositor: 'compositor'
  },
  duraciones: DURACIONES,
  modosVoz: MODOS_VOZ,
  edicionesGrabacion: EDICIONES_GRABACION,
  transcripciones: TRANSCRIPCIONES,
  tiposAdjunto: TIPOS_ADJUNTO,
  capacidades: [
    { ruta: 'etapas.idea', tipo: 'booleano', descripcion: 'Etapa de idea: el director propone la idea y espera aprobación. false = arranca directo en el guion (o en la edición).' },
    { ruta: 'etapas.guion', tipo: 'booleano', descripcion: 'Etapa de guion visible y aprobable. false = el director escribe lo que necesite y sigue solo hasta la voz y el video (útil en estilos de solo edición).' },
    { ruta: 'voz.origen', tipo: 'enum', valores: ['sintetica', 'grabacion'], descripcion: 'sintetica = locución generada o subida; grabacion = la voz sale de las grabaciones de video del usuario (con motorBase video-propio o compositor).' },
    { ruta: 'voz.modos', tipo: 'lista', valores: MODOS_VOZ, descripcion: 'Proveedores de voz que puede elegir el usuario. ["custom-upload"] = solo su propio audio.' },
    { ruta: 'voz.requerida', tipo: 'enum', valores: ['no', 'opcional', 'obligatoria'], descripcion: 'obligatoria = no se produce el video sin voz.' },
    { ruta: 'voz.edicionGrabacion', tipo: 'enum', valores: EDICIONES_GRABACION, descripcion: "Qué hace el director con la voz que graba el creador (custom-upload o voz de sus grabaciones). tal-cual = solo la normaliza; limpiar = quita ruido, pausas muertas, muletillas y repeticiones, y respeta los tiempos del guion; editar-y-alinear = además la voz limpia manda: el video dura lo que ella y cada plano se reajusta a donde de verdad suena su frase. Sin declarar = tal-cual." },
    { ruta: 'voz.transcripcion', tipo: 'enum', valores: TRANSCRIPCIONES, descripcion: 'Con qué se transcribe la voz para anclar los planos y escribir los subtítulos. automatica = Parakeet en el procesador (rápido) o Whisper si hay NVIDIA; whisper = siempre Whisper large-v3-turbo con alineador (más fiel a lo que de verdad se dice, más lento; la primera vez baja unos 2,5 GB). Sin declarar = automatica.' },
    { ruta: 'entradas.grabacionesVideo', tipo: 'enum', valores: ['no', 'opcional', 'obligatoria'], descripcion: 'Grabaciones de video del usuario. obligatoria = no se produce sin ellas (estilos de solo edición).' },
    { ruta: 'entradas.grabacionesWeb', tipo: 'enum', valores: ['no', 'ia-decide', 'siempre'], descripcion: "Grabaciones de navegador: la IA abre Chrome, mueve el cursor y graba la web para las escenas donde ver el sitio en vivo aporta; 'ia-decide' = solo cuando lo amerite, 'siempre' = en cada escena que muestre una web o app. Solo con motorBase flujo, explicativo, video-propio o personalizado." },
    { ruta: 'entradas.adjuntos', tipo: 'lista', valores: TIPOS_ADJUNTO, descripcion: 'Tipos de archivo que se pueden adjuntar en el chat. [] = sin botón de adjuntar.' },
    { ruta: 'formatos', tipo: 'lista', valores: ['vertical', 'horizontal'], descripcion: 'Formatos permitidos. Uno solo = el selector de formato desaparece.' },
    { ruta: 'duracion', tipo: 'objeto', descripcion: '{ opciones: segundos[], min, max, defecto }. Las opciones deben estar dentro de [min, max] y min ≤ defecto ≤ max.' },
    { ruta: 'palabrasPorSegundo', tipo: 'numero', descripcion: 'Ritmo de la locución (1.5–5) para estimar palabras por duración.' },
    { ruta: 'controles.modoCreador', tipo: 'booleano', descripcion: 'Muestra el interruptor de Modo Creador (tendencias y estrategia).' },
    { ruta: 'controles.personaje', tipo: 'booleano', descripcion: 'Permite el personaje/sticker del canal.' },
    { ruta: 'controles.tripo3d', tipo: 'booleano', descripcion: 'Muestra el botón de modelos 3D con Tripo.' },
    { ruta: 'paneles.progreso', tipo: 'booleano', descripcion: 'Estado de cada documento y paso de la etapa (listo, en curso, bloqueado) dentro del estudio.' },
    { ruta: 'paneles.documentos', tipo: 'booleano', descripcion: 'Visor de los documentos que el director escribe en cada etapa (tratamiento, color, guion, rodaje…). Cada documento sale de una sección «plantilla» del manifest; su archivo en el proyecto es el basename de la plantilla o su campo "listo".' },
    { ruta: 'paneles.guionTecnico', tipo: 'booleano', descripcion: 'Fichas por plano a partir de la tabla del guion técnico (columnas escena/#, escala, ángulo, lente, luz, narración).' },
    { ruta: 'paneles.narracion', tipo: 'booleano', descripcion: 'Texto a decir: la narración (columna «narración» o «qué digo», palabras entre «») de cada plano en orden y con sus tiempos, listo para leer o copiar.' },
    { ruta: 'paneles.tomas', tipo: 'booleano', descripcion: 'Tablero de tomas a partir de la tabla de tomas (columna «toma»), con un croquis de encuadre, luz y cámara por toma y su estado grabada.' },
    { ruta: 'paneles.fondos', tipo: 'booleano', descripcion: 'Lista de fondos (F01…) del plan de rodaje con su luz, temperatura y prompt.' },
    { ruta: 'paneles.color', tipo: 'booleano', descripcion: 'Muestras de la paleta HEX que aparezca en los documentos de color.' },
    { ruta: 'paneles.material', tipo: 'booleano', descripcion: 'Material grabado en material/ frente a las tomas planeadas (T01_a, T01_b…).' },
    { ruta: 'paneles.archivos', tipo: 'booleano', descripcion: 'Pestaña Material: TODO archivo que el director crea en el proyecto (imágenes, videos, audio, documentos), agrupado y con vista previa. Es automática: no requiere que el director haga nada.' },
    { ruta: 'paneles.mesa', tipo: 'booleano', descripcion: 'Pestaña Mesa y MCP mesa-trama: el director publica tarjetas (nota, checklist, progreso, tabla, archivo, enlace) que el creador ve al instante. Úsala para todo lo que no encaje en un documento o carpeta fija.' },
    { ruta: 'paneles.referencias', tipo: 'booleano', descripcion: 'Pestaña Referencias y MCP referencias-plano: una lámina por plano con el encuadre (persona y objetos a la escala real, tercios, aire, zona de texto), la planta vista desde arriba (cámara, cono de visión según la lente, distancia en metros, luz) y el alzado (altura de cámara frente a los ojos, inclinación); con clave de Gemini, además una ilustración que respeta ese encuadre. Para estilos donde el creador graba o hay que explicar cómo se ve cada plano.' },
    { ruta: 'placeholder', tipo: 'texto', descripcion: 'Texto de ayuda del campo de chat (máx. 200). null = el del estudio.' },
    { ruta: 'camposPropios', tipo: 'lista', descripcion: 'Controles propios del estilo (máx. 12): { id, tipo: select|toggle|texto|numero, etiqueta, ayuda?, opciones? (select), min?/max?/paso? (numero), defecto, destino: director|render|ambos }. Su valor llega al director y/o al render.' }
  ],
  base: {
    modo: 'guionado',
    etapas: { idea: true, guion: true },
    voz: { origen: 'sintetica', modos: MODOS_VOZ, requerida: 'opcional' },
    entradas: { grabacionesVideo: 'no', grabacionesWeb: 'no', adjuntos: TIPOS_ADJUNTO },
    formatos: ['vertical', 'horizontal'],
    duracion: { opciones: DURACIONES, min: 10, max: 900, defecto: 60 },
    palabrasPorSegundo: 3.7,
    controles: { modoCreador: true, personaje: true, tripo3d: true },
    paneles: { progreso: false, documentos: false, guionTecnico: false, narracion: false, tomas: false, fondos: false, color: false, material: false, archivos: false, mesa: false, referencias: false },
    placeholder: null,
    camposPropios: []
  },
  nativos: {
    'explicativo-3d': {},
    'tutorial-web': { palabrasPorSegundo: 2.35, duracion: { min: 300, defecto: 480 }, controles: { tripo3d: false, personaje: false } },
    'motion-flujo': { palabrasPorSegundo: 2.75, duracion: { max: 180, defecto: 45 }, controles: { tripo3d: false, personaje: false } },
    'cartoon-3d': { palabrasPorSegundo: 3.0, duracion: { max: 180, defecto: 60 }, controles: { tripo3d: false, personaje: false } },
    'cine-secuencia': { duracion: { opciones: [10, 15, 20, 30, 45], min: 5, max: 45, defecto: 15 }, voz: { requerida: 'no' }, controles: { tripo3d: false, personaje: false } },
    'video-propio': {
      modo: 'edicion',
      palabrasPorSegundo: 2.6,
      duracion: { max: 180, defecto: 60 },
      controles: { tripo3d: false },
      voz: { origen: 'grabacion' },
      entradas: { grabacionesVideo: 'opcional' }
    },
    libre: { modo: 'autonomo', palabrasPorSegundo: 2.8, duracion: { max: 180, defecto: 60 }, controles: { tripo3d: false } },
    compositor: { palabrasPorSegundo: 2.8, duracion: { max: 300, defecto: 60 }, controles: { tripo3d: true, personaje: true } }
  }
};
