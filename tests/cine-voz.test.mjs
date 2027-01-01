import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { comprobarVoz, parteOida, tonoDeVoz } from '../resources/motor/cine/comprobar-voz.mjs'
import { crearManejadorCine } from '../resources/motor/cine/mcp.mjs'
import { crearCine, estadoDeCine, promptDe } from '../resources/motor/cine/montaje.mjs'
import { buildCinePrompt, buildEdicionCinePrompt } from '../resources/motor/cine/prompt.mjs'
import { pasosDe, pendientesDe, revisarSecuencia } from '../resources/motor/cine/secuencia.mjs'
import { colocarVoces, cortesDeToma, decirVoces, subtitulosDeVoz, vocesEnGuion } from '../resources/motor/cine/voz.mjs'
import { resolverBinario } from '../resources/motor/plataforma.mjs'

const ff = (...a) => execFileSync(resolverBinario('ffmpeg'), ['-v', 'error', '-y', ...a])
const base = {
  look: 'film', reparto: 'a man', musica: 'ninguna', claves: ['k1', 'k2'].map((id) => ({ id, descripcion: id })),
  tomas: [{ id: 'T1', desde: 'k1', tramos: [{ id: 'a', segundos: 3, prompt: 'one' }] }, { id: 'T2', desde: 'k2', tramos: [{ id: 'b', segundos: 3, prompt: 'two' }] }]
}
const con = (voces, mas = {}) => ({ ...base, voces, ...mas })
const off = { tramo: 'a', en: 1, texto: '¿Sigues aquí?' }
const camara = { tramo: 'b', en: 0.5, quien: 'camara', texto: 'Ya volví.', voz: 'the old man' }

test('a silent film stays valid and costs the same as before', () => {
  assert.deepEqual(revisarSecuencia(base).errores, [])
  assert.deepEqual(revisarSecuencia(con([])).errores, [])
  assert.deepEqual(pendientesDe(con([])).map((p) => p.firma), pendientesDe(base).map((p) => p.firma))
  assert.match(promptDe(base, pasosDe(base)[0]), /no voices/)
})

test('a voice over the picture is free; a line on camera remakes only its clip and goes in its prompt', () => {
  const firmas = (p) => pendientesDe(p).map((x) => x.firma)
  assert.deepEqual(firmas(con([off])), firmas(base))
  assert.equal(firmas(con([camara]))[0], firmas(base)[0]); assert.notEqual(firmas(con([camara]))[1], firmas(base)[1])
  const p = con([camara]), dicho = promptDe(p, pasosDe(p)[1])
  assert.match(dicho, /the old man says on camera.*"Ya volví\."/); assert.doesNotMatch(dicho, /no voices/)
})

test('lines that are misplaced or do not fit are said before spending', () => {
  const error = (voces, mas) => revisarSecuencia(con(voces, mas)).errores.join()
  assert.match(error([{ ...off, tramo: 'zz' }]), /mal puesta/)
  assert.match(error([{ ...off, texto: ' ' }]), /mal puesta/)
  assert.match(error([{ ...off, quien: 'nadie' }]), /mal puesta/)
  assert.match(error([{ ...off, texto: 'palabra '.repeat(40) }]), /no caben/)
  assert.match(error([{ ...camara, texto: 'palabra '.repeat(12) }]), /no cabe en el tramo b/)
  assert.match(error('hola'), /es una lista/)
  assert.match(error([], { subtitulos: 'si' }), /subtitulos/)
})

test('lines wait for each other, end before the film does, and hurry only a little', () => {
  const r = colocarVoces([{ t: 0.5, dura: 2 }, { t: 1, dura: 2 }], 6)
  assert.ok(r[1].t >= r[0].t + r[0].dura); assert.equal(r[0].prisa, 1)
  const tarde = colocarVoces([{ t: 5.5, dura: 2 }], 6)[0]
  assert.ok(tarde.t + tarde.dura <= 5.71)
  assert.equal(colocarVoces([{ t: 0, dura: 9 }], 6), null)
})

test('captions carry every word once, in order', () => {
  const texto = 'Les dije que volvía en cinco minutos y crecí'
  const ass = subtitulosDeVoz([{ texto, t: 1, dura: 3 }], { ancho: 1080, alto: 1920 })
  assert.equal([...ass.matchAll(/^Dialogue:.*\}(.*)$/gm)].map((m) => m[1]).join(' '), texto)
  assert.match(subtitulosDeVoz([{ texto: '¿Siguen aquí? Les dije que ya volvía.', t: 0, dura: 3 }], { ancho: 1080, alto: 1920 }), /\}¿Siguen aquí\?\n/)
  assert.match(ass, /0:00:01\.00/); assert.match(ass, /0:00:04\.00/)
})

