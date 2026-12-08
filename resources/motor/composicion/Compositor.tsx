import React, { useEffect, useId, useMemo, useRef } from 'react';
import { AbsoluteFill, Img, Video, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { evaluarPropiedades } from './keyframes.mjs';
import { resolverComposicion } from './esquema.mjs';
import { SHADERS_GLSL, VERTEX_SHADER_FULLSCREEN, construirFiltroColor, resolverCamaraCss, resolverMascaraCss, resolverTransicionCss } from './shaders.mjs';

export class EscudoCompositor extends React.Component<{ children: React.ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(err: any) {
    console.warn('[compositor] Fallback por error de render:', err?.message || err);
  }
  render() {
    return this.props.children;
  }
}

type ShaderSpec = {
  id?: string;
  tipo: string;
  activo?: boolean;
  opacidad?: number | Record<string, any>;
  blendMode?: React.CSSProperties['mixBlendMode'];
  uniforms?: Record<string, any>;
  archivo?: string;
  codigo?: string;
};

function crearTexturaVacia() {
  const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function SingleShaderPass({
  shader,
  width,
  height,
  frame,
  fps,
  textureSource = null
}: {
  shader: ShaderSpec;
  width: number;
  height: number;
  frame: number;
  fps: number;
  textureSource?: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    material: THREE.ShaderMaterial;
    geometry: THREE.PlaneGeometry;
    fallbackTex: THREE.DataTexture;
    mediaTex: THREE.Texture | null;
    mediaEl: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
  } | null>(null);

  const tiempoSeg = frame / Math.max(1, fps);
  const opacidadEval = evaluarPropiedades(shader.opacidad ?? 1, tiempoSeg);
  const opacidad = typeof opacidadEval === 'number' ? Math.max(0, Math.min(1, opacidadEval)) : 1;
  const fragCode = shader.tipo === 'custom' ? (shader.codigo || SHADERS_GLSL['color-grading']) : (SHADERS_GLSL[shader.tipo as keyof typeof SHADERS_GLSL] || SHADERS_GLSL['color-grading']);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: false, antialias: false });
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const geometry = new THREE.PlaneGeometry(2, 2);
      const fallbackTex = crearTexturaVacia();
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER_FULLSCREEN,
        fragmentShader: fragCode,
        transparent: true,
        uniforms: {
          uTime: { value: tiempoSeg },
          uFrame: { value: frame },
          uResolution: { value: new THREE.Vector2(width, height) },
          uIntensity: { value: opacidad },
          uTexture: { value: fallbackTex }
        }
      });
      scene.add(new THREE.Mesh(geometry, material));
      glRef.current = { renderer, scene, camera, material, geometry, fallbackTex, mediaTex: null, mediaEl: null };
    } catch {
      glRef.current = null;
    }
    return () => {
      if (glRef.current) {
        glRef.current.geometry.dispose();
        glRef.current.material.dispose();
        glRef.current.fallbackTex.dispose();
        glRef.current.mediaTex?.dispose();
        glRef.current.renderer.dispose();
        glRef.current = null;
      } else if (renderer) {
        renderer.dispose();
      }
    };
  }, [fragCode, width, height]);

  useEffect(() => {
    const ctx = glRef.current;
    if (!ctx) return;
    const { renderer, scene, camera, material } = ctx;
    material.uniforms.uTime.value = tiempoSeg;
    material.uniforms.uFrame.value = frame;
    material.uniforms.uResolution.value.set(width, height);
    material.uniforms.uIntensity.value = opacidad;

    const lista = Boolean(
      textureSource &&
      ((textureSource instanceof HTMLVideoElement && textureSource.readyState >= 2) ||
        (textureSource instanceof HTMLImageElement && textureSource.complete && textureSource.naturalWidth > 0) ||
        textureSource instanceof HTMLCanvasElement)
    );
    if (lista && textureSource) {
      if (ctx.mediaEl !== textureSource || !ctx.mediaTex) {
        ctx.mediaTex?.dispose();
        const tex = new THREE.Texture(textureSource);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        ctx.mediaTex = tex;
        ctx.mediaEl = textureSource;
      }
      ctx.mediaTex.needsUpdate = true;
      material.uniforms.uTexture.value = ctx.mediaTex;
    } else {
      material.uniforms.uTexture.value = ctx.fallbackTex;
    }

    if (shader.uniforms && typeof shader.uniforms === 'object') {
      const evalUniforms = evaluarPropiedades(shader.uniforms, tiempoSeg);
      for (const [k, v] of Object.entries(evalUniforms)) {
        if (!material.uniforms[k]) material.uniforms[k] = { value: v };
        else material.uniforms[k].value = v;
      }
    }
    renderer.render(scene, camera);
  }, [frame, fps, width, height, tiempoSeg, opacidad, shader.uniforms, textureSource]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        mixBlendMode: shader.blendMode || 'normal'
      }}
    />
  );
}

