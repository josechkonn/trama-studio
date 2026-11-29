import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  construirContextoMemoriaCompacto,
  construirMapaBoveda,
  contarNotasBoveda,
  crearNotaMarkdown,
  eliminarNotaMarkdown,
  guardarNotaMarkdown,
  leerNotaMarkdown,
  obtenerGrafoLocal,
  parsearMarkdownNota,
  rutaBovedaMemoria,
  sincronizarBovedaMarkdown
} from '../resources/motor/memoria-vault.mjs';

function crearEntornoPrueba() {
  const base = mkdtempSync(join(tmpdir(), 'trama-memoria-vault-'));
  const ws = join(base, 'workspace');
  const appSupport = join(base, 'app-support');
  mkdirSync(ws, { recursive: true });
  mkdirSync(join(appSupport, 'data', 'creador'), { recursive: true });

  // Simular proyectos de MÚLTIPLES estilos de TRAMA Studio (no solo Modo Creador)
  const proyectos = {
    guardado: new Date().toISOString(),
    proyectos: [
      {
        id: 'proj_1760000001000',
        titulo: 'Cómo funciona Claude Code con agentes locales',
        estilo: 'explicativo-3d',
        formato: 'horizontal',
        duracionSegundos: 180,
        ideaData: { tema: 'Claude Code y agentes', angulo: 'Guía visual 3D de flujos agénticos con Claude y MCP' },
        guionData: {
          titulo: 'Cómo funciona Claude Code con agentes locales',
          escenas: [
            { numero: 1, nombre: 'Gancho inicial', locucion: 'Deja de programar línea por línea cuando Claude Code puede orquestar tus agentes con MCP.' },
            { numero: 2, nombre: 'Arquitectura MCP', locucion: 'Conectamos Claude Code con Docker y GitHub para automatizar pruebas.' }
          ]
        }
      },
      {
        id: 'proj_1760000002000',
        titulo: 'Tutorial rápido de Supabase y Vercel para SaaS',
        estilo: 'tutorial-web',
        formato: 'horizontal',
        duracionSegundos: 420,
        ideaData: { tema: 'Supabase y Vercel', angulo: 'Despliegue paso a paso con autenticación real' },
        guionData: {
          titulo: 'Tutorial rápido de Supabase y Vercel para SaaS',
          escenas: [
            { numero: 1, nombre: 'Panel de Supabase', locucion: 'En este tutorial configuramos Supabase Auth y Vercel Edge.' }
          ]
        }
      },
      {
        id: 'proj_1760000003000',
        titulo: 'Alerta: el error que arruina tus prompts en Gemini',
        estilo: 'libre',
        formato: 'vertical',
        duracionSegundos: 55,
        ideaData: { tema: 'Prompts en Gemini', angulo: 'Contrarian alerta sobre contexto limpio y Markdown' },
        guionData: {
          titulo: 'Alerta: el error que arruina tus prompts en Gemini',
          escenas: [
            { numero: 1, nombre: 'Contrarian Hook', locucion: 'El error de meter prompts gigantes a Gemini desperdicia el 80% de tus tokens.' }
          ]
        }
      }
    ]
  };
  writeFileSync(join(ws, 'trama-proyectos.json'), JSON.stringify(proyectos, null, 2));

  // Simular cuenta propia de TikTok
  const cuentaPropia = {
    handle: '@academiabitalier',
    videos: [
      {
        id: 'tk_9001',
        titulo: 'GitHub Student Pack gratis para estudiantes con Claude y Copilot',
        descripcion: 'Aprovecha GitHub Student Pack gratis #github #ia #estudiantes',
        vistas: 48200,
        ratioVsMediana: 4.1,
        fecha: new Date(Date.now() - 3 * 86400_000).toISOString(),
        url: 'https://www.tiktok.com/@academiabitalier/video/9001'
      }
    ]
  };
  writeFileSync(join(appSupport, 'data', 'creador', 'cuenta-propia.json'), JSON.stringify(cuentaPropia, null, 2));

  return { base, ws, appSupport };
}

