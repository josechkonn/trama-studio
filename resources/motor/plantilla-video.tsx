// Composición de un proyecto de video de FOCAL. Se copia tal cual a <proyecto>/src/index.tsx; todo lo que cambia está en
// manifest.json, que llega como props (así el editor puede previsualizar el borrador sin guardar ni recompilar).
import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Video, Img, Sequence, Composition, registerRoot, staticFile, useCurrentFrame, interpolate, spring} from 'remotion';
import manifest from '../manifest.json';

type Media = {path: string; type: 'image' | 'video'};
type Model3D = {type: 'coin' | 'badge' | 'diagram' | 'mesh'; brand?: string; logo?: string; spin?: 'clockwise' | 'counter'; wireframe?: boolean};
type Scene = {
  id: string; title: string; text: string; visual?: string; duration: number; media?: Media; color?: string;
  x?: number; y?: number; scale?: number; textSize?: number; transition?: 'fade' | 'slide' | 'zoom' | 'parallax' | 'none';
  layout?: string; emphasis?: string[]; items?: string[]; stat?: {value: string; label?: string}; quote?: string;
  model3d?: Model3D; logo?: string;
};
type Word = {text: string; start: number; end: number};
type Props = {
  title: string; format: 'horizontal' | 'vertical'; fps: number; width: number; height: number; style?: string;
  audio: {path: string; duration: number}; music?: {path: string; volume: number}; scenes: Scene[]; words?: Word[];
  captions?: boolean; theme: {background: string; foreground: string; accent: string};
};

const framesOf = (p: Props) => p.scenes.map(s => Math.max(1, Math.round(s.duration * p.fps)));
const totalFrames = (p: Props) => Math.max(1, framesOf(p).reduce((a, b) => a + b, 0));
// Una ruta absoluta es un archivo aún no importado (borrador): no se puede servir; se omite en la previsualización.
const usable = (path?: string) => !!path && !path.startsWith('/') && !/^[a-z]:[\\/]/i.test(path);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

const MediaFill = ({media, style = {}}: {media?: Media; style?: React.CSSProperties}) => {
  if (!media || !usable(media.path)) return null;
  const css: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', ...style};
  return media.type === 'video' ? <Video src={staticFile(media.path)} loop muted style={css}/> : <Img src={staticFile(media.path)} style={css}/>;
};

