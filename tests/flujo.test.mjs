import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { anclarPartitura, auditarPartitura, normalizarPartitura, tramosQuietos, vozEstimada } from '../resources/motor/flujo/partitura.mjs'
import { analizar, cuadrosRotos, UMBRAL_QUIETO } from '../resources/motor/flujo/comprobar-movimiento.mjs'
import { planEfectos, indicePropios } from '../resources/motor/flujo/montaje.mjs'
import { buildFlujoPrompt, PALABRAS_POR_SEGUNDO_FLUJO } from '../resources/motor/flujo/prompt.mjs'
import { contenido, diferencia, momentos } from '../resources/motor/flujo/revisar.mjs'

const voz = (texto, desde = 0, paso = 0.4) => texto.split(/\s+/).map((t, i) => ({ text: t, start: desde + i * paso, end: desde + i * paso + 0.3 }))
const resolver = (json, formato = 'vertical') => {
  const { partitura } = normalizarPartitura(json, { formato })
  const { words, total } = vozEstimada(partitura)
  return anclarPartitura(partitura, words, total).partitura
}

test('la partitura incompleta se rechaza con errores que dicen qué falta', () => {
  const { errores } = normalizarPartitura({ escenas: [
    { elementos: [{ id: 'a', tipo: 'holograma' }] },
    { locucion: 'hola', elementos: [{ id: 'b', tipo: 'imagen' }], transicion: { tipo: 'corte' } },
    { locucion: 'adiós', elementos: [{ id: 'c', tipo: 'texto', texto: 'x', acciones: [{ hace: 'pulso' }] }] }
  ] })
  assert.ok(errores.some((e) => e.includes('Escena 1') && e.includes('locucion')))
  assert.ok(errores.some((e) => e.includes('holograma')))
  assert.ok(errores.some((e) => e.includes('necesita «src»')))
  assert.ok(errores.some((e) => e.includes('falta «en»')))
})

test('cada entrada y acción cae en el segundo en que la voz dice sus palabras', () => {
  const json = { escenas: [
    { locucion: 'Cada día nacen cien mil apps nuevas', elementos: [{ id: 'n', tipo: 'contador', hasta: 100000, entra: { en: 'nacen' }, acciones: [{ en: 'cien mil', hace: 'cuenta' }] }], transicion: { tipo: 'zoom', de: 'n' } },
    { locucion: 'Pero solo una sobrevive', elementos: [{ id: 't', tipo: 'texto', texto: 'una', entra: { en: 'una', mas: -0.2 } }] }
  ] }
  const { partitura } = normalizarPartitura(json)
  const words = [...voz(json.escenas[0].locucion), ...voz(json.escenas[1].locucion, 3.2)]
  const r = anclarPartitura(partitura, words, 5)
  const [e1, e2] = r.partitura.escenas
  assert.ok(Math.abs(e1.elementos[0].entra.t - 0.8) < 0.01, `nacen a 0,8 s, no ${e1.elementos[0].entra.t}`)
  assert.ok(Math.abs(e1.elementos[0].acciones[0].t - 1.2) < 0.01)
  assert.ok(Math.abs(e2.elementos[0].entra.t - (3.2 + 0.8 - 0.2)) < 0.01)
  assert.equal(r.partitura.duracion, 5 + 1.2)
  assert.ok(e1.transicion.dura <= (e1.fin - e1.inicio) * 0.9)
})

test('el destino de un morph no vuelve a entrar: llega con la transición', () => {
  const p = resolver({ escenas: [
    { locucion: 'uno dos tres cuatro', elementos: [{ id: 'chip', tipo: 'chip', texto: 'Top', entra: { en: 'uno' } }], transicion: { tipo: 'morph', de: 'chip', a: 'titulo' } },
    { locucion: 'cinco seis siete', elementos: [{ id: 'titulo', tipo: 'texto', texto: 'Fin', entra: { en: 'seis', como: 'letra' } }] }
  ] })
  const [a, b] = p.escenas
  const titulo = b.elementos[0]
  assert.equal(titulo.entra.como, 'aparece')
  assert.ok(titulo.entra.t <= a.fin, 'está desde que empieza la transición')
})