test('parsearMarkdownNota extrae frontmatter, ## ideas, #tags y [[wikilinks]] ignorando bloques de código', () => {
  const md = [
    '---',
    'tipo: video',
    'titulo: "Prueba Obsidian"',
    'tags: ["ia", "agentes"]',
    '---',
    '',
    '# Prueba Obsidian',
    '',
    '## Resumen',
    'Usamos [[Entidades/claude|Claude]] junto a [[Temas/agentes]] #vibe-coding.',
    '',
    '## Arquitectura de Agentes',
    '### Memoria en Markdown',
    '```js',
    'const fake = "[[NoDebeContarse]] #fakeTag";',
    '```',
    '',
    '## Conexiones',
    '- [[Videos TRAMA/otro-video]]'
  ].join('\n');

  const res = parsearMarkdownNota(md, 'Videos TRAMA/prueba.md');
  assert.equal(res.titulo, 'Prueba Obsidian');
  assert.equal(res.frontmatter.tipo, 'video');
  assert.ok(res.ideas.includes('Resumen'));
  assert.ok(res.ideas.includes('Arquitectura de Agentes'));
  assert.ok(res.ideas.includes('Memoria en Markdown'));
  assert.ok(!res.ideas.includes('Conexiones'));
  assert.ok(res.tags.includes('ia'));
  assert.ok(res.tags.includes('vibe-coding'));
  assert.ok(!res.tags.includes('fakeTag'));
  const targets = res.wikilinks.map((w) => w.target);
  assert.deepEqual(targets, ['Entidades/claude', 'Temas/agentes', 'Videos TRAMA/otro-video']);
  assert.equal(res.wikilinks[0].alias, 'Claude');
  assert.ok(res.tokens > 20);
});