/** Moneda / Insignia 3D con rotación continua, reflejos metálicos y relieve beveled (equivalente a Disco/Moneda de Berachain). */
const ThreeDCoin = ({frame, fps, logo, accent, vertical}: {frame: number; fps: number; logo?: string; accent: string; vertical: boolean}) => {
  const size = vertical ? 260 : 300;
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
      {/* Cara Frontal */}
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
      {/* Cara Trasera */}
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
      {/* Capas metálicas de grosor 3D */}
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
  const size = vertical ? 300 : 340;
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

/** Cifra que se cuenta hasta su valor con animación de resortes (spring). */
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
  const pad = vertical ? '120px 70px 430px' : '90px 110px 260px';
  const titleSize = vertical ? 66 : 84;
  const upper = p.style === 'el-diff' || p.style === 'documental-ev1';
  const titleStyle: React.CSSProperties = {fontSize: titleSize, fontWeight: 900, lineHeight: 1.04, textTransform: upper ? 'uppercase' : 'none', letterSpacing: -1, textShadow: scene.media ? '0 3px 25px #000' : undefined};
  const layout = scene.layout || 'titular';
  const box = (children: React.ReactNode, justify: React.CSSProperties['justifyContent'] = 'center') =>
    <AbsoluteFill style={{padding: pad, justifyContent: justify, transform: `translate(${scene.x || 0}px, ${(scene.y || 0) + lift}px) scale(${scene.scale || 1})`, opacity: enter}}>{children}</AbsoluteFill>;

  // Elemento 3D si la escena tiene model3d configurado
  const render3D = scene.model3d ? (
    <ThreeDCoin frame={frame} fps={p.fps} logo={scene.model3d.logo || scene.logo} accent={accent} vertical={vertical} />
  ) : null;

  if (layout === 'portada') return box(<>
    {render3D}
    <div style={{width: interpolate(frame, [0, 20], [0, vertical ? 260 : 380], clamp), height: 10, background: accent, marginBottom: 40}}/>
    <div style={{...titleStyle, fontSize: vertical ? 92 : 124}}>{scene.title || p.title}</div>
    {scene.title && scene.title !== p.title ? <div style={{fontSize: vertical ? 34 : 40, marginTop: 30, color: accent, fontWeight: 700, letterSpacing: 2}}>{p.title}</div> : null}
  </>);
  if (layout === 'cifra' && scene.stat?.value) return box(<>
    {render3D}
    <div style={{fontSize: vertical ? 190 : 260, fontWeight: 900, color: accent, lineHeight: .95, letterSpacing: -6, fontVariantNumeric: 'tabular-nums'}}><Counter value={scene.stat.value} frame={frame} fps={p.fps}/></div>
    <div style={{fontSize: vertical ? 44 : 52, fontWeight: 700, marginTop: 30, maxWidth: 1400, lineHeight: 1.2, opacity: interpolate(frame, [12, 26], [0, 1], clamp)}}>{scene.stat.label || scene.title}</div>
  </>);
  if (layout === 'lista' && scene.items?.length) {
    const each = Math.max(6, Math.min(frames / (scene.items.length + 1), p.fps * 1.6));
    return box(<>
      <div style={{...titleStyle, fontSize: titleSize * .7, marginBottom: 40}}>{scene.title}</div>
      {scene.items.map((item, i) => {
        const shown = interpolate(frame, [i * each + 6, i * each + 18], [0, 1], clamp);
        return <div key={i} style={{display: 'flex', alignItems: 'center', gap: 28, marginBottom: 22, opacity: shown, transform: `translateX(${(1 - shown) * -60}px)`}}>
          <div style={{minWidth: vertical ? 64 : 72, height: vertical ? 64 : 72, borderRadius: 14, background: accent, color: p.theme.background, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: vertical ? 34 : 38}}>{i + 1}</div>
          <div style={{fontSize: vertical ? 42 : 48, fontWeight: 700, lineHeight: 1.15}}>{item}</div>
        </div>;
      })}
    </>);
  }
  if (layout === 'cita' && (scene.quote || scene.text)) return box(<>
    <div style={{fontSize: vertical ? 220 : 280, lineHeight: .6, color: accent, fontFamily: 'Georgia, serif', height: vertical ? 110 : 140}}>“</div>
    <div style={{fontSize: vertical ? 56 : 68, fontStyle: 'italic', fontFamily: 'Georgia, serif', lineHeight: 1.25, maxWidth: 1500}}>{scene.quote || scene.text}</div>
    <div style={{width: 140, height: 6, background: accent, marginTop: 40}}/>
  </>);
  if (layout === 'palabras' && emphasis.length) {
    const each = Math.max(8, frames / (emphasis.length + .5));
    return box(<div style={{display: 'flex', flexWrap: 'wrap', gap: vertical ? 24 : 36, alignItems: 'baseline'}}>
      {emphasis.map((word, i) => {
        const s = spring({frame: frame - i * each, fps: p.fps, config: {damping: 12}});
        return <span key={i} style={{fontSize: vertical ? 96 : 130, fontWeight: 900, letterSpacing: -3, color: i % 2 ? foreground : accent, transform: `scale(${interpolate(s, [0, 1], [.6, 1])})`, opacity: s, textTransform: upper ? 'uppercase' : 'none'}}>{word}</span>;
      })}
    </div>);
  }
  if (layout === 'diagrama') {
    return render3D ? box(<>{render3D}<div style={{...titleStyle, fontSize: titleSize * .75, textAlign: 'center'}}>{scene.title}</div></>) : <Diagram frame={frame} accent={accent} words={emphasis.length ? emphasis : [scene.title]} vertical={vertical}/>;
  }
  // titular y medio
  const showText = !(p.words?.length) && p.captions !== false;
  const words = scene.text.split(/\s+/).filter(Boolean);
  const chunks = Array.from({length: Math.max(1, Math.ceil(words.length / 14))}, (_, i) => words.slice(i * 14, (i + 1) * 14).join(' '));
  const caption = chunks[Math.min(chunks.length - 1, Math.floor(frame / frames * chunks.length))];
  return box(<>
    {render3D}
    {p.style !== 'el-diff' ? <div style={{fontSize: vertical ? 24 : 26, color: accent, marginBottom: 20, fontWeight: 700, letterSpacing: 3}}>{String(index + 1).padStart(2, '0')} · {p.title}</div> : null}
    <div style={{...titleStyle, marginBottom: 26}}>{scene.title}</div>
    {showText ? <div style={{fontSize: scene.textSize || (vertical ? 38 : 40), lineHeight: 1.4, maxWidth: vertical ? '100%' : 1450}}>{caption}</div> : null}
  </>, layout === 'medio' ? 'flex-end' : 'center');
}