test('the script of the studio shows the words of the sequence', () => {
  const guion = { duracionEstimada: 6, escenas: [{ numero: 1, locucion: '' }, { numero: 2, locucion: 'vieja' }] }
  const r = vocesEnGuion(guion, con([off, camara]))
  assert.deepEqual(r.escenas.map((e) => e.locucion), ['¿Sigues aquí?', 'Ya volví.']); assert.equal(r.palabrasTotales, 4)
  assert.equal(vocesEnGuion(guion, base).palabrasTotales, 0)
})

test('the AI decides on the voice, keeps the one of the approved idea, and the check reminds it', async (t) => {
  const datos = { instrucciones: '', direccionIA: '', skillPath: 'x', topic: 'x', format: 'vertical', durationSeconds: 15, cwd: '/no' }
  assert.doesNotMatch(buildCinePrompt(datos), /SIN locución|no hay voz/); assert.match(buildCinePrompt(datos), /idea aprobada llevan voz.*LLEVA voz/)
  assert.match(buildEdicionCinePrompt({ instrucciones: '', skillPath: 'x', notas: ['ponle voz'] }), /añade «voces» en off sin tocar los clips/)
  const dir = proyecto(t, base), revisar = () => crearManejadorCine({ url: '', proyecto: dir }).call('revisar_secuencia')
  assert.match(await revisar(), /falta decidirla/)
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify(con([off])))
  assert.match(await revisar(), /Voz: 1\.0 s «¿Sigues aquí\?»/)
})