test('la auditoría marca lo quieto, la escena que se revela vacía y el corte sin motivo', () => {
  const p = resolver({ escenas: [
    { locucion: 'uno dos tres cuatro cinco seis siete ocho nueve diez once doce', elementos: [{ id: 'a', tipo: 'texto', texto: 'uno', entra: { en: 'uno' } }], transicion: { tipo: 'corte' } },
    { locucion: 'trece catorce quince dieciséis', elementos: [{ id: 'b', tipo: 'texto', texto: 'fin', entra: { en: 'quince' }, acciones: [{ en: 'dieciséis', hace: 'pulso' }] }] }
  ] })
  const { errores, avisos } = auditarPartitura(p)
  assert.ok(errores.some((e) => e.startsWith('Quieto')), errores.join('\n'))
  assert.ok(errores.some((e) => e.includes('necesita «motivo»')))
  assert.ok(avisos.some((a) => a.includes('revela vacía')))
  assert.ok(tramosQuietos(p).some((h) => h.dura > 2))
})

test('el texto fuera de la zona segura de TikTok se avisa', () => {
  const p = resolver({ escenas: [{ locucion: 'hola mundo grande', elementos: [{ id: 't', tipo: 'texto', texto: 'una frase bastante larga en pantalla', tam: 120, x: 0.5, y: 0.9, entra: { en: 'hola' }, acciones: [{ en: 'mundo', hace: 'pulso' }] }] }] })
  const { avisos } = auditarPartitura(p)
  assert.ok(avisos.some((a) => a.includes('zona segura') && a.includes('abajo')))
})

test('la plantilla repetida se rechaza: mismo fondo, misma composición y el personaje clavado', () => {
  const frases = ['Uno dos tres cuatro', 'Cinco seis siete ocho', 'Nueve diez once doce', 'Trece catorce quince dieciséis', 'Diecisiete dieciocho diecinueve veinte', 'Veintiuno veintidós veintitrés veinticuatro']
  const escena = (locucion, i, variada) => ({
    locucion,
    fondo: variada ? { tipo: ['papel', 'anillos', 'lineas', 'negro', 'malla', 'vivo'][i], colores: i === 0 ? ['#efe9dc'] : i === 3 ? ['#000000'] : ['#0a0b12', '#00f2fe44'] } : { tipo: 'vivo', colores: ['#0a0b12', '#00f2fe44'] },
    elementos: [
      { id: `t${i}`, tipo: 'texto', texto: 'Dato', x: variada ? [0.3, 0.6, 0.47, 0.35, 0.55, 0.47][i] : 0.47, y: variada ? [0.2, 0.5, 0.35, 0.6, 0.25, 0.45][i] : 0.28, entra: { en: locucion.split(' ')[0], mas: -0.3 }, acciones: [{ en: locucion.split(' ')[1], hace: 'pulso' }, { en: locucion.split(' ')[2], hace: 'pulso' }] },
      { id: `i${i}`, tipo: 'icono', src: 'x.svg', x: variada ? [0.7, 0.3, 0.2, 0.7, 0.3, 0.75][i] : 0.47, y: 0.42, entra: { en: locucion.split(' ')[1] }, acciones: [{ en: locucion.split(' ')[3], hace: 'pulso' }] },
      { id: 'pj', tipo: 'personaje', src: 'p.png', x: variada ? [0.2, 0.8, 0.5, 0.25, 0.75, 0.4][i] : 0.47, y: variada ? [0.65, 0.6, 0.3, 0.66, 0.62, 0.68][i] : 0.65, ancho: variada ? [0.26, 0.2, 0.34, 0.24, 0.3, 0.18][i] : 0.35, entra: { en: locucion.split(' ')[0] }, acciones: [] }
    ],
    transicion: i < frases.length - 1 ? { tipo: ['zoom', 'giro', 'barrido', 'paneo', 'foco'][i], de: `t${i}` } : undefined
  })
  // Since 5dd1198 the variety rules that forced the kit's look are warnings; the repeated composition stays an error.
  const plantilla = auditarPartitura(resolver({ escenas: frases.map((f, i) => escena(f, i, false)) }))
  const avisos = plantilla.avisos.join('\n')
  assert.match(avisos, /mismo fondo/)
  assert.match(avisos, /tipo\(s\) de fondo/)
  assert.match(avisos, /personaje está en el mismo sitio/)
  assert.match(plantilla.errores.join('\n'), /misma composición/)
  const variada = auditarPartitura(resolver({ escenas: frases.map((f, i) => escena(f, i, true)) }))
  const quejas = [...variada.errores, ...variada.avisos]
  assert.ok(!quejas.some((e) => /mismo fondo|tipo\(s\) de fondo|misma composición|personaje está en el mismo sitio/.test(e)), quejas.join('\n'))
})

