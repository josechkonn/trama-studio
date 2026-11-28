import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  analizarCuentaYouTube,
  crearMotorYouTube,
  cruzarTikTokYYouTube,
  parseDuracionIso8601,
  sugerirProximoHorarioYouTube
} from '../resources/motor/creador/youtube.mjs'
import { buildCreadorRecomendacionPrompt } from '../resources/motor/creador/prompt.mjs'

test('parseDuracionIso8601 convierte duraciones ISO de YouTube a segundos', () => {
  assert.equal(parseDuracionIso8601('PT28S'), 28)
  assert.equal(parseDuracionIso8601('PT1M15S'), 75)
  assert.equal(parseDuracionIso8601('PT1H2M3S'), 3723)
  assert.equal(parseDuracionIso8601(''), 0)
})

test('analizarCuentaYouTube separa Shorts, Videos Largos y programados', () => {
  const videos = [
    { id: 's1', titulo: '3 atajos gratis para programar', esShort: true, privacidad: 'public', duracionSeg: 25, vistas: 2400, analytics: { porcentajeMedioVisto: 84, duracionMediaSeg: 21, suscriptoresGanados: 12 } },
    { id: 's2', titulo: 'NVIDIA GPUs gratis', esShort: true, privacidad: 'public', duracionSeg: 38, vistas: 1200, analytics: { porcentajeMedioVisto: 68, duracionMediaSeg: 26, suscriptoresGanados: 6 } },
    { id: 'l1', titulo: 'Guía completa de agentes de IA', esShort: false, privacidad: 'public', duracionSeg: 540, vistas: 950, analytics: { porcentajeMedioVisto: 42, duracionMediaSeg: 226, suscriptoresGanados: 9 } },
    { id: 'p1', titulo: 'Próximo Short programado', esShort: true, privacidad: 'private', publishAt: '2026-11-26T20:30:00.000Z', duracionSeg: 26, vistas: 0 }
  ]
  const ana = analizarCuentaYouTube(videos)
  assert.equal(ana.shorts.totalVideos, 2)
  assert.equal(ana.shorts.medianaVistas, 1800)
  assert.equal(ana.shorts.suscriptoresGanados, 18)
  assert.equal(ana.largos.totalVideos, 1)
  assert.equal(ana.largos.medianaVistas, 950)
  assert.equal(ana.totalProgramados, 1)
  assert.equal(ana.programados[0].id, 'p1')
})

test('cruzarTikTokYYouTube empareja el mismo video publicado en TikTok y YouTube Shorts', () => {
  const tt = [
    { titulo: 'Todos hablan de NVIDIA pero te regala GPUs gratis en la nube', vistas: 399, guardados: 18, compartidos: 7, duracionSeg: 41 },
    { titulo: 'Otro video exclusivo de TikTok', vistas: 200, guardados: 1, compartidos: 0, duracionSeg: 30 }
  ]
  const yt = [
    { id: 'yt1', titulo: 'NVIDIA te regala GPUs gratis en la nube #Shorts', esShort: true, vistas: 3200, duracionSeg: 41, analytics: { porcentajeMedioVisto: 81.5, suscriptoresGanados: 14 } }
  ]
  const cruces = cruzarTikTokYYouTube(tt, yt)
  assert.equal(cruces.length, 1)
  assert.equal(cruces[0].tiktok.vistas, 399)
  assert.equal(cruces[0].youtube.vistas, 3200)
  assert.equal(cruces[0].youtube.suscriptoresGanados, 14)
})

test('sugerirProximoHorarioYouTube respeta cadencia y devuelve formato datetime-local', () => {
  const res = sugerirProximoHorarioYouTube({ videos: [{ publicadoEn: new Date().toISOString() }] }, { horaLocal: 16, minutoLocal: 30, diasCadencia: 2 })
  assert.match(res.localInput, /^\d{4}-\d{2}-\d{2}T16:30$/)
  assert.ok(new Date(res.isoUtc).getTime() > Date.now() + 24 * 3600 * 1000)
})

test('motor YouTube guarda credenciales con permisos 600 y enmascara clientId', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-yt-'))
  const motor = crearMotorYouTube(dir)
  motor.guardarCredenciales({ clientId: '1234567890-abcdef.apps.googleusercontent.com', clientSecret: 'GOCSPX-secret-test' })
  const st = motor.estadoPublico()
  assert.equal(st.tieneCredenciales, true)
  assert.equal(st.conectado, false)
  assert.ok(st.clientIdMask.includes('…'))
  const modo = statSync(join(dir, 'credenciales', 'youtube.json')).mode & 0o777
  // Windows has no POSIX file modes (always 0o666); the app still calls chmod 600 where it exists.
  if (process.platform !== 'win32') assert.equal(modo, 0o600)
})

test('buildCreadorRecomendacionPrompt cruza TikTok + Shorts en 9:16 y prioriza YouTube Largo en 16:9', () => {
  const cuentaYouTube = {
    canal: { titulo: 'Academia Bitalier', handle: '@academiabitalier', suscriptores: 500 },
    analisis: {
      shorts: { totalVideos: 5, medianaVistas: 2200, porcentajeMedioVisto: 79, suscriptoresGanados: 20, topVideos: [{ titulo: 'Short Top', vistas: 4100, porcentajeMedioVisto: 88, suscriptoresGanados: 9 }] },
      largos: { totalVideos: 2, medianaVistas: 800, porcentajeMedioVisto: 45, suscriptoresGanados: 11, topVideos: [{ titulo: 'Largo Top', vistas: 1100, porcentajeMedioVisto: 49, suscriptoresGanados: 7 }] }
    },
    videos: [{ id: '1' }]
  }
  const pVert = buildCreadorRecomendacionPrompt({ instrucciones: 'i', topic: 't', style: 'motion-flujo', format: 'vertical', durationSeconds: 25, estadoCreador: {}, cuentaYouTube })
  assert.match(pVert, /Enfoque cruzado 9:16/)
  assert.match(pVert, /Short Top/)

  const pHoriz = buildCreadorRecomendacionPrompt({ instrucciones: 'i', topic: 't', style: 'explicativo-3d', format: 'horizontal', durationSeconds: 480, estadoCreador: {}, cuentaYouTube })
  assert.match(pHoriz, /Enfoque de formato 16:9/)
  assert.match(pHoriz, /Largo Top/)
})
