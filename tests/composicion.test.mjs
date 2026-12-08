import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  EASINGS,
  esPistaKeyframes,
  evaluarPista,
  evaluarPropiedades
} from '../resources/motor/composicion/keyframes.mjs';
import {
  BLEND_MODES,
  PRESETS_LOOK,
  TIPOS_CAPA,
  TIPOS_SHADER,
  validarComposicion,
  resolverComposicion,
  resumenComposicionParaIA
} from '../resources/motor/composicion/esquema.mjs';
import {
  SHADERS_GLSL,
  VERTEX_SHADER_FULLSCREEN,
  construirFiltroColor,
  resolverCamaraCss,
  resolverMascaraCss,
  resolverTransicionCss
} from '../resources/motor/composicion/shaders.mjs';
import {
  hidratarComposicion,
  cargarComposicionEstilo
} from '../resources/motor/composicion/hidratar.mjs';
import {
  MOTORES_BASE,
  guardarEstiloUsuario,
  leerEstiloUsuario,
  verificarEstiloNativo
} from '../resources/motor/estilos-paquete.mjs';
import { estiloDeMotor, validarInterfaz } from '../resources/motor/interfaz/capacidades.mjs';
import { validarPlanEscena, TECNICAS_ESCENA } from '../resources/motor/plan-escenas/esquema.mjs';
import { hidratarEscenasDesdePlanes } from '../resources/motor/produccion.mjs';
import { promptArquitectoEstilos, crearSesionEstilo } from '../resources/motor/laboratorio/taller-estilos.mjs';
import { generarPruebaVisualEstilo } from '../resources/motor/laboratorio/prueba-visual.mjs';
import { seccionEstiloUsuario } from '../resources/motor/estilo-usuario-runtime.mjs';

test('keyframes: interpolación linear, hold, step, ease, cubic-bezier, spring, vectores y colores hex', () => {
  const linear = { keyframes: [{ t: 2, v: 100 }, { t: 0, v: 0, easing: 'linear' }] }; // desordenado a propósito
  assert.equal(esPistaKeyframes(linear), true);
  assert.equal(evaluarPista(linear, -1), 0);
  assert.equal(evaluarPista(linear, 1), 50);
  assert.equal(evaluarPista(linear, 5), 100);

  const hold = { keyframes: [{ t: 0, v: 10, easing: 'hold' }, { t: 2, v: 90 }] };
  assert.equal(evaluarPista(hold, 1.99), 10);
  assert.equal(evaluarPista(hold, 2), 90);

  const step = { keyframes: [{ t: 0, v: 1, easing: 'step' }, { t: 1, v: 2 }] };
  assert.equal(evaluarPista(step, 0.5), 1);
  assert.equal(evaluarPista(step, 1), 2);

  const bezier = { keyframes: [{ t: 0, v: 0, easing: [0.42, 0, 0.58, 1] }, { t: 1, v: 100 }] };
  const mid = evaluarPista(bezier, 0.5);
  assert.ok(Math.abs(mid - 50) < 1, `cubic-bezier simétrico en 0.5 = ${mid}`);

  const spring = { keyframes: [{ t: 0, v: 0, easing: 'spring', spring: { stiffness: 180, damping: 18 } }, { t: 1, v: 100 }] };
  assert.equal(evaluarPista(spring, 0), 0);
  assert.equal(evaluarPista(spring, 1), 100);
  assert.ok(evaluarPista(spring, 0.5) > 0);

  const vec = { keyframes: [{ t: 0, v: [0, 0, 0] }, { t: 1, v: [10, 20, 30] }] };
  assert.deepEqual(evaluarPista(vec, 0.5), [5, 10, 15]);

  const color = { keyframes: [{ t: 0, v: '#000000' }, { t: 1, v: '#ff00ff' }] };
  assert.equal(evaluarPista(color, 0.5), '#800080');

  const evalObj = evaluarPropiedades({ zoom: linear, staticProp: 42 }, 1);
  assert.deepEqual(evalObj, { zoom: 50, staticProp: 42 });
  assert.ok(typeof EASINGS['ease-in-out'] === 'function');
});

