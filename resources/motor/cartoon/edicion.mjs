// Un cambio pedido en el chat sobre un corto que ya existe: los subtítulos se aplican aquí mismo; lo demás lo escribe
// la IA en cartoon/. Si el cambio deja una historia que no monta, vuelve la de antes: el video siempre se puede rehacer.
import fs from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { PLANTILLA } from './proyecto.mjs'
import { aplicarPedidoSubtitulos } from './subtitulos.mjs'

// Versiones anteriores de la plantilla que un corto pudo copiar sin cambiarlas: antes de editar pasan a la actual (la
// ropa de vestuario.ts necesita el toon.ts de ahora). Un archivo que la IA cambió no coincide y se queda como está.
const ANTERIORES = { 'toon.ts': ['7857138b5f985169d45a2d2859cdeae0ed567097bc1b8b61b97000c8808e4465'] }
async function ponerAlDia(cartoon) {
  for (const [f, huellas] of Object.entries(ANTERIORES)) {
    const actual = await fs.readFile(join(cartoon, f)).catch(() => null)
    if (actual && huellas.includes(createHash('sha256').update(actual).digest('hex'))) await fs.copyFile(join(PLANTILLA, f), join(cartoon, f))
  }
}

export async function aplicarCambioCartoon({ carpeta, notas, editar, preparar, onEvent = () => {} }) {
  const actual = join(carpeta, 'cartoon')
  const copia = join(carpeta, '.cartoon-antes')
  await fs.rm(copia, { recursive: true, force: true })
  await fs.cp(actual, copia, { recursive: true })
  try {
    const { cambiado, solo, subtitulos } = aplicarPedidoSubtitulos(carpeta, notas)
    if (cambiado) {
      onEvent({ type: 'tool_start', tool: { id: 't_subtitulos', name: 'Subtítulos', target: 'cartoon/subtitulos.json', status: 'running', input: subtitulos } })
      onEvent({ type: 'tool_complete', toolId: 't_subtitulos', output: subtitulos.activo ? 'Subtítulos activados, palabra por palabra con la voz.' : 'Subtítulos quitados.' })
    }
    if (!solo) {
      if (!editar) throw new Error('No hay una IA conectada para aplicar ese cambio al corto.')
      await ponerAlDia(actual)
      await editar()
    }
    return await preparar()
  } catch (error) {
    await fs.rm(actual, { recursive: true, force: true })
    await fs.rename(copia, actual)
    throw error
  } finally { await fs.rm(copia, { recursive: true, force: true }) }
}
