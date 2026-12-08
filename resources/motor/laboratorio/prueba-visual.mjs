// Prueba visual automática del Taller de Estilos: evalúa composicion.json en 3 instantes clave,
// detecta alertas de contraste/recorte/configuración y genera una hoja de contacto SVG determinista (prueba-visual.svg).
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluarPropiedades } from '../composicion/keyframes.mjs';
import { resolverComposicion } from '../composicion/esquema.mjs';
import { construirFiltroColor, resolverCamaraCss, resolverMascaraCss, SHADERS_GLSL, VERTEX_SHADER_FULLSCREEN } from '../composicion/shaders.mjs';

const TIEMPOS_PRUEBA = [0, 1.5, 3.0];

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function generarPruebaVisualEstilo({
  manifest = {},
  composicion = null,
  herramientas = null,
  formato = 'vertical',
  salidaDir = null
} = {}) {
  const esVertical = formato !== 'horizontal';
  const w = esVertical ? 1080 : 1920;
  const h = esVertical ? 1920 : 1080;
  const resuelta = resolverComposicion(composicion || {});
  const alertas = [];

  const shadersActivos = (resuelta.shaders || []).filter((s) => s && s.activo !== false).map((s) => s.tipo);
  const herramientasActivas = Array.isArray(herramientas?.activas) ? herramientas.activas : [];

  if (manifest?.motorBase === 'compositor' && !shadersActivos.length && !(resuelta.capas || []).length && !resuelta.camara) {
    alertas.push('El estilo usa motorBase "compositor" pero composicion.json no define shaders, capas ni cámara.');
  }

  const frames = TIEMPOS_PRUEBA.map((t) => {
    const grading = evaluarPropiedades(resuelta.colorGrading || {}, t);
    const camara = evaluarPropiedades(resuelta.camara || null, t);
    const filtro = construirFiltroColor(grading);
    const camCss = resolverCamaraCss(camara, t, w, h);
    const capasActivas = (resuelta.capas || [])
      .filter((c) => t >= c.inicio && t <= c.inicio + c.duracion)
      .map((c) => {
        const evalC = evaluarPropiedades(c, t - c.inicio);
        const mask = resolverMascaraCss(evalC.mascara, `m-${c.id}-${t}`);
        return { id: c.id, tipo: c.tipo, blendMode: evalC.blendMode || 'normal', mascara: Boolean(mask.clipPath) };
      });

    if (typeof grading.contraste === 'number' && grading.contraste > 1.8) {
      alertas.push(`En t=${t}s el contraste (${grading.contraste}) es muy alto y puede empastar sombras.`);
    }
    if (typeof grading.exposicion === 'number' && Math.abs(grading.exposicion) > 1.2) {
      alertas.push(`En t=${t}s la exposición (${grading.exposicion}) puede quemar o subexponer la escena.`);
    }

    return {
      t,
      grading,
      cssFilter: filtro.cssFilter,
      svgMatrix: filtro.svgMatrix,
      necesitaSvg: filtro.necesitaSvg,
      camaraTransform: camCss.transform,
      filterBlurPx: camCss.filterBlurPx,
      capasActivas
    };
  });

  const panelW = esVertical ? 180 : 280;
  const panelH = esVertical ? 320 : 158;
  const gap = 24;
  const totalW = 3 * panelW + 4 * gap;
  const totalH = panelH + 140;

  const panelsSvg = frames.map((f, idx) => {
    const x = gap + idx * (panelW + gap);
    const y = 64;
    const filterId = `grade-${idx}`;
    const bgA = '#0f172a';
    const bgB = idx === 1 ? '#1e293b' : '#0b1120';
    const zoomTag = f.camaraTransform ? 'cam' : 'fija';
    return `
    <g transform="translate(${x}, ${y})">
      ${f.necesitaSvg ? `<defs><filter id="${filterId}"><feColorMatrix type="matrix" values="${f.svgMatrix.join(' ')}"/></filter></defs>` : ''}
      <rect width="${panelW}" height="${panelH}" rx="12" fill="${bgA}" stroke="#334155" stroke-width="1.5"/>
      <g ${f.necesitaSvg ? `filter="url(#${filterId})"` : ''}>
        <rect x="8" y="8" width="${panelW - 16}" height="${panelH - 16}" rx="8" fill="${bgB}"/>
        <circle cx="${panelW / 2}" cy="${panelH * 0.42}" r="${Math.round(Math.min(panelW, panelH) * 0.22)}" fill="#38bdf8" opacity="0.28"/>
        <text x="${panelW / 2}" y="${panelH * 0.48}" text-anchor="middle" fill="#f8fafc" font-family="Inter, sans-serif" font-size="16" font-weight="800">${esc(manifest?.nombre || 'TRAMA')}</text>
        <text x="${panelW / 2}" y="${panelH * 0.62}" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="11">t=${f.t}s · ${zoomTag} · ${f.capasActivas.length} capas</text>
      </g>
      <text x="${panelW / 2}" y="${panelH + 22}" text-anchor="middle" fill="#cbd5e1" font-family="monospace" font-size="11">${esc(f.cssFilter || 'neutro')}</text>
    </g>`;
  }).join('\n');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <rect width="${totalW}" height="${totalH}" fill="#020617"/>
  <text x="${gap}" y="30" fill="#f8fafc" font-family="Inter, sans-serif" font-size="16" font-weight="800">Prueba Visual · ${esc(manifest?.nombre || manifest?.id || 'Estilo')} (${esc(formato)})</text>
  <text x="${gap}" y="48" fill="#94a3b8" font-family="monospace" font-size="11">preset: ${esc(resuelta.preset || 'custom')} · shaders: ${esc(shadersActivos.join(', ') || 'ninguno')} · herramientas: ${esc(herramientasActivas.slice(0, 6).join(', ') || 'base')}</text>
  ${panelsSvg}
  <text x="${gap}" y="${totalH - 16}" fill="${alertas.length ? '#fbbf24' : '#34d399'}" font-family="monospace" font-size="11">${alertas.length ? esc(alertas[0]) : 'OK: sin alertas de contraste, exposición ni composición'}</text>
</svg>`;

  let rutaSvg = null;
  let rutaHtml = null;
  const htmlWebGL = generarHtmlPruebaWebGL({ manifest, composicion: resuelta, formato });
  if (salidaDir) {
    mkdirSync(salidaDir, { recursive: true });
    rutaSvg = join(salidaDir, 'prueba-visual.svg');
    const tmp = `${rutaSvg}.${process.pid}.tmp`;
    writeFileSync(tmp, svg, 'utf8');
    renameSync(tmp, rutaSvg);

    rutaHtml = join(salidaDir, 'prueba-visual.html');
    const tmpH = `${rutaHtml}.${process.pid}.tmp`;
    writeFileSync(tmpH, htmlWebGL, 'utf8');
    renameSync(tmpH, rutaHtml);
  }

  return {
    ok: true,
    rutaSvg,
    rutaHtml,
    svg,
    frames,
    shadersActivos,
    herramientasActivas,
    alertas: [...new Set(alertas)],
    resumen: `${frames.length} instantes evaluados · ${shadersActivos.length} shaders · ${alertas.length} alertas`
  };
}

/**
 * Genera una vista previa HTML autocontenida con WebGL real para ejecutar los shaders GLSL del estilo en navegador.
 */
export function generarHtmlPruebaWebGL({ manifest = {}, composicion = null, formato = 'vertical' } = {}) {
  const resuelta = resolverComposicion(composicion || {});
  const activos = (resuelta.shaders || []).filter((s) => s && s.activo !== false);
  const primero = activos[0] || { tipo: 'color-grading', opacidad: 0.6 };
  const frag = primero.tipo === 'custom'
    ? (primero.codigo || SHADERS_GLSL['color-grading'])
    : (SHADERS_GLSL[primero.tipo] || SHADERS_GLSL['color-grading']);
  const w = formato === 'horizontal' ? 960 : 540;
  const h = formato === 'horizontal' ? 540 : 960;
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Prueba WebGL · ${esc(manifest?.nombre || 'TRAMA')}</title>
  <style>body{margin:0;background:#020617;color:#f8fafc;display:grid;place-items:center;min-height:100vh;font-family:Inter,sans-serif}canvas{width:${w}px;height:${h}px;border-radius:12px;border:1px solid #334155}</style>
</head>
<body>
  <canvas id="gl" width="${w}" height="${h}"></canvas>
  <script>
    const canvas = document.getElementById('gl');
    const gl = canvas.getContext('webgl');
    const vsSrc = ${JSON.stringify(VERTEX_SHADER_FULLSCREEN)};
    const fsSrc = ${JSON.stringify(frag)};
    if (gl) {
      const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc.replace('uv', 'position.xy*0.5+0.5').replace('attribute', 'attribute')));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'position');
      if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
      const uRes = gl.getUniformLocation(prog, 'uResolution');
      const uInt = gl.getUniformLocation(prog, 'uIntensity');
      if (uRes) gl.uniform2f(uRes, ${w}, ${h});
      if (uInt) gl.uniform1f(uInt, ${Number.isFinite(primero.opacidad) ? primero.opacidad : 0.7});
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  </script>
</body>
</html>`;
}