function usaTexturaShader(s: ShaderSpec) {
  const code = s.tipo === 'custom'
    ? (s.codigo || '')
    : (SHADERS_GLSL[s.tipo as keyof typeof SHADERS_GLSL] || '');
  return code.includes('uTexture');
}

export function WebGLShaderOverlay({
  shaders = [],
  width,
  height,
  frame,
  fps,
  stageRef
}: {
  shaders: ShaderSpec[];
  width: number;
  height: number;
  frame: number;
  fps: number;
  stageRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const activos = shaders.filter((s) => s && s.activo !== false);
  if (!activos.length) return null;
  const fboShaders = activos.filter(usaTexturaShader);
  const overlayShaders = activos.filter((s) => !usaTexturaShader(s));
  const sourceEl = fboShaders.length && stageRef?.current
    ? (stageRef.current.querySelector('canvas, video, img') as HTMLCanvasElement | HTMLVideoElement | HTMLImageElement | null)
    : null;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 40 }}>
      {fboShaders.length > 0 && sourceEl ? (
        <MultiShaderPass
          shaders={fboShaders}
          width={width}
          height={height}
          frame={frame}
          fps={fps}
          textureSource={sourceEl}
        />
      ) : null}
      {overlayShaders.map((s, idx) => (
        <SingleShaderPass
          key={s.id || `${s.tipo}-${idx}`}
          shader={s}
          width={width}
          height={height}
          frame={frame}
          fps={fps}
        />
      ))}
    </AbsoluteFill>
  );
}

