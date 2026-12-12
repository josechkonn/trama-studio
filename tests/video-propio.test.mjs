import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import os from 'node:os'
import { encontrarPythonSincronizacion } from '../resources/motor/video-propio/sincronizar.mjs'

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

test('croquis.mjs genera SVGs, PNGs y storyboard estrictamente en blanco, gris y negro (R === G === B)', { timeout: 180000 }, async () => {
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

test('limpiar-voz.mjs + mejorar_voz.py limpian ruido, normalizan a -16 LUFS y mejoran SNR', { timeout: 180000 }, async () => {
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
    ], { timeout: 90000 })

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

test('comprobar-video-propio.mjs valida video correcto y rechaza video congelado o mal orientado', { timeout: 180000 }, async () => {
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
    ], { timeout: 90000 })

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
    ], { timeout: 90000 })

    const resMalo = await comprobarVideoPropio(malo, { formato: 'vertical', quietoMax: 1.5, generarHoja: false })
    assert.equal(resMalo.ok, false)
    assert.ok(resMalo.errores.some((e) => /vertical/i.test(e)))
    assert.ok(resMalo.errores.some((e) => /congelada/i.test(e)))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('deconstructor.mjs cubre inicio, medio y cierre con muchos cortes + entrega.mjs valida frescura y auditoría', { timeout: 180000 }, async () => {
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
    ], { timeout: 90000 })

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
  assert.ok(pRodaje.includes('"emocion"'))
  assert.ok(pRodaje.includes('<guia_rodaje>'))

  const pRodajeConVoz = buildVideoPropioFaseRodajePrompt({
    topic: 'https://www.tiktok.com/@ejemplo/video/123',
    format: 'vertical',
    durationSeconds: 45,
    cwd: '/tmp/proj',
    motorDir: '/tmp/motor',
    skillPath: '/tmp/skills/video-propio/SKILL.md',
    incluirEjemploVoz: true
  })
  assert.ok(pRodajeConVoz.includes('locución guía de ejemplo por escena'))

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
  // Reglas de montaje legibles y con criterio
  assert.ok(pEdicionDirecta.includes('Toda pausa > 0.35 s'))
  assert.ok(pEdicionDirecta.includes('MOTOR DE MONTAJE (OBLIGATORIO'))
  assert.ok(pEdicionDirecta.includes('montaje.mjs'))
  assert.ok(pEdicionDirecta.includes('1.16–1.20'))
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
  // La pausa de 0.8 s entre «todos.» y «Hoy» desaparece: no hay hueco > 0.35 s entre piezas de un mismo tramo.
  assert.equal(piezas.length, 2)
  assert.ok(Math.abs(piezas[0].desde - 0.11) < 0.04 && Math.abs(piezas[0].hasta - 1.16) < 0.04)
  assert.ok(total < 6.8, `total ${total}`)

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
  assert.ok(conGancho.metricas.huecoMaxSinCambio <= 5.05)

  // Un BROLL de 4 s sin cortes rompe la cadencia y pide recurso
  const lento = validarPlan({ ...base, gancho: { titulo: 'x y' }, tramos: [...tramos, { desde: 7, hasta: 11, composicion: 'BROLL' }] },
    { piezas, planos, tramosSalida: [...tramosSalida, { composicion: 'BROLL', indice: 2, t0: total, t1: total + 4 }], total: total + 4 })
  assert.ok(lento.errores.some((e) => /recurso/.test(e)))

  assert.ok(eventosVisuales(tramosSalida, planos).length >= 2)
  const sfx = planSonido([{ composicion: 'CAM', t0: 0 }, { composicion: 'STICKER', t0: 0.4 }, { composicion: 'BROLL', t0: 2 }], { gancho: { titulo: 'a b' } })
  for (let i = 1; i < sfx.length; i++) assert.ok(sfx[i].t - sfx[i - 1].t >= 1, 'máximo un efecto por segundo')
})

