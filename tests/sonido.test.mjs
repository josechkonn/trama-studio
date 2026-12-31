import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { PERFILES, describirPerfil, instruccionesSonido } from '../resources/motor/sonido/perfiles.mjs'
import { validarPlan, colocar, sonidosKit, mezclarSonido, comprobarEfectos, pistaEfectos, resolverSonidos, envolvente } from '../resources/motor/sonido/motor.mjs'
import { ClienteAudioLibre, crearConfigSonidoLibre, mcpSonido } from '../resources/motor/sonido/catalogo-libre.mjs'
import { eventosFlujo, planEfectos } from '../resources/motor/flujo/montaje.mjs'

const SKILLS = fileURLToPath(new URL('../resources/skills/', import.meta.url))
const r3 = (v) => Math.round(v * 1000) / 1000
const FF = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg'
const ff = (...a) => execFileSync(FF, ['-nostdin', '-v', 'error', '-y', ...a])

function proyecto() {
  const dir = mkdtempSync(join(tmpdir(), 'trama-sonido-'))
  mkdirSync(join(dir, 'sonido', 'efectos'), { recursive: true })
  mkdirSync(join(dir, 'sonido', 'musica'), { recursive: true })
  return dir
}

test('cada perfil tiene música, efectos y cada evento apunta a una categoría que existe', () => {
  for (const [estilo, p] of Object.entries(PERFILES)) {
    assert.ok(p.musica.bajoVoz < p.musica.hueco, `${estilo}: la música debe subir en los huecos`)
    for (const [ev, cat] of Object.entries(p.eventos)) assert.ok(p.efectos[cat], `${estilo}: ${ev} → ${cat}`)
    for (const e of Object.values(p.efectos)) if (e.kit) assert.ok(existsSync(join(SKILLS, e.kit.estilo, 'sfx', e.kit.archivo)), `${estilo}: falta el kit ${e.kit.archivo}`)
    for (const e of Object.values(p.efectos)) for (const t of e.tomas || []) assert.ok(existsSync(join(SKILLS, t.estilo, 'sfx', t.archivo)), `${estilo}: falta la toma ${t.archivo}`)
    assert.match(describirPerfil(estilo), /MÚSICA/)
  }
})

test('el perfil de Cine trae dos tomas grabadas por categoría y ningún efecto de notificación', () => {
  const p = PERFILES['cine-director']
  for (const cat of ['whoosh', 'swish', 'golpe', 'ding']) {
    const e = p.efectos[cat]
    assert.equal(e.tomas.length, 2, `${cat}: dos tomas`)
    assert.equal(e.tomas[0].archivo, e.kit.archivo, `${cat}: el kit es la primera toma`)
    assert.ok(e.tomas.every((t) => t.estilo === e.kit.estilo && Number.isFinite(t.ganancia)), `${cat}: tomas del mismo estilo con nivel propio`)
  }
  // Las palabras clave suenan a toque táctil, nunca a campana de notificación.
  assert.match(p.efectos.ding.describe, /clic|t[áa]ctil/i)
  assert.doesNotMatch(p.efectos.ding.busqueda, /bell|notification/i)
})