function MultiShaderPass({
  shaders,
  width,
  height,
  frame,
  fps,
  textureSource = null
}: {
  shaders: ShaderSpec[];
  width: number;
  height: number;
  frame: number;
  fps: number;
  textureSource?: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    mesh: THREE.Mesh;
    geometry: THREE.PlaneGeometry;
    materials: THREE.ShaderMaterial[];
    rtA: THREE.WebGLRenderTarget | null;
    rtB: THREE.WebGLRenderTarget | null;
    fallbackTex: THREE.DataTexture;
    mediaTex: THREE.Texture | null;
    mediaEl: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | null;
  } | null>(null);

  const tiempoSeg = frame / Math.max(1, fps);
  const shaderKey = shaders.map((s) => `${s.tipo}:${s.codigo || ''}`).join('|');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !shaders.length) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: false, antialias: false });
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const geometry = new THREE.PlaneGeometry(2, 2);
      const fallbackTex = crearTexturaVacia();
      const materials = shaders.map((s) => {
        const frag = s.tipo === 'custom'
          ? (s.codigo || SHADERS_GLSL['color-grading'])
          : (SHADERS_GLSL[s.tipo as keyof typeof SHADERS_GLSL] || SHADERS_GLSL['color-grading']);
        return new THREE.ShaderMaterial({
          vertexShader: VERTEX_SHADER_FULLSCREEN,
          fragmentShader: frag,
          transparent: true,
          uniforms: {
            uTime: { value: tiempoSeg },
            uFrame: { value: frame },
            uResolution: { value: new THREE.Vector2(width, height) },
            uIntensity: { value: 1 },
            uTexture: { value: fallbackTex },
            uPixelSize: { value: 14 },
            uAngle: { value: 0 }
          }
        });
      });
      const mesh = new THREE.Mesh(geometry, materials[0]);
      scene.add(mesh);
      const needsPingPong = shaders.length > 1;
      const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
      const rtA = needsPingPong ? new THREE.WebGLRenderTarget(width, height, rtOpts) : null;
      const rtB = needsPingPong ? new THREE.WebGLRenderTarget(width, height, rtOpts) : null;
      glRef.current = { renderer, scene, camera, mesh, geometry, materials, rtA, rtB, fallbackTex, mediaTex: null, mediaEl: null };
    } catch {
      glRef.current = null;
    }
    return () => {
      if (glRef.current) {
        glRef.current.geometry.dispose();
        for (const m of glRef.current.materials) m.dispose();
        glRef.current.rtA?.dispose();
        glRef.current.rtB?.dispose();
        glRef.current.fallbackTex.dispose();
        glRef.current.mediaTex?.dispose();
        glRef.current.renderer.dispose();
        glRef.current = null;
      } else if (renderer) {
        renderer.dispose();
      }
    };
  }, [shaderKey, width, height]);

  useEffect(() => {
    const ctx = glRef.current;
    if (!ctx) return;
    const { renderer, scene, camera, mesh, materials, rtA, rtB } = ctx;

    const lista = Boolean(
      textureSource &&
      ((textureSource instanceof HTMLVideoElement && textureSource.readyState >= 2) ||
        (textureSource instanceof HTMLImageElement && textureSource.complete && textureSource.naturalWidth > 0) ||
        textureSource instanceof HTMLCanvasElement)
    );
    let baseTex: THREE.Texture = ctx.fallbackTex;
    if (lista && textureSource) {
      if (ctx.mediaEl !== textureSource || !ctx.mediaTex) {
        ctx.mediaTex?.dispose();
        const tex = new THREE.Texture(textureSource);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        ctx.mediaTex = tex;
        ctx.mediaEl = textureSource;
      }
      ctx.mediaTex.needsUpdate = true;
      baseTex = ctx.mediaTex;
    }

    let inputTex: THREE.Texture = baseTex;
    for (let i = 0; i < materials.length; i++) {
      const s = shaders[i];
      const mat = materials[i];
      const opEval = evaluarPropiedades(s.opacidad ?? 1, tiempoSeg);
      const op = typeof opEval === 'number' ? Math.max(0, Math.min(1, opEval)) : 1;
      mat.uniforms.uTime.value = tiempoSeg;
      mat.uniforms.uFrame.value = frame;
      mat.uniforms.uResolution.value.set(width, height);
      mat.uniforms.uIntensity.value = op;
      mat.uniforms.uTexture.value = inputTex;
      if (s.uniforms && typeof s.uniforms === 'object') {
        const evalUniforms = evaluarPropiedades(s.uniforms, tiempoSeg);
        for (const [k, v] of Object.entries(evalUniforms)) {
          if (!mat.uniforms[k]) mat.uniforms[k] = { value: v };
          else mat.uniforms[k].value = v;
        }
      }
      mesh.material = mat;
      const esUltimo = i === materials.length - 1;
      if (esUltimo || !rtA || !rtB) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      } else {
        const target = i % 2 === 0 ? rtA : rtB;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        inputTex = target.texture;
      }
    }
  }, [frame, fps, width, height, tiempoSeg, shaders, textureSource]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        mixBlendMode: shaders[0]?.blendMode || 'normal'
      }}
    />
  );
}

function MediaShaderPass({
  src,
  mediaType,
  fit,
  shaders,
  width,
  height,
  frame,
  fps
}: {
  src: string;
  mediaType?: string;
  fit?: React.CSSProperties['objectFit'];
  shaders: ShaderSpec[];
  width: number;
  height: number;
  frame: number;
  fps: number;
}) {
  const mediaRef = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const mediaStyle: React.CSSProperties = {
    position: 'absolute',
    width: '100%',
    height: '100%',
    objectFit: fit || 'cover',
    opacity: 0.001,
    pointerEvents: 'none'
  };
  return (
    <>
      {mediaType === 'video' ? (
        <Video ref={mediaRef as React.RefObject<HTMLVideoElement>} src={src} muted loop crossOrigin="anonymous" style={mediaStyle} />
      ) : (
        <Img ref={mediaRef as React.RefObject<HTMLImageElement>} src={src} crossOrigin="anonymous" style={mediaStyle} />
      )}
      <MultiShaderPass shaders={shaders} width={width} height={height} frame={frame} fps={fps} textureSource={mediaRef.current} />
    </>
  );
}