test('esquema: valida presets, shaders custom contra archivos, capas, cámara y fusión resolverComposicion', () => {
  for (const preset of Object.keys(PRESETS_LOOK)) {
    const v = validarComposicion({ preset });
    assert.equal(v.valido, true, `preset ${preset} debe ser válido`);
  }

  const badPreset = validarComposicion({ preset: 'no-existe' });
  assert.equal(badPreset.valido, false);

  const customMissing = validarComposicion(
    { shaders: [{ tipo: 'custom', archivo: 'shaders/fx.frag' }] },
    { archivos: ['manifest.json', 'SKILL.md'] }
  );
  assert.equal(customMissing.valido, false);

  const customOk = validarComposicion(
    {
      preset: 'cine-teal-orange',
      colorGrading: { contraste: { keyframes: [{ t: 0, v: 1 }, { t: 2, v: 1.2 }] } },
      camara: { fov: 45, posicion: [0, 0, 0], zoom: 1.1, shake: 0.2 },
      shaders: [{ id: 'fx1', tipo: 'custom', archivo: 'shaders/fx.frag', blendMode: 'screen', opacidad: 0.7 }],
      capas: [{ id: 'c1', tipo: 'solido', inicio: 0, duracion: 3, blendMode: 'multiply' }],
      transicion: { tipo: 'glitch', duracion: 0.4 }
    },
    { archivos: ['manifest.json', 'SKILL.md', 'shaders/fx.frag'] }
  );
  assert.equal(customOk.valido, true, customOk.problemas.join('; '));

  const merged = resolverComposicion(
    { preset: 'cine-teal-orange', colorGrading: { contraste: 1.1 } },
    { colorGrading: { contraste: 1.4 }, shaders: [{ id: 'preset-grain', tipo: 'grain', opacidad: 0.5 }] }
  );
  assert.equal(merged.colorGrading.contraste, 1.4);
  const grain = merged.shaders.find((s) => s.id === 'preset-grain');
  assert.equal(grain.opacidad, 0.5);
  assert.ok(BLEND_MODES.includes('overlay'));
  assert.ok(resumenComposicionParaIA().includes('composicion.json'));
});

test('shaders: construirFiltroColor, resolverCamaraCss y librería GLSL completa', () => {
  assert.ok(VERTEX_SHADER_FULLSCREEN.includes('vUv'));
  for (const tipo of TIPOS_SHADER.filter((t) => t !== 'custom')) {
    assert.ok(typeof SHADERS_GLSL[tipo] === 'string' && SHADERS_GLSL[tipo].includes('gl_FragColor'), `Falta shader ${tipo}`);
  }

  const neutro = construirFiltroColor({});
  assert.equal(neutro.cssFilter, '');
  assert.equal(neutro.necesitaSvg, false);
  assert.equal(neutro.svgMatrix.length, 20);

  const graded = construirFiltroColor({ exposicion: 0.5, contraste: 1.2, saturacion: 1.3, temperatura: 0.2, lift: [0.02, 0, -0.02] });
  assert.ok(graded.cssFilter.includes('brightness('));
  assert.ok(graded.cssFilter.includes('contrast(1.200)'));
  assert.equal(graded.necesitaSvg, true);
  assert.equal(graded.svgMatrix.length, 20);

  const camA = resolverCamaraCss({ fov: 50, zoom: 1.2, shake: 0.4, posicion: [10, -5, 0], rotacion: [1, 2, 0], dof: 3 }, 1.5, 1920, 1080);
  const camB = resolverCamaraCss({ fov: 50, zoom: 1.2, shake: 0.4, posicion: [10, -5, 0], rotacion: [1, 2, 0], dof: 3 }, 1.5, 1920, 1080);
  assert.equal(camA.transform, camB.transform);
  assert.equal(camA.filterBlurPx, 3);
  assert.ok(camA.transform.includes('perspective('));
});

