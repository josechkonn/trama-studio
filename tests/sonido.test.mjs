import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { PERFILES, describirPerfil } from '../resources/motor/sonido/perfiles.mjs'
import { validarPlan, colocar, sonidosKit, mezclarSonido, comprobarEfectos, pistaEfectos, resolverSonidos, envolvente } from '../resources/motor/sonido/motor.mjs'
import { ClienteEpidemic, leerSse, crearCuentaEpidemic, mcpSonido } from '../resources/motor/sonido/epidemic.mjs'
import { extraerAudio, argumentosDescarga } from '../resources/motor/sonido/sonido-mcp.mjs'
import { eventosFlujo, planEfectos } from '../resources/motor/flujo/montaje.mjs'

const SKILLS = fileURLToPath(new URL('../resources/skills/', import.meta.url))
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
    assert.match(describirPerfil(estilo), /MÚSICA/)
  }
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

test('cliente de Epidemic Sound: sesión, SSE, Bearer y 401 claro', async () => {
  const vistos = []
  const fetchImpl = async (url, { headers, body }) => {
    const m = JSON.parse(body)
    vistos.push({ auth: headers.Authorization, sid: headers['Mcp-Session-Id'], method: m.method })
    const h = new Map([['content-type', 'text/event-stream'], ['mcp-session-id', 'S1']])
    const res = m.method === 'tools/list' ? { tools: [{ name: 'SearchRecordings' }, { name: 'DownloadRecording' }] } : {}
    return { ok: true, status: m.id ? 200 : 202, headers: { get: (k) => h.get(k) }, text: async () => `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: m.id, result: res })}\n\n` }
  }
  const c = new ClienteEpidemic('k'.repeat(20), { fetchImpl })
  assert.deepEqual((await c.herramientas()).map((t) => t.name), ['SearchRecordings', 'DownloadRecording'])
  assert.equal(vistos[0].auth, `Bearer ${'k'.repeat(20)}`)
  assert.equal(vistos.at(-1).sid, 'S1')
  const malo = new ClienteEpidemic('x'.repeat(20), { fetchImpl: async () => ({ ok: false, status: 401, headers: { get: () => null }, text: async () => '' }) })
  await assert.rejects(malo.herramientas(), /rechazó la clave/)
  assert.equal(leerSse('data: {"jsonrpc":"2.0","id":7,"result":{"a":1}}\n\n', 7).result.a, 1)
})

test('la cuenta se guarda con permisos 600, se enmascara y alimenta el MCP', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-cuenta-'))
  const fetchImpl = async (url, { body }) => { const m = JSON.parse(body); return { ok: true, status: 200, headers: { get: (k) => (k === 'content-type' ? 'application/json' : null) }, text: async () => JSON.stringify({ jsonrpc: '2.0', id: m.id, result: m.method === 'tools/list' ? { tools: [{ name: 'SearchSoundEffects' }] } : {} }) } }
  const cuenta = crearCuentaEpidemic(dir, { fetchImpl })
  await assert.rejects(cuenta.guardar('corta'), /no parece/)
  const clave = 'esk_' + 'a'.repeat(30) + 'Z9'
  const e = await cuenta.guardar(clave)
  assert.equal(e.conectada, true); assert.ok(!JSON.stringify(e).includes(clave)); assert.deepEqual(e.herramientas, ['SearchSoundEffects'])
  assert.equal((execFileSync('stat', ['-f', '%Lp', cuenta.archivo]) + '').trim(), '600')
  assert.equal(cuenta.clave(), clave)
  await cuenta.activar(false)
  assert.equal(cuenta.clave(), null)
  const [mcp] = mcpSonido({ proyecto: dir, estilo: 'motion-flujo', apiKey: clave })
  assert.equal(mcp.env.EPIDEMIC_SOUND_MCP_API_KEY, clave); assert.ok(!mcp.args.join(' ').includes(clave))
})

