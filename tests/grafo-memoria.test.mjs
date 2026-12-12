import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import os from 'node:os'

import {
  consultarGrafoAntiRepeticion,
  eliminarNodoVideo,
  extraerEntidades,
  extraerTemasNormalizados,
  leerGrafoMemoria,
  registrarVideoEnGrafo,
  resumenGrafoPublico,
  sincronizarGrafoMemoria
} from '../resources/motor/creador/grafo-memoria.mjs'
import { evaluarConceptoYRecomendar } from '../resources/motor/creador/algoritmo.mjs'
import { buildCreadorRecomendacionPrompt, seccionModoCreador } from '../resources/motor/creador/prompt.mjs'
import { guardarCuentaPropia } from '../resources/motor/creador/config.mjs'

test('grafo-memoria: registra nodos/aristas tipados, normaliza fórmula y es idempotente', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-grafo-reg-'))
  try {
    const r1 = registrarVideoEnGrafo({
      proyectoId: 'proj_1795305520455',
      origen: 'trama',
      titulo: 'Deja de escribir prompts largos: skill de Google + 3 reglas',
      tema: 'Google Modern Web Guidance Agent Skills para Claude, Cursor y ChatGPT',
      formula: 'explicacion-directa con apertura contrarian-alerta y recurso guardable',
      referenciaUrl: 'https://www.tiktok.com/@midudev/video/7612345678901234567?is_from_webapp=1',
      fecha: new Date().toISOString()
    }, tmp)

    assert.equal(r1.videoId, 'vid:trama:proj_1795305520455')
    assert.equal(r1.formula, 'explicacion-directa')
    assert.equal(r1.gancho, 'contrarian-alerta')
    assert.ok(r1.entidades.includes('Google'))
    assert.ok(r1.entidades.includes('Modern Web Guidance'))
    assert.ok(r1.entidades.includes('Claude'))
    assert.ok(r1.entidades.includes('Cursor'))
    assert.ok(r1.temas.includes('modern-web-guidance'))
    assert.equal(r1.referencias[0], 'https://www.tiktok.com/@midudev/video/7612345678901234567')

    const g1 = leerGrafoMemoria(tmp)
    const tipos = new Set(g1.nodos.map((n) => n.tipo))
    assert.ok(tipos.has('video'))
    assert.ok(tipos.has('tema'))
    assert.ok(tipos.has('entidad'))
    assert.ok(tipos.has('formula'))
    assert.ok(tipos.has('gancho'))
    assert.ok(tipos.has('referencia'))

    const relaciones = new Set(g1.aristas.map((a) => a.relacion))
    assert.ok(relaciones.has('TRATA_TEMA'))
    assert.ok(relaciones.has('MENCIONA_ENTIDAD'))
    assert.ok(relaciones.has('USA_FORMULA'))
    assert.ok(relaciones.has('ABRE_CON_GANCHO'))
    assert.ok(relaciones.has('INSPIRADO_EN'))
    assert.ok(relaciones.has('COOCURRE_CON'))

    // Re-registrar el mismo proyecto (incluso como origen estrategia) debe actualizar sin duplicar nodos de video
    const nodosAntes = g1.nodos.filter((n) => n.tipo === 'video').length
    registrarVideoEnGrafo({
      proyectoId: 'proj_1795305520455',
      origen: 'estrategia',
      titulo: 'Deja de escribir prompts largos: skill de Google + 3 reglas',
      tema: 'Google Modern Web Guidance Agent Skills'
    }, tmp)
    const g2 = leerGrafoMemoria(tmp)
    assert.equal(g2.nodos.filter((n) => n.tipo === 'video').length, nodosAntes)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('grafo-memoria: bloquea duplicados semánticos y referencias recicladas, decae con el tiempo, excluye proyecto actual y detecta territorios vírgenes', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-grafo-anti-'))
  try {
    const hoy = new Date().toISOString()
    const hace120Dias = new Date(Date.now() - 120 * 86_400_000).toISOString()

    registrarVideoEnGrafo({
      proyectoId: 'proj_actual',
      origen: 'trama',
      titulo: 'Deja de escribir prompts largos: skill gratis de Google Modern Web Guidance',
      tema: 'Skill gratis de Google Modern Web Guidance para Claude, Cursor y ChatGPT',
      formula: 'contrarian-alerta',
      gancho: 'contrarian-alerta',
      referenciaUrl: 'https://www.tiktok.com/@midudev/video/7699999999999999999',
      fecha: hoy
    }, tmp)

    registrarVideoEnGrafo({
      id: 'tiktok_viejo',
      origen: 'tiktok',
      titulo: 'Curso completo de React y TypeScript para principiantes',
      formula: 'contrarian-alerta',
      gancho: 'contrarian-alerta',
      fecha: hace120Dias
    }, tmp)

    const grafo = leerGrafoMemoria(tmp)
    const nicho = {
      nombre: 'Academia de programación, nube, IA y ciberseguridad',
      keywords: ['Google', 'prompts', 'NVIDIA', 'ciberseguridad', 'Docker', 'Kubernetes']
    }

    // 1. Duplicado semántico reciente -> bloqueado
    const dup = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Skill gratis de Google Modern Web Guidance para arreglar prompts obsoletos en Claude y Cursor',
      nicho
    })
    assert.equal(dup.bloqueaRepeticion, true)
    assert.ok(dup.riesgoRepeticion === 'critico' || dup.riesgoRepeticion === 'alto')
    assert.ok(dup.similitudMaxPct >= 52, `Esperaba >=52% de similitud, obtuvo ${dup.similitudMaxPct}%`)
    assert.ok(dup.coincidencias.length >= 1)
    assert.ok(dup.territoriosVirgenes.includes('NVIDIA'))
    assert.ok(dup.territoriosVirgenes.includes('ciberseguridad'))
    assert.ok(!dup.territoriosVirgenes.includes('Google'))

    // 2. Reciclar URL viral ya usada (con parámetros de tracking distintos) -> crítico
    const refDup = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Tutorial totalmente nuevo sobre redes neuronales en Rust',
      referenciaUrls: ['https://www.tiktok.com/@midudev/video/7699999999999999999?sender_device=pc'],
      nicho
    })
    assert.equal(refDup.riesgoRepeticion, 'critico')
    assert.equal(refDup.bloqueaRepeticion, true)
    assert.equal(refDup.referenciasYaUsadas.length, 1)

    // 3. Tema fresco de territorio virgen -> bajo, sin bloqueo
    const fresco = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Cómo proteger GPUs de NVIDIA en la nube con Docker y ciberseguridad práctica',
      formula: 'experimento-en-vivo',
      gancho: 'pregunta-directa',
      nicho
    })
    assert.equal(fresco.riesgoRepeticion, 'bajo')
    assert.equal(fresco.bloqueaRepeticion, false)

    // 4. Decaimiento temporal: concepto igual al video de hace 120 días tiene mucho menor score que si fuera hoy
    const viejo = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Curso completo de React y TypeScript para principiantes',
      nicho
    })
    assert.ok(viejo.similitudMaxPct < dup.similitudMaxPct, `Esperaba score decaído (${viejo.similitudMaxPct}) < reciente (${dup.similitudMaxPct})`)

    // 5. Auto-exclusión del proyecto en curso (evita que Fase 2 se bloquee contra sí mismo)
    const excl = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Deja de escribir prompts largos: skill gratis de Google Modern Web Guidance',
      nicho,
      excluirProyectoId: 'proj_actual'
    })
    assert.equal(excl.bloqueaRepeticion, false)
    assert.equal(excl.coincidencias.filter((c) => c.videoId === 'vid:trama:proj_actual').length, 0)

    // 6. Racha consecutiva de fórmula/gancho
    const rachaCheck = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Deja de cometer este error en Docker y Kubernetes',
      formula: 'contrarian-alerta',
      nicho
    })
    assert.equal(rachaCheck.rachaFormula.consecutivas, 2)
    assert.equal(rachaCheck.rachaGancho.consecutivas, 2)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('grafo-memoria: eliminarNodoVideo poda aristas y nodos huérfanos sin borrar nodos compartidos', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-grafo-del-'))
  try {
    const a = registrarVideoEnGrafo({
      id: 'v1',
      origen: 'trama',
      titulo: 'Guía de Docker y NVIDIA CUDA en producción'
    }, tmp)
    registrarVideoEnGrafo({
      id: 'v2',
      origen: 'trama',
      titulo: 'Despliegue seguro de Docker en Kubernetes'
    }, tmp)

    const { eliminado, grafo } = eliminarNodoVideo(a.videoId, tmp)
    assert.equal(eliminado, true)
    assert.ok(!grafo.nodos.some((n) => n.id === a.videoId))
    // NVIDIA era exclusivo de v1 -> debe haberse podado
    assert.ok(!grafo.nodos.some((n) => n.id === 'entidad:nvidia'))
    // Docker es compartido con v2 -> debe mantenerse
    assert.ok(grafo.nodos.some((n) => n.id === 'entidad:docker'))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('grafo-memoria: sincronizarGrafoMemoria ingesta TikTok + trama-proyectos.json ({proyectos}) + research-projects sin duplicar', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-grafo-sync-'))
  const ws = join(tmp, 'workspace')
  const appSupport = join(tmp, 'app-support')
  try {
    await fs.mkdir(join(ws, 'research-projects', 'proj_1795305520455', 'libre-salida'), { recursive: true })
    await fs.mkdir(join(ws, 'research-projects', 'proj_1795305520455', 'fuentes', 'referencias'), { recursive: true })

    guardarCuentaPropia({
      handle: '@academiabitalier',
      videos: [
        { id: 'tt_1', titulo: 'Consigue Google AI Plus gratis siendo estudiante', vistas: 12000, publicadoEn: '2026-11-10T10:00:00Z' },
        { id: 'tt_2', titulo: 'GitHub Student Pack con herramientas pro gratis', vistas: 18500, publicadoEn: '2026-11-12T10:00:00Z' }
      ]
    }, appSupport)

    await fs.writeFile(join(ws, 'trama-proyectos.json'), JSON.stringify({
      guardado: new Date().toISOString(),
      proyectos: [
        {
          id: 'proj_1795305520455',
          titulo: 'Deja de escribir prompts largos: skill de Google + 3 reglas',
          estilo: 'libre',
          videoGenerado: true,
          videoMetadata: {
            resumen: 'Google Modern Web Guidance para Claude, Cursor y ChatGPT',
            exportedAt: '2026-11-21T20:00:00Z'
          }
        },
        {
          id: 'proj_vacio',
          titulo: 'Proyecto 99'
        }
      ]
    }))

    await fs.writeFile(
      join(ws, 'research-projects', 'proj_1795305520455', 'libre-salida', 'resultado.json'),
      JSON.stringify({ titulo: 'Deja de escribir prompts largos: skill de Google + 3 reglas', resumen: 'Skill de Google Modern Web Guidance' })
    )
    await fs.writeFile(
      join(ws, 'research-projects', 'proj_1795305520455', 'fuentes', 'referencias', 'radiografia-ritmo.json'),
      JSON.stringify({ url: 'https://www.tiktok.com/@midudev/video/7611111111111111111' })
    )

    const sync = sincronizarGrafoMemoria({ appSupportDir: appSupport, workspaceRoot: ws })
    assert.equal(sync.importadosTikTok, 2)
    assert.equal(sync.importadosTrama, 1)

    const res = resumenGrafoPublico(appSupport, {
      nicho: { keywords: ['Google', 'NVIDIA', 'ciberseguridad'] }
    })
    assert.equal(res.estadisticas.videos, 3)
    assert.equal(res.estadisticas.referencias, 1)
    assert.ok(res.nodosVisuales.length >= 3)
    assert.ok(res.aristasVisuales.length >= 3)
    assert.ok(res.territoriosVirgenes.includes('NVIDIA'))
    assert.ok(res.territoriosVirgenes.includes('ciberseguridad'))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('integración algoritmo + prompts + MCP creador-trama con Grafo de Memoria', async () => {
  const tmp = await fs.mkdtemp(join(os.tmpdir(), 'trama-grafo-int-'))
  const projDir = join(tmp, 'proj_nuevo')
  await fs.mkdir(projDir, { recursive: true })
  let child = null
  try {
    registrarVideoEnGrafo({
      proyectoId: 'proj_anterior',
      origen: 'trama',
      titulo: 'Deja de escribir prompts largos: skill gratis de Google Modern Web Guidance',
      referenciaUrl: 'https://www.tiktok.com/@midudev/video/7655555555555555555',
      fecha: new Date().toISOString()
    }, tmp)

    const grafo = leerGrafoMemoria(tmp)
    const memoriaGrafo = consultarGrafoAntiRepeticion(grafo, {
      concepto: 'Skill gratis de Google Modern Web Guidance para mejorar prompts en Claude',
      referenciaUrls: ['https://www.tiktok.com/@midudev/video/7655555555555555555'],
      nicho: { keywords: ['NVIDIA', 'ciberseguridad'] }
    })

    const dictamen = evaluarConceptoYRecomendar({
      concepto: 'Skill gratis de Google Modern Web Guidance para mejorar prompts en Claude',
      tendencias: {
        confirmadas: [{
          tema: 'Skills de Google',
          etiqueta: 'Skills de Google',
          creadoresDistintos: 2,
          ratioOutlierMaximo: 8,
          cicloVida: 'acelerando',
          videosTop: [
            { autor: '@midudev', titulo: 'Skill Google', url: 'https://www.tiktok.com/@midudev/video/7655555555555555555', vistas: 90000, outlierScore: 8 },
            { autor: '@otrodev', titulo: 'Skill fresca', url: 'https://www.tiktok.com/@otrodev/video/7688888888888888888', vistas: 70000, outlierScore: 6 }
          ]
        }],
        cisnesNegros: []
      },
      nicho: { nombre: 'Tech', keywords: ['NVIDIA', 'ciberseguridad'] },
      memoriaGrafo
    })

    assert.equal(dictamen.veredicto, 'ajustar_tema')
    assert.equal(dictamen.recomendaciones[0].tipo, 'evitar_repeticion')
    assert.equal(dictamen.videosReferencia[0].yaUsadaEnGrafo, false)
    assert.ok(dictamen.videosReferencia.some((v) => v.yaUsadaEnGrafo === true))

    const pRec = buildCreadorRecomendacionPrompt({
      instrucciones: 'Español',
      topic: 'Skill gratis de Google Modern Web Guidance',
      estadoCreador: { nicho: { nombre: 'Tech' }, tiktok: { conectado: false } },
      dictamenPrevio: dictamen,
      memoriaGrafo
    })
    assert.ok(pRec.includes('GRAFO DE MEMORIA ANTI-REPETICIÓN'))
    // c7d95d8 replaced the strict anti-repetition rule with niche lock + smart repetition (a flexible guide, not a ban).
    assert.ok(pRec.includes('CANDADO ESTRICTO DE NICHO (NO NEGOCIABLE)'))
    assert.ok(pRec.includes('guía flexible, NO prohibición rígida'))
    assert.ok(pRec.includes('PROHIBIDO reciclarlas'))

    const pSec = seccionModoCreador({
      estadoCreador: { nicho: { nombre: 'Tech' } },
      memoriaGrafo
    })
    assert.ok(pSec.includes('GRAFO DE MEMORIA ANTI-REPETICIÓN'))

    // Verificar herramientas MCP de grafo por stdio
    child = spawn(process.execPath, ['resources/motor/creador/creador-mcp.mjs'], {
      env: { ...process.env, TRAMA_CREADOR_DIR: join(tmp, 'data', 'creador'), TRAMA_PROYECTO: projDir },
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const respuestas = []
    let buf = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (d) => {
      buf += d
      let idx
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim()
        buf = buf.slice(idx + 1)
        if (line) respuestas.push(JSON.parse(line))
      }
    })
    const enviar = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`)
    const esperarId = async (id) => {
      // 15 s: arrancar el proceso MCP tarda bastante más que 3 s cuando la suite completa corre en paralelo.
      for (let i = 0; i < 300; i++) {
        const hit = respuestas.find((r) => r.id === id)
        if (hit) return hit
        await new Promise((r) => setTimeout(r, 50))
      }
      throw new Error(`Timeout esperando respuesta MCP id=${id}`)
    }

    enviar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } })
    await esperarId(1)

    enviar({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    const rList = await esperarId(2)
    const names = rList.result.tools.map((t) => t.name)
    assert.ok(names.includes('consultar_grafo_memoria'))
    assert.ok(names.includes('registrar_en_grafo_memoria'))

    enviar({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'consultar_grafo_memoria', arguments: { concepto: 'Skill gratis de Google Modern Web Guidance para prompts' } }
    })
    const rCheck = await esperarId(3)
    const parsed = JSON.parse(rCheck.result.content[0].text)
    assert.equal(parsed.bloqueaRepeticion, true)

    enviar({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'registrar_en_grafo_memoria', arguments: { titulo: 'Ciberseguridad práctica con Docker y NVIDIA', tema: 'Seguridad cloud con Docker' } }
    })
    const rReg = await esperarId(4)
    const parsedReg = JSON.parse(rReg.result.content[0].text)
    assert.equal(parsedReg.ok, true)
    assert.ok(parsedReg.entidades.includes('Docker'))
    assert.ok(parsedReg.entidades.includes('NVIDIA'))

  } finally {
    try { child?.kill('SIGKILL') } catch {}
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