function SceneView({scene, frames, index, p}: {scene: Scene; frames: number; index: number; p: Props}) {
  const frame = useCurrentFrame();
  const vertical = p.format === 'vertical';
  const accent = p.theme.accent;
  const style = p.style;
  const documentary = style === 'documental-ev1', collage = style === 'reel-collage', news = style === 'el-diff';
  const edge = Math.min(10, frames / 3);
  const fade = scene.transition === 'none' ? 1 : interpolate(frame, [0, edge, Math.max(frames - edge, edge + 1), frames], [0, 1, 1, 0], clamp);
  
  // Transiciones cinemáticas: zoom, slide, parallax, fade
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
    {hasMedia ? <AbsoluteFill style={{transform: `scale(${1 + frame / Math.max(1, frames) * .06})`}}><MediaFill media={scene.media} style={documentary ? {filter: 'grayscale(1) contrast(1.25)'} : {}}/></AbsoluteFill> : null}
    {hasMedia ? <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.15) 40%, rgba(0,0,0,.9) 100%)'}}/> : null}
    {!hasMedia ? <AbsoluteFill style={{background: collage ? `radial-gradient(ellipse at 30% 30%, ${accent}55, transparent 65%)` : documentary ? 'radial-gradient(ellipse at 75% 35%, #31575977, transparent 65%)' : `linear-gradient(125deg, transparent 45%, ${accent}22 45%, ${accent}22 46%, transparent 46%)`}}/> : null}
    {collage ? <AbsoluteFill style={{backgroundImage: 'repeating-linear-gradient(0deg,transparent,transparent 79px,#ffffff0b 80px),repeating-linear-gradient(90deg,transparent,transparent 79px,#ffffff0b 80px)'}}/> : null}
    {documentary ? <AbsoluteFill style={{backgroundImage: 'repeating-linear-gradient(0deg,#ffffff07 0px,#ffffff07 1px,transparent 1px,transparent 4px)', opacity: .25 + Math.sin(frame * 1.7) * .1}}/> : null}
    <Layout scene={scene} frame={frame} frames={frames} p={p} index={index}/>
    {news ? <>
      <div style={{position: 'absolute', top: vertical ? 70 : 50, left: vertical ? 65 : 80, right: vertical ? 65 : 80, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `2px solid ${accent}`, paddingBottom: 20}}>
        <div style={{fontSize: vertical ? 26 : 30, fontWeight: 800, letterSpacing: 5}}>FOCAL / {String(index + 1).padStart(2, '0')}</div>
        <div style={{fontSize: 22, color: accent}}>EL DIFF</div>
      </div>
      <div style={{position: 'absolute', bottom: 0, left: 0, right: 0, height: vertical ? 64 : 54, background: accent, color: '#10131B', display: 'flex', alignItems: 'center', paddingLeft: 70, fontWeight: 800, fontSize: vertical ? 22 : 24, whiteSpace: 'nowrap', overflow: 'hidden'}}>{p.title}</div>
    </> : null}
    {documentary ? <div style={{position: 'absolute', top: vertical ? 90 : 60, left: vertical ? 65 : 90, fontFamily: 'monospace', fontSize: 22, letterSpacing: 4, borderLeft: `8px solid ${accent}`, paddingLeft: 20}}>FOCAL / {String(index + 1).padStart(2, '0')}</div> : null}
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
  return <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: vertical ? 300 : (p.style === 'el-diff' ? 110 : 80), pointerEvents: 'none'}}>
    <div style={{maxWidth: vertical ? '86%' : '78%', textAlign: 'center', background: 'rgba(5,8,16,.72)', padding: vertical ? '18px 26px' : '14px 30px', borderRadius: 14, fontSize: vertical ? 54 : 46, fontWeight: 800, lineHeight: 1.25, fontFamily: 'Inter, Arial, sans-serif'}}>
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