test('las partituras de ejemplo de la skill pasan la auditoría sin errores', () => {
  for (const [archivo, formato] of [['flujo-vertical.json', 'vertical'], ['flujo-horizontal.json', 'horizontal']]) {
    const json = JSON.parse(readFileSync(new URL(`../resources/skills/video-flujo/ejemplos/apps/guiones/${archivo}`, import.meta.url), 'utf8'))
    const { errores: e1 } = normalizarPartitura(json, { formato })
    assert.deepEqual(e1, [])
    const { errores, metricas } = auditarPartitura(resolver(json, formato), { base: fileURLToPath(new URL('../resources/skills/video-flujo/ejemplos/apps/', import.meta.url)) })
    assert.deepEqual(errores, [], `${archivo}: ${errores.join(' · ')}`)
    // MEDIDAS.md: las referencias meten golpes de color declarados (la R1, 10); el resto, orgánicas
    assert.ok(metricas.organicasPorCiento >= 80, `${archivo}: ${metricas.organicasPorCiento} % orgánicas`)
    assert.ok(metricas.eventosPorSegundo >= 1)
  }
})

test('el medidor de movimiento marca lo quieto y los cortes no declarados, no los declarados', () => {
  const fps = 30
  const n = 150
  const dif = new Float32Array(n - 1).fill(2)
  for (let i = 30; i < 70; i++) dif[i] = UMBRAL_QUIETO / 4 // 1,33 s quieto
  const corte = new Float32Array(n - 1)
  dif[99] = 40; corte[99] = 0.6 // corte en 3,33 s
  dif[119] = 40; corte[119] = 0.6 // corte en 4,0 s
  const m = { fps, n, dif, corte, luz: new Float32Array(n).fill(80) }
  const partitura = { cola: 1.2, escenas: [{ fin: 4.0, transicion: { tipo: 'color', motivo: 'golpe' }, lectura: [] }, { fin: 5, lectura: [] }] }
  const r = analizar(m, partitura)
  assert.ok(r.errores.some((e) => e.startsWith('Quieto 1.33')), r.errores.join('\n'))
  assert.equal(r.metricas.cortesSecos, 2)
  assert.equal(r.metricas.cortesNoDeclarados, 1)
  const leyendo = analizar(m, { ...partitura, escenas: [{ ...partitura.escenas[0], lectura: [{ desde: 0.9, hasta: 2.5 }] }, partitura.escenas[1]] })
  assert.ok(!leyendo.errores.some((e) => e.startsWith('Quieto')))
})

