import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import os from 'node:os'

import { generarCroquisStoryboard } from '../resources/motor/video-propio/croquis.mjs'
import { mejorarVozEstudio } from '../resources/motor/video-propio/limpiar-voz.mjs'
import { comprobarVideoPropio } from '../resources/motor/video-propio/comprobar-video-propio.mjs'
import { recolectarCroquisProyecto, recolectarEntregaVideoPropio } from '../resources/motor/video-propio/entrega.mjs'
import {
  buildVideoPropioFaseRodajePrompt,
  buildVideoPropioFaseEdicionPrompt,
  parseGuiaRodaje,
  parseEntregaVideoPropio
} from '../resources/motor/video-propio/prompt.mjs'
import { buildCreadorRecomendacionPrompt, seccionModoCreador } from '../resources/motor/creador/prompt.mjs'
import { analizarRitmoVideo } from '../resources/motor/creador/deconstructor.mjs'
import { detectarBinariosLocales } from '../resources/motor/creador/config.mjs'

const execFileAsync = promisify(execFile)

test('croquis.mjs genera SVGs, PNGs y storyboard estrictamente en blanco, gris y negro (R === G === B)', { timeout: 60000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-croquis-test-'))
  try {
    const croquisJson = {
      titulo: 'Prueba Croquis B/N',
      formato: 'vertical',
      referenciaViral: { url: 'https://www.tiktok.com/@test/video/1', cortesPorMinuto: 24 },
      guiaGeneral: { iluminacion: 'Frontal suave', encuadre: 'Altura de ojos', ritmo: 'Ágil' },
      escenas: [
        {
          numero: 1,
          nombre: 'Gancho',
          duracionSeg: 2.5,
          plano: 'primer-plano',
          movimientoCamara: 'zoom-rapido',
          sujeto: { posicion: 'centro', gesto: 'sorpresa' },
          overlays: [{ tipo: 'texto', posicion: 'arriba', etiqueta: 'TITULAR GANCHO' }],
          queDecir: 'Esto cambia todo en treinta segundos.',
          queHacer: 'Mirar fijo al lente con gesto de asombro.'
        },
        {
          numero: 2,
          nombre: 'Explicación',
          duracionSeg: 3.0,
          plano: 'plano-medio',
          movimientoCamara: 'fija',
          sujeto: { posicion: 'izquierda', gesto: 'senalar-arriba' },
          overlays: [{ tipo: 'imagen', posicion: 'esquina-der', etiqueta: 'LOGO TOOL' }],
          queDecir: 'Mira lo que pasa arriba.',
          queHacer: 'Señalar hacia la esquina superior derecha.',
          enEdicion: 'Insertar captura y logo'
        },
        {
          numero: 3,
          nombre: 'Demo dividida',
          duracionSeg: 3.5,
          plano: 'pantalla-dividida',
          movimientoCamara: 'fija',
          sujeto: { posicion: 'centro', gesto: 'manos-abiertas' },
          queDecir: 'Así se ve en tiempo real.',
          queHacer: 'Explicar mirando cámara abajo.'
        },
        {
          numero: 4,
          nombre: 'Pantalla web',
          duracionSeg: 3.0,
          plano: 'solo-pantalla',
          movimientoCamara: 'push-in',
          sujeto: { posicion: 'ninguno', gesto: 'neutro' },
          queDecir: 'Entra a la web y haz clic aquí.',
          queHacer: 'Voz en off sobre grabación de pantalla.'
        },
        {
          numero: 5,
          nombre: 'Cierre B-Roll',
          duracionSeg: 2.5,
          plano: 'broll-lleno',
          movimientoCamara: 'paneo-der',
          sujeto: { posicion: 'ninguno', gesto: 'neutro' },
          queDecir: 'Pruébalo hoy.',
          queHacer: 'B-roll final.'
        }
      ]
    }

    const outDir = join(tmp, 'croquis')
    const res = await generarCroquisStoryboard(croquisJson, outDir, { formato: 'vertical' })
    assert.equal(res.ok, true)
    assert.equal(res.escenas.length, 5)
    assert.ok(res.storyboardPath && existsSync(res.storyboardPath))

    const bins = detectarBinariosLocales()
    // Verificar con FFmpeg rgb24 que todos los píxeles de los PNGs y storyboard son estrictamente escala de grises
    for (const png of [...res.escenas.map((e) => e.pngPath), res.storyboardPath]) {
      assert.ok(png && existsSync(png), `Debe existir ${png}`)
      const { stdout } = await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-v', 'error', '-i', png,
        '-vf', 'scale=160:-2', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'
      ], { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024 })
      for (let i = 0; i + 2 < stdout.length; i += 3) {
        assert.equal(stdout[i], stdout[i + 1], `Pixel RGB no monocromático en ${png}`)
        assert.equal(stdout[i + 1], stdout[i + 2], `Pixel RGB no monocromático en ${png}`)
      }
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('limpiar-voz.mjs + mejorar_voz.py limpian ruido, normalizan a -16 LUFS y mejoran SNR', { timeout: 60000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-voz-pro-test-'))
  try {
    const bins = detectarBinariosLocales()
    const sucio = join(tmp, 'voz-sucia.wav')
    // Audio de 4 s: tramos de voz simulada (tonos 190/380 Hz en [0.5-1.6] y [2.3-3.5]) + ruido rosa fuerte constante
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', "sine=f=210:d=4:sample_rate=48000,volume='if(between(t,0.5,1.6)+between(t,2.3,3.5),0.22,0)':eval=frame",
      '-f', 'lavfi', '-i', 'anoisesrc=d=4:c=pink:a=0.055:r=48000',
      '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=shortest:normalize=0',
      '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le',
      sucio
    ], { timeout: 20000 })

    // 1. Probar cadena con DeepFilterNet + Pedalboard + Pyloudnorm
    const limpioDf = join(tmp, 'voz-estudio-df.wav')
    const repDf = await mejorarVozEstudio(sucio, limpioDf, { modo: 'estudio', lufs: -16, pico: -1.5, usarDeepFilter: true })
    assert.equal(repDf.ok, true)
    assert.ok(existsSync(limpioDf))
    assert.ok(repDf.despues.lufs >= -17.5 && repDf.despues.lufs <= -14.5, `LUFS fuera de rango: ${repDf.despues.lufs}`)
    assert.ok(repDf.despues.truePeak <= -1.0, `True peak alto: ${repDf.despues.truePeak}`)
    assert.ok(repDf.reduccionRuidoDb > 0, `Debe mejorar el SNR/ruido: ${repDf.reduccionRuidoDb}`)

    // 2. Probar cadena Python Noisereduce + Pedalboard + Pyloudnorm (sin deep-filter)
    const limpioNr = join(tmp, 'voz-estudio-nr.wav')
    const repNr = await mejorarVozEstudio(sucio, limpioNr, { modo: 'estudio', lufs: -16, pico: -1.5, usarDeepFilter: false })
    assert.equal(repNr.ok, true)
    assert.ok(existsSync(limpioNr))
    assert.ok(repNr.despues.lufs >= -17.5 && repNr.despues.lufs <= -14.5, `LUFS NR fuera de rango: ${repNr.despues.lufs}`)
    assert.ok(repNr.despues.truePeak <= -1.0, `True peak NR alto: ${repNr.despues.truePeak}`)
    assert.ok(repNr.reduccionRuidoDb > 0, `Debe mejorar el SNR con noisereduce: ${repNr.reduccionRuidoDb}`)

    // 3. Probar tono sostenido 210 Hz (regresión de limitador con ganancia automática) -> debe quedar en -16 ± 1.5 LUFS
    const tono = join(tmp, 'tono-210.wav')
    const tonoNorm = join(tmp, 'tono-210-norm.wav')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'sine=f=210:d=3:sample_rate=48000',
      '-af', 'volume=-12dB',
      '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le',
      tono
    ])
    const repTono = await mejorarVozEstudio(tono, tonoNorm, { modo: 'estudio', lufs: -16, pico: -1.5, usarDeepFilter: false })
    assert.ok(repTono.despues.lufs >= -17.5 && repTono.despues.lufs <= -14.5, `Tono sostenido LUFS fuera de rango: ${repTono.despues.lufs}`)
    assert.ok(repTono.despues.truePeak <= -1.0, `True peak tono alto: ${repTono.despues.truePeak}`)

    // Verificar formato 48 kHz estéreo con ffprobe
    const { stdout } = await execFileAsync(bins.ffprobe, [
      '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels', '-of', 'json', limpioDf
    ])
    const st = JSON.parse(stdout).streams[0]
    assert.equal(Number(st.sample_rate), 48000)
    assert.equal(Number(st.channels), 2)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('comprobar-video-propio.mjs valida video correcto y rechaza video congelado o mal orientado', { timeout: 60000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-audit-vp-'))
  try {
    const bins = detectarBinariosLocales()
    const bueno = join(tmp, 'bueno.mp4')
    const voz = join(tmp, 'voz.wav')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'sine=f=220:d=3.6:sample_rate=48000',
      '-af', 'volume=-6dB',
      '-ar', '48000', '-ac', '2', voz
    ])
    const vozNorm = join(tmp, 'voz-norm.wav')
    await mejorarVozEstudio(voz, vozNorm, { modo: 'suave', lufs: -16, pico: -1.5, usarDeepFilter: false })

    // Video vertical 1080x1920 con movimiento real (testsrc2) y audio normalizado
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=3.6',
      '-i', vozNorm,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest',
      bueno
    ], { timeout: 45000 })

    const resBueno = await comprobarVideoPropio(bueno, { formato: 'vertical', hojaOut: join(tmp, 'hoja-ok.png') })
    assert.equal(resBueno.ok, true, `Errores inesperados: ${resBueno.errores.join('; ')}`)
    assert.ok(resBueno.hojaPath && existsSync(resBueno.hojaPath))
    assert.equal(resBueno.tecnica.width, 1080)
    assert.equal(resBueno.tecnica.height, 1920)
    assert.ok(resBueno.movimiento.movimientoMedio > 0.5)

    // Video congelado y con orientación horizontal cuando se pide vertical
    const malo = join(tmp, 'malo.mp4')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=gray:s=1280x720:r=30:d=3.5',
      '-i', vozNorm,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-shortest',
      malo
    ], { timeout: 30000 })

    const resMalo = await comprobarVideoPropio(malo, { formato: 'vertical', quietoMax: 1.5, generarHoja: false })
    assert.equal(resMalo.ok, false)
    assert.ok(resMalo.errores.some((e) => /vertical/i.test(e)))
    assert.ok(resMalo.errores.some((e) => /congelada/i.test(e)))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('deconstructor.mjs cubre inicio, medio y cierre con muchos cortes + entrega.mjs valida frescura y auditoría', { timeout: 60000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-vp-entrega-'))
  try {
    const bins = detectarBinariosLocales()
    // 1. Probar deconstructor con muchos cortes rápidos en 15s: la última captura debe cubrir el tramo final (>11s)
    const vid = join(tmp, 'viral.mp4')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=red:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=blue:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=green:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=yellow:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=white:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=black:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=cyan:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=magenta:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=orange:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=purple:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=gray:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'color=c=pink:s=360x640:d=1.2:r=30',
      '-f', 'lavfi', '-i', 'sine=frequency=300:duration=14.4',
      '-filter_complex', '[0:v][1:v][2:v][3:v][4:v][5:v][6:v][7:v][8:v][9:v][10:v][11:v]concat=n=12:v=1:a=0[v]',
      '-map', '[v]', '-map', '12:a',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ar', '48000', '-shortest',
      vid
    ], { timeout: 30000 })

    const radio = await analizarRitmoVideo(vid, join(tmp, 'analisis'), { maxFrames: 12, transcribir: true })
    assert.ok(radio.frames.length >= 8 && radio.frames.length <= 12, `Frames esperados 8..12, obtuvo ${radio.frames.length}`)
    assert.ok(radio.frames.at(-1).tiempoSeg >= 12.0, `Última captura debe cubrir el cierre, quedó en ${radio.frames.at(-1).tiempoSeg}s`)
    assert.ok(radio.transcripcion && typeof radio.transcripcion.disponible === 'boolean')

    // 2. Probar recolectarCroquisProyecto (completo=true) y recolectarEntregaVideoPropio
    await fs.mkdir(join(tmp, 'guiones'), { recursive: true })
    const croquisObj = {
      titulo: 'Clon viral creativo',
      formato: 'vertical',
      escenas: [
        { numero: 1, nombre: 'Gancho', plano: 'primer-plano', duracionSeg: 2.5, queDecir: 'Mira esto', queHacer: 'Acercar cámara', enEdicion: 'Zoom' },
        { numero: 2, nombre: 'Cierre', plano: 'plano-medio', duracionSeg: 3.0, queDecir: 'Listo', queHacer: 'Sonreír', enEdicion: 'Logo' }
      ]
    }
    await fs.writeFile(join(tmp, 'guiones', 'croquis.json'), JSON.stringify(croquisObj))
    await generarCroquisStoryboard(croquisObj, join(tmp, 'croquis'), { formato: 'vertical' })

    const croqCol = recolectarCroquisProyecto(tmp)
    assert.ok(croqCol)
    assert.equal(croqCol.completo, true)
    assert.equal(croqCol.escenas.length, 2)
    assert.ok(croqCol.storyboardUrl?.includes('/api/workspace/file'))
    assert.ok(croqCol.escenas[0].croquisUrl?.includes('escena-01.png'))

    const salidaDir = join(tmp, 'propio-salida')
    await fs.mkdir(salidaDir, { recursive: true })
    const finalMp4 = join(salidaDir, 'video.mp4')
    const vozTmp = join(tmp, 'v.wav')
    await execFileAsync(bins.ffmpeg, ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=220:d=3:sample_rate=48000', '-af', 'volume=-5dB', '-ar', '48000', '-ac', '2', vozTmp])
    const vozNorm = join(tmp, 'vn.wav')
    await mejorarVozEstudio(vozTmp, vozNorm, { modo: 'suave', lufs: -16, pico: -1.5, usarDeepFilter: false })
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=3',
      '-i', vozNorm,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-shortest',
      finalMp4
    ])
    await fs.writeFile(join(salidaDir, 'resultado.json'), JSON.stringify({
      titulo: 'Mi Video Propio',
      resumen: 'Editado con limpieza estudio',
      videoPath: finalMp4
    }))

    // 2a. Un archivo antiguo respecto a startedAt debe ser rechazado (null)
    const entregaVieja = await recolectarEntregaVideoPropio({
      cwd: tmp,
      startedAt: Date.now() + 60000,
      motorDir: join(process.cwd(), 'resources', 'motor'),
      formato: 'vertical',
      tituloFallback: 'Fallback',
      revisionPrevia: 0
    })
    assert.equal(entregaVieja, null, 'No debe entregar un MP4 anterior al turno')

    // 2b. Un archivo fresco y válido se entrega y versiona como r1
    const entrega = await recolectarEntregaVideoPropio({
      cwd: tmp,
      startedAt: Date.now() - 10000,
      motorDir: join(process.cwd(), 'resources', 'motor'),
      formato: 'vertical',
      tituloFallback: 'Fallback',
      revisionPrevia: 0
    })
    assert.ok(entrega && entrega.ok === true)
    assert.equal(entrega.engine, 'video-propio')
    assert.equal(entrega.titulo, 'Mi Video Propio')
    assert.equal(entrega.revision, 1)
    assert.ok(entrega.videoPath.includes('propio-entregas'))
    assert.ok(existsSync(entrega.videoPath))
    assert.ok(entrega.portadaPath && existsSync(entrega.portadaPath))
    assert.ok(entrega.hojaPath && existsSync(entrega.hojaPath))
    assert.ok(entrega.loudness)
    assert.ok(entrega.movimientoAudit)

    // 2c. Un video que falla auditoría (ej. horizontal pedido como vertical y congelado) NO debe entregarse ni subir revision
    const malMp4 = join(salidaDir, 'video.mp4')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=gray:s=1280x720:r=30:d=3',
      '-i', vozNorm,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-shortest',
      malMp4
    ])
    const entregaFallida = await recolectarEntregaVideoPropio({
      cwd: tmp,
      startedAt: Date.now() - 10000,
      motorDir: join(process.cwd(), 'resources', 'motor'),
      formato: 'vertical',
      tituloFallback: 'Fallback',
      revisionPrevia: 1
    })
    assert.ok(entregaFallida)
    assert.equal(entregaFallida.ok, false, 'Video con auditoría fallida debe rechazarse con ok: false')
    assert.ok(entregaFallida.audit?.errores?.length > 0)
    const entregasDirs = await fs.readdir(join(tmp, 'propio-entregas'))
    assert.equal(entregasDirs.length, 1, 'No debe crear r2 cuando la auditoría falla')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('prompts y parsers de video-propio reflejan las 5 fases y ambos modos de Modo Creador', () => {
  const pFase1 = buildCreadorRecomendacionPrompt({
    instrucciones: 'Habla en español.',
    topic: 'Cómo automatizar facturas',
    style: 'video-propio',
    format: 'vertical',
    durationSeconds: 45,
    estadoCreador: { nicho: { nombre: 'IA' }, tiktok: { conectado: false } }
  })
  assert.ok(pFase1.includes('CLONAR FIELMENTE'))
  assert.ok(pFase1.includes('URLs reales de TikTok'))

  const secCreador = seccionModoCreador({
    estadoCreador: { nicho: { nombre: 'IA' } },
    permitirClonacionCreativa: true
  })
  assert.ok(secCreador.includes('replicar fielmente la estructura'))

  const pRodaje = buildVideoPropioFaseRodajePrompt({
    topic: 'https://www.tiktok.com/@ejemplo/video/123',
    format: 'vertical',
    durationSeconds: 45,
    cwd: '/tmp/proj',
    motorDir: '/tmp/motor',
    skillPath: '/tmp/skills/video-propio/SKILL.md',
    modoCreadorActivo: true,
    referenciaUrls: ['https://www.tiktok.com/@ejemplo/video/123']
  })
  assert.ok(pRodaje.includes('descargar_y_diseccionar_video'))
  assert.ok(pRodaje.includes('croquis.mjs'))
  assert.ok(pRodaje.includes('NO** sintetices voz con IA'))
  assert.ok(pRodaje.includes('<guia_rodaje>'))

  const pEdicionDirecta = buildVideoPropioFaseEdicionPrompt({
    topic: 'Edita este video mío',
    format: 'vertical',
    cwd: '/tmp/proj',
    motorDir: '/tmp/motor',
    grabaciones: [{ path: '/tmp/proj/fuentes/grabaciones/mi-toma.mp4', kind: 'video', duration: 35 }],
    croquisActual: null,
    modoCreadorActivo: false,
    tieneNavegadorMcp: true,
    tieneSonidoMcp: true
  })
  assert.ok(pEdicionDirecta.includes('NO inventes un tema ni un guion paralelo'))
  assert.ok(pEdicionDirecta.includes('limpiar-voz.mjs'))
  assert.ok(pEdicionDirecta.includes('buscar-recursos.mjs'))
  // Reglas de montaje medidas en TikToks de referencia
  assert.ok(pEdicionDirecta.includes('Toda pausa > 0.25 s'))
  assert.ok(pEdicionDirecta.includes('MOTOR DE MONTAJE (OBLIGATORIO'))
  assert.ok(pEdicionDirecta.includes('montaje.mjs'))
  assert.ok(pEdicionDirecta.includes('1.20–1.30'))
  assert.ok(pEdicionDirecta.includes('62–68% de la altura'))
  assert.ok(pEdicionDirecta.includes('-14 LUFS'))
  assert.ok(pEdicionDirecta.includes('Nunca quites ritmo para silenciar un aviso'))
  assert.ok(pEdicionDirecta.includes('navegador-trama'))
  assert.ok(pEdicionDirecta.includes('comprobar-video-propio.mjs'))

  const gParsed = parseGuiaRodaje('Texto guía\n<guia_rodaje>{"titulo":"Mi Rodaje"}</guia_rodaje>')
  assert.equal(gParsed.guia.titulo, 'Mi Rodaje')
  assert.equal(gParsed.limpio, 'Texto guía')

  const eParsed = parseEntregaVideoPropio('Listo!\n<entrega_video_propio>{"titulo":"Video Editado"}</entrega_video_propio>')
  assert.equal(eParsed.meta.titulo, 'Video Editado')
  assert.equal(eParsed.limpio, 'Listo!')
})

