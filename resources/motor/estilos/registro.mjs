// What the AI really used while it worked: MCP servers, skills and scripts, read from its tool calls (never from what
// it says it did). Traceability of a video and «Guardar como estilo» both start here.
const MCP = /\bmcp__([a-z0-9][\w-]*?)__/gi
const SKILL = /(?:^|[\\/\s"'])skills[\\/]([a-z0-9][\w-]*)[\\/]/gi
const SCRIPT = /[^\s"'`|;&()<>=]+\.(?:mjs|cjs|js|py|sh|swift)\b/gi
const EJECUTA = /\b(?:node|python3?|bash|sh|zsh|swift)\b/

export function crearRegistro({ servidores = [] } = {}) {
  const mcps = new Set(), skills = new Set(), scripts = new Set(), vistos = new Set()
  const conocidos = servidores.map((s) => (typeof s === 'string' ? s : s.name)).filter(Boolean)
  return {
    ver(ev) {
      const tool = ev?.type === 'tool_start' ? ev.tool : null
      if (!tool || vistos.has(`${tool.id}${tool.target || ''}`)) return
      vistos.add(`${tool.id}${tool.target || ''}`)
      const texto = [tool.name, tool.title, tool.kind, tool.target, tool.input ? JSON.stringify(tool.input) : ''].filter(Boolean).join(' ')
      for (const m of texto.matchAll(MCP)) mcps.add(m[1])
      // Codex and Antigravity name the server without the prefix.
      const nombre = `${tool.name || ''} ${tool.title || ''} ${tool.input?.server || tool.input?.server_name || ''}`
      for (const s of conocidos) if (new RegExp(`(?:^|[^\\w-])${s.replace(/[^\w-]/g, '')}(?![\\w-])`).test(nombre)) mcps.add(s)
      for (const m of texto.matchAll(SKILL)) skills.add(m[1])
      const orden = String(tool.input?.command || tool.input?.cmd || (EJECUTA.test(tool.target || '') ? tool.target : '') || '')
      if (EJECUTA.test(orden)) for (const m of orden.matchAll(SCRIPT)) scripts.add(m[0].replace(/\\/g, '/'))
    },
    resumen: () => ({ mcps: [...mcps].sort(), skills: [...skills].sort(), scripts: [...scripts].sort() })
  }
}

export const unirRegistros = (...lista) => Object.fromEntries(['mcps', 'skills', 'scripts'].map((k) => [k, [...new Set(lista.flatMap((r) => r?.[k] || []))].sort()]))