test('montaje.mjs: corta palabras estiradas por Whisper usando actividadAcustica, fusiona solapamientos y genera zooms in/out autónomos', async () => {
  const {
    afinarTramos, planosDeCamara, validarPlan, validarEsquemaPlan, normalizarPalabras, fusionarIntervalos
  } = await import('../resources/motor/video-propio/montaje.mjs')

  // 1. Fusión de palabras solapadas (P2 #9)
  const fusion = fusionarIntervalos([[0, 2], [0.5, 0.6], [1, 1.2]], 0.25)
  assert.equal(fusion.length, 1)
  assert.deepEqual(fusion[0], [0, 2])

  // 2. Palabra estirada [0, 6] con silencio acústico interno [1.3, 4.7] -> debe cortar el hueco muerto (P1 #1)
  const estiradas = normalizarPalabras({ words: [{ text: 'INCREÍBLE!', start: 0.1, end: 5.9 }] })
  const tramos = [
    { desde: 0, hasta: 6, composicion: 'CAM', encuadre: 'base' },
    { desde: 6, hasta: 8, composicion: 'CAM' } // completamente mudo según actividadAcustica
  ]
  const actividadAcustica = [[0.1, 1.2], [4.8, 5.9]]
  const { piezas, total, totalFrames } = afinarTramos(tramos, estiradas, undefined, { actividadAcustica })
  assert.equal(piezas.length, 2, 'Debe partir la palabra estirada en 2 piezas activas y omitir el tramo mudo 6–8 s')
  assert.ok(total < 3.0, `La salida sin silencio debe durar < 3 s, duró ${total} s`)
  assert.equal(piezas[0].f1, piezas[1].f0, 'Piezas contiguas en frames enteros sin solapes ni huecos')
  assert.equal(totalFrames, piezas[1].f1)

  // 3. Zooms in/out autónomos + camaraPiezas continua (P1 #5, P2 #8)
  const planos = planosDeCamara(piezas, tramos, undefined, estiradas)
  assert.ok(Array.isArray(planos.camaraPiezas) && planos.camaraPiezas.length === 2)
  assert.ok(planos.some((p) => p.movimiento === 'zoom-in' || p.movimiento === 'zoom-out'), 'Debe generar zooms in/out autónomos por énfasis o duración')

  // 4. Validación previa rechaza Infinity, negativos, 0 frames, STICKER .mp4 y rutas inválidas (P1 #3, P2 #11)
  const errInf = validarEsquemaPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: 0, hasta: 'Infinity', composicion: 'CAM' }] })
  assert.ok(errInf.some((e) => /finitos/i.test(e)))
  const errNeg = validarEsquemaPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: -1, hasta: 1, composicion: 'CAM' }] })
  assert.ok(errNeg.some((e) => /finitos/i.test(e)))
  const errSticker = validarEsquemaPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: 0, hasta: 1, composicion: 'STICKER', recurso: 'clip.mp4' }] })
  assert.ok(errSticker.some((e) => /solo acepta imagen/i.test(e)))
  const errCero = validarPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: 0, hasta: 0.02, composicion: 'CAM' }] }, { piezas: [], planos: [], tramosSalida: [], total: 0 })
  assert.ok(errCero.errores.some((e) => /0 frames/i.test(e)))
})