test('sincronizarBovedaMarkdown crea bóveda .md multi-estilo y genera grafo compatible con second-brain-black-hole', () => {
  const { base, ws, appSupport } = crearEntornoPrueba();
  try {
    const sync = sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });
    assert.ok(sync.escritas >= 8, `Debió escribir >=8 notas .md, escribió ${sync.escritas}`);
    assert.ok(existsSync(join(rutaBovedaMemoria(ws), '_INDICE.md')));

    const mapa = construirMapaBoveda({ workspaceRoot: ws, bytesCrudosEstimados: sync.bytesCrudosEstimados });
    assert.ok(mapa.totalNotas >= 8);
    assert.ok(mapa.totalEnlaces >= 6);

    // Verifica que están TODOS los estilos (explicativo-3d, tutorial-web, libre) + TikTok Propio
    const estilosPresentes = new Set(mapa.notas.map((n) => n.estilo).filter(Boolean));
    assert.ok(estilosPresentes.has('explicativo-3d'));
    assert.ok(estilosPresentes.has('tutorial-web'));
    assert.ok(estilosPresentes.has('libre'));
    assert.ok(mapa.carpetas.some((c) => c.nombre === 'Videos TRAMA'));
    assert.ok(mapa.carpetas.some((c) => c.nombre === 'TikTok Propio'));
    assert.ok(mapa.carpetas.some((c) => c.nombre === 'Entidades'));

    // Verifica contrato exacto de second-brain-black-hole
    const bh = mapa.blackHoleGraph;
    assert.equal(bh.owner, 'TRAMA Studio · Bóveda');
    assert.equal(bh.nodes.length, mapa.totalNotas);
    assert.ok(bh.edges.length >= 6);
    assert.ok(Object.keys(bh.regions).length >= 3);
    for (const reg of Object.values(bh.regions)) {
      assert.equal(reg.center.length, 3);
      assert.equal(reg.spread.length, 3);
      assert.ok(typeof reg.density === 'number');
    }
    const videoNode = bh.nodes.find((n) => n.path.startsWith('Videos TRAMA/'));
    assert.ok(videoNode);
    assert.ok(Array.isArray(videoNode.ideas) && videoNode.ideas.length >= 2);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('obtenerGrafoLocal respeta filtros de Obsidian 1.14.5 (profundidad, forelinks, backlinks, interlinks, tags)', () => {
  const { base, ws, appSupport } = crearEntornoPrueba();
  try {
    sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    const claudeVideo = mapa.notas.find((n) => n.carpeta === 'Videos TRAMA' && n.titulo.includes('Claude Code'));
    assert.ok(claudeVideo);

    const g1 = obtenerGrafoLocal(mapa, claudeVideo.path, {
      profundidad: 1,
      incluirSalientes: true,
      incluirEntrantes: true,
      incluirInterconexiones: false,
      incluirTags: false
    });
    assert.equal(g1.centro, claudeVideo.path);
    assert.ok(g1.nodos.some((n) => n.esCentro));
    assert.ok(g1.nodos.length >= 3);

    const g2 = obtenerGrafoLocal(mapa, claudeVideo.path, {
      profundidad: 2,
      incluirSalientes: true,
      incluirEntrantes: true,
      incluirInterconexiones: true,
      incluirTags: true
    });
    assert.ok(g2.nodos.length > g1.nodos.length, 'Profundidad 2 + tags debe incluir más nodos que profundidad 1');
    assert.ok(g2.nodos.some((n) => n.esTag), 'Debe incluir nodos de #tags cuando incluirTags=true');

    const soloSalientes = obtenerGrafoLocal(mapa, claudeVideo.path, {
      profundidad: 1,
      incluirSalientes: true,
      incluirEntrantes: false
    });
    assert.ok(soloSalientes.aristas.every((a) => a.origen === claudeVideo.path));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('CRUD de notas .md preserva ediciones manuales en resincronización y bloquea path traversal', () => {
  const { base, ws, appSupport } = crearEntornoPrueba();
  try {
    sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });

    // Crear nota manual
    const creada = crearNotaMarkdown(ws, {
      carpeta: 'Notas',
      titulo: 'Reglas de voz de Bity',
      contenido: 'Usar pausas cortas y conectar con [[Entidades/claude]] y [[SinCrearTodavia]].',
      tags: ['bity', 'voz']
    });
    assert.ok(creada.path.startsWith('Notas/'));
    assert.ok(creada.unresolvedLinks.includes('SinCrearTodavia'));

    // Editar nota generada automáticamente: debe preservarse al resincronizar
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    const entClaude = mapa.notas.find((n) => n.path === 'Entidades/claude.md');
    assert.ok(entClaude);
    const leida = leerNotaMarkdown(ws, entClaude.path);
    assert.ok(leida.backlinks.some((b) => b.path === creada.path), 'La nota manual debe aparecer en backlinks de Entidades/claude.md');

    const marcaPersonal = 'MI NOTA PERSONAL DEL CREADOR';
    guardarNotaMarkdown(ws, entClaude.path, `${leida.contenido}\n\n## Notas del Creador\n${marcaPersonal}\n`);
    sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });
    const trasSync = readFileSync(join(rutaBovedaMemoria(ws), entClaude.path), 'utf8');
    assert.ok(trasSync.includes(marcaPersonal), 'La edición manual debe sobrevivir a sincronizarBovedaMarkdown');

    // Path traversal rechazado
    assert.throws(() => leerNotaMarkdown(ws, '../../etc/passwd'), /inválida|fuera|denegado/i);
    assert.throws(() => guardarNotaMarkdown(ws, '../escape.md', 'x'), /inválida|fuera|denegado/i);

    // Eliminar nota manual
    const del = eliminarNotaMarkdown(ws, creada.path);
    assert.equal(del.eliminado, true);
    assert.ok(!existsSync(join(rutaBovedaMemoria(ws), creada.path)));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('construirContextoMemoriaCompacto comparte conocimiento multi-estilo con estricto presupuesto de tokens', () => {
  const { base, ws, appSupport } = crearEntornoPrueba();
  try {
    sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });
    crearNotaMarkdown(ws, {
      carpeta: 'Notas',
      titulo: 'Estilo visual para agentes con Claude',
      contenido: 'Mostrar diagramas limpios de MCP con colores oscuros.'
    });

    const ctx = construirContextoMemoriaCompacto({
      tema: 'Cómo construir agentes con Claude Code y MCP',
      estilo: 'motion-flujo',
      workspaceRoot: ws,
      appSupportDir: appSupport,
      maxTokens: 420
    });

    assert.ok(ctx.texto.includes('MEMORIA COMPARTIDA DE TRAMA STUDIO'));
    assert.ok(ctx.texto.includes('Claude Code') || ctx.texto.includes('claude'));
    assert.ok(ctx.texto.includes('motion-flujo'));
    assert.ok(ctx.tokens <= 430, `El contexto compacto excedió presupuesto: ${ctx.tokens} tokens`);
    assert.ok(ctx.notasUsadas >= 2);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('contarNotasBoveda cuenta las notas .md sin construir el mapa (0 si la bóveda no existe)', () => {
  const { base, ws, appSupport } = crearEntornoPrueba();
  try {
    assert.equal(contarNotasBoveda({ workspaceRoot: ws }), 0);
    sincronizarBovedaMarkdown({ workspaceRoot: ws, appSupportDir: appSupport });
    const mapa = construirMapaBoveda({ workspaceRoot: ws });
    assert.ok(mapa.totalNotas > 0);
    assert.equal(contarNotasBoveda({ workspaceRoot: ws }), mapa.totalNotas);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