test('montaje.mjs: corta pausas > 0.25 s, alterna encuadres, mete punch-ins y valida gancho y cadencia', async () => {
  const { afinarTramos, planosDeCamara, bloquesSubtitulo, validarPlan, eventosVisuales, planSonido, normalizarPalabras } = await import('../resources/motor/video-propio/montaje.mjs')
  const palabras = normalizarPalabras({ words: [
    { text: 'Hola', start: 0.2, end: 0.5 }, { text: 'a', start: 0.55, end: 0.6 }, { text: 'todos.', start: 0.65, end: 1.0 },
    { text: 'Hoy', start: 1.8, end: 2.0 }, { text: 'vemos', start: 2.05, end: 2.4 }, { text: 'algo', start: 2.45, end: 2.8 },
    { text: 'muy', start: 2.85, end: 3.0 }, { text: 'bueno', start: 3.05, end: 6.6 }
  ] })
  const tramos = [
    { desde: 0, hasta: 1.5, composicion: 'CAM', encuadre: 'base' },
    { desde: 1.5, hasta: 7, composicion: 'CAM' }
  ]
  const { piezas, total } = afinarTramos(tramos, palabras)
  // La pausa de 0.8 s entre «todos.» y «Hoy» desaparece: no hay hueco > 0.25 s entre piezas de un mismo tramo.
  assert.equal(piezas.length, 2)
  assert.ok(Math.abs(piezas[0].desde - 0.13) < 0.001 && Math.abs(piezas[0].hasta - 1.1) < 0.001)
  assert.ok(total < 6.6, `total ${total}`)

  const planos = planosDeCamara(piezas, tramos)
  assert.equal(planos[0].encuadre, 'base')
  for (let i = 1; i < planos.length; i++) assert.notEqual(planos[i].encuadre, planos[i - 1].encuadre, 'cada cambio alterna encuadre')
  assert.ok(planos.some((p) => p.punch), 'el plano largo lleva punch-in')

  const bloques = bloquesSubtitulo(piezas, palabras)
  assert.ok(bloques.every((b) => b.palabras.length >= 1 && b.palabras.length <= 4))
  assert.equal(bloques[0].palabras.map((w) => w.texto).join(' '), 'Hola a todos.')

  const tramosSalida = tramos.map((t, i) => ({ ...t, indice: i, t0: piezas.find((p) => p.tramo === i).t0, t1: [...piezas].reverse().find((p) => p.tramo === i).t1 }))
  const base = { formato: 'vertical', fuente: { video: 'x.mp4' }, palabras: 'p.json', tramos }
  const sinGancho = validarPlan(base, { piezas, planos, tramosSalida, total })
  assert.ok(sinGancho.errores.some((e) => /Gancho/.test(e)), 'primer cuadro solo cara = error')
  const conGancho = validarPlan({ ...base, gancho: { titulo: 'Esto lo cambia todo' } }, { piezas, planos, tramosSalida, total })
  assert.deepEqual(conGancho.errores, [])
  assert.ok(conGancho.metricas.huecoMaxSinCambio <= 3.05)

  // Un BROLL de 4 s sin cortes rompe la cadencia y pide recurso
  const lento = validarPlan({ ...base, gancho: { titulo: 'x y' }, tramos: [...tramos, { desde: 7, hasta: 11, composicion: 'BROLL' }] },
    { piezas, planos, tramosSalida: [...tramosSalida, { composicion: 'BROLL', indice: 2, t0: total, t1: total + 4 }], total: total + 4 })
  assert.ok(lento.errores.some((e) => /recurso/.test(e)))

  assert.ok(eventosVisuales(tramosSalida, planos).length >= 2)
  const sfx = planSonido([{ composicion: 'CAM', t0: 0 }, { composicion: 'STICKER', t0: 0.4 }, { composicion: 'BROLL', t0: 2 }], { gancho: { titulo: 'a b' } })
  for (let i = 1; i < sfx.length; i++) assert.ok(sfx[i].t - sfx[i - 1].t >= 1, 'máximo un efecto por segundo')
})