test('montaje.mjs regresión: no corta palabras en fronteras ni cierre (Linux/en/con), no duplica subtítulos, no mete zooms locos ni elementos de 1s sin aviso', async () => {
  const {
    afinarTramos, planosDeCamara, bloquesSubtitulo, validarPlan, agruparPiezasAudioContiguas, normalizarPalabras
  } = await import('../resources/motor/video-propio/montaje.mjs')

  // Reproduce los casos reales del último video editado:
  // - "con" (9.80..10.30) con frontera en 9.85
  // - "en" (20.54..20.68) con frontera en 20.56
  // - "Linux." (73.88..74.14) al cierre con actividadAcustica terminando en 74.08
  const palabras = normalizarPalabras({ words: [
    { text: 'repo', start: 9.50, end: 9.80 },
    { text: 'con', start: 9.80, end: 10.30 },
    { text: 'git', start: 10.30, end: 10.60 },
    { text: 'versiones', start: 20.10, end: 20.54 },
    { text: 'en', start: 20.54, end: 20.68 },
    { text: 'Rust', start: 20.68, end: 20.86 },
    { text: 'y', start: 73.28, end: 73.88 },
    { text: 'Linux.', start: 73.88, end: 74.14 }
  ] })
  const actividadAcustica = [[9.48, 10.62], [20.08, 20.88], [73.25, 74.08]]
  const tramos = [
    { desde: 9.45, hasta: 9.85, composicion: 'CAM' },
    { desde: 9.85, hasta: 10.70, composicion: 'STICKER', recurso: 'a.svg' },
    { desde: 20.05, hasta: 20.56, composicion: 'STICKER', recurso: 'b.svg' },
    { desde: 20.56, hasta: 21.00, composicion: 'CAM+TARJETA', tarjeta: { tipo: 'sello', texto: 'RUST' } },
    { desde: 73.20, hasta: 74.20, composicion: 'CAM', movimientoCamara: 'zoom-out' }
  ]

  const { piezas } = afinarTramos(tramos, palabras, undefined, { actividadAcustica, duracionVoz: 75.0 })

  // 1. Audio continuo en fronteras de tramos sin silencio: piezas 0+1 y 2+3 deben fusionarse en cortarVoz sin corte ni fade
  const bloquesAudio = agruparPiezasAudioContiguas(piezas)
  assert.equal(bloquesAudio.length, 3, `Debió fusionar las parejas contiguas en 3 bloques continuos, obtuvo ${bloquesAudio.length}`)

  // 2. La palabra "en" y "con" no deben duplicarse ni desaparecer en subtítulos
  const subs = bloquesSubtitulo(piezas, palabras).flatMap((b) => b.palabras.map((w) => w.texto))
  assert.deepEqual(subs, ['repo', 'con', 'git', 'versiones', 'en', 'Rust', 'y', 'Linux.'])

  // 3. El cierre tras "Linux." (74.14) debe incluir al menos 0.25 s de respiro (no cortar en 74.18)
  const ultima = piezas[piezas.length - 1]
  assert.ok(ultima.hastaVoz >= 74.40, `El cierre cortó Linux demasiado pronto: hastaVoz=${ultima.hastaVoz}`)

  // 4. Zooms centrados en cara (no null/0) y cámara fija en STICKER / CAM+TARJETA
  const cara = { x: 0.49, y: 0.32 }
  const planos = planosDeCamara(piezas, tramos, undefined, palabras, cara)
  for (const cp of planos.camaraPiezas) {
    for (const mv of cp.movimientos) {
      assert.equal(mv.x0, cara.x)
      assert.equal(mv.y0, cara.y)
      assert.equal(mv.x1, cara.x)
      assert.equal(mv.y1, cara.y)
    }
  }
  const planosGraficos = planos.filter((p) => tramos[p.tramo].composicion === 'STICKER' || tramos[p.tramo].composicion === 'CAM+TARJETA')
  assert.ok(planosGraficos.every((p) => p.movimiento === 'fijo' && p.encuadre === 'base'), 'STICKER y CAM+TARJETA deben mantener cámara fija en base 1.0')

  // 5. validarPlan avisa si un STICKER o CAM+TARJETA dura ~1 segundo
  const tramosSalida = tramos.map((t, i) => {
    const mias = piezas.filter((p) => p.tramo === i)
    return { ...t, indice: i, t0: mias[0].t0, t1: mias[mias.length - 1].t1 }
  })
  const val = validarPlan(
    { formato: 'vertical', fuente: { video: 'v.mp4' }, palabras: 'p.json', gancho: { titulo: 'TEST OK' }, tramos },
    { piezas, planos, tramosSalida, total: ultima.t1 }
  )
  assert.ok(val.avisos.some((a) => /STICKER dura solo/.test(a)), 'Debe avisar cuando un STICKER dura < 1.8 s')
  assert.ok(val.avisos.some((a) => /CAM\+TARJETA dura solo/.test(a)), 'Debe avisar cuando una CAM+TARJETA dura < 2.2 s')

  // 6. validarEsquemaPlan acepta transicion válida y rechaza inválida
  const { validarEsquemaPlan } = await import('../resources/motor/video-propio/montaje.mjs')
  assert.deepEqual(
    validarEsquemaPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: 0, hasta: 2, composicion: 'CAM', transicion: 'deslizar' }] }),
    []
  )
  const errTrans = validarEsquemaPlan({ formato: 'vertical', fuente: { video: 'v.mp4' }, tramos: [{ desde: 0, hasta: 2, composicion: 'CAM', transicion: 'estrella-3d' }] })
  assert.ok(errTrans.some((e) => /transicion/i.test(e)))
})

