#!/usr/bin/env node
/**
 * Verificador de coherencia narrativa, foco temático y precisión técnica de guiones para TRAMA Studio.
 *
 * Previene los 5 fallos que rompen la comprensión en videos cortos y explicativos:
 *   1. Dispersión temática ("tema Frankenstein"): meter 3+ temas/productos en un video corto.
 *   2. Jerga o siglas sin aterrizar: nombrar CUDA, PyTorch, NVL72, etc. sin explicar qué son en 1 frase.
 *   3. Saltos en seco / vacíos causales: cambiar de escena o tema sin frase puente ("por eso", "detrás de esto...").
 *   4. Gancho contradictorio: afirmar una causa ("porque pasó X") y negarla en seco sin transición ("y no es por...").
 *   5. Inconsistencias técnicas en tarjetas visuales: unidades duplicadas ("$1.00B BILLÓN"), extensiones
 *      de código incompatibles (".cu" con código Python) o relaciones causales invertidas.
 *
 * Uso CLI:
 *   node resources/motor/verificar-guion.mjs <ruta-guion-o-proyecto> [--duracion 38] [--visuales <dir>]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { auditarAudioProyecto } from './verificar-audio.mjs'

/** Reglas maestras reutilizables para inyectar en prompts de producción de guion. */
export const REGLAS_COHERENCIA_GUION = `REGLAS DE GUION Y COHERENCIA NARRATIVA (OBLIGATORIAS — CERO VACÍOS):
1. **1 VIDEO CORTO = 1 SOLA TESIS (PROHIBIDO TEMAS FRANKENSTEIN):**
   - En videos de ≤ 60 s desarrolla **UNA sola idea central** de principio a fin. Cada escena debe avanzar el mismo hilo conductor.
   - **PROHIBIDO** apilar 3 temas distintos en un solo short (por ejemplo: noticia de un CEO + explicar CUDA + meter una arquitectura de hardware nueva al final). Si surge un segundo gran tema o producto, **córtalo**: es otro video aparte.
2. **CERO SALTOS EN SECO (PUENTE CAUSAL OBLIGATORIO):**
   - Nunca pases de una noticia o dato a un concepto técnico sin una **frase puente explícita** que responda «¿y qué tiene que ver esto con lo anterior?» (p. ej. *«¿Por qué una empresa vale tanto incluso en crisis? Porque…»*).
   - **Gancho coherente:** jamás afirmes una causa en la frase 1 y la niegues sin sentido en la frase 2 (*«subió porque volvió su CEO y no es por la bolsa»*). Si haces giro contrarian, usa un puente limpio (*«volvió su CEO y la acción se disparó, pero el motivo real no son solo sus tarjetas…»*).
3. **CERO SIGLAS O JERGA SIN ATERRIZAR EN LENGUAJE LLANO:**
   - La primera vez que menciones un término técnico o sigla que alguien fuera del nicho no domina (CUDA, PyTorch, NVLink, VRAM, TPU, Docker, RAG, etc.), **explícalo en esa misma frase o la siguiente** con palabras simples: **qué es, a quién pertenece y para qué sirve**.
   - Nunca asumas que el espectador ya sabe qué relación tiene una sigla técnica con la empresa protagonista.
4. **PRECISIÓN TÉCNICA EN TARJETAS VISUALES Y DATOS:**
   - Revisa la dirección lógica de cada afirmación en pantalla (ej. *«CUDA solo corre en GPUs NVIDIA»*, NO *«GPUs NVIDIA solo aceptan CUDA»*).
   - Nunca mezcles ni dupliques unidades (*«+$1 billón USD»*, nunca *«+$1.00B BILLÓN USD»*).
   - Si muestras código en pantalla, haz coincidir la extensión del archivo con el lenguaje real (\`train.py\` para Python/PyTorch, \`.cu\` solo para C++/CUDA, \`.sh\` solo para comandos de terminal).
5. **PRUEBA DEL DESCONOCIDO ANTES DE GRABAR VOZ:**
   - Lee el guion entero de corrido imaginando a alguien que **no sabe nada del tema**. Si en cualquier transición puede preguntarse *«¿y eso qué tiene que ver?»* o *«¿qué es esa sigla?»*, reescribe antes de sintetizar la voz.`