test('el sonido: whoosh en las transiciones orgánicas, golpe en los cortes, ninguno en el fundido', () => {
  const sfx = fileURLToPath(new URL('../resources/skills/video-flujo/sfx/', import.meta.url))
  const escenas = [
    { fin: 2, transicion: { tipo: 'zoom', dura: 0.7 }, elementos: [{ entra: { t: 0.2, como: 'escala' }, acciones: [] }] },
    { fin: 4, transicion: { tipo: 'corte', dura: 0.04, motivo: 'x' }, elementos: [] },
    { fin: 6, transicion: { tipo: 'fundido', dura: 0.6 }, elementos: [] },
    { fin: 8, elementos: [] }
  ]
  const ev = planEfectos({ escenas }, sfx)
  assert.ok(ev.some((e) => e.archivo.endsWith('whoosh.wav') && Math.abs(e.t - 1.5) < 0.01))
  assert.ok(ev.some((e) => e.archivo.endsWith('golpe.wav')))
  assert.ok(ev.some((e) => e.archivo.endsWith('pop.wav')))
  assert.equal(ev.filter((e) => e.t > 5 && e.t < 6.2).length, 0)
})

test('el prompt pide la duración, la partitura y las auditorías', () => {
  const p = buildFlujoPrompt({ instrucciones: 'x', direccionIA: 'y', skillPath: '/s/video-flujo/SKILL.md', topic: 'apps', format: 'horizontal', durationSeconds: 40, selectedVoice: 'Fola', characterInfo: { name: 'Bity' } })
  assert.ok(p.includes(`${Math.round(40 * PALABRAS_POR_SEGUNDO_FLUJO)} palabras`))
  assert.ok(p.includes('guiones/flujo.json') && p.includes('comprobar-partitura.mjs') && p.includes('buscar-recursos.mjs'))
  assert.ok(p.includes('Bity') && p.includes('PERSONAJES.md'))
  assert.ok(p.includes('16:9'))
})

test('la revisión visual: mira cada escena ya entrada y antes de irse, y mide parecido y vacío', () => {
  const escenas = [
    { inicio: 0, fin: 3, transicion: { tipo: 'zoom', dura: 0.6 } },
    { inicio: 3, fin: 6 }
  ]
  const [a, m, b] = momentos(escenas[1], 1, escenas)
  assert.ok(a > 3.3 && a < m && m < b && b < 6, `${a} ${m} ${b}`)
  assert.equal(diferencia(Buffer.from([10, 20, 30]), Buffer.from([10, 20, 30])), 0)
  assert.equal(diferencia(Buffer.from([0, 0]), Buffer.from([100, 50])), 75)
  const liso = contenido(Buffer.alloc(32 * 32, 20))
  assert.equal(liso.lisos, 1)
  const ruidoso = contenido(Buffer.from(Array.from({ length: 32 * 32 }, (_, i) => (i * 37) % 255)))
  assert.ok(ruidoso.lisos < 0.2)
})

test('el prompt obliga a ensayar y mirar la revisión visual', () => {
  const p = buildFlujoPrompt({ instrucciones: '', direccionIA: '', skillPath: '/s/video-flujo/SKILL.md', topic: 'x', format: 'vertical', durationSeconds: 30, selectedVoice: 'v' })
  assert.match(p, /ENSAYA Y MIRA/)
  assert.match(p, /REVISAR\.md/)
  assert.match(p, /UNA LÍNEA POR ESCENA/)
})