test('resolver y colocar rotan las tomas del estilo midiendo el desfase propio de cada una', { timeout: 60000 }, async () => {
  const dir = proyecto()
  const skills = join(dir, 'skills')
  const sfx = join(skills, 'cine-director', 'sfx')
  mkdirSync(sfx, { recursive: true })
  // Tomas de prueba con el nombre que pide el perfil y un arranque distinto cada una.
  const toma = (nombre, adelanto) => ff('-f', 'lavfi', '-i', 'sine=f=900:d=0.4:sample_rate=48000', '-af', `adelay=${Math.round(adelanto * 1000)}|${Math.round(adelanto * 1000)},apad=pad_dur=0.2`, join(sfx, nombre))
  toma('air-flyby.wav', 0.05)
  toma('air-deep.wav', 0.3)
  const sonidos = await resolverSonidos('cine-director', null, { skillsDir: skills })
  const [t0, t1] = sonidos.whoosh.tomas
  assert.equal(sonidos.whoosh.tomas.length, 2)
  assert.ok(Math.abs(t0.offset - 0.05) < 0.03, `toma 1 medida ${t0.offset}`)
  assert.ok(Math.abs(t1.offset - 0.3) < 0.06, `toma 2 medida ${t1.offset}`)
  assert.ok(t1.offset - t0.offset > 0.2, `cada toma se mide aparte (${t0.offset} / ${t1.offset})`)
  assert.equal(sonidos.whoosh.offset, t0.offset)

  const eventos = [{ ancla: 1, tipo: 'transicion' }, { ancla: 1.05, tipo: 'transicion' }, { ancla: 2, tipo: 'transicion' }, { ancla: 3, tipo: 'transicion' }]
  const puestos = colocar(eventos, sonidos, 'cine-director')
  // El evento descartado por espaciado no gasta turno de rotación: suenan la toma 1, la 2 y otra vez la 1.
  assert.deepEqual(puestos.map((e) => e.archivo), [t0.archivo, t1.archivo, t0.archivo])
  assert.deepEqual(puestos.map((e) => e.t), [r3(1 - t0.offset), r3(2 - t1.offset), r3(3 - t0.offset)])
  assert.deepEqual(colocar(eventos, sonidos, 'cine-director'), puestos, 'la rotación es determinista')

  // El sonido elegido por la IA en el plan manda: una sola toma, sin rotación.
  const elegido = await resolverSonidos('cine-director', { efectos: { whoosh: { archivo: join(sfx, 'air-deep.wav') } } }, { skillsDir: skills })
  assert.equal(elegido.whoosh.origen, 'elegido')
  assert.equal(elegido.whoosh.tomas, undefined, 'lo elegido en el plan es una sola toma, sin variantes')
  assert.deepEqual(colocar([{ ancla: 2, tipo: 'transicion' }, { ancla: 3, tipo: 'transicion' }], elegido, 'cine-director').map((e) => e.archivo), [join(sfx, 'air-deep.wav'), join(sfx, 'air-deep.wav')])
})

test('una sola toma conserva la forma y el volumen exactos de siempre; el override del plan no rota', async () => {
  const sonidos = await resolverSonidos('motion-flujo', null, { skillsDir: SKILLS })
  assert.deepEqual(Object.keys(sonidos.pop).sort(), ['alinear', 'archivo', 'maxDur', 'medida', 'offset', 'origen', 'titulo', 'vol'])
  assert.equal(sonidos.pop.tomas, undefined)
  assert.deepEqual(Object.keys(sonidosKit('motion-flujo', SKILLS).pop).sort(), ['alinear', 'archivo', 'maxDur', 'offset', 'origen', 'vol'])
  // El volumen del perfil y el del propio evento pasan sin redondeo ni ganancia.
  const ev = colocar([{ ancla: 1, tipo: 'llegada', vol: 0.123456 }, { ancla: 2, tipo: 'pulso' }], sonidos, 'motion-flujo')
  assert.equal(ev[0].vol, 0.123456)
  assert.equal(ev[1].vol, PERFILES['motion-flujo'].efectos.pop.vol)
  const conPlan = await resolverSonidos('motion-flujo', { efectos: { pop: { archivo: join(SKILLS, 'video-flujo', 'sfx', 'pop.wav') } } }, { skillsDir: SKILLS })
  assert.equal(conPlan.pop.tomas, undefined)
  assert.equal(conPlan.pop.origen, 'elegido')
})

test('la rotación solo avanza con los eventos que suenan y aplica la ganancia de su toma', () => {
  const sonidos = {
    whoosh: {
      archivo: '/a.wav', origen: 'kit', offset: 0.5, vol: 0.5, alinear: 'pico', maxDur: 1.5,
      tomas: [{ archivo: '/a.wav', offset: 0.5, ganancia: 1 }, { archivo: '/b.wav', offset: 0.1, ganancia: 0.6 }]
    }
  }
  const ev = colocar([{ ancla: 0.2, tipo: 'transicion' }, { ancla: 1, tipo: 'transicion' }, { ancla: 2, tipo: 'transicion' }, { ancla: 3, tipo: 'transicion' }], sonidos, 'cine-director')
  // El primer evento cae antes de cero: no suena y no gasta turno de rotación.
  assert.deepEqual(ev.map((e) => [e.archivo, e.t]), [['/a.wav', 0.5], ['/b.wav', 1.9], ['/a.wav', 2.5]])
  assert.deepEqual(ev.map((e) => e.vol), [0.5, 0.3, 0.5])
})