test('descargas de Epidemic: id y formato desde el esquema, audio por URL o incrustado', () => {
  assert.deepEqual(argumentosDescarga({ properties: { soundEffectId: { type: 'string' }, format: { enum: ['MP3', 'WAV'] } }, required: ['soundEffectId'] }, { id: 'a1', tipo: 'efecto' }), { soundEffectId: 'a1', format: 'WAV' })
  assert.deepEqual(argumentosDescarga({ properties: { recordingId: {} } }, { id: 'r', tipo: 'musica' }), { recordingId: 'r' })
  assert.equal(extraerAudio({ content: [{ type: 'text', text: JSON.stringify({ track: { url: 'https://cdn.example.com/t.mp3?sig=1' } }) }] }).url, 'https://cdn.example.com/t.mp3?sig=1')
  assert.equal(extraerAudio({ content: [{ type: 'text', text: 'Download: https://audio.example.com/x' }] }).url, 'https://audio.example.com/x')
  assert.equal(extraerAudio({ content: [{ type: 'audio', data: 'AAAA', mimeType: 'audio/wav' }] }).incrustado.mime, 'audio/wav')
})

test('el MCP sonido-trama habla por stdio: perfil, plan y sin clave no ofrece Epidemic', { timeout: 30000 }, async () => {
  const dir = proyecto()
  const [m] = mcpSonido({ proyecto: dir, estilo: 'tutorial-web' })
  const p = spawn(m.command, m.args, { env: { ...process.env, ...m.env } })
  const respuestas = new Map()
  let buf = ''
  p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const j = JSON.parse(l); respuestas.set(j.id, j) } catch {} } })
  const pedir = (id, method, params = {}) => new Promise((ok) => { p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); const t = setInterval(() => { if (respuestas.has(id)) { clearInterval(t); ok(respuestas.get(id)) } }, 20) })
  try {
    await pedir(1, 'initialize')
    const lista = (await pedir(2, 'tools/list')).result.tools.map((t) => t.name)
    assert.deepEqual(lista, ['perfil_sonoro', 'traer_de_epidemic', 'guardar_audio', 'medir_audio', 'escribir_plan_sonido'])
    const perfil = (await pedir(3, 'tools/call', { name: 'perfil_sonoro', arguments: {} })).result.content[0].text
    assert.match(perfil, /Tutorial web/); assert.match(perfil, /no conectado/)
    const malo = (await pedir(4, 'tools/call', { name: 'escribir_plan_sonido', arguments: { plan: { musica: { usar: true, motivo: 'x' } } } })).result.content[0].text
    assert.match(malo, /NO guardado/)
    const bien = (await pedir(5, 'tools/call', { name: 'escribir_plan_sonido', arguments: { plan: { musica: { usar: false, motivo: 'tutorial largo, sin distracciones' } } } })).result.content[0].text
    assert.match(bien, /Plan de sonido guardado/)
    assert.equal(JSON.parse(readFileSync(join(dir, 'sonido', 'plan.json'), 'utf8')).musica.usar, false)
    const sinClave = (await pedir(6, 'tools/call', { name: 'traer_de_epidemic', arguments: { tipo: 'musica', id: '1', nombre: 'x' } })).result
    assert.equal(sinClave.isError, true)
  } finally { p.kill() }
})

test('sonidosKit encuentra el kit de cada estilo', () => {
  assert.ok(sonidosKit('tutorial-web', SKILLS).clic)
  assert.equal(Object.keys(sonidosKit('motion-flujo', SKILLS)).length, 5)
})

test('el prompt de sonido cambia con Epidemic conectado y con quién mezcla', async () => {
  const { instruccionesSonido } = await import('../resources/motor/sonido/perfiles.mjs')
  assert.match(instruccionesSonido('motion-flujo', { epidemic: true }), /SearchRecordings[\s\S]*traer_de_epidemic[\s\S]*COMPRUEBA/)
  assert.match(instruccionesSonido('tutorial-web'), /no está conectado/)
  assert.match(instruccionesSonido('documental-ev1', { epidemic: true }), /mezcla en su skill/)
  assert.equal(instruccionesSonido('no-existe'), '')
})