test('todo neón y solo íconos se rechaza; papel, negro y fotos lo arreglan', () => {
  const frases = ['Uno dos tres', 'Cuatro cinco seis', 'Siete ocho nueve', 'Diez once doce', 'Trece catorce quince', 'Dieciséis diecisiete dieciocho']
  const hacer = (mundo) => ({ escenas: frases.map((f, i) => ({
    locucion: f,
    fondo: mundo && i === 1 ? { tipo: 'papel' } : mundo && i === 4 ? { tipo: 'imagen', src: 'f.jpg', trato: 'duotono' } : { tipo: ['rayos', 'anillos', 'lineas', 'particulas', 'malla', 'vivo'][i], colores: ['#0a0b12', '#00f2fe44'] },
    elementos: [
      mundo && i % 2 === 0 ? { id: `f${i}`, tipo: 'imagen', src: 'recortes/x.png', x: 0.5, y: 0.4, entra: { en: f.split(' ')[0], mas: -0.3 }, acciones: [{ en: f.split(' ')[1], hace: 'pulso' }] }
        : { id: `i${i}`, tipo: 'icono', src: 'x.svg', x: 0.5, y: 0.4, entra: { en: f.split(' ')[0], mas: -0.3 }, acciones: [{ en: f.split(' ')[1], hace: 'pulso' }] }
    ],
    transicion: i < frases.length - 1 ? { tipo: 'zoom', de: mundo && i % 2 === 0 ? `f${i}` : `i${i}` } : undefined
  })) })
  // Warnings since 5dd1198 («Las reglas de variedad que forzaban el look del kit pasan de error a aviso»).
  const neon = auditarPartitura(resolver(hacer(false))).avisos.join('\n')
  assert.match(neon, /luces de neón/)
  assert.match(neon, /imagen real/)
  const mezcla = auditarPartitura(resolver(hacer(true)))
  assert.doesNotMatch([...mezcla.errores, ...mezcla.avisos].join('\n'), /luces de neón|imagen real/)
  assert.ok(normalizarPartitura({ escenas: [{ locucion: 'a', fondo: { tipo: 'textura', src: 't.jpg', trato: 'sepia' }, elementos: [] }] }).errores.some((e) => e.includes('trato «sepia»')))
})

test('la identidad propia se valida, cambia las entradas por defecto y el prompt prohíbe repetir looks', async () => {
  const { normalizarPartitura } = await import('../resources/motor/flujo/partitura.mjs')
  const { buildFlujoPrompt } = await import('../resources/motor/flujo/prompt.mjs')
  const base = { paleta: { fondo: '#111111', texto: '#ffffff', acento: '#ff5500' }, escenas: [{ locucion: 'Hola mundo', elementos: [{ id: 'a', tipo: 'texto', texto: 'Hola', x: 0.5, y: 0.5, entra: { en: 'Hola' } }] }] }
  const sin = normalizarPartitura(base)
  assert.ok(sin.avisos.some((a) => a.includes('identidad')))
  const con = normalizarPartitura({ ...base, tipografia: 'Futura', identidad: { nombre: 'Cartel suizo', sombra: 'dura', movimiento: 'seco', acabado: 'brillos', tipografiaTitulos: 'Comic Sans' } })
  assert.equal(con.partitura.tipografia, 'Futura')
  assert.equal(con.partitura.identidad.sombra, 'dura')
  assert.equal(con.partitura.identidad.acabado, undefined)
  assert.equal(con.partitura.identidad.tipografiaTitulos, undefined)
  assert.equal(con.partitura.escenas[0].elementos[0].entra.como, 'mascara')
  const prompt = buildFlujoPrompt({ instrucciones: '', direccionIA: '', skillPath: '/s/SKILL.md', topic: 'x', format: 'vertical', durationSeconds: 30, selectedVoice: 'v', identidadesPrevias: ['Video A: Inter, acento azul'] })
  assert.match(prompt, /IDENTIDAD PROPIA/)
  assert.match(prompt, /LOOKS DE LOS VIDEOS ANTERIORES[\s\S]*Video A/)
})