test('el camino síncrono del kit expone las mismas tomas sin medir el disco', () => {
  const s = sonidosKit('cine-director', SKILLS)
  assert.deepEqual(Object.keys(s).sort(), ['ding', 'golpe', 'swish', 'whoosh'])
  for (const cat of Object.keys(s)) {
    assert.equal(s[cat].tomas.length, 2, cat)
    assert.equal(s[cat].tomas[0].archivo, s[cat].archivo)
    assert.equal(s[cat].origen, 'kit')
  }
})

test('la comprobación acepta cualquier toma de la categoría y las mantiene en su cuadro', { timeout: 120000 }, async () => {
  const dir = proyecto()
  const skills = join(dir, 'skills')
  const sfx = join(skills, 'cine-director', 'sfx')
  mkdirSync(sfx, { recursive: true })
  const toma = (nombre, adelanto) => ff('-f', 'lavfi', '-i', 'sine=f=900:d=0.4:sample_rate=48000', '-af', `adelay=${Math.round(adelanto * 1000)}|${Math.round(adelanto * 1000)},apad=pad_dur=0.2`, join(sfx, nombre))
  toma('air-flyby.wav', 0.05)
  toma('air-deep.wav', 0.3)
  const sonidos = await resolverSonidos('cine-director', null, { skillsDir: skills })
  const eventos = colocar([{ ancla: 1, tipo: 'transicion' }, { ancla: 2, tipo: 'transicion' }], sonidos, 'cine-director')
  assert.equal(eventos.length, 2)
  const pista = join(dir, 'efectos.wav')
  await pistaEfectos(eventos, 4, pista, { sonidos })
  const r = await comprobarEfectos({ eventos, sonidos, pista, estilo: 'cine-director' })
  assert.deepEqual(r.errores, [])
  assert.equal(r.enSuCuadro, 2)
})

test('el plan exige decidir la música con motivo y rechaza categorías y archivos que no existen', () => {
  const dir = proyecto()
  writeFileSync(join(dir, 'sonido', 'efectos', 'w.wav'), '')
  let r = validarPlan({ efectos: { rugido: { archivo: 'sonido/efectos/w.wav' } } }, 'motion-flujo', dir)
  assert.ok(r.errores.some((e) => e.includes('musica.usar')))
  assert.ok(r.errores.some((e) => e.includes('motivo')))
  assert.ok(r.errores.some((e) => e.includes('«rugido» no existe')))
  r = validarPlan({ musica: { usar: true, motivo: 'energía', archivo: 'sonido/musica/no.mp3' } }, 'motion-flujo', dir)
  assert.ok(r.errores.some((e) => e.includes('no existe')))
  r = validarPlan({ musica: { usar: false, motivo: 'tema serio' }, efectos: { whoosh: { archivo: 'sonido/efectos/w.wav' } } }, 'motion-flujo', dir)
  assert.deepEqual(r.errores, [])
  assert.ok(r.avisos.some((a) => a.includes('suele llevar música')))
  r = validarPlan({ musica: { usar: false, motivo: 'x' }, efectos: { whoosh: { archivo: '/etc/hosts.wav' } } }, 'motion-flujo', dir)
  assert.ok(r.errores.length)
})

test('el motor de Flujo pone cada sonido en su evento, con el desfase del kit (igual que antes)', () => {
  const sfx = join(SKILLS, 'video-flujo', 'sfx')
  const escenas = [
    { fin: 2, transicion: { tipo: 'zoom', dura: 0.7 }, elementos: [{ entra: { t: 0.2, como: 'escala' }, acciones: [] }] },
    { fin: 4, transicion: { tipo: 'barrido', dura: 0.3 }, elementos: [] },
    { fin: 6, elementos: [] }
  ]
  const ev = planEfectos({ escenas }, sfx)
  const w = ev.find((e) => e.categoria === 'whoosh')
  assert.equal(w.ancla, 2); assert.equal(w.t, 1.5)
  assert.equal(ev.find((e) => e.categoria === 'swish').t, 3.76)
  assert.equal(ev.find((e) => e.categoria === 'pop').t, 0.2)
  assert.deepEqual(eventosFlujo({ escenas }).map((e) => e.tipo), ['transicion-organica', 'llegada', 'barrido'])
})

