// Points the README download buttons and installer table at a release version.
// Usage: node scripts/actualizar-readme-version.mjs [version] [README path]
// (version defaults to package.json's). Run by the Release workflow after publishing.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const VERSION = /^\d+\.\d+\.\d+$/
const V = String.raw`\d+\.\d+\.\d+`

export function actualizarVersionReadme(texto, version) {
  if (!VERSION.test(String(version))) throw new Error(`Versión inválida: ${version}`)
  return texto
    .replace(new RegExp(String.raw`releases/download/v${V}/`, 'g'), `releases/download/v${version}/`)
    .replace(new RegExp(String.raw`TRAMA-Studio-${V}-`, 'g'), `TRAMA-Studio-${version}-`)
    .replace(new RegExp(String.raw`Instalador \(\`v${V}\`\)`, 'g'), `Instalador (\`v${version}\`)`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = new URL('..', import.meta.url)
  const version = process.argv[2] || JSON.parse(readFileSync(new URL('package.json', raiz), 'utf8')).version
  const ruta = process.argv[3] || fileURLToPath(new URL('README.md', raiz))
  const antes = readFileSync(ruta, 'utf8')
  const despues = actualizarVersionReadme(antes, version)
  if (despues !== antes) writeFileSync(ruta, despues)
  console.log(despues !== antes ? `README → v${version}` : `README ya estaba en v${version}`)
}
