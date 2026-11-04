// Composición de un proyecto de video de FOCAL. Se copia tal cual a <proyecto>/src/index.tsx; todo lo que cambia está en
// manifest.json, que llega como props (así el editor puede previsualizar el borrador sin guardar ni recompilar).
import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Video, Img, Sequence, Composition, registerRoot, staticFile, useCurrentFrame, interpolate, spring} from 'remotion';
import manifest from '../manifest.json';

type Media = {path: string; type: 'image' | 'video'};
type Model3D = {type: 'coin' | 'badge' | 'diagram' | 'mesh'; brand?: string; logo?: string; spin?: 'clockwise' | 'counter'; wireframe?: boolean};
type CharacterData = {name?: string; defaultPose?: string; src?: string; poses?: Record<string, string>};
type Scene = {
  id: string; title: string; text: string; visual?: string; duration: number; media?: Media; color?: string;
  x?: number; y?: number; scale?: number; textSize?: number; transition?: 'fade' | 'slide' | 'zoom' | 'parallax' | 'none';
  layout?: string; emphasis?: string[]; items?: string[]; stat?: {value: string; label?: string}; quote?: string;
  model3d?: Model3D; logo?: string; pose?: string; character?: CharacterData;
};
type Word = {text: string; start: number; end: number};
type Props = {
  title: string; format: 'horizontal' | 'vertical'; fps: number; width: number; height: number; style?: string;
  audio: {path: string; duration: number}; music?: {path: string; volume: number}; scenes: Scene[]; words?: Word[];
  captions?: boolean; theme: {background: string; foreground: string; accent: string};
  character?: CharacterData;
};

const framesOf = (p: Props) => p.scenes.map(s => Math.max(1, Math.round(s.duration * p.fps)));
const totalFrames = (p: Props) => Math.max(1, framesOf(p).reduce((a, b) => a + b, 0));
const usable = (path?: string) => !!path && !path.startsWith('/') && !/^[a-z]:[\\/]/i.test(path);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

const MediaFill = ({media, style = {}}: {media?: Media; style?: React.CSSProperties}) => {
  if (!media || !usable(media.path)) return null;
  const css: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', ...style};
  return media.type === 'video' ? <Video src={staticFile(media.path)} loop muted style={css}/> : <Img src={staticFile(media.path)} style={css}/>;
};