test('colocar usa el sonido elegido de su categoría y compensa cuánto tarda en sonar', () => {
  const sonidos = { pop: { archivo: '/p.wav', offset: 0.3, vol: 0.3 }, golpe: { archivo: '/g.wav', offset: 0, vol: 0.7 } }
  const ev = colocar([{ ancla: 1, tipo: 'llegada' }, { ancla: 2, tipo: 'corte' }, { ancla: 3, tipo: 'barrido' }], sonidos, 'motion-flujo')
  assert.deepEqual(ev.map((e) => [e.categoria, e.t]), [['pop', 0.7], ['golpe', 2]])
})

test('la envolvente baja con la voz, aguanta los huecos cortos y sube en los largos', () => {
  const perfil = { musica: { ...PERFILES['motion-flujo'].musica, entrada: 0, salida: 0 } }
  const n = 600 // 6 s
  const activa = new Uint8Array(n)
  activa.fill(1, 100, 200)   // voz 1-2 s
  activa.fill(1, 230, 300)   // hueco corto de 0,3 s → sigue abajo
  activa.fill(1, 450, 550)   // hueco largo 3-4,5 s → sube
  const { dB } = envolvente({ activa, n, gBase: -20, perfil })
  assert.equal(dB[150], -20)
  assert.equal(dB[215], -20)
  assert.ok(Math.abs(dB[400] - (-20 + 9)) < 0.01, `hueco ${dB[400]}`)
  assert.equal(dB[449], -20, 'ya bajó antes de que entre la voz')
})

test('la mezcla real: efectos en su cuadro, el sonido que toca y la música bajo la voz', { timeout: 120000 }, async () => {
  const dir = proyecto()
  const trabajo = join(dir, 'trabajo'); mkdirSync(trabajo)
  const voz = join(dir, 'voz.wav')
  ff('-f', 'lavfi', '-i', 'sine=f=180:d=8:sample_rate=48000', '-af', "volume='if(between(t,0.5,2.5)+between(t,5,7.5),0.6,0)':eval=frame", voz)
  const musica = join(dir, 'sonido', 'musica', 'cama.wav')
  ff('-f', 'lavfi', '-i', 'anoisesrc=d=8:c=pink:a=0.25:r=48000', musica)
  const pop = join(dir, 'sonido', 'efectos', 'pop-lento.wav')
  ff('-f', 'lavfi', '-i', 'sine=f=1200:d=0.08:sample_rate=48000', '-af', 'adelay=300|300,apad=pad_dur=0.1', pop)
  const video = join(dir, 'video.mp4')
  ff('-f', 'lavfi', '-i', 'color=c=black:s=160x90:d=8:r=30', '-c:v', 'mpeg4', video)
  writeFileSync(join(dir, 'sonido', 'plan.json'), JSON.stringify({ musica: { usar: true, motivo: 'motion graphics con energía', archivo: 'sonido/musica/cama.wav', titulo: 'Cama' }, efectos: { pop: { archivo: 'sonido/efectos/pop-lento.wav', titulo: 'Pop' } } }))
  const eventos = [{ ancla: 1.0, tipo: 'llegada' }, { ancla: 3.5, tipo: 'transicion-organica' }, { ancla: 6.2, tipo: 'corte' }]
  const inf = await mezclarSonido({ estilo: 'motion-flujo', proyecto: dir, skillsDir: SKILLS, soloVideo: video, voz, eventos, total: 8, trabajo, salida: join(trabajo, 'crudo.mov') })
  assert.deepEqual(inf.errores, [], inf.errores.join('\n'))
  assert.equal(inf.efectos.pop.origen, 'elegido')
  assert.ok(Math.abs(inf.efectos.pop.desfase - 0.3) < 0.01, `desfase medido ${inf.efectos.pop.desfase}`)
  assert.equal(inf.medidos, 3); assert.equal(inf.enSuCuadro, 3)
  assert.ok(Math.abs(inf.musica.bajoVoz - PERFILES['motion-flujo'].musica.bajoVoz) <= 2, `bajo la voz ${inf.musica.bajoVoz}`)
  assert.ok(Math.abs(inf.musica.subidaEnHuecos - 9) <= 1.5, `subida ${inf.musica.subidaEnHuecos}`)
  assert.ok(existsSync(join(trabajo, 'crudo.mov')) && existsSync(join(trabajo, 'sonido-informe.json')))
})