test('integración estilos, capacidades, plan-escenas y taller-estilos para motorBase compositor', async () => {
  assert.ok(MOTORES_BASE.includes('compositor'));
  assert.equal(estiloDeMotor('compositor'), 'compositor');
  assert.equal(validarInterfaz({ entradas: { grabacionesWeb: 'ia-decide' } }, { motorBase: 'compositor' }).valido, true);
  assert.equal(validarInterfaz({ voz: { origen: 'grabacion' } }, { motorBase: 'compositor' }).valido, true);

  const ws = mkdtempSync(join(tmpdir(), 'trama-comp-'));
  try {
    const manifest = {
      schemaVersion: 1,
      id: 'cine-shader-test',
      nombre: 'Cine Shader Test',
      descripcion: 'Estilo con composición y shaders GLSL.',
      motorBase: 'compositor',
      etapas: [{ nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }]
    };
    const skillMd = '---\nname: cine-shader-test\ndescription: Estilo de prueba\n---\n\n## Formato\nSoporta vertical 9:16 y horizontal 16:9.\n';
    const composicionJson = JSON.stringify({
      version: 1,
      preset: 'cine-teal-orange',
      shaders: [{ tipo: 'custom', archivo: 'shaders/custom.frag', opacidad: 0.6 }]
    });

    const saved = await guardarEstiloUsuario(ws, {
      manifest,
      skillMd,
      archivosExtra: [
        { ruta: 'composicion.json', datos: composicionJson },
        { ruta: 'shaders/custom.frag', datos: 'void main(){ gl_FragColor = vec4(1.0); }' }
      ]
    });
    assert.equal(saved.verificacion.valido, true, saved.verificacion.errores.join('; '));

    const leido = await leerEstiloUsuario(ws, 'cine-shader-test');
    assert.equal(leido.composicion.preset, 'cine-teal-orange');

    const sec = await seccionEstiloUsuario({ workspace: ws, id: 'cine-shader-test', motorDir: '/tmp', skillsDir: '/tmp', enfoque: 'render' });
    assert.ok(sec.includes('cine-teal-orange'));

    const verBad = verificarEstiloNativo({
      manifest,
      skillMd,
      archivos: ['manifest.json', 'SKILL.md', 'composicion.json'],
      composicion: { shaders: [{ tipo: 'custom', archivo: 'shaders/no-existe.frag' }] }
    });
    assert.equal(verBad.valido, false);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }

  const planOk = validarPlanEscena({
    escena: 'esc-1',
    duracion: 4,
    intencion: 'Impacto visual',
    tomas: [{
      id: 't1',
      inicio: 0,
      duracion: 4,
      encuadre: { plano: 'medio', angulo: 'frontal', composicion: 'tercios' },
      camara: { movimiento: 'push-in' },
      luz: { esquema: 'key+rim', direccion: 'lateral', temperatura: 'cálida', contraste: 'alto' },
      imagen: 'escena con glow',
      recursos: [{ tipo: 'generado', descripcion: 'fondo' }],
      tecnicaCine: 'anamórfico',
      tecnicaEdicion: { corte: 'duro', ritmo: 'rápido' },
      necesitaPrompt: false,
      composicion: { preset: 'cyber-neon' }
    }]
  });
  assert.equal(planOk.valido, true, planOk.problemas.join('; '));

  const planBad = validarPlanEscena({
    escena: 'esc-1',
    duracion: 4,
    intencion: 'Impacto visual',
    tomas: [{
      id: 't1',
      inicio: 0,
      duracion: 4,
      encuadre: { plano: 'medio', angulo: 'frontal', composicion: 'tercios' },
      camara: { movimiento: 'push-in' },
      luz: { esquema: 'key+rim', direccion: 'lateral', temperatura: 'cálida', contraste: 'alto' },
      imagen: 'escena',
      recursos: [{ tipo: 'generado', descripcion: 'fondo' }],
      tecnicaCine: 'anamórfico',
      tecnicaEdicion: { corte: 'duro', ritmo: 'rápido' },
      necesitaPrompt: false,
      composicion: { preset: 'inventado' }
    }]
  });
  assert.equal(planBad.valido, false);

  const prompt = promptArquitectoEstilos({ sesion: { borrador: { manifest: { motorBase: 'compositor' } } }, mensaje: 'crea estilo' });
  assert.ok(prompt.includes('compositor'));
  assert.ok(prompt.includes('composicion.json'));
});