test('el hilo de luz no puede cruzar un texto ni volverse muletilla', () => {
  const escena = (i, conHilo) => ({
    locucion: `Frase número ${i} del video`, camara: { desde: { x: 0.5, y: 0.5, zoom: 1, rot: 0 }, hasta: { x: 0.5, y: 0.5, zoom: 1, rot: 0 } },
    elementos: [{ id: `t${i}`, tipo: 'texto', texto: 'Frase', tam: 90, x: 0.47, y: 0.4, entra: { en: 'Frase' } }],
    ...(conHilo ? { hilo: { puntos: [[0.15, 0.4], [0.5, 0.41], [0.85, 0.4]], dura: 0.8, en: 'número' } } : {}),
    transicion: { tipo: 'barrido', dura: 0.4 }
  })
  const norm = normalizarPartitura({ paleta: { fondo: '#000000', texto: '#ffffff', acento: '#ff0000' }, escenas: [1, 2, 3, 4, 5, 6].map((i) => escena(i, i <= 3)) })
  const part = anclarPartitura(norm.partitura, ...Object.values(vozEstimada(norm.partitura))).partitura
  const r = auditarPartitura(part)
  assert.ok(r.errores.some((e) => e.includes('cruza «Frase»')))
  assert.ok(r.avisos.some((a) => a.includes('muletilla')))
})

test('estilos propios: se validan con calidad, se guardan, se usan en el prompt, aprenden y se eliminan sin borrar', async () => {
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const m = await import('../resources/motor/estilos-propios.mjs')
  const malo = m.validarEstilo({ nombre: 'Gris', paleta: { fondo: '#777777', texto: '#888888', acento: '#7a7a7a' }, identidad: { tipografia: 'Comic Sans' }, direccion: {} })
  assert.ok(malo.problemas.some((p) => p.includes('no se lee')))
  assert.ok(malo.problemas.some((p) => p.includes('Comic Sans')))
  const bueno = m.validarEstilo({ nombre: 'Fanzine', descripcion: 'Papel y tinta', paleta: { fondo: '#f4efe4', texto: '#111111', acento: '#e10600' },
    identidad: { tipografia: 'Futura', tipografiaTitulos: 'Impact', sombra: 'dura', acabado: 'papel' }, direccion: { referente: 'fanzine', composicion: 'asimétrica', evitar: ['neón'] } })
  assert.deepEqual(bueno.problemas, [])
  const raiz = mkdtempSync(join(tmpdir(), 'estilos-'))
  const guardado = await m.guardarEstilo(raiz, bueno.estilo)
  assert.equal((await m.listarEstilos(raiz)).length, 1)
  const prompt = buildFlujoPrompt({ instrucciones: '', direccionIA: '', skillPath: '/s/SKILL.md', topic: 'x', format: 'vertical', durationSeconds: 30, selectedVoice: 'v', estiloPropio: guardado })
  assert.match(prompt, /ESTILO PROPIO DEL CLIENTE: «Fanzine»/)
  assert.doesNotMatch(prompt, /IDENTIDAD PROPIA \(lo primero/)
  const aprendido = m.aprender(guardado, { notas: ['Titulares siempre torcidos'] })
  assert.equal(aprendido.version, 2)
  assert.ok(aprendido.direccion.notas.includes('Titulares siempre torcidos'))
  assert.equal(await m.eliminarEstilo(raiz, guardado.id), true)
  assert.equal((await m.listarEstilos(raiz)).length, 0)
})

test('un cuadro roto (mosaico de la GPU) se detecta; un barrido rápido real no', () => {
  const px = 96 * 96
  // Un barrido: una franja clara que cruza la pantalla 6 px por cuadro, y en el cuadro 10 un mosaico que no encaja.
  const n = 20
  const datos = new Uint8Array(n * px)
  for (let f = 0; f < n; f++) for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) datos[f * px + y * 96 + x] = Math.abs(x - f * 6) < 12 ? 220 : 30
  const sano = cuadrosRotos({ fps: 30, n, datos })
  assert.deepEqual(sano, [])
  for (let i = 0; i < px; i++) datos[10 * px + i] = ((i % 96) % 24 < 3 || ((i / 96) | 0) % 24 < 3) ? 120 : 200
  const rotos = cuadrosRotos({ fps: 30, n, datos })
  assert.equal(rotos.length, 1)
  assert.equal(rotos[0].desde, 10)
  assert.equal(rotos[0].hasta, 10)
})