test('la comprobación detecta un efecto fuera de su cuadro y uno que no es el que toca', { timeout: 60000 }, async () => {
  const dir = proyecto()
  const pop = join(dir, 'sonido', 'efectos', 'pop-lento.wav')
  ff('-f', 'lavfi', '-i', 'sine=f=1200:d=0.08:sample_rate=48000', '-af', 'adelay=300|300,apad=pad_dur=0.1', pop)
  const plan = validarPlan({ musica: { usar: false, motivo: 'x' }, efectos: { pop: { archivo: pop } } }, 'motion-flujo', dir).plan
  const sonidos = await resolverSonidos('motion-flujo', plan, { skillsDir: SKILLS })
  sonidos.pop.offset = 0 // como si nadie hubiera medido el silencio del principio
  const ev = colocar([{ ancla: 1, tipo: 'llegada' }], sonidos, 'motion-flujo')
  ev.push({ t: 2.99, ancla: 3, tipo: 'corte', categoria: 'pop', archivo: pop, vol: 0.3 })
  const pista = join(dir, 'efectos.wav')
  await pistaEfectos(ev, 4, pista, { sonidos })
  const r = await comprobarEfectos({ eventos: ev, sonidos, pista, estilo: 'motion-flujo' })
  assert.ok(r.errores.some((e) => /llegada .*tarde por 3\d\d ms/.test(e)), r.errores.join('\n'))
  assert.ok(r.errores.some((e) => e.includes('le toca «golpe»')), r.errores.join('\n'))
})

test('cliente de audio libre (Openverse): busca música y efectos CC0 con respaldo automático', async () => {
  const urls = []
  const fetchImpl = async (url) => {
    urls.push(url)
    if (url.includes('whoosh')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          result_count: 1,
          results: [{
            id: 'sfx-1',
            title: 'Deep Whoosh',
            creator: 'Kinoton',
            source: 'freesound',
            license: 'cc0',
            url: 'https://cdn.freesound.org/previews/351/351256-hq.mp3',
            duration: 1200,
            filetype: 'mp3',
            tags: [{ name: 'whoosh' }]
          }]
        })
      }
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        result_count: 1,
        results: [{
          id: 'mus-1',
          title: 'Ambient Chill',
          creator: 'Jazyus',
          source: 'jamendo',
          license: 'by',
          url: 'https://prod-1.storage.jamendo.com/?trackid=1091301&format=mp32',
          duration: 125000,
          filetype: 'mp32'
        }]
      })
    }
  }
  const c = new ClienteAudioLibre({ fetchImpl })
  const sfx = await c.buscarEfectos('whoosh')
  assert.equal(sfx.resultados.length, 1)
  assert.equal(sfx.resultados[0].licencia, 'CC0')
  assert.equal(sfx.resultados[0].duracionSeg, 1.2)
  assert.ok(urls[0].includes('license=cc0%2Cpdm'))

  const mus = await c.buscarMusica('ambient')
  assert.equal(mus.resultados.length, 1)
  assert.equal(mus.resultados[0].fuente, 'jamendo')
  assert.equal(mus.resultados[0].duracionSeg, 125)
})