test('escenas híbridas: TECNICAS_ESCENA e hidratarEscenasDesdePlanes conecta clips Chrome y composicion por escena', () => {
  assert.ok(TECNICAS_ESCENA.includes('3d-threejs'));
  assert.ok(TECNICAS_ESCENA.includes('grabacion-chrome'));
  assert.ok(TECNICAS_ESCENA.includes('clip-grabado'));

  const planHibrido = validarPlanEscena({
    escena: 'esc-1',
    duracion: 4,
    intencion: 'Mostrar web y 3D',
    tecnica: 'grabacion-chrome',
    tomas: [{
      id: 't1',
      inicio: 0,
      duracion: 4,
      tecnica: 'grabacion-chrome',
      encuadre: { plano: 'medio', angulo: 'frontal', composicion: 'centro' },
      camara: { movimiento: 'fijo' },
      luz: { esquema: 'natural', direccion: 'frontal', temperatura: 'neutra', contraste: 'medio' },
      imagen: 'captura web',
      recursos: [{ tipo: 'captura', descripcion: 'web en vivo' }],
      tecnicaCine: 'pantalla',
      tecnicaEdicion: { corte: 'limpio', ritmo: 'medio' },
      necesitaPrompt: false,
      composicion: { preset: 'clean-apple' }
    }]
  });
  assert.equal(planHibrido.valido, true, planHibrido.problemas.join('; '));

  const dir = mkdtempSync(join(tmpdir(), 'trama-hidr-'));
  try {
    mkdirSync(join(dir, 'planes'), { recursive: true });
    mkdirSync(join(dir, 'recursos', 'web'), { recursive: true });
    writeFileSync(join(dir, 'recursos', 'web', 't1.mp4'), 'fake-mp4');
    writeFileSync(join(dir, 'planes', 'escena-01.json'), JSON.stringify({
      tomas: [{
        id: 't1',
        recursos: [{ tipo: 'captura', fuente: 'recursos/web/t1.mp4' }],
        composicion: { colorGrading: { contraste: 1.25 } }
      }]
    }));

    const hidratadas = hidratarEscenasDesdePlanes({
      scenes: [{ id: 's1', title: 'S1', text: 'Hola', duration: 4 }],
      researchPath: dir,
      compositorBase: { preset: 'cine-teal-orange' }
    });
    assert.equal(hidratadas[0].media.type, 'video');
    assert.ok(hidratadas[0].media.path.endsWith('t1.mp4'));
    assert.equal(hidratadas[0].composicion.preset, 'cine-teal-orange');
    assert.equal(hidratadas[0].composicion.colorGrading.contraste, 1.25);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('hidratar: resuelve shaders .frag desde disco, bloquea traversal y hereda composicion.json del estilo', async () => {
  const ws = mkdtempSync(join(tmpdir(), 'trama-hidr-'));
  try {
    const manifest = {
      schemaVersion: 1,
      id: 'estilo-frag-auto',
      nombre: 'Estilo Frag Auto',
      descripcion: 'Estilo con shader .frag y composicion.json heredada.',
      motorBase: 'compositor',
      etapas: [{ nombre: 'Video', listo: 'out/video.mp4', fase: 'video' }]
    };
    const skillMd = '---\nname: estilo-frag-auto\ndescription: Prueba\n---\n';
    const fragCode = 'precision mediump float; uniform sampler2D uTexture; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uTexture, vUv); }';
    await guardarEstiloUsuario(ws, {
      manifest,
      skillMd,
      archivosExtra: [
        {
          ruta: 'composicion.json',
          datos: JSON.stringify({
            version: 1,
            preset: 'kodak-warm',
            shaders: [{ id: 'custom-tex', tipo: 'custom', archivo: 'shaders/lens.frag', opacidad: 0.8 }],
            capas: [
              {
                id: 'capa-shader',
                tipo: 'shader',
                inicio: 0,
                duracion: 5,
                contenido: { shader: { tipo: 'custom', archivo: 'shaders/lens.frag' } }
              }
            ]
          })
        },
        { ruta: 'shaders/lens.frag', datos: fragCode }
      ]
    });

    const heredada = await cargarComposicionEstilo({
      workspace: ws,
      estiloId: 'estilo-frag-auto',
      override: { colorGrading: { contraste: 1.35 } }
    });
    assert.equal(heredada.preset, 'kodak-warm');
    assert.equal(heredada.colorGrading.contraste, 1.35);
    assert.equal(heredada.shaders.find((s) => s.id === 'custom-tex').codigo, fragCode);
    assert.equal(heredada.capas[0].contenido.shader.codigo, fragCode);

    const traversal = hidratarComposicion(
      { shaders: [{ tipo: 'custom', archivo: '../secreto.frag' }] },
      { baseDir: join(ws, 'estilos-usuario', 'estilo-frag-auto') }
    );
    assert.equal(traversal.shaders[0].codigo, undefined);
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});

test('shaders: resolverCamaraCss calcula transformOrigin desde objetivo para encuadre', () => {
  const defecto = resolverCamaraCss({ zoom: 1.2 }, 0, 1920, 1080);
  assert.equal(defecto.transformOrigin, '50% 50%');

  const tercios = resolverCamaraCss({ zoom: 1.4, objetivo: [0.3, 0.25] }, 0, 1920, 1080);
  assert.equal(tercios.transformOrigin, '30% 25%');
});

test('FBO shaders, máscaras Bézier animadas y capas flujo en compositor', () => {
  for (const s of ['pixelate', 'displace', 'rgb-split', 'directional-blur']) {
    assert.ok(TIPOS_SHADER.includes(s), `${s} en TIPOS_SHADER`);
    assert.ok(SHADERS_GLSL[s].includes('uTexture'), `${s} muestrea uTexture`);
  }
  assert.ok(TIPOS_CAPA.includes('flujo'));

  const circ = resolverMascaraCss({ tipo: 'circulo', radio: 40, centro: [50, 50] });
  assert.equal(circ.clipPath, 'circle(40.00% at 50.00% 50.00%)');

  const pol = resolverMascaraCss({ tipo: 'poligono', puntos: [[0, 0], [100, 0], [50, 100]] });
  assert.equal(pol.clipPath, 'polygon(0.00% 0.00%, 100.00% 0.00%, 50.00% 100.00%)');

  const ins = resolverMascaraCss({ tipo: 'inset', inset: [10, 10, 10, 10], radio: 8 });
  assert.equal(ins.clipPath, 'inset(10.00% 10.00% 10.00% 10.00% round 8.00%)');

  const bezierTrack = {
    tipo: 'bezier',
    puntos: [
      { p: [0, 0], cp2: [0.5, 0] },
      { p: { keyframes: [{ t: 0, v: [1, 0.2] }, { t: 1, v: [1, 0.8] }] }, cp1: [1, 0] },
      { p: [0, 1] }
    ]
  };
  const bez0 = resolverMascaraCss(evaluarPropiedades(bezierTrack, 0), 'mask-test');
  const bez1 = resolverMascaraCss(evaluarPropiedades(bezierTrack, 1), 'mask-test');
  assert.equal(bez0.clipPath, 'url(#mask-test)');
  assert.ok(bez0.svgPath.startsWith('M 0.0000 0.0000'));
  assert.notEqual(bez0.svgPath, bez1.svgPath);

  const compOk = validarComposicion({
    capas: [
      {
        id: 'k1',
        tipo: 'flujo',
        inicio: 0,
        duracion: 4,
        mascara: bezierTrack,
        contenido: { titular: 'Híbrido', dato: '300%' }
      },
      {
        id: 'm1',
        tipo: 'media',
        inicio: 0,
        duracion: 4,
        contenido: {
          src: 'clip.mp4',
          mediaType: 'video',
          shaders: [{ tipo: 'pixelate', opacidad: 0.5 }, { tipo: 'rgb-split', opacidad: 0.4 }]
        }
      }
    ]
  });
  assert.equal(compOk.valido, true, compOk.problemas.join('; '));
});

test('generarPruebaVisualEstilo genera prueba-visual.svg determinista y detecta alertas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trama-prueba-vis-'));
  try {
    const res = generarPruebaVisualEstilo({
      manifest: { id: 'cine-test', nombre: 'Cine Test', motorBase: 'compositor' },
      composicion: {
        preset: 'cine-teal-orange',
        colorGrading: { contraste: 2.1 },
        camara: { zoom: { keyframes: [{ t: 0, v: 1 }, { t: 3, v: 1.1 }] } }
      },
      herramientas: { activas: ['3d', 'shaders-glsl', 'color-grading'] },
      formato: 'vertical',
      salidaDir: dir
    });
    assert.equal(res.ok, true);
    assert.equal(res.frames.length, 3);
    assert.ok(res.alertas.some((a) => a.includes('contraste')));
    assert.equal(existsSync(res.rutaSvg), true);
    assert.equal(existsSync(res.rutaHtml), true);
    const svg = readFileSync(res.rutaSvg, 'utf8');
    const html = readFileSync(res.rutaHtml, 'utf8');
    assert.ok(svg.includes('<svg') && svg.includes('Cine Test'));
    assert.ok(html.includes('getContext(\'webgl\')') && html.includes('gl_FragColor'));

    const ses = crearSesionEstilo(dir, { titulo: 'Estilo Nuevo' });
    assert.equal(ses.borrador.manifest.motorBase, 'compositor');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolverTransicionCss soporta wipe, glitch, flash, blur, fade, slide, zoom y none', () => {
  const wipe0 = resolverTransicionCss({ tipo: 'wipe', duracion: 0.5 }, 0, 3);
  assert.equal(wipe0.clipPath, 'inset(0 100.00% 0 0)');
  const wipeDone = resolverTransicionCss({ tipo: 'wipe', duracion: 0.5 }, 0.6, 3);
  assert.equal(wipeDone.clipPath, undefined);

  const flashMid = resolverTransicionCss({ tipo: 'flash', duracion: 0.4 }, 0.14, 3);
  assert.ok(flashMid.flashOpacity > 0.8);

  const blurStart = resolverTransicionCss({ tipo: 'blur', duracion: 0.4 }, 0, 3);
  assert.ok(blurStart.filter.includes('blur('));

  const glitchStart = resolverTransicionCss({ tipo: 'glitch', duracion: 0.4 }, 0.05, 3);
  assert.ok(glitchStart.transform.includes('skewX('));

  const fadeStart = resolverTransicionCss({ tipo: 'fade', duracion: 0.5 }, 0, 3);
  assert.equal(fadeStart.opacity, 0);

  const none = resolverTransicionCss({ tipo: 'none' }, 0, 3);
  assert.equal(none.opacity, 1);
  assert.equal(none.transform, '');
});