test('ejemplo-voz.mjs: sintetiza locución guía con emoción/intensidad, la parte por escena con alignScenes y recolectarCroquisProyecto la expone', { timeout: 180000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-ejemplo-voz-'))
  try {
    const bins = detectarBinariosLocales()
    const { generarEjemplosVozCroquis, construirInstruccionEmocionCroquis } = await import('../resources/motor/video-propio/ejemplo-voz.mjs')
    await fs.mkdir(join(tmp, 'guiones'), { recursive: true })
    const croquisObj = {
      titulo: 'Prueba Ejemplo Voz',
      formato: 'vertical',
      guiaGeneral: { ritmo: 'Enérgico con pausas claras' },
      escenas: [
        { numero: 1, nombre: 'Gancho', plano: 'primer-plano', duracionSeg: 2, emocion: 'Energía alta · sorpresa', queDecir: '¿Sabías que puedes editar diez veces más rápido?', queHacer: 'Mirar fijo' },
        { numero: 2, nombre: 'Desarrollo', plano: 'plano-medio', duracionSeg: 2, emocion: 'Cercano · explicativo', queDecir: 'Solo subes tu video y el motor limpia tu voz.', queHacer: 'Gesto manos' },
        { numero: 3, nombre: 'Cierre', plano: 'primer-plano', duracionSeg: 2, emocion: 'Remate seguro · entusiasmo', queDecir: 'Pruébalo hoy mismo y dime qué te parece.', queHacer: 'Sonreír' }
      ]
    }
    await fs.writeFile(join(tmp, 'guiones', 'croquis.json'), JSON.stringify(croquisObj, null, 2))
    await generarCroquisStoryboard(croquisObj, join(tmp, 'croquis'), { formato: 'vertical' })

    const instr = construirInstruccionEmocionCroquis(croquisObj)
    assert.ok(instr.includes('Energía alta · sorpresa'))
    assert.ok(instr.includes('Remate seguro · entusiasmo'))

    const croquisAntes = recolectarCroquisProyecto(tmp)
    // Sintetizador mock que crea un WAV real de 6s con breves pausas en 2.0s y 4.0s
    const meta = await generarEjemplosVozCroquis({
      cwd: tmp,
      croquis: croquisAntes,
      sintetizarVoz: async ({ salida }) => {
        await execFileAsync(bins.ffmpeg, [
          '-nostdin', '-v', 'error', '-y',
          '-f', 'lavfi', '-i', "sine=f=240:d=6:sample_rate=24000,volume='if(between(t,1.9,2.1)+between(t,3.9,4.1),0,0.3)':eval=frame",
          '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', salida
        ])
        return { provider: 'voicestudio', voice: 'Bity', audioPath: salida, duration: 6.0 }
      },
      transcribe: async () => [
        { text: 'Sabías', start: 0.1, end: 0.4 }, { text: 'que', start: 0.4, end: 0.5 }, { text: 'puedes', start: 0.5, end: 0.8 },
        { text: 'editar', start: 0.8, end: 1.1 }, { text: 'diez', start: 1.1, end: 1.3 }, { text: 'veces', start: 1.3, end: 1.5 },
        { text: 'más', start: 1.5, end: 1.65 }, { text: 'rápido', start: 1.65, end: 1.9 },
        { text: 'Solo', start: 2.1, end: 2.3 }, { text: 'subes', start: 2.3, end: 2.6 }, { text: 'tu', start: 2.6, end: 2.7 },
        { text: 'video', start: 2.7, end: 3.0 }, { text: 'y', start: 3.0, end: 3.1 }, { text: 'el', start: 3.1, end: 3.2 },
        { text: 'motor', start: 3.2, end: 3.45 }, { text: 'limpia', start: 3.45, end: 3.7 }, { text: 'tu', start: 3.7, end: 3.8 }, { text: 'voz', start: 3.8, end: 3.9 },
        { text: 'Pruébalo', start: 4.1, end: 4.5 }, { text: 'hoy', start: 4.5, end: 4.7 }, { text: 'mismo', start: 4.7, end: 5.0 },
        { text: 'y', start: 5.0, end: 5.1 }, { text: 'dime', start: 5.1, end: 5.3 }, { text: 'qué', start: 5.3, end: 5.5 },
        { text: 'te', start: 5.5, end: 5.65 }, { text: 'parece', start: 5.65, end: 5.95 }
      ]
    })

    assert.equal(meta.escenas.length, 3)
    assert.ok(meta.metodoAlineacion.startsWith('transcripcion'))
    for (const e of meta.escenas) {
      assert.ok(existsSync(e.audioPath), `Debe existir ${e.audioPath}`)
      assert.ok(e.duracionSeg >= 1.5 && e.duracionSeg <= 2.5, `Duración esperada ~2s, obtuvo ${e.duracionSeg}s`)
      // Verificar que TODAS las escenas (no solo la primera) tengan audio audible real y no silencio por afade/seek
      const { stderr: volErr } = await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-i', e.audioPath, '-af', 'volumedetect', '-f', 'null', '-'
      ])
      const maxDbMatch = /max_volume:\s*(-?[0-9.]+)\s*dB/.exec(volErr)
      assert.ok(maxDbMatch, `Debe poder medir volumen de ${e.audioPath}`)
      const maxDb = Number(maxDbMatch[1])
      assert.ok(maxDb > -35, `Escena ${e.numero} quedó en silencio o atenuada (max_volume=${maxDb} dB)`)
    }

    const croquisDespues = recolectarCroquisProyecto(tmp)
    assert.ok(croquisDespues.audioEjemploCompletoUrl?.includes('ejemplo-voz-completo.wav'))
    assert.equal(croquisDespues.audioEjemploMeta?.voz, 'Bity')
    assert.equal(croquisDespues.escenas.length, 3)
    assert.ok(croquisDespues.escenas.every((e) => Boolean(e.audioEjemploUrl) && Number(e.audioEjemploDuracionSeg) > 1.5))
    assert.equal(croquisDespues.escenas[0].emocion, 'Energía alta · sorpresa')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('ejemplo-voz.mjs: expande cifras en español para alinear cortes exactos con cifrasEnLetra y no genera puntuación duplicada', { timeout: 180000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-ejemplo-voz-cifras-'))
  try {
    const bins = detectarBinariosLocales()
    const { generarEjemplosVozCroquis, expandirCifrasEspanol } = await import('../resources/motor/video-propio/ejemplo-voz.mjs')

    assert.equal(expandirCifrasEspanol('para 2027,'), 'para dos mil veintisiete,')
    assert.equal(expandirCifrasEspanol('caerá 6%, crecerá 15%.'), 'caerá seis por ciento, crecerá quince por ciento.')
    assert.equal(expandirCifrasEspanol('cuesta $15'), 'cuesta quince dólares')

    const croquisObj = {
      titulo: 'Prueba Cifras',
      formato: 'vertical',
      escenas: [
        { numero: 1, nombre: 'E1', queDecir: 'Estudia para 2027,', emocion: 'Alta' },
        { numero: 2, nombre: 'E2', queDecir: 'crecerá 15%.', emocion: 'Firme' },
        { numero: 3, nombre: 'E3', queDecir: 'Uno: empieza hoy.', emocion: 'Cierre' }
      ]
    }

    let textoEnviado = ''
    let recibioCifrasEnLetra = false
    const meta = await generarEjemplosVozCroquis({
      cwd: tmp,
      croquis: croquisObj,
      sintetizarVoz: async ({ texto, salida }) => {
        textoEnviado = texto
        await execFileAsync(bins.ffmpeg, [
          '-nostdin', '-v', 'error', '-y',
          '-f', 'lavfi', '-i', 'sine=f=280:d=9:sample_rate=24000,volume=0.3',
          '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', salida
        ])
        return { provider: 'ai-studio', voice: 'Achird', audioPath: salida, duration: 9.0 }
      },
      transcribe: async (_audio, opts) => {
        recibioCifrasEnLetra = Boolean(opts?.cifrasEnLetra)
        return [
          { text: 'Estudia', start: 0.1, end: 0.6 },
          { text: 'para', start: 0.7, end: 1.0 },
          { text: 'dos', start: 1.1, end: 1.4 },
          { text: 'mil', start: 1.5, end: 1.8 },
          { text: 'veintisiete,', start: 1.9, end: 2.7 },
          { text: 'crecerá', start: 3.3, end: 4.0 },
          { text: 'quince', start: 4.1, end: 4.7 },
          { text: 'por', start: 4.8, end: 5.1 },
          { text: 'ciento.', start: 5.2, end: 5.7 },
          { text: 'uno.', start: 6.3, end: 6.7 },
          { text: 'empieza', start: 6.9, end: 7.6 },
          { text: 'hoy.', start: 7.7, end: 8.5 }
        ]
      }
    })

    assert.ok(!textoEnviado.includes(',.'), `No debe generar puntuación ",." en textoCompleto: ${textoEnviado}`)
    assert.equal(recibioCifrasEnLetra, true, 'Debe pedir cifrasEnLetra: true al transcriptor')
    assert.equal(meta.escenas.length, 3)
    // Corte 1 entre "veintisiete," (2.7) y "crecerá" (3.3) => ~3.0s
    assert.ok(Math.abs(meta.escenas[0].finSeg - 3.0) <= 0.05, `Fin escena 1 esperado ~3.0s, obtuvo ${meta.escenas[0].finSeg}`)
    // Corte 2 entre "ciento." (5.7) y "uno." (6.3) => ~6.0s
    assert.ok(Math.abs(meta.escenas[1].finSeg - 6.0) <= 0.05, `Fin escena 2 esperado ~6.0s, obtuvo ${meta.escenas[1].finSeg}`)
    for (const e of meta.escenas) {
      const { stderr: volErr } = await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-i', e.audioPath, '-af', 'volumedetect', '-f', 'null', '-'
      ])
      const maxDb = Number(/max_volume:\s*(-?[0-9.]+)\s*dB/.exec(volErr)?.[1] ?? -99)
      assert.ok(maxDb > -35, `Escena ${e.numero} quedó en silencio (max_volume=${maxDb} dB)`)
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('montaje.mjs + entrega.mjs: detección acústica real en WAV, alineación de audio externo, manifiesto SHA256 y rechazo de escape de ruta', { timeout: 180000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-montaje-real-'))
  try {
    const bins = detectarBinariosLocales()
    await fs.mkdir(join(tmp, 'fuentes', 'grabaciones'), { recursive: true })
    await fs.mkdir(join(tmp, 'audio'), { recursive: true })
    await fs.mkdir(join(tmp, 'edicion'), { recursive: true })

    // Video cámara 6s con audio guía en [0.4-1.6] y [4.2-5.4] (silencio en 1.6-4.2)
    const camMp4 = join(tmp, 'fuentes', 'grabaciones', 'cam.mp4')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', 'testsrc2=size=720x1280:rate=30:duration=6',
      '-f', 'lavfi', '-i', "sine=f=240:d=6:sample_rate=48000,volume='if(between(t,0.4,1.6)+between(t,4.2,5.4),0.25,0)':eval=frame",
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-shortest',
      camMp4
    ])

    // Audio externo desplazado +0.5 s respecto a la cámara (empieza antes -> tVoz = tCam + 0.5)
    const extWav = join(tmp, 'audio', 'voz-externa.wav')
    await execFileAsync(bins.ffmpeg, [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', "sine=f=240:d=6.5:sample_rate=48000,volume='if(between(t,0.9,2.1)+between(t,4.7,5.9),0.25,0)':eval=frame",
      '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le',
      extWav
    ])

    const { alinearVozConVideo, detectarActividadVocal, analizarPlan, resolverRutaSegura } = await import('../resources/motor/video-propio/montaje.mjs')

    // 1. Contención de rutas
    assert.throws(() => resolverRutaSegura(tmp, '../etc/passwd'), /fuera del directorio/i)
    assert.throws(() => resolverRutaSegura(tmp, '/etc/passwd'), /absoluta no permitida/i)

    // 2. Alineación automática micrófono externo vs cámara (~0.5 s)
    const alin = await alinearVozConVideo(camMp4, extWav)
    assert.ok(Math.abs(alin.offsetVozSeg - 0.5) <= 0.1, `Offset esperado ~0.5s, obtuvo ${alin.offsetVozSeg}`)
    assert.ok(alin.correlacion >= 0.7)

    // 3. Detección acústica real
    const actividad = await detectarActividadVocal(extWav, 6.5)
    assert.equal(actividad.length, 2, 'Debe detectar exactamente 2 bloques de habla real en el WAV externo')

    // 4. analizarPlan completo con palabra única estirada [0.8, 6.0] -> corta el silencio intermedio real
    await fs.writeFile(join(tmp, 'edicion', 'palabras.json'), JSON.stringify({ words: [{ text: 'PRUEBA!', start: 0.8, end: 6.0 }] }))
    await fs.writeFile(join(tmp, 'edicion', 'plan-montaje.json'), JSON.stringify({
      formato: 'vertical',
      fuente: { video: 'fuentes/grabaciones/cam.mp4', voz: 'audio/voz-externa.wav' },
      palabras: 'edicion/palabras.json',
      gancho: { titulo: 'PRUEBA REAL', hasta: 1.5 },
      tramos: [{ desde: 0, hasta: 5.8, composicion: 'CAM' }]
    }))

    const analizado = await analizarPlan(tmp)
    assert.deepEqual(analizado.errores, [], `Errores inesperados: ${analizado.errores.join('; ')}`)
    assert.equal(analizado.piezas.length, 2, 'Debe recortar el silencio 2.1–4.7 s aunque Whisper estiró la palabra')
    assert.ok(Math.abs(analizado.offsetVozSeg - 0.5) <= 0.1)
    assert.ok(analizado.total < 3.5, `Duración sin silencio debe ser < 3.5s, fue ${analizado.total}s`)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('sincronizar.mjs + sincronizar_audio.py: 1 audio largo PC + N clips desordenados, N×M emparejamiento, deriva de reloj, modo solo-video y rechazo sin match', { timeout: 120000 }, async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-sync-multi-'))
  try {
    const bins = detectarBinariosLocales()
    // The same interpreter production uses (respects TRAMA_PYTHON_BIN), not a macOS-only path.
    const pyBin = encontrarPythonSincronizacion()
    await fs.mkdir(join(tmp, 'fuentes', 'grabaciones'), { recursive: true })

    // Generar señales ricas pseudo-vocales (ruido filtrado + modulaciones únicas no periódicas) con Python/NumPy
    // para simular habla real distinta en cada tramo, ruido de cuarto en el móvil y deriva de reloj +1200 ppm.
    const genScript = join(tmp, 'gen.py')
    await fs.writeFile(genScript, `
import wave, numpy as np
from scipy.signal import butter, sosfilt
from pathlib import Path

sr = 48000
rng = np.random.default_rng(42)
sos_voz = butter(4, [200/(sr/2), 3400/(sr/2)], btype='bandpass', output='sos')
sos_movil = butter(3, [350/(sr/2), 2600/(sr/2)], btype='bandpass', output='sos')

def write_wav(path, sig):
    sig = np.clip(sig, -0.95, 0.95)
    pcm = (sig * 32767.0).astype(np.int16)
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())

def make_speech(dur, seed):
    r = np.random.default_rng(seed)
    n = int(round(dur * sr))
    raw = sosfilt(sos_voz, r.standard_normal(n))
    # Envolvente silábica única
    t = np.arange(n) / sr
    env = 0.55 + 0.45 * np.sin(2*np.pi*2.7*t + r.uniform(0, 6)) * np.cos(2*np.pi*1.3*t + r.uniform(0, 6))
    # Añadir transientes claros tipo consonantes
    for k in range(int(dur * 3)):
        idx = int(r.uniform(0.1, dur - 0.2) * sr)
        wlen = int(0.05 * sr)
        env[idx:idx+wlen] *= 2.2
    s = raw * env
    return (s / (np.max(np.abs(s)) + 1e-9)) * 0.45

base = Path(${JSON.stringify(tmp)}) / 'fuentes' / 'grabaciones'

# --- Escenario 1: 1 audio largo de PC (24s) con 2 clips móviles en t=2.125s (dur 5s) y t=14.350s (dur 5s) ---
pc_largo = make_speech(24.0, 101)
write_wav(base / 'pc-largo.wav', pc_largo)

def phone_degrade(seg, seed):
    r = np.random.default_rng(seed)
    # Micrófono de móvil: EQ nasal + ruido de habitación + leve eco de 18 ms
    m = sosfilt(sos_movil, seg) * 0.5
    eco = np.zeros_like(m)
    d = int(0.018 * sr)
    eco[d:] = m[:-d] * 0.22
    return m + eco + r.standard_normal(m.size) * 0.015

seg_a = phone_degrade(pc_largo[int(2.125*sr):int(7.125*sr)], 201)
seg_b = phone_degrade(pc_largo[int(14.350*sr):int(19.350*sr)], 202)
write_wav(base / 'movil-a.wav', seg_a)
write_wav(base / 'movil-b.wav', seg_b)

# --- Escenario 2: 2 audios PC separados (pc-A y pc-B) para emparejamiento cruzado N x M ---
pc_sep_a = make_speech(10.0, 301)
pc_sep_b = make_speech(10.0, 302)
write_wav(base / 'pc-sep-a.wav', pc_sep_a)
write_wav(base / 'pc-sep-b.wav', pc_sep_b)
# clip-uno pertenece a pc-sep-b en offset +3.400s; clip-dos pertenece a pc-sep-a en offset +1.750s
write_wav(base / 'movil-uno.wav', phone_degrade(pc_sep_b[int(3.400*sr):int(7.400*sr)], 303))
write_wav(base / 'movil-dos.wav', phone_degrade(pc_sep_a[int(1.750*sr):int(5.750*sr)], 304))

# --- Escenario 3: Deriva de reloj +1200 ppm (PC corre 1.0012x respecto al móvil sobre 10 s) ---
clip_drift_sig = make_speech(10.0, 401)
write_wav(base / 'movil-drift.wav', phone_degrade(clip_drift_sig, 402))
# Remuestrear PC a 1.0012x (10s de móvil ocupan 10.012s en PC) y añadir 1.2s de silencio delante
n_pc_drift = int(round(10.0 * 1.0012 * sr))
t_src = np.linspace(0, clip_drift_sig.size - 1, n_pc_drift)
pc_drift_stretched = np.interp(t_src, np.arange(clip_drift_sig.size), clip_drift_sig)
pc_drift_full = np.concatenate([np.zeros(int(1.2 * sr)), pc_drift_stretched, np.zeros(int(1.0 * sr))])
write_wav(base / 'pc-drift.wav', pc_drift_full)

# --- Escenario 5: Audio totalmente distinto (no debe hacer match) ---
write_wav(base / 'pc-ajeno.wav', make_speech(8.0, 999))
`, 'utf8')
    await execFileAsync(pyBin, [genScript], { timeout: 90000 })

    // Convertir los WAV móviles en MP4 reales con video sintético (simulando clips grabados en el móvil)
    const grabDir = join(tmp, 'fuentes', 'grabaciones')
    const mkClip = async (wavName, mp4Name, dur, color = 'blue') => {
      await execFileAsync(bins.ffmpeg, [
        '-nostdin', '-v', 'error', '-y',
        '-f', 'lavfi', '-i', `testsrc2=size=720x1280:rate=30:duration=${dur}`,
        '-i', join(grabDir, wavName),
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '1', '-shortest',
        join(grabDir, mp4Name)
      ], { timeout: 90000 })
    }
    await mkClip('movil-a.wav', 'clip-a.mp4', 5)
    await mkClip('movil-b.wav', 'clip-b.mp4', 5)
    await mkClip('movil-uno.wav', 'clip-uno.mp4', 4)
    await mkClip('movil-dos.wav', 'clip-dos.mp4', 4)
    await mkClip('movil-drift.wav', 'clip-drift.mp4', 10)

    const { sincronizarMultiClip, analizarSincronizacionAudio } = await import('../resources/motor/video-propio/sincronizar.mjs')

    // 1. Escenario 1: 1 audio largo PC + 2 clips pasados DESORDENADOS [clip-b, clip-a] -> reordena y sincroniza < 3 ms
    const rep1 = await sincronizarMultiClip({
      dir: tmp,
      clips: ['fuentes/grabaciones/clip-b.mp4', 'fuentes/grabaciones/clip-a.mp4'],
      audios: ['fuentes/grabaciones/pc-largo.wav'],
      formato: 'vertical',
      limpiarVoz: true,
      usarDeepFilter: false
    })
    assert.equal(rep1.ok, true)
    assert.equal(rep1.modo, 'pc-externo-100%')
    assert.equal(rep1.audioMovilEliminado, true)
    assert.equal(rep1.segmentos.length, 2)
    // Orden automático cronológico: clip-a (2.125 s) va antes que clip-b (14.350 s)
    assert.ok(rep1.segmentos[0].clipRel.endsWith('clip-a.mp4'), `Debió ordenar clip-a primero, quedó ${rep1.segmentos[0].clipRel}`)
    assert.ok(rep1.segmentos[1].clipRel.endsWith('clip-b.mp4'))
    assert.ok(Math.abs(rep1.segmentos[0].offsetStartSeg - 2.125) < 0.005, `Offset clip-a esperado 2.125s, obtuvo ${rep1.segmentos[0].offsetStartSeg}`)
    assert.ok(Math.abs(rep1.segmentos[1].offsetStartSeg - 14.350) < 0.005, `Offset clip-b esperado 14.350s, obtuvo ${rep1.segmentos[1].offsetStartSeg}`)
    assert.ok(existsSync(rep1.masterVideoPath))
    assert.ok(existsSync(rep1.masterVozPath))
    assert.ok(rep1.desfaseDuracionMs <= 35, `Desfase duración alto: ${rep1.desfaseDuracionMs} ms`)

    // Confirmar con ffprobe que master-camara-30fps.mp4 tiene 0 pistas de audio (audio móvil silenciado al 100%)
    const { stdout: prMaster } = await execFileAsync(bins.ffprobe, ['-v', 'error', '-show_streams', '-of', 'json', rep1.masterVideoPath])
    assert.equal((JSON.parse(prMaster).streams || []).some((s) => s.codec_type === 'audio'), false, 'Video maestro no debe contener audio del móvil')

    // 2. Escenario 2: Emparejamiento automático N×M (clip-uno -> pc-sep-b @ 3.4s, clip-dos -> pc-sep-a @ 1.75s)
    const rep2 = await sincronizarMultiClip({
      dir: tmp,
      clips: ['fuentes/grabaciones/clip-uno.mp4', 'fuentes/grabaciones/clip-dos.mp4'],
      audios: ['fuentes/grabaciones/pc-sep-a.wav', 'fuentes/grabaciones/pc-sep-b.wav'],
      formato: 'vertical',
      limpiarVoz: false
    })
    assert.equal(rep2.ok, true)
    assert.ok(rep2.segmentos[0].audioRel.endsWith('pc-sep-b.wav'), `clip-uno debió emparejar con pc-sep-b, obtuvo ${rep2.segmentos[0].audioRel}`)
    assert.ok(rep2.segmentos[1].audioRel.endsWith('pc-sep-a.wav'), `clip-dos debió emparejar con pc-sep-a, obtuvo ${rep2.segmentos[1].audioRel}`)
    assert.ok(Math.abs(rep2.segmentos[0].offsetStartSeg - 3.400) < 0.005)
    assert.ok(Math.abs(rep2.segmentos[1].offsetStartSeg - 1.750) < 0.005)

    // 3. Escenario 3: Detección y compensación de clock-drift (+1200 ppm)
    const driftSync = await analizarSincronizacionAudio({
      clips: [join(grabDir, 'clip-drift.mp4')],
      audios: [join(grabDir, 'pc-drift.wav')]
    })
    assert.equal(driftSync.ok, true)
    const dr = driftSync.resultados[0]
    assert.ok(Math.abs(dr.offset_start_sec - 1.2) < 0.01, `Offset drift esperado ~1.2s, obtuvo ${dr.offset_start_sec}`)
    assert.ok(Math.abs(dr.drift_ppm - 1200) < 200, `Deriva esperada ~1200 ppm, obtuvo ${dr.drift_ppm} ppm`)

    // 4. Escenario 4: Solo videos sin audios externos -> conserva y limpia audio integrado de cada clip y los une
    const repSoloVid = await sincronizarMultiClip({
      dir: tmp,
      clips: ['fuentes/grabaciones/clip-a.mp4', 'fuentes/grabaciones/clip-b.mp4'],
      audios: [],
      formato: 'vertical',
      limpiarVoz: false
    })
    assert.equal(repSoloVid.ok, true)
    assert.equal(repSoloVid.modo, 'audio-integrado')
    assert.equal(repSoloVid.segmentos.length, 2)
    assert.ok(Math.abs(repSoloVid.duracionSeg - 10.0) < 0.15)

    // 5. Escenario 5: Rechazo explícito cuando ningún audio coincide (nunca adivina offset 0)
    await assert.rejects(
      () => sincronizarMultiClip({
        dir: tmp,
        clips: ['fuentes/grabaciones/clip-a.mp4'],
        audios: ['fuentes/grabaciones/pc-ajeno.wav'],
        formato: 'vertical',
        limpiarVoz: false,
        estricto: true
      }),
      /Ningún clip de video coincidió/i
    )
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