function proyecto(t, plan) {
  const dir = mkdtempSync(join(tmpdir(), 'cine-voz-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'cine', 'claves'), { recursive: true }); mkdirSync(join(dir, 'recursos'), { recursive: true })
  writeFileSync(join(dir, 'cine', 'secuencia.json'), JSON.stringify(plan))
  for (const k of ['k1', 'k2']) ff('-f', 'lavfi', '-i', 'testsrc2=s=320x180', '-frames:v', '1', join(dir, 'cine', 'claves', `${k}.png`))
  return dir
}

test('a film with a voice: spoken once, before spending, heard at its second, and with captions', { timeout: 300_000 }, async (t) => {
  const plan = con([off]), dir = proyecto(t, plan), salida = join(dir, 'video con espacio'), dichos = []
  const cine = crearCine({
    dirFor: () => salida, motorDir: resolve('resources/motor'),
    sintetizarVoz: async (p) => { dichos.push(p); ff('-f', 'lavfi', '-t', '1', '-i', 'sine=f=900', '-af', 'adelay=700,apad=pad_dur=0.7', p.salida); return { audioPath: p.salida } }
  })
  const pedir = (creditosAprobados) => cine.prepare({ projectId: 'x', researchPath: dir, format: 'vertical', creditosAprobados, vozCine: { selectedVoice: 'Kore' } })
  const { necesitaAprobacion } = await pedir()
  assert.ok(necesitaAprobacion.creditos > 0); assert.equal(dichos.length, 0, 'nothing is spoken before the yes')
  const { manifest } = await pedir(necesitaAprobacion.creditos); await pedir(necesitaAprobacion.creditos)
  assert.equal(dichos.length, 1, 'the same words are not spoken twice'); assert.equal(dichos[0].selectedVoice, 'Kore')
  assert.ok(Math.abs(manifest.voces[0].dura - 1) < 0.15, `${manifest.voces[0].dura}`)
  assert.equal(manifest.scenes[0].text, off.texto)
  const pedirClip = async (p) => { const archivo = join('recursos', `${p.nombre}.mp4`); ff('-f', 'lavfi', '-t', '3', '-i', 'color=0x303030:s=180x320:r=24', '-f', 'lavfi', '-t', '3', '-i', 'anoisesrc=a=0.01', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', join(dir, archivo)); return { archivo, creditos: 9 } }
  const r = await cine.producir({ dir: salida, manifest, send: () => {}, cancelado: () => false, pedirClip })
  const nivel = (a) => Number(/mean_volume: (-?[\d.]+)/.exec(spawnSync(resolverBinario('ffmpeg'), ['-ss', String(a), '-t', '0.6', '-i', r.videoPath, '-af', 'bandpass=f=900:w=60,volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1])
  assert.ok(nivel(1.2) - nivel(0.2) > 15 && nivel(1.2) - nivel(3.5) > 15, `${nivel(0.2)} ${nivel(1.2)} ${nivel(3.5)}`)
  const blanco = (a) => spawnSync(resolverBinario('ffmpeg'), ['-v', 'error', '-ss', String(a), '-i', r.videoPath, '-frames:v', '1', '-vf', 'crop=900:200:90:1300,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 }).stdout.reduce((m, x) => Math.max(m, x), 0)
  assert.ok(blanco(1.5) > 200 && blanco(3.5) < 160, `${blanco(1.5)} ${blanco(3.5)}`)
  assert.ok(Math.abs(r.loudness.lufs + 14) <= 1, `${r.loudness.lufs}`)
})

test('a voice that fails or does not fit stops before any credit is approved', async (t) => {
  const dir = proyecto(t, con([off]))
  const pedir = (sintetizarVoz) => crearCine({ dirFor: () => join(dir, 'v'), motorDir: resolve('resources/motor'), sintetizarVoz }).prepare({ projectId: 'x', researchPath: dir, creditosAprobados: 99 })
  await assert.rejects(pedir(null), /ningún motor de voz/)
  await assert.rejects(pedir(async () => { throw new Error('sin cuota') }), /sin cuota/)
  await assert.rejects(pedir(async (p) => { ff('-f', 'lavfi', '-t', '9', '-i', 'sine=f=300', p.salida) }), /no cabe en la escena.*No gasté créditos/)
  assert.ok(!existsSync(join(dir, 'cine', 'presupuesto.json')))
  assert.ok((await estadoDeCine(dir)).pendientes.length)
})

test('the studio and the server carry the voice to the film', () => {
  const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  assert.match(lee('server.mjs'), /if \(esCine\) \{ try \{ data\.guion = vocesEnGuion/)
  assert.match(lee('src/App.tsx'), /vozCine: project\.estilo === 'cine-secuencia'/)
})

test('asking for words changes the sequence before the video, and the film after it', async () => {
  const { clasificarIntencionDirector } = await import('../server.mjs')
  const pide = (texto, mas = {}) => clasificarIntencionDirector(texto, { hasIdea: true, hasGuion: true, hasVoz: false, hasVideo: false, etapaActual: 'guion', checkpointFlow: true, style: 'cine-secuencia', ...mas })
  for (const texto of ['ponle voz, que yo hable en el POV', 'agrégale palabras al guion', 'quiero que tenga guion con diálogo', 'cambia la segunda frase por: ya volví', 'quítale la voz', 'debería tener narración']) {
    assert.equal(pide(texto).intent, 'editar_guion', texto)
    const hecho = pide(texto, { hasVideo: true, etapaActual: 'entrega' })
    assert.deepEqual([hecho.directorAction?.type, hecho.directorAction?.visualNote], ['prepare_video', texto], texto)
  }
  for (const texto of ['¿por qué no tiene voz?', '¿qué dice la segunda frase?', 'me gusta la voz']) assert.equal(pide(texto).intent, 'chat', texto)
  assert.equal(pide('Continuar a video').directorAction?.type, 'prepare_video')
  assert.notEqual(pide('ponle voz', { style: 'cartoon-3d' }).intent, 'editar_guion')
})

test('the same person keeps one voice: one description on camera, and never half in off', () => {
  const linea = (tramo, mas) => ({ tramo, en: 0.5, quien: 'camara', texto: 'Ya volví.', personaje: 'the old man', voz: 'raspy voice', ...mas })
  const error = (...voces) => revisarSecuencia(con(voces)).errores.join()
  assert.equal(error(linea('a'), linea('b')), '')
  assert.match(error(linea('a'), linea('b', { voz: 'high voice' })), /varias descripciones/)
  assert.match(error(linea('a'), linea('b', { personaje: undefined })), /cada una lleva «personaje»/)
  assert.match(error(linea('b'), { ...off, personaje: 'The old man' }), /dos voces/)
})

test('the lines of a person are one take, cut by its words; another person is another take', async (t) => {
  const dir = proyecto(t, base), pedidos = []
  const sintetizar = async (p) => { pedidos.push(p); ff('-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*300*t)*(between(t,0.2,1.2)+between(t,2,2.6))':d=3", p.salida); return { audioPath: p.salida, provider: 'x' } }
  const transcribe = async () => [['uno', 0.2, 0.6], ['dos', 0.7, 1.2], ['tres', 2, 2.6]].map(([text, start, end]) => ({ text, start, end }))
  const voces = [{ texto: 'Uno dos.', tono: 'triste' }, { texto: 'Hola.', voz: 'Kore' }, { texto: 'Tres.', tono: 'alegre' }]
  const dichas = await decirVoces({ carpeta: dir, voces, sintetizar, transcribe })
  assert.deepEqual(pedidos.map((p) => p.texto), ['Uno dos.\n\nTres.', 'Hola.']); assert.match(pedidos[0].estiloInstruccion, /triste/); assert.doesNotMatch(pedidos[0].estiloInstruccion, /alegre/); assert.deepEqual(dichas.map((d) => d.texto), voces.map((v) => v.texto))
  assert.ok(Math.abs(dichas[0].dura - 1.05) < 0.1 && Math.abs(dichas[2].dura - 0.65) < 0.1, `${dichas[0].dura} ${dichas[2].dura}`)
  await decirVoces({ carpeta: dir, voces, sintetizar, transcribe }); assert.equal(pedidos.length, 2)
})

test('a take is cut even when a word was misheard, and not when a line is missing', () => {
  const oidas = [['les', 0, 0.2], ['dije', 0.3, 0.5], ['volví', 0.6, 0.9], ['perdónenme', 2, 2.5]].map(([text, start, end]) => ({ text, start, end }))
  assert.deepEqual(cortesDeToma(['Les dije que volvía.', 'Perdónenme.'], oidas), [1.45])
  assert.equal(cortesDeToma(['Les dije.', 'Adiós.'], oidas), null)
})

test('an engine that falls back halfway does not leave two voices', async (t) => {
  const dir = proyecto(t, base); let n = 0
  const sintetizar = async (p) => { ff('-f', 'lavfi', '-t', '1', '-i', 'sine=f=300', p.salida); return { provider: n++ ? 'b' : 'a' } }
  await assert.rejects(decirVoces({ carpeta: dir, voces: [{ texto: 'tres' }, { texto: 'cuatro' }], sintetizar }), /dos voces/)
})

test('the finished film is listened to: missing words and a changed voice are said', async (t) => {
  assert.equal(parteOida('Les dije que volvía... y crecí', ['les', 'dije', 'que', 'volvia', 'y', 'creci']), 1); assert.equal(parteOida('Ya volví', ['hola']), 0)
  const dir = proyecto(t, base), tono = (nombre, f) => { const x = join(dir, `${nombre}.wav`); ff('-f', 'lavfi', '-t', '2', '-i', `aevalsrc='0.3*sin(2*PI*${f}*t)+0.2*sin(4*PI*${f}*t)+0.1*sin(6*PI*${f}*t)'`, x); return x }
  const grave = tono('grave', 120), igual = tono('igual', 128), aguda = tono('aguda', 220)
  assert.ok(Math.abs(await tonoDeVoz(grave, 0, 2) - 120) < 4)
  const frase = (clip, desde) => ({ texto: 'ya volví', desde, hasta: desde + 2, clip, en: 0.2, dura: 1, personaje: 'old man' })
  const oido = (...p) => async () => p.map(([text, start]) => ({ text, start, end: start + 0.3 })), todo = oido(['Ya', 0.2], ['volví', 0.6], ['ya', 4.2], ['volví.', 4.6])
  const bien = await comprobarVoz({ video: 'x', frases: [frase(grave, 0), frase(igual, 4)], transcribe: todo })
  assert.deepEqual(bien.avisos, []); assert.match(bien.resumen, /2 de 2 frases.*1 personaje/)
  assert.match((await comprobarVoz({ video: 'x', frases: [frase(grave, 0), frase(aguda, 4)], transcribe: todo })).avisos.join(), /suena distinto entre clips/)
  assert.match((await comprobarVoz({ video: 'x', frases: [frase(grave, 0), frase(igual, 4)], transcribe: oido(['Ya', 0.2], ['volví', 0.6]) })).avisos.join(), /no se oye como está en el guion/)
  assert.match((await comprobarVoz({ video: 'x', frases: [frase(grave, 0)], transcribe: async () => { throw new Error('sin python') } })).avisos.join(), /No pude escuchar/)
})