function FlujoLayer({ contenido, localFrame, fps }: { contenido: any; localFrame: number; fps: number }) {
  const c = contenido && typeof contenido === 'object' ? contenido : {};
  const enter = spring({ frame: localFrame, fps, config: { damping: 16, mass: 0.7 } });
  const accent = c.acento || c.accent || '#3EE88A';
  const color = c.color || '#F8FAFC';
  const bloques = Array.isArray(c.bloques) ? c.bloques : null;
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 64, transform: `translateY(${(1 - enter) * 32}px) scale(${0.96 + enter * 0.04})`, opacity: enter }}>
      {c.etiqueta ? <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: 2, textTransform: 'uppercase', color: accent, marginBottom: 14 }}>{c.etiqueta}</div> : null}
      {c.dato ? <div style={{ fontSize: 132, fontWeight: 900, lineHeight: 0.95, color: accent, fontVariantNumeric: 'tabular-nums' }}>{c.dato}</div> : null}
      {c.titular ? <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.08, color, textAlign: 'center', maxWidth: 1100 }}>{c.titular}</div> : null}
      {c.subtitulo ? <div style={{ fontSize: 34, fontWeight: 600, color, opacity: 0.85, marginTop: 18, textAlign: 'center', maxWidth: 960 }}>{c.subtitulo}</div> : null}
      {bloques ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 28, justifyContent: 'center' }}>
          {bloques.map((b: any, i: number) => (
            <div key={i} style={{ padding: '14px 24px', borderRadius: 14, border: `2px solid ${accent}`, background: 'rgba(15,23,42,0.72)', color, fontSize: 28, fontWeight: 700 }}>
              {typeof b === 'string' ? b : (b?.texto || b?.titulo || '')}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CapaItem({ capa, tiempoSeg, width, height, frame, fps, camaraEval }: { capa: any; tiempoSeg: number; width: number; height: number; frame: number; fps: number; camaraEval?: any }) {
  const rawMaskId = useId();
  const maskId = `trama-mask-${rawMaskId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (tiempoSeg < capa.inicio || tiempoSeg > capa.inicio + capa.duracion) return null;
  const localT = tiempoSeg - capa.inicio;
  const evalCapa = evaluarPropiedades(capa, localT);
  const tr = evalCapa.transform || {};
  const parallax = typeof evalCapa.parallax === 'number' && Number.isFinite(evalCapa.parallax) ? evalCapa.parallax : null;
  const camPos = Array.isArray(camaraEval?.posicion) ? camaraEval.posicion : [0, 0, 0];
  const pxOffset = parallax !== null ? (camPos[0] || 0) * (parallax - 1) : 0;
  const pyOffset = parallax !== null ? (camPos[1] || 0) * (parallax - 1) : 0;
  const x = (tr.x ?? 0) + pxOffset;
  const y = (tr.y ?? 0) + pyOffset;
  const scale = tr.scale ?? 1;
  const rot = tr.rotacion ?? tr.rotation ?? 0;
  const opacity = tr.opacidad ?? tr.opacity ?? 1;
  const { clipPath, svgPath } = resolverMascaraCss(evalCapa.mascara, maskId);

  const style: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    zIndex: evalCapa.zIndex ?? 10,
    mixBlendMode: evalCapa.blendMode || 'normal',
    opacity,
    transform: `translate3d(${x}px, ${y}px, 0px) rotate(${rot}deg) scale(${scale})`,
    clipPath,
    pointerEvents: 'none'
  };

  const renderSvgMask = () => (svgPath ? (
    <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
      <defs>
        <clipPath id={maskId} clipPathUnits="objectBoundingBox">
          <path d={svgPath} />
        </clipPath>
      </defs>
    </svg>
  ) : null);

  if (evalCapa.tipo === 'solido') {
    return <>{renderSvgMask()}<div style={{ ...style, background: evalCapa.contenido?.color || '#000000' }} /></>;
  }
  if (evalCapa.tipo === 'texto') {
    const c = evalCapa.contenido || {};
    return (
      <>
        {renderSvgMask()}
        <div style={{ ...style, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c.color || '#FFFFFF', fontSize: c.size || 64, fontWeight: c.weight || 800 }}>
          <span>{c.texto || ''}</span>
        </div>
      </>
    );
  }
  if (evalCapa.tipo === 'flujo') {
    return (
      <>
        {renderSvgMask()}
        <div style={style}>
          <FlujoLayer contenido={evalCapa.contenido} localFrame={Math.max(0, Math.round(localT * fps))} fps={fps} />
        </div>
      </>
    );
  }
  if (evalCapa.tipo === 'media' && evalCapa.contenido?.src) {
    const src = String(evalCapa.contenido.src);
    const resolved = src.startsWith('http') ? src : staticFile(src);
    const mediaStyle: React.CSSProperties = { width: '100%', height: '100%', objectFit: evalCapa.contenido.fit || 'cover' };
    const mediaShaders: ShaderSpec[] = Array.isArray(evalCapa.contenido.shaders)
      ? evalCapa.contenido.shaders.filter((s: ShaderSpec) => s && s.activo !== false)
      : (evalCapa.contenido.shader && evalCapa.contenido.shader.activo !== false ? [evalCapa.contenido.shader] : []);
    if (mediaShaders.length > 0) {
      return (
        <>
          {renderSvgMask()}
          <div style={style}>
            <MediaShaderPass
              src={resolved}
              mediaType={evalCapa.contenido.mediaType}
              fit={evalCapa.contenido.fit}
              shaders={mediaShaders}
              width={width}
              height={height}
              frame={frame}
              fps={fps}
            />
          </div>
        </>
      );
    }
    return (
      <>
        {renderSvgMask()}
        <div style={style}>
          {evalCapa.contenido.mediaType === 'video' ? <Video src={resolved} muted loop style={mediaStyle} /> : <Img src={resolved} style={mediaStyle} />}
        </div>
      </>
    );
  }
  if (evalCapa.tipo === 'svg') {
    const c = evalCapa.contenido || {};
    if (c.src) {
      const src = String(c.src);
      const resolved = src.startsWith('http') ? src : staticFile(src);
      return (
        <>
          {renderSvgMask()}
          <div style={style}>
            <Img src={resolved} style={{ width: '100%', height: '100%', objectFit: c.fit || 'contain' }} />
          </div>
        </>
      );
    }
    if (typeof c.markup === 'string' || typeof c.svg === 'string') {
      return <>{renderSvgMask()}<div style={style} dangerouslySetInnerHTML={{ __html: c.markup || c.svg }} /></>;
    }
  }
  if (evalCapa.tipo === 'ajuste') {
    const filtro = construirFiltroColor(evalCapa.filtros || {});
    const adjFilterId = `${maskId}-adj`;
    const blurPx = Number.isFinite(evalCapa.filtros?.blur) ? Math.max(0, evalCapa.filtros.blur) : 0;
    const partes = [
      filtro.cssFilter,
      blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : '',
      filtro.necesitaSvg ? `url(#${adjFilterId})` : ''
    ].filter(Boolean).join(' ');
    return (
      <>
        {renderSvgMask()}
        {filtro.necesitaSvg ? (
          <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
            <defs>
              <filter id={adjFilterId}>
                <feColorMatrix type="matrix" values={filtro.svgMatrix.join(' ')} />
              </filter>
            </defs>
          </svg>
        ) : null}
        <div style={{ ...style, backdropFilter: partes || undefined }} />
      </>
    );
  }
  if (evalCapa.tipo === 'shader' && evalCapa.contenido?.shader) {
    return (
      <>
        {renderSvgMask()}
        <div style={style}>
          <SingleShaderPass shader={evalCapa.contenido.shader} width={width} height={height} frame={frame} fps={fps} />
        </div>
      </>
    );
  }
  return null;
}

export function CapaComposicion({
  composicion,
  frames,
  fps,
  width,
  height,
  children
}: {
  composicion?: any;
  frames?: number;
  fps?: number;
  width?: number;
  height?: number;
  children: React.ReactNode;
}) {
  const frame = useCurrentFrame();
  const cfg = useVideoConfig();
  const curFps = fps || cfg.fps || 30;
  const curW = width || cfg.width || 1920;
  const curH = height || cfg.height || 1080;
  const tiempoSeg = frame / Math.max(1, curFps);
  const rawId = useId();
  const filterId = `trama-grade-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const stageRef = useRef<HTMLDivElement | null>(null);

  const resuelta = useMemo(() => resolverComposicion(composicion), [composicion]);
  const gradingEval = useMemo(() => evaluarPropiedades(resuelta.colorGrading || {}, tiempoSeg), [resuelta.colorGrading, tiempoSeg]);
  const camaraEval = useMemo(() => evaluarPropiedades(resuelta.camara || null, tiempoSeg), [resuelta.camara, tiempoSeg]);

  const { cssFilter, svgMatrix, necesitaSvg } = useMemo(() => construirFiltroColor(gradingEval), [gradingEval]);
  const camaraCss = useMemo(() => resolverCamaraCss(camaraEval, tiempoSeg, curW, curH), [camaraEval, tiempoSeg, curW, curH]);
  const duracionSeg = (frames || cfg.durationInFrames || 90) / Math.max(1, curFps);
  const trans = useMemo(() => resolverTransicionCss(resuelta.transicion, tiempoSeg, duracionSeg), [resuelta.transicion, tiempoSeg, duracionSeg]);

  const blurStr = camaraCss.filterBlurPx > 0 ? ` blur(${camaraCss.filterBlurPx.toFixed(2)}px)` : '';
  const svgRefStr = necesitaSvg ? ` url(#${filterId})` : '';
  const combinedFilter = `${cssFilter}${blurStr}${trans.filter ? ` ${trans.filter}` : ''}${svgRefStr}`.trim() || undefined;
  const combinedTransform = [camaraCss.transform, trans.transform].filter(Boolean).join(' ').trim() || undefined;

  const capasOrdenadas = useMemo(
    () => [...(resuelta.capas || [])].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0)),
    [resuelta.capas]
  );

  return (
    <EscudoCompositor>
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        {necesitaSvg ? (
          <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
            <defs>
              <filter id={filterId}>
                <feColorMatrix type="matrix" values={svgMatrix.join(' ')} />
              </filter>
            </defs>
          </svg>
        ) : null}
        <AbsoluteFill
          ref={stageRef}
          style={{
            opacity: trans.opacity,
            clipPath: trans.clipPath,
            filter: combinedFilter,
            transform: combinedTransform,
            transformOrigin: camaraCss.transformOrigin || '50% 50%'
          }}
        >
          {children}
          {capasOrdenadas.map((capa, idx) => (
            <CapaItem
              key={capa.id || idx}
              capa={capa}
              tiempoSeg={tiempoSeg}
              width={curW}
              height={curH}
              frame={frame}
              fps={curFps}
              camaraEval={camaraEval}
            />
          ))}
        </AbsoluteFill>
        <WebGLShaderOverlay
          shaders={resuelta.shaders || []}
          width={curW}
          height={curH}
          frame={frame}
          fps={curFps}
          stageRef={stageRef}
        />
        {trans.flashOpacity > 0.001 ? (
          <AbsoluteFill style={{ backgroundColor: '#FFFFFF', opacity: trans.flashOpacity, pointerEvents: 'none', zIndex: 45 }} />
        ) : null}
      </AbsoluteFill>
    </EscudoCompositor>
  );
}

export function PostProcesadoGlobal({
  composicion,
  frames,
  fps,
  width,
  height,
  children
}: {
  composicion?: any;
  frames?: number;
  fps?: number;
  width?: number;
  height?: number;
  children: React.ReactNode;
}) {
  if (!composicion) return <>{children}</>;
  return (
    <CapaComposicion composicion={composicion} frames={frames} fps={fps} width={width} height={height}>
      {children}
    </CapaComposicion>
  );
}