test('el índice de componentes propios acepta export por defecto o con nombre (no rompe el build)', () => {
  const indice = indicePropios(['SelloLacrado', 'CartaLacrada'])
  assert.ok(!/import SelloLacrado from/.test(indice), 'no debe exigir export default')
  assert.match(indice, /import \* as m_SelloLacrado from '\.\/SelloLacrado'/)
  assert.match(indice, /SelloLacrado: \(m_SelloLacrado as any\)\.default \?\? \(m_SelloLacrado as any\)\.SelloLacrado/)
  assert.match(indice, /export default propios/)
  assert.match(indicePropios([]), /const propios: Record<string, unknown> = \{  \}/)
})

test('normalizarPartitura convierte destacar no-array en string[] válido sin perder palabras clave', () => {
  const { partitura, errores } = normalizarPartitura({
    escenas: [{
      locucion: 'Cien mil apps nuevas cada día',
      elementos: [
        { id: 't1', tipo: 'texto', texto: 'Cien mil apps', destacar: 'cien mil', entra: { en: 'Cien' } },
        { id: 't2', tipo: 'texto', texto: 'Solo 100 apps', destacar: 100, entra: { en: 'mil' } },
        { id: 't3', tipo: 'texto', texto: 'Dato clave', destacar: true, entra: { en: 'apps' } },
        { id: 't4', tipo: 'texto', texto: 'Uno dos tres', destacar: ['uno, dos', null, 3], entra: { en: 'nuevas' } },
        { id: 't5', tipo: 'texto', texto: 'Texto normal', destacar: ['normal'], entra: { en: 'cada' } }
      ]
    }]
  })
  assert.deepEqual(errores, [])
  const els = partitura.escenas[0].elementos
  assert.deepEqual(els[0].destacar, ['cien', 'mil'])
  assert.deepEqual(els[1].destacar, ['100'])
  assert.deepEqual(els[2].destacar, [])
  assert.deepEqual(els[3].destacar, ['uno', 'dos', '3'])
  assert.deepEqual(els[4].destacar, ['normal'])
})

test('Texto.tsx renderiza sin fallar aunque destacar no sea un array (regresión map is not a function)', async () => {
  const esbuild = await import('esbuild')
  const React = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createRequire } = await import('node:module')
  const req = createRequire(import.meta.url)
  const built = await esbuild.build({
    entryPoints: [fileURLToPath(new URL('../resources/motor/flujo/composicion/kit/Texto.tsx', import.meta.url))],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    external: ['react']
  })
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', built.outputFiles[0].text)(req, mod, mod.exports)
  const { Texto } = mod.exports
  const paleta = { fondo: '#000000', texto: '#ffffff', acento: '#ff0055' }
  const est = { visible: true, x: 0.5, y: 0.5, escala: 1, rot: 0, opacidad: 1, blur: 0, revelado: 1, resalte: 0, tx: 0, ty: 0, mezclaColor: 0 }
  for (const destacar of ['clave', 'clave, dato', 100, true, { palabra: 'clave' }, ['clave', null, 100], ['clave'], undefined]) {
    const html = renderToStaticMarkup(React.createElement(Texto, {
      el: { id: 't', tipo: 'texto', texto: 'Dato clave 100', destacar, x: 0.5, y: 0.5, entra: { t: 0, como: 'aparece' }, acciones: [] },
      est, paleta, fuente: 'Inter', t: 1
    }))
    assert.ok(html.includes('clave'), `debe renderizar texto con destacar=${JSON.stringify(destacar)}`)
    if (destacar === 'clave' || destacar === 'clave, dato' || Array.isArray(destacar)) {
      assert.ok(html.includes('#ff0055'), `debe resaltar con acento para destacar=${JSON.stringify(destacar)}`)
    }
  }
})