test('la configuración de biblioteca libre viene activa por defecto, permite pausar y cambiar licencia', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-sonido-cfg-'))
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ result_count: 2, results: [{ id: '1', title: 'Track', url: 'https://example.com/a.mp3', license: 'cc0' }] })
  })
  const cfg = crearConfigSonidoLibre(dir, { fetchImpl })
  assert.equal(cfg.activo(), true)
  assert.equal(cfg.licenciaActual(), 'comercial')
  const verificado = await cfg.verificar()
  assert.equal(verificado.conectada, true)
  assert.ok(verificado.verificada > 0)
  await cfg.cambiarLicencia('cc0')
  assert.equal(cfg.licenciaActual(), 'cc0')
  await cfg.activar(false)
  assert.equal(cfg.activo(), false)
  const [mcp] = mcpSonido({ proyecto: dir, estilo: 'motion-flujo', libreActivo: true, licencia: 'cc0' })
  assert.equal(mcp.env.TRAMA_SONIDO_LIBRE, '1')
  assert.equal(mcp.env.TRAMA_SONIDO_LICENCIA, 'cc0')
})

test('el MCP sonido-trama habla por stdio: expone búsqueda libre sin copyright y guarda plan', { timeout: 30000 }, async () => {
  const dir = proyecto()
  const [m] = mcpSonido({ proyecto: dir, estilo: 'tutorial-web', libreActivo: true, licencia: 'comercial' })
  const p = spawn(m.command, m.args, { env: { ...process.env, ...m.env } })
  const respuestas = new Map()
  let buf = ''
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const j = JSON.parse(l); respuestas.set(j.id, j) } catch {} } })
  const pedir = (id, method, params = {}) => new Promise((ok) => { p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); const t = setInterval(() => { if (respuestas.has(id)) { clearInterval(t); ok(respuestas.get(id)) } }, 20) })
  try {
    await pedir(1, 'initialize')
    const lista = (await pedir(2, 'tools/list')).result.tools.map((t) => t.name)
    assert.deepEqual(lista, ['perfil_sonoro', 'guardar_audio', 'medir_audio', 'escribir_plan_sonido', 'buscar_musica', 'buscar_efectos', 'descargar_sonido'])
    const perfil = (await pedir(3, 'tools/call', { name: 'perfil_sonoro', arguments: {} })).result.content[0].text
    assert.match(perfil, /Tutorial web/)
    assert.match(perfil, /Openverse/)
    const malo = (await pedir(4, 'tools/call', { name: 'escribir_plan_sonido', arguments: { plan: { musica: { usar: true, motivo: 'x' } } } })).result.content[0].text
    assert.match(malo, /NO guardado/)
    const bien = (await pedir(5, 'tools/call', { name: 'escribir_plan_sonido', arguments: { plan: { musica: { usar: false, motivo: 'tutorial largo, sin distracciones' } } } })).result.content[0].text
    assert.match(bien, /Plan de sonido guardado/)
    assert.equal(JSON.parse(readFileSync(join(dir, 'sonido', 'plan.json'), 'utf8')).musica.usar, false)
  } finally { p.kill() }
})

test('sonidosKit encuentra el kit de cada estilo', () => {
  assert.ok(sonidosKit('tutorial-web', SKILLS).clic)
  assert.equal(Object.keys(sonidosKit('motion-flujo', SKILLS)).length, 5)
})

test('el prompt de sonido refleja biblioteca libre activa/pausada y quién mezcla', async () => {
  const { instruccionesSonido } = await import('../resources/motor/sonido/perfiles.mjs')
  assert.match(instruccionesSonido('motion-flujo', { catalogoLibre: true }), /buscar_musica[\s\S]*buscar_efectos[\s\S]*descargar_sonido[\s\S]*COMPRUEBA/)
  assert.match(instruccionesSonido('tutorial-web', { catalogoLibre: false }), /en pausa/)
  assert.match(instruccionesSonido('video-propio', { catalogoLibre: true }), /mezcla en su skill/)
  assert.equal(instruccionesSonido('no-existe'), '')
})