/** Fondo de Estudio 3D Cinemático: Rejilla infinita en perspectiva, niebla volumétrica y luces de estudio */
const Studio3DBackground = ({frame, accent, vertical}: {frame: number; accent: string; vertical: boolean}) => {
  const gridPan = (frame * 1.6) % 80;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#070A14'}}>
      {/* Luz volumétrica cenital de estudio */}
      <div style={{
        position: 'absolute', top: -180, left: '50%', transform: 'translateX(-50%)',
        width: vertical ? 1100 : 1800, height: 850,
        background: `radial-gradient(ellipse at 50% 0%, ${accent}2c 0%, ${accent}09 45%, transparent 75%)`,
        pointerEvents: 'none'
      }} />

      {/* Horizonte con niebla ambiental difusa */}
      <div style={{
        position: 'absolute', top: '32%', left: 0, right: 0, height: '40%',
        background: `radial-gradient(ellipse at 50% 50%, ${accent}18 0%, transparent 80%)`,
        filter: 'blur(45px)', pointerEvents: 'none'
      }} />

      {/* Piso 3D en perspectiva con rejilla infinita */}
      <div style={{
        position: 'absolute', bottom: 0, left: '-50%', width: '200%', height: '62%',
        perspective: 520, perspectiveOrigin: '50% 0%', overflow: 'hidden', pointerEvents: 'none'
      }}>
        <div style={{
          position: 'absolute', inset: 0, transform: 'rotateX(74deg)', transformOrigin: '50% 0%',
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,0.07) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,0.07) 1px, transparent 1px)
          `,
          backgroundSize: '80px 80px',
          backgroundPosition: `0px ${gridPan}px`,
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 28%, black 88%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 28%, black 88%, transparent 100%)'
        }} />
        {/* Reflejo de luz central en el piso */}
        <div style={{
          position: 'absolute', inset: 0, transform: 'rotateX(74deg)', transformOrigin: '50% 0%',
          background: `radial-gradient(ellipse at 50% 20%, ${accent}38 0%, transparent 65%)`,
          pointerEvents: 'none'
        }} />
      </div>

      {/* Partículas y nodos flotantes en el espacio 3D */}
      {[...Array(9)].map((_, i) => {
        const x = (i * 221 + frame * 0.45) % 1920;
        const y = (1080 - ((i * 179 + frame * 0.75) % 1080));
        const op = 0.18 + (Math.sin(frame / 18 + i) * 0.12);
        return (
          <div key={i} style={{
            position: 'absolute', left: x, top: y,
            width: 3 + (i % 3), height: 3 + (i % 3), borderRadius: '50%',
            backgroundColor: accent, opacity: op,
            boxShadow: `0 0 12px ${accent}`, pointerEvents: 'none'
          }} />
        );
      })}

      {/* Viñeta cinematográfica */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(circle at 50% 50%, transparent 42%, rgba(2,4,8,0.85) 100%)',
        pointerEvents: 'none'
      }} />
    </AbsoluteFill>
  );
};

/** Presentador Oficial: Bity (Gifrey Cat Mascot) con soporte para poses dinámicas y rebote orgánico */
const PersonajePresenter = ({
  frame, fps, character, pose, vertical
}: {
  frame: number; fps: number; character?: CharacterData; pose?: string; vertical: boolean;
}) => {
  if (!character && !(manifest as any)?.character) return null;
  const char = character || (manifest as any)?.character;
  const currentPose = pose || char?.defaultPose || 'normal';
  const src = char?.poses?.[currentPose] || char?.poses?.['normal'] || char?.src;
  if (!src || !usable(src)) return null;

  // Entrada con resorte elástico
  const enter = spring({frame, fps, config: {damping: 14, stiffness: 130}});
  // Rebote suave orgánico simulando sílabas y respiración
  const bounce = Math.sin(frame / 6) * 7;
  const tilt = Math.sin(frame / 15) * 2;

  const size = vertical ? 510 : 530;
  const containerStyle: React.CSSProperties = vertical ? {
    position: 'absolute',
    bottom: -15 + (1 - enter) * 180,
    left: '50%',
    transform: `translateX(-50%) translateY(${-bounce}px) rotate(${tilt}deg) scale(${enter})`,
    width: size, height: size,
    zIndex: 25, pointerEvents: 'none',
    filter: 'drop-shadow(0 22px 35px rgba(0,0,0,0.8))'
  } : {
    position: 'absolute',
    bottom: -25 + (1 - enter) * 180,
    right: 40,
    transform: `translateY(${-bounce}px) rotate(${tilt}deg) scale(${enter})`,
    width: size, height: size,
    zIndex: 25, pointerEvents: 'none',
    filter: 'drop-shadow(0 22px 35px rgba(0,0,0,0.8))'
  };

  return (
    <div style={containerStyle}>
      <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'contain'}} />
    </div>
  );
};

/** Moneda / Insignia 3D con rotación continua y reflejos metálicos */
const ThreeDCoin = ({frame, fps, logo, accent, vertical}: {frame: number; fps: number; logo?: string; accent: string; vertical: boolean}) => {
  const size = vertical ? 250 : 290;
  const rotateY = (frame * 1.8) % 360;
  const bobbing = Math.sin(frame / 26) * 12;
  const pulse = spring({frame, fps, config: {damping: 14}});
  return (
    <div style={{
      width: size, height: size,
      position: 'relative',
      perspective: 1200,
      transformStyle: 'preserve-3d',
      transform: `scale(${pulse}) translateY(${bobbing}px) rotateX(14deg) rotateY(${rotateY}deg)`,
      margin: '0 auto 28px auto'
    }}>
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        background: `radial-gradient(circle at 35% 35%, #fde047, #ca8a04 70%, #713f12)`,
        boxShadow: `0 24px 60px rgba(0,0,0,0.65), inset 0 0 24px rgba(255,255,255,0.45)`,
        border: `7px solid ${accent}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backfaceVisibility: 'hidden',
        transform: 'translateZ(10px)'
      }}>
        {logo && usable(logo) ? (
          <Img src={staticFile(logo)} style={{width: '68%', height: '68%', objectFit: 'contain', filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.6))'}} />
        ) : (
          <div style={{fontSize: 76, fontWeight: 900, color: '#422006', textShadow: '0 2px 4px rgba(255,255,255,0.4)'}}>★</div>
        )}
      </div>
      <div style={{
        position: 'absolute', inset: 0, borderRadius: '50%',
        background: `radial-gradient(circle at 65% 35%, #eab308, #a16207 70%, #451a03)`,
        boxShadow: `0 24px 60px rgba(0,0,0,0.65), inset 0 0 24px rgba(255,255,255,0.35)`,
        border: `7px solid ${accent}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backfaceVisibility: 'hidden',
        transform: 'rotateY(180deg) translateZ(10px)'
      }}>
        {logo && usable(logo) ? (
          <Img src={staticFile(logo)} style={{width: '68%', height: '68%', objectFit: 'contain', filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.6))'}} />
        ) : (
          <div style={{fontSize: 56, fontWeight: 900, color: '#422006', letterSpacing: 2}}>FOCAL</div>
        )}
      </div>
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{
          position: 'absolute', inset: 0, borderRadius: '50%',
          border: '7px solid #854d0e',
          transform: `translateZ(${i * 4 - 8}px)`,
          pointerEvents: 'none'
        }} />
      ))}
    </div>
  );
};

const Diagram = ({frame, accent, words, vertical}: {frame: number; accent: string; words: string[]; vertical: boolean}) => {
  const size = vertical ? 280 : 320;
  return <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', paddingBottom: vertical ? 300 : 120, perspective: 1100}}>
    <div style={{width: size, height: size, position: 'relative', transformStyle: 'preserve-3d', transform: `rotateX(${-20 + Math.sin(frame / 55) * 12}deg) rotateY(${frame * .65}deg)`}}>
      {[0, 1, 2, 3, 4, 5].map(face => <div key={face} style={{position: 'absolute', width: size, height: size, border: `3px solid ${accent}`, background: face % 2 ? 'rgba(12,22,42,.88)' : 'rgba(20,44,68,.75)', boxShadow: `inset 0 0 70px ${accent}22`, transform: face < 4 ? `rotateY(${face * 90}deg) translateZ(${size / 2}px)` : `rotateX(${face === 4 ? 90 : -90}deg) translateZ(${size / 2}px)`, display: 'flex', alignItems: 'center', justifyContent: 'center', backfaceVisibility: 'hidden'}}>
        <div style={{width: '60%', height: '60%', border: `1px solid ${accent}`, transform: 'rotate(45deg)'}}/>
      </div>)}
    </div>
    <div style={{position: 'absolute', top: vertical ? '14%' : '16%', left: '7%', right: '7%', display: 'flex', justifyContent: 'space-between', gap: 20}}>
      {words.slice(0, 3).map((word, i) => <div key={i} style={{maxWidth: '31%', background: '#081321', borderLeft: `4px solid ${accent}`, padding: '16px 22px', fontSize: vertical ? 25 : 31, color: '#fff', opacity: interpolate(frame, [i * 8, i * 8 + 12], [0, 1], clamp), transform: `translateY(${Math.sin(frame / 32 + i) * 8}px)`}}>{word}</div>)}
    </div>
  </AbsoluteFill>;
};

const Counter = ({value, frame, fps}: {value: string; frame: number; fps: number}) => {
  const match = value.match(/^([^\d]*)(\d[\d.,]*)(.*)$/);
  const digits = match?.[2] || '';
  const plain = digits.replace(/[.,](?=\d{3}\b)/g, '');
  const number = Number(plain.replace(',', '.'));
  if (!match || !Number.isFinite(number) || plain.length > 12) return <>{value}</>;
  const progress = spring({frame, fps, config: {damping: 200}, durationInFrames: Math.round(fps * 1.2)});
  const decimals = (plain.split(/[.,]/)[1] || '').length;
  const shown = (number * progress).toLocaleString('es-ES', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
  return <>{match[1]}{shown}{match[3]}</>;
};

function Layout({scene, frame, frames, p, index}: {scene: Scene; frame: number; frames: number; p: Props; index: number}) {
  const vertical = p.format === 'vertical';
  const {accent, foreground} = p.theme;
  const enter = spring({frame, fps: p.fps, config: {damping: 18, mass: .7}});
  const lift = interpolate(enter, [0, 1], [60, 0]);
  const emphasis = scene.emphasis?.length ? scene.emphasis : [];
  const pad = vertical ? '110px 60px 450px' : '90px 480px 180px 100px';
  const titleSize = vertical ? 66 : 78;
  const upper = p.style === 'el-diff' || p.style === 'documental-ev1';
  const titleStyle: React.CSSProperties = {fontSize: titleSize, fontWeight: 900, lineHeight: 1.05, textTransform: upper ? 'uppercase' : 'none', letterSpacing: -1, textShadow: scene.media ? '0 3px 25px #000' : undefined};
  const layout = scene.layout || 'titular';
  const box = (children: React.ReactNode, justify: React.CSSProperties['justifyContent'] = 'center') =>
    <AbsoluteFill style={{padding: pad, justifyContent: justify, transform: `translate(${scene.x || 0}px, ${(scene.y || 0) + lift}px) scale(${scene.scale || 1})`, opacity: enter}}>{children}</AbsoluteFill>;

  const render3D = scene.model3d ? (
    <ThreeDCoin frame={frame} fps={p.fps} logo={scene.model3d.logo || scene.logo} accent={accent} vertical={vertical} />
  ) : null;

  if (layout === 'portada') return box(<>
    {render3D}
    <div style={{width: interpolate(frame, [0, 20], [0, vertical ? 260 : 380], clamp), height: 10, background: accent, marginBottom: 35}}/>
    <div style={{...titleStyle, fontSize: vertical ? 88 : 112}}>{scene.title || p.title}</div>
    {scene.title && scene.title !== p.title ? <div style={{fontSize: vertical ? 32 : 38, marginTop: 26, color: accent, fontWeight: 700, letterSpacing: 2}}>{p.title}</div> : null}
  </>);
  if (layout === 'cifra' && scene.stat?.value) return box(<>
    {render3D}
    <div style={{fontSize: vertical ? 180 : 240, fontWeight: 900, color: accent, lineHeight: .95, letterSpacing: -6, fontVariantNumeric: 'tabular-nums'}}><Counter value={scene.stat.value} frame={frame} fps={p.fps}/></div>
    <div style={{fontSize: vertical ? 40 : 48, fontWeight: 700, marginTop: 26, maxWidth: 1200, lineHeight: 1.2, opacity: interpolate(frame, [12, 26], [0, 1], clamp)}}>{scene.stat.label || scene.title}</div>
  </>);
  if (layout === 'lista' && scene.items?.length) {
    const each = Math.max(6, Math.min(frames / (scene.items.length + 1), p.fps * 1.6));
    return box(<>
      <div style={{...titleStyle, fontSize: titleSize * .7, marginBottom: 35}}>{scene.title}</div>
      {scene.items.map((item, i) => {
        const shown = interpolate(frame, [i * each + 6, i * each + 18], [0, 1], clamp);
        return <div key={i} style={{display: 'flex', alignItems: 'center', gap: 24, marginBottom: 20, opacity: shown, transform: `translateX(${(1 - shown) * -60}px)`}}>
          <div style={{minWidth: vertical ? 60 : 68, height: vertical ? 60 : 68, borderRadius: 14, background: accent, color: p.theme.background, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: vertical ? 32 : 36}}>{i + 1}</div>
          <div style={{fontSize: vertical ? 38 : 44, fontWeight: 700, lineHeight: 1.15}}>{item}</div>
        </div>;
      })}
    </>);
  }
  if (layout === 'cita' && (scene.quote || scene.text)) return box(<>
    <div style={{fontSize: vertical ? 200 : 250, lineHeight: .6, color: accent, fontFamily: 'Georgia, serif', height: vertical ? 100 : 130}}>“</div>
    <div style={{fontSize: vertical ? 50 : 62, fontStyle: 'italic', fontFamily: 'Georgia, serif', lineHeight: 1.25, maxWidth: 1300}}>{scene.quote || scene.text}</div>
    <div style={{width: 140, height: 6, background: accent, marginTop: 35}}/>
  </>);
  if (layout === 'palabras' && emphasis.length) {
    const each = Math.max(8, frames / (emphasis.length + .5));
    return box(<div style={{display: 'flex', flexWrap: 'wrap', gap: vertical ? 20 : 32, alignItems: 'baseline'}}>
      {emphasis.map((word, i) => {
        const s = spring({frame: frame - i * each, fps: p.fps, config: {damping: 12}});
        return <span key={i} style={{fontSize: vertical ? 88 : 118, fontWeight: 900, letterSpacing: -3, color: i % 2 ? foreground : accent, transform: `scale(${interpolate(s, [0, 1], [.6, 1])})`, opacity: s, textTransform: upper ? 'uppercase' : 'none'}}>{word}</span>;
      })}
    </div>);
  }
  if (layout === 'diagrama') {
    return render3D ? box(<>{render3D}<div style={{...titleStyle, fontSize: titleSize * .75, textAlign: 'center'}}>{scene.title}</div></>) : <Diagram frame={frame} accent={accent} words={emphasis.length ? emphasis : [scene.title]} vertical={vertical}/>;
  }
  const showText = !(p.words?.length) && p.captions !== false;
  const words = scene.text.split(/\s+/).filter(Boolean);
  const chunks = Array.from({length: Math.max(1, Math.ceil(words.length / 14))}, (_, i) => words.slice(i * 14, (i + 1) * 14).join(' '));
  const caption = chunks[Math.min(chunks.length - 1, Math.floor(frame / frames * chunks.length))];
  return box(<>
    {render3D}
    {p.style !== 'el-diff' ? <div style={{fontSize: vertical ? 22 : 24, color: accent, marginBottom: 18, fontWeight: 700, letterSpacing: 3}}>{String(index + 1).padStart(2, '0')} · {p.title}</div> : null}
    <div style={{...titleStyle, marginBottom: 24}}>{scene.title}</div>
    {showText ? <div style={{fontSize: scene.textSize || (vertical ? 36 : 38), lineHeight: 1.4, maxWidth: vertical ? '100%' : 1250}}>{caption}</div> : null}
  </>, layout === 'medio' ? 'flex-end' : 'center');
}

function SceneView({scene, frames, index, p}: {scene: Scene; frames: number; index: number; p: Props}) {
  const frame = useCurrentFrame();
  const vertical = p.format === 'vertical';
  const accent = p.theme.accent;
  const edge = Math.min(10, frames / 3);
  const fade = scene.transition === 'none' ? 1 : interpolate(frame, [0, edge, Math.max(frames - edge, edge + 1), frames], [index === 0 ? 1 : 0, 1, 1, index === p.scenes.length - 1 ? 1 : 0], clamp);
  
  let transitionStyle: React.CSSProperties = {opacity: fade};
  if (scene.transition === 'slide') {
    const slide = interpolate(frame, [0, 14], [120, 0], clamp);
    transitionStyle = {opacity: fade, transform: `translateX(${slide}px)`};
  } else if (scene.transition === 'zoom') {
    const zoom = interpolate(frame, [0, frames], [1.14, 1.0], clamp);
    transitionStyle = {opacity: fade, transform: `scale(${zoom})`};
  } else if (scene.transition === 'parallax') {
    const pan = interpolate(frame, [0, frames], [-50, 50], clamp);
    transitionStyle = {opacity: fade, transform: `translateX(${pan}px)`};
  }

  const hasMedia = scene.media && usable(scene.media.path);
  return <AbsoluteFill style={{backgroundColor: scene.color || p.theme.background, color: p.theme.foreground, ...transitionStyle, fontFamily: 'Inter, Arial, sans-serif', overflow: 'hidden'}}>
    {/* Fondo cinematográfico 3D de estudio */}
    {hasMedia ? (
      <AbsoluteFill style={{transform: `scale(${1 + frame / Math.max(1, frames) * .06})`}}>
        <MediaFill media={scene.media} />
        <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,.2) 40%, rgba(0,0,0,.92) 100%)'}}/>
      </AbsoluteFill>
    ) : (
      <Studio3DBackground frame={frame} accent={accent} vertical={vertical} />
    )}

    {/* Maquetación del contenido de la escena */}
    <Layout scene={scene} frame={frame} frames={frames} p={p} index={index}/>

    {/* Mascota / Presentador Bity sincronizado */}
    <PersonajePresenter frame={frame} fps={p.fps} character={scene.character || p.character || (manifest as any).character} pose={scene.pose} vertical={vertical} />
  </AbsoluteFill>;
}

/** Subtítulos palabra a palabra con los tiempos medidos de la voz. */
function Captions({p}: {p: Props}) {
  const frame = useCurrentFrame();
  const vertical = p.format === 'vertical';
  const phrases = useMemo(() => {
    const out: Word[][] = []; let current: Word[] = [];
    const max = vertical ? 4 : 7;
    for (const word of p.words || []) {
      const last = current[current.length - 1];
      if (current.length && (current.length >= max || word.start - last.end > .55 || /[.!?;:]$/.test(last.text))) { out.push(current); current = []; }
      current.push(word);
    }
    if (current.length) out.push(current);
    return out;
  }, [p.words, vertical]);
  const t = frame / p.fps;
  const phrase = phrases.find(ph => t >= ph[0].start - .08 && t <= ph[ph.length - 1].end + .35);
  if (!phrase) return null;
  return <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: vertical ? 'center' : 'flex-start', paddingLeft: vertical ? 0 : 100, paddingBottom: vertical ? 340 : 65, pointerEvents: 'none', zIndex: 30}}>
    <div style={{maxWidth: vertical ? '86%' : '52%', textAlign: vertical ? 'center' : 'left', background: 'rgba(5,8,16,.78)', padding: vertical ? '18px 26px' : '12px 24px', borderRadius: 14, fontSize: vertical ? 52 : 42, fontWeight: 800, lineHeight: 1.25, fontFamily: 'Inter, Arial, sans-serif', border: '1px solid rgba(255,255,255,0.08)'}}>
      {phrase.map((word, i) => <span key={i} style={{color: t >= word.start && t <= word.end + .05 ? p.theme.accent : t > word.end ? p.theme.foreground : `${p.theme.foreground}99`}}>{word.text}{i < phrase.length - 1 ? ' ' : ''}</span>)}
    </div>
  </AbsoluteFill>;
}

const VideoProject = (p: Props) => {
  const frames = framesOf(p);
  let start = 0;
  return <AbsoluteFill style={{backgroundColor: p.theme.background}}>
    {p.scenes.map((scene, index) => {
      const from = start; start += frames[index];
      return <Sequence key={scene.id} name={scene.title || `Escena ${index + 1}`} from={from} durationInFrames={frames[index]}><SceneView scene={scene} frames={frames[index]} index={index} p={p}/></Sequence>;
    })}
    {p.words?.length && p.captions !== false ? <Captions p={p}/> : null}
    {usable(p.audio.path) ? <Audio src={staticFile(p.audio.path)}/> : null}
    {p.music && usable(p.music.path) ? <Audio src={staticFile(p.music.path)} volume={p.music.volume} loop/> : null}
  </AbsoluteFill>;
};

const Root = () => <Composition id="FocalVideo" component={VideoProject as any} defaultProps={manifest as any}
  calculateMetadata={({props}: {props: any}) => ({durationInFrames: totalFrames(props), fps: props.fps, width: props.width, height: props.height})}
  durationInFrames={totalFrames(manifest as any)} fps={(manifest as any).fps} width={(manifest as any).width} height={(manifest as any).height}/>;
registerRoot(Root);