/** Versión compacta para estilos que ya tienen un prompt extenso (Flujo, Cartoon, Clásico). */
export const REGLAS_COHERENCIA_GUION_COMPACTAS = `COHERENCIA NARRATIVA (SIN VACÍOS NI DISPERSIÓN):
- **1 sola tesis por video:** en ≤ 60 s profundiza un único hilo; PROHIBIDO meter 3 temas/productos distintos en el mismo video.
- **Puente causal obligatorio:** cada escena debe conectar explícitamente con la anterior (responde «¿y esto qué tiene que ver?»). Nada de ganchos que se contradicen solos.
- **Cero siglas sin explicar:** al nombrar cualquier término técnico o sigla (CUDA, PyTorch, TPU, RAG, NVL72, etc.), aclara al instante en una frase sencilla qué es y cómo se conecta con la historia.
- **Exactitud en pantalla:** verifica unidades (sin duplicar «$1B billón»), relación causa-efecto correcta y lenguaje/extensión real si muestras código.`

function normalizar(texto = '') {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Términos técnicos que requieren aterrizaje explícito en su primera aparición para el público general. */
const TERMINOS_TECNICOS = [
  { id: 'CUDA', regex: /\bcuda\b/i, familia: 'cuda_software' },
  { id: 'cuDNN', regex: /\bcudnn\b/i, familia: 'cuda_software' },
  { id: 'NCCL', regex: /\bnccl\b/i, familia: 'cuda_software' },
  { id: 'NVLink', regex: /\bnvlink\b/i, familia: 'interconexion_hw' },
  { id: 'NVL72', regex: /\bnvl\s*72\b/i, familia: 'arquitectura_nueva' },
  { id: 'Vera Rubin', regex: /\bvera\s+rubin\b/i, familia: 'arquitectura_nueva' },
  { id: 'Blackwell', regex: /\bblackwell\b/i, familia: 'arquitectura_nueva' },
  { id: 'GB200', regex: /\bgb\s*200\b/i, familia: 'arquitectura_nueva' },
  { id: 'H100', regex: /\bh\s*100\b/i, familia: 'arquitectura_nueva' },
  { id: 'PyTorch', regex: /\bpytorch\b/i, familia: 'frameworks_ia' },
  { id: 'TensorRT', regex: /\btensorrt\b/i, familia: 'frameworks_ia' },
  { id: 'TensorFlow', regex: /\btensorflow\b/i, familia: 'frameworks_ia' },
  { id: 'ROCm', regex: /\brocm\b/i, familia: 'competencia_sw' },
  { id: 'OpenCL', regex: /\bopencl\b/i, familia: 'competencia_sw' },
  { id: 'Vulkan', regex: /\bvulkan\b/i, familia: 'competencia_sw' },
  { id: 'TPU', regex: /\btpus?\b/i, familia: 'competencia_hw' },
  { id: 'ASIC', regex: /\basics?\b/i, familia: 'competencia_hw' },
  { id: 'FPGA', regex: /\bfpgas?\b/i, familia: 'competencia_hw' },
  { id: 'VRAM', regex: /\bvram\b/i, familia: 'memoria_hw' },
  { id: 'Kubernetes', regex: /\bkubernetes\b/i, familia: 'infraestructura' },
  { id: 'Docker', regex: /\bdocker\b/i, familia: 'infraestructura' },
  { id: 'RAG', regex: /\brag\b/, familia: 'tecnicas_ia' },
  { id: 'LoRA', regex: /\blora\b/i, familia: 'tecnicas_ia' },
  { id: 'RLHF', regex: /\brlhf\b/i, familia: 'tecnicas_ia' },
  { id: 'WebGPU', regex: /\bwebgpu\b/i, familia: 'web_graficos' },
  { id: 'WebAssembly', regex: /\bwebassembly\b|\bwasm\b/i, familia: 'web_graficos' },
  { id: 'gRPC', regex: /\bgrpc\b/i, familia: 'protocolos' },
  { id: 'GraphQL', regex: /\bgraphql\b/i, familia: 'protocolos' },
  { id: 'ONNX', regex: /\bonnx\b/i, familia: 'frameworks_ia' },
  { id: 'MCP', regex: /\bmcp\b/, familia: 'protocolos' }
]

/** Familias temáticas amplias para medir si un video corto está metiendo demasiados temas separados. */
const FAMILIAS_TEMATICAS = [
  {
    id: 'noticia_bolsa_ceo',
    etiqueta: 'noticia bursátil / movimiento de CEO',
    regex: /\b(?:bolsa|wall\s+street|accion(?:es)?|reboto|rebote|desplom|capitalizacion|billon(?:es)?|trillon|ceo|dimiti|jensen\s+huang|mercado\s+temblo)\b/i
  },
  {
    id: 'ecosistema_cuda',
    etiqueta: 'ecosistema de software CUDA',
    regex: /\b(?:cuda|cudnn|nccl)\b/i
  },
  {
    id: 'arquitectura_nueva',
    etiqueta: 'arquitectura de hardware nueva (Vera Rubin / Blackwell / NVL72)',
    regex: /\b(?:vera\s+rubin|nvl\s*72|blackwell|gb\s*200|rubin|72\s+gpus?)\b/i
  },
  {
    id: 'frameworks_ia',
    etiqueta: 'frameworks de desarrollo IA (PyTorch / TensorFlow / TensorRT)',
    regex: /\b(?:pytorch|tensorflow|tensorrt|onnx|jax)\b/i
  },
  {
    id: 'competencia_alternativas',
    etiqueta: 'alternativas de la competencia (AMD / ROCm / TPU / Intel)',
    regex: /\b(?:amd|rocm|tpus?|intel\s+gaudi|triton|opencl)\b/i
  },
  {
    id: 'infra_cloud',
    etiqueta: 'infraestructura cloud / contenedores (Docker / Kubernetes)',
    regex: /\b(?:kubernetes|docker|aws|azure|gcp)\b/i
  }
]

/** Frases que demuestran que un término técnico SÍ fue explicado o aterrizado al público. */
const PATRONES_ATERRIZAJE = [
  /\b(?:es\s+(?:el|la|un|una)|son\s+(?:los|las)|se\s+trata\s+de|consiste\s+en|funciona\s+como|actua\s+como|sirve\s+para)\b/i,
  /\b(?:el|la|un|una|su)\s+(?:software|plataforma|programa|lenguaje|sistema|herramienta|libreria|biblioteca|framework|arquitectura|chip|superchip|servidor|rack|puente|traductor|capa|motor|memoria|procesador|estandar|protocolo|interfaz|ecosistema|codigo\s+propio)\b/i,
  /\b(?:creado|creada|invento|inventado|inventada|desarrollado|desarrollada|disenado|disenada|hecho|hecha|lanzado|lanzada)\s+por\b/i,
  /\b(?:que\s+(?:permite|traduce|conecta|convierte|hace\s+que|une|controla|obliga|corre\s+solo|solo\s+funciona|solo\s+corre))\b/i,
  /\b(?:para\s+(?:que\s+los|entrenar|correr|ejecutar|programar|usar|conectar))\b/i,
  /\b(?:trabajan\s+como\s+un\s+solo|actuan\s+como\s+un\s+solo)\b/i
]

/** Conectores causales o de transición que construyen puente entre una escena y la siguiente. */
const PATRONES_PUENTE = [
  /\b(?:porque|por\s+eso|por\s+esta\s+razon|la\s+razon|el\s+motivo|detras\s+de|gracias\s+a|pero|sin\s+embargo|aunque|y\s+es\s+que|eso\s+pasa|eso\s+ocurre|el\s+secreto|la\s+clave|todo\s+depende|todo\s+pasa\s+por|ahi\s+entra|para\s+entender|en\s+realidad|el\s+truco|mientras\s+tanto|asi\s+que|de\s+hecho|justamente|precisamente|su\s+verdadero|el\s+problema)\b/i,
  /\b(?:ese|esa|esto|esta|estos|estas|ellos|su\s+propio|su\s+propia)\b/i
]

function ventanaPalabras(palabras, idx, antes = 10, despues = 18) {
  const ini = Math.max(0, idx - antes)
  const fin = Math.min(palabras.length, idx + despues + 1)
  return palabras.slice(ini, fin).join(' ')
}

function dividirEscenasDesdeTexto(texto = '') {
  const bloques = String(texto || '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
  if (bloques.length >= 2) return bloques.map((locucion, i) => ({ numero: i + 1, locucion }))
  const oraciones = String(texto || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  return oraciones.map((locucion, i) => ({ numero: i + 1, locucion }))
}

function esTerminoExplicado(textoNorm, palabrasNorm, termino) {
  const match = termino.regex.exec(textoNorm)
  if (!match) return true

  // Encontrar el índice aproximado de palabra de la primera aparición
  const prefijo = textoNorm.slice(0, match.index).trim()
  const wordIdx = prefijo ? prefijo.split(/\s+/).length : 0
  const ventana = ventanaPalabras(palabrasNorm, wordIdx, 8, 20)

  // Chequear que la explicación esté referida a esta ventana y no sea solo "que sostienen <termino>"
  const explicacionLocal = PATRONES_ATERRIZAJE.some((rx) => rx.test(ventana))
  if (!explicacionLocal) return false

  // Caso especial: si el término aparece SOLO como objeto pasivo ("que sostienen PyTorch", "como TensorRT")
  // sin ninguna definición propia después del término, no cuenta como explicado.
  const despues = ventanaPalabras(palabrasNorm, wordIdx, 0, 14)
  const antesInmediato = ventanaPalabras(palabrasNorm, wordIdx, 7, 0)
  const explicadoAntes = /\b(?:el|la|un|una|su)\s+(?:software|plataforma|lenguaje|sistema|herramienta|libreria|framework|arquitectura|chip|servidor|rack|puente|traductor|capa|motor|memoria|procesador|estandar|protocolo|interfaz)\b/i.test(antesInmediato)
  const explicadoDespues = PATRONES_ATERRIZAJE.some((rx) => rx.test(despues))
  return explicadoAntes || explicadoDespues
}

/**
 * Audita un guion (y opcionalmente textos visuales en pantalla) buscando vacíos narrativos,
 * dispersión temática, jerga sin aterrizar e inconsistencias técnicas.
 */
export function auditarGuion({
  texto = '',
  escenas = null,
  duracionSegundos = 45,
  textosVisuales = []
} = {}) {
  const errores = []
  const advertencias = []

  const listaEscenas = Array.isArray(escenas) && escenas.length
    ? escenas
      .map((e, idx) => (typeof e === 'string'
        ? { numero: idx + 1, nombre: `Escena ${idx + 1}`, locucion: e.trim() }
        : { numero: e?.numero || idx + 1, nombre: e?.nombre || `Escena ${idx + 1}`, locucion: String(e?.locucion || e?.texto || '').trim() }))
      .filter((e) => e.locucion.length > 0)
    : dividirEscenasDesdeTexto(texto)

  const textoCompleto = String(texto || '').trim() || listaEscenas.map((e) => e.locucion).join(' ')
  const textoNorm = normalizar(textoCompleto)
  const palabrasNorm = textoNorm.split(/\s+/).filter(Boolean)
  const totalPalabras = palabrasNorm.length
  const dur = Number(duracionSegundos) || Math.max(15, Math.round(totalPalabras / 2.8))

  if (totalPalabras < 8) {
    return {
      ok: false,
      duracionSegundos: dur,
      palabras: totalPalabras,
      familiasDetectadas: [],
      terminosTecnicos: [],
      errores: [{
        codigo: 'guion_vacio',
        mensaje: 'El guion está vacío o tiene menos de 8 palabras.'
      }],
      advertencias: []
    }
  }

  // 1. Detección de términos técnicos y verificación de aterrizaje/explicación
  const terminosDetectados = []
  const terminosSinExplicar = []
  for (const t of TERMINOS_TECNICOS) {
    // Usar texto original para términos case-sensitive (RAG, MCP), normalizado para los demás
    const fuente = t.regex.flags.includes('i') ? textoNorm : textoCompleto
    if (t.regex.test(fuente)) {
      terminosDetectados.push(t.id)
      const explicado = esTerminoExplicado(textoNorm, palabrasNorm, t)
      if (!explicado) {
        terminosSinExplicar.push(t.id)
      }
    }
  }

  if (terminosSinExplicar.length > 0) {
    errores.push({
      codigo: 'jerga_sin_explicar',
      terminos: terminosSinExplicar,
      mensaje: `Siglas o términos técnicos nombrados sin explicar qué son en lenguaje llano: ${terminosSinExplicar.join(', ')}. Aclara en 1 frase qué es y cómo se conecta con la historia al introducir cada uno.`
    })
  }

  // 2. Dispersión temática (demasiados focos distintos en un video corto)
  const familiasDetectadas = FAMILIAS_TEMATICAS
    .filter((f) => f.regex.test(textoNorm))
    .map((f) => ({ id: f.id, etiqueta: f.etiqueta }))

  const limiteFamiliasError = dur <= 50 ? 3 : dur <= 75 ? 4 : 6
  const limiteTerminosNuevos = dur <= 45 ? 3 : dur <= 75 ? 4 : 7

  // Caso especialmente común y nocivo: noticia bursátil/CEO + software (CUDA) + nueva arquitectura hardware (Vera Rubin/NVL72)
  const mezclaNoticiaSwYHw = familiasDetectadas.some((f) => f.id === 'noticia_bolsa_ceo')
    && familiasDetectadas.some((f) => f.id === 'ecosistema_cuda')
    && familiasDetectadas.some((f) => f.id === 'arquitectura_nueva')

  if (mezclaNoticiaSwYHw || familiasDetectadas.length >= limiteFamiliasError + 1) {
    errores.push({
      codigo: 'dispersion_tematica',
      familias: familiasDetectadas.map((f) => f.id),
      mensaje: `Demasiados temas distintos para un video de ~${dur} s (${familiasDetectadas.map((f) => f.etiqueta).join(' + ')}). Reduce el guion a 1 sola tesis central y deja los demás subtemas para otro video.`
    })
  } else if (familiasDetectadas.length >= limiteFamiliasError || terminosDetectados.length >= limiteTerminosNuevos) {
    advertencias.push({
      codigo: 'foco_cargado',
      familias: familiasDetectadas.map((f) => f.id),
      terminos: terminosDetectados,
      mensaje: `El guion toca ${familiasDetectadas.length} focos (${familiasDetectadas.map((f) => f.etiqueta).join(', ')}) en ~${dur} s. Confirma que todos sirven al mismo hilo conductor sin distraer.`
    })
  }

  // 3. Gancho contradictorio en los primeros ~40 palabras ("porque X... y no es por Y")
  const inicio = palabrasNorm.slice(0, 42).join(' ')
  const ganchoContradictorio = /\bporque\b[^.!?]{3,65}\b(?:y\s+)?no\s+es\s+por\b/i.test(inicio)
    && !/\bno\s+es\s+solo\s+por\b/i.test(inicio)
  if (ganchoContradictorio) {
    errores.push({
      codigo: 'gancho_contradictorio',
      mensaje: 'El gancho afirma una causa ("porque...") y enseguida la niega ("y no es por...") sin puente lógico. Usa "pero no solo por..." o enlaza explícitamente ambas ideas.'
    })
  }

  // 4. Saltos en seco entre escenas consecutivas cuando aparece un término técnico nuevo
  if (listaEscenas.length >= 2) {
    const vistosAntes = new Set()
    for (let i = 0; i < listaEscenas.length; i++) {
      const escNorm = normalizar(listaEscenas[i].locucion)
      const nuevosEnEscena = []
      for (const t of TERMINOS_TECNICOS) {
        const fuente = t.regex.flags.includes('i') ? escNorm : listaEscenas[i].locucion
        if (t.regex.test(fuente)) {
          if (!vistosAntes.has(t.id)) {
            nuevosEnEscena.push(t.id)
          }
          vistosAntes.add(t.id)
        }
      }
      if (i > 0 && nuevosEnEscena.length > 0) {
        const tienePuente = PATRONES_PUENTE.some((rx) => rx.test(escNorm))
        if (!tienePuente) {
          advertencias.push({
            codigo: 'salto_sin_puente',
            escena: listaEscenas[i].numero,
            terminos: nuevosEnEscena,
            mensaje: `Escena ${listaEscenas[i].numero} introduce ${nuevosEnEscena.join(', ')} sin conector causal evidente respecto a la escena anterior. Añade una frase puente ("¿Por qué? Porque...", "Detrás de esto está...").`
          })
        }
      }
    }
  }

  // 5. Inconsistencias técnicas en el guion o en textos visuales en pantalla
  const bloquesVisuales = [
    textoCompleto,
    ...(Array.isArray(textosVisuales) ? textosVisuales : [textosVisuales]).filter(Boolean).map(String)
  ]

  for (const bloque of bloquesVisuales) {
    // Normalizar JSX/HTML para detectar unidades duplicadas incluso repartidas en varios <span>
    const plano = bloque
      .replace(/<[^>]+>/g, ' ')
      .replace(/\{[^}]+\}/g, '1.00')
      .replace(/\s+/g, ' ')
    // Unidades duplicadas o ambiguas (ej. "+$1.00B BILLÓN USD")
    if (/(?:\$|USD\s*)\s*[\d.,]+\s*B\b[^.\n]{0,24}\bbill[oó]n/i.test(plano)
      || /(?:\$|USD\s*)\s*[\d.,]+\s*M\b[^.\n]{0,24}\bmill[oó]n/i.test(plano)) {
      errores.push({
        codigo: 'unidad_duplicada',
        mensaje: 'Se detectó una cifra con unidad duplicada o ambigua (ej. "$1.00B BILLÓN"). Escribe una sola escala clara en español (ej. "+$1 billón USD").'
      })
      break
    }
  }

  for (const bloque of bloquesVisuales) {
    // Relación invertida NVIDIA/CUDA
    if (/gpus?\s+nvidia[^\n]{0,40}solo\s+acepta(?:n)?\s+cuda/i.test(bloque)) {
      errores.push({
        codigo: 'relacion_tecnica_invertida',
        mensaje: 'Afirmación técnica invertida en pantalla ("GPUs NVIDIA solo aceptan CUDA"). Lo correcto es al revés: "CUDA solo corre en GPUs NVIDIA".'
      })
      break
    }
  }

  for (const bloque of bloquesVisuales) {
    // Extensión de código incompatible con el snippet
    const tieneArchivoCu = /\b[\w-]+\.cu\b/i.test(bloque)
    const tienePythonTorch = /(?:\bmodel\.to\s*\(|\bimport\s+torch\b|\btorch\.cuda\b)/.test(bloque)
    const tieneArchivoSh = /\b[\w-]+\.sh\b/i.test(bloque)
    const tienePythonSinCmd = /\$\s*torch\.cuda\.is_available\(\)/.test(bloque)
    if ((tieneArchivoCu && tienePythonTorch) || (tieneArchivoSh && tienePythonSinCmd)) {
      advertencias.push({
        codigo: 'codigo_extension_incompatible',
        mensaje: 'El snippet visual mezcla extensión de archivo y lenguaje distintos (ej. archivo .cu/.sh mostrando código Python/PyTorch). Usa .py o un comando python3 -c real.'
      })
      break
    }
  }

  return {
    ok: errores.length === 0,
    duracionSegundos: dur,
    palabras: totalPalabras,
    familiasDetectadas: familiasDetectadas.map((f) => f.id),
    terminosTecnicos: terminosDetectados,
    errores,
    advertencias
  }
}

/**
 * Extrae el texto hablado y los textos visuales desde un archivo o carpeta de proyecto TRAMA
 * para poder auditarlo automáticamente desde CLI o desde entrega.mjs.
 */
export function extraerContenidoProyectoParaAuditoria(rutaEntrada) {
  const abs = resolve(rutaEntrada)
  if (!existsSync(abs)) {
    throw new Error(`No existe la ruta: ${abs}`)
  }
  const st = statSync(abs)
  if (st.isFile()) {
    const raw = readFileSync(abs, 'utf8')
    const ext = extname(abs).toLowerCase()
    if (ext === '.json') {
      const data = JSON.parse(raw)
      if (Array.isArray(data?.words)) {
        return { texto: data.words.map((w) => w.word).join(' '), escenas: null, textosVisuales: [] }
      }
      if (Array.isArray(data?.escenas) || Array.isArray(data?.guion?.escenas)) {
        const esc = data.escenas || data.guion.escenas
        return { texto: '', escenas: esc, textosVisuales: [] }
      }
      if (typeof data?.texto === 'string' || typeof data?.locucion === 'string') {
        return { texto: data.texto || data.locucion, escenas: null, textosVisuales: [] }
      }
    }
    if (ext === '.ts' || ext === '.tsx') {
      const palabras = [...raw.matchAll(/"word"\s*:\s*"([^"]+)"/g)].map((m) => m[1])
      if (palabras.length > 0) {
        return { texto: palabras.join(' '), escenas: null, textosVisuales: [raw] }
      }
    }
    return { texto: raw, escenas: null, textosVisuales: [] }
  }

  // Es una carpeta de proyecto
  let texto = ''
  let escenas = null
  const textosVisuales = []

  const candidatosTexto = [
    join(abs, 'guion.txt'),
    join(abs, 'guiones', 'guion.md'),
    join(abs, 'audio', 'guion.txt'),
    join(abs, 'audio', 'whisper_words.json'),
    join(abs, 'remotion-app', 'src', 'timelineData.ts')
  ]
  for (const c of candidatosTexto) {
    if (existsSync(c)) {
      const ext = extraerContenidoProyectoParaAuditoria(c)
      if (ext.texto || ext.escenas) {
        texto = ext.texto
        escenas = ext.escenas
        break
      }
    }
  }

  const scenesDir = join(abs, 'remotion-app', 'src', 'scenes')
  if (existsSync(scenesDir)) {
    for (const f of readdirSync(scenesDir)) {
      if (/\.(tsx|jsx|ts|js)$/i.test(f)) {
        try { textosVisuales.push(readFileSync(join(scenesDir, f), 'utf8')) } catch {}
      }
    }
  }
  const portadaTsx = join(abs, 'remotion-app', 'src', 'Portada.tsx')
  if (existsSync(portadaTsx)) {
    try { textosVisuales.push(readFileSync(portadaTsx, 'utf8')) } catch {}
  }

  return { texto, escenas, textosVisuales }
}

// Ejecución CLI directa
const esCli = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (esCli) {
  const args = process.argv.slice(2)
  const target = args.find((a) => !a.startsWith('--'))
  const durIdx = args.indexOf('--duracion')
  const duracionSegundos = durIdx >= 0 ? Number(args[durIdx + 1]) || 45 : 45
  const asJson = args.includes('--json')

  if (!target) {
    console.error('Uso: node resources/motor/verificar-guion.mjs <guion.md|timelineData.ts|carpeta-proyecto> [--duracion 38] [--json]')
    process.exit(2)
  }

  const contenido = extraerContenidoProyectoParaAuditoria(target)
  const resultado = auditarGuion({ ...contenido, duracionSegundos })
  const esCarpeta = existsSync(resolve(target)) && statSync(resolve(target)).isDirectory()
  const audioRes = esCarpeta ? auditarAudioProyecto(target) : null
  if (audioRes) {
    resultado.auditoriaAudio = audioRes
    resultado.errores.push(...audioRes.errores)
    resultado.advertencias.push(...audioRes.advertencias)
    resultado.ok = resultado.errores.length === 0
  }

  if (asJson) {
    console.log(JSON.stringify(resultado, null, 2))
  } else {
    const estado = resultado.ok ? '✔ GUION Y AUDIO COHERENTES' : '✘ HALLAZGOS EN GUION O AUDIO'
    console.log(`${estado} (${resultado.palabras} palabras · ~${resultado.duracionSegundos} s)`)
    if (resultado.familiasDetectadas.length) {
      console.log(`  Focos detectados: ${resultado.familiasDetectadas.join(', ')}`)
    }
    if (resultado.terminosTecnicos.length) {
      console.log(`  Términos técnicos: ${resultado.terminosTecnicos.join(', ')}`)
    }
    if (audioRes && audioRes.archivosRevisados > 0) {
      console.log(`  Audio revisado: ${audioRes.archivosRevisados} WAV (${audioRes.ok ? 'sin cortes bruscos' : `${audioRes.errores.length} error(es)`})`)
    }
    for (const e of resultado.errores) {
      console.log(`  ✘ [${e.codigo}] ${e.mensaje}`)
    }
    for (const w of resultado.advertencias) {
      console.log(`  ⚠ [${w.codigo}] ${w.mensaje}`)
    }
  }
  process.exit(resultado.ok ? 0 : 1)
}