test('el prompt de Cine dirige una lista de cues escasa sobre la paleta grabada del estilo', () => {
  const prompt = instruccionesSonido('cine-director', { catalogoLibre: true })
  // La paleta ya está grabada en el estilo: no se descargan efectos.
  assert.match(prompt, /paleta/i)
  assert.doesNotMatch(prompt, /buscar_efectos/)
  // La música sí se busca y se guarda con el plan de siempre.
  assert.match(prompt, /buscar_musica[\s\S]*escribir_plan_sonido/)
  // El archivo de cues se escribe sobre la línea de tiempo final, con motivo, y es escaso.
  assert.match(prompt, /sonido\/eventos\.json/)
  assert.match(prompt, /l[íi]nea de tiempo final/)
  assert.match(prompt, /motivo/)
  assert.match(prompt, /escas|pocos|no .*cada corte/i)
  assert.match(prompt, /lista vac[íi]a|\[\]/i)
  // Nadie le pide a la IA que se calle los tiempos ni que escriba cues a ciegas: el cue lleva su segundo.
  assert.doesNotMatch(prompt, /No pongas tiempos de efectos/)
  // Sin archivo el motor decide solo; con [] el silencio es una decisión.
  assert.match(prompt, /no escribes [\s\S]*?el motor decide solo/i)
  assert.match(prompt, /lista vac[íi]a \(\[\]\)[\s\S]*?silencio a prop[óo]sito/i)
  // Un solo override por categoría, con la misma fuente en todos sus cues.
  assert.match(prompt, /Foley con su licencia/i)
  assert.match(prompt, /misma fuente para todos sus cues/i)
})

test('el prompt de Cine no manda a la biblioteca de música cuando está en pausa', () => {
  const prompt = instruccionesSonido('cine-director', { catalogoLibre: false })
  assert.match(prompt, /en pausa/)
  assert.doesNotMatch(prompt, /buscar_musica|descargar_sonido/)
  assert.match(prompt, /escribir_plan_sonido/)
  assert.match(prompt, /sonido\/eventos\.json/)
})

test('PERFILES solo expone estilos activos de TRAMA Studio', () => {
  const ids = Object.keys(PERFILES).sort()
  assert.deepEqual(ids, ['cine-director', 'cine-secuencia', 'explicativo-3d', 'motion-flujo', 'tutorial-web', 'video-propio'])
})

test('montage music follows narrative beats, yields to dialogue and returns smoothly', async () => {
  const { dirigirMusica } = await import('../resources/motor/montaje-material/direccion-musical.mjs')
  const planos = [
    { locucion: 'Al principio' }, { locucion: 'Hasta que vi el problema' },
    { audio: 'escena' }, { locucion: 'Ahora funciona' }, { locucion: '¿Qué opinas?' }
  ].map((p,i) => ({ ...p, numero:i+1, inicio:i*2, duracion:2 }))
  const direccion = dirigirMusica(planos)
  const perfil = { musica:{ ...PERFILES['cine-director'].musica, entrada:0, salida:0 } }
  const opciones = { activa:new Uint8Array(1000).fill(1), n:1000, gBase:0, perfil }
  const { lineal } = envolvente({ ...opciones, direccion })
  assert.ok(lineal[100] > lineal[300])
  assert.ok(lineal[500] > 0.5 && lineal[500] < lineal[100], 'keep the bed under direct sound')
  const final = dirigirMusica([{locucion:'Apertura'}, {audio:'escena',dialogoEscena:'¿Se nota?'}])
  assert.ok(final[1].nivel >= 0.85, 'do not cut the song on the last question')
  assert.ok(lineal[700] > lineal[300] && lineal[700] > lineal[900])
  assert.ok(lineal[700] <= 1)
  assert.ok(lineal.every((x,i) => !i || Math.abs(x-lineal[i-1]) < 0.08))
  assert.equal(envolvente(opciones).lineal[500], 1)
})

test('every built-in sound named by a profile ships with the app', async () => {
  const { existsSync } = await import('node:fs');
  const { PERFILES: perfiles } = await import('../resources/motor/sonido/perfiles.mjs');
  for (const [id, perfil] of Object.entries(perfiles)) {
    for (const [nombre, e] of Object.entries(perfil.efectos || {})) {
      for (const k of [e.kit, ...(e.tomas || [])].filter(Boolean)) {
        assert.ok(existsSync(new URL(`../resources/skills/${k.estilo}/sfx/${k.archivo}`, import.meta.url)), `${id}.${nombre}: ${k.estilo}/${k.archivo}`);
      }
    }
  }
});
