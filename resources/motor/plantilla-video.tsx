// Composición de un proyecto de video de FOCAL. Se copia tal cual a <proyecto>/src/index.tsx; todo lo que cambia está en
// manifest.json, que llega como props (así el editor puede previsualizar el borrador sin guardar ni recompilar).
import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Video, Img, Sequence, Composition, registerRoot, staticFile, useCurrentFrame, interpolate, spring} from 'remotion';
import manifest from '../manifest.json';
import {World} from './world';

type Media = {path: string; type: 'image' | 'video'};
type Model3D = {type: 'generated' | 'glb'; elemento?: string; glbPath?: string};
type CharacterData = {name?: string; defaultPose?: string; src?: string; poses?: Record<string, string>};
type CharacterPlan = {poseChanges: {at:number;pose:string}[]; tooStatic:boolean; position:{x:number;bottom:number;width:number;height:number}};
type Scene = {
  id: string; title: string; text: string; visual?: string; duration: number; media?: Media; color?: string;
  x?: number; y?: number; scale?: number; textSize?: number; transition?: 'fade' | 'slide' | 'zoom' | 'parallax' | 'none';
  layout?: string; emphasis?: string[]; items?: string[]; stat?: {value: string; label?: string}; quote?: string;
  model3d?: Model3D; logo?: string; pose?: string; poseChanges?: {at:number;pose:string}[]; character?: CharacterData; characterPlan?: CharacterPlan; characterSpeaking?: boolean; speakingStyle?: 'calm'|'conversational'|'emphatic'; captionStyle?: 'editorial'|'impacto'|'susurro'|'dato'; captionHighlights?: {text:string;effect:'etiqueta'|'subrayado'|'brillo'|'temblor'}[];
  showTitle?: boolean; bgStyle?: 'white' | 'paper' | 'grid' | 'minimal' | 'gradient' | 'none';
};
type Word = {text: string; start: number; end: number};
type Props = {
  title: string; format: 'horizontal' | 'vertical'; fps: number; width: number; height: number; style?: string;
  audio: {path: string; duration: number}; music?: {path: string; volume: number}; scenes: Scene[]; words?: Word[];
  captions?: boolean; theme: {background: string; foreground: string; accent: string};
  character?: CharacterData; voiceMotion?: {dbfs:number;level:number}[];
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

/** Fondo de Estudio Cinemático Adaptativo: Soporta blanco editorial, papel arrugado stop-motion, minimalista, rejilla 3D o degradado */
const StudioBackground = ({
  frame, accent, vertical, bgStyle = 'paper', background = '#F4EFE6'
}: {
  frame: number; accent: string; vertical: boolean; bgStyle?: 'white' | 'paper' | 'grid' | 'minimal' | 'gradient' | 'none'; background?: string;
}) => {
  if (bgStyle === 'none') {
    return <AbsoluteFill style={{background}} />;
  }

  if (bgStyle === 'white') {
    return (
      <AbsoluteFill style={{overflow: 'hidden', background: '#F8FAFC'}}>
        {/* Luz cenital suave de estudio diurno */}
        <div style={{
          position: 'absolute', top: -140, left: '50%', transform: 'translateX(-50%)',
          width: vertical ? 1200 : 1920, height: 750,
          background: `radial-gradient(ellipse at 50% 0%, ${accent}18 0%, transparent 68%)`,
          pointerEvents: 'none'
        }} />
        {/* Resplandor ambiental central difuso */}
        <div style={{
          position: 'absolute', top: '25%', left: '10%', right: '10%', height: '50%',
          background: `radial-gradient(ellipse at 50% 50%, #FFFFFF 0%, rgba(241,245,249,0.85) 60%, transparent 80%)`,
          filter: 'blur(50px)', pointerEvents: 'none'
        }} />
        {/* Viñeta sutil de bordes para profundidad editorial */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'radial-gradient(circle at 50% 50%, transparent 62%, rgba(15,23,42,0.06) 100%)',
          pointerEvents: 'none'
        }} />
      </AbsoluteFill>
    );
  }

  if (bgStyle === 'paper') {
    // Micro-movimiento stop-motion de papel arrugado (cambia sutilmente cada 4 cuadros = 7.5 fps)
    const step = Math.floor(frame / 4);
    const jX = (((step * 7) % 7) - 3) * 1.8;
    const jY = (((step * 11) % 7) - 3) * 1.8;
    const jRot = (((step * 13) % 9) - 4) * 0.15;
    const jScale = 1.015 + (((step * 17) % 5) * 0.003);

    return (
      <AbsoluteFill style={{overflow: 'hidden', background: '#F3EFE6'}}>
        {/* Capa base de papel con micro-desplazamiento stop-motion */}
        <div style={{
          position: 'absolute',
          inset: -35,
          transform: `translate(${jX}px, ${jY}px) rotate(${jRot}deg) scale(${jScale})`,
          transformOrigin: '50% 50%',
          backgroundImage: `
            linear-gradient(135deg, rgba(255,255,255,0.55) 0%, transparent 40%, rgba(0,0,0,0.05) 70%, rgba(255,255,255,0.3) 100%),
            linear-gradient(${((step * 43) % 180)}deg, transparent 46%, rgba(0,0,0,0.045) 49%, rgba(255,255,255,0.45) 51%, transparent 55%),
            linear-gradient(${((step * 89) % 180) + 70}deg, transparent 44%, rgba(0,0,0,0.04) 48%, rgba(255,255,255,0.4) 52%, transparent 56%)
          `,
          pointerEvents: 'none'
        }} />

        {/* Pliegues orgánicos y arrugas que cambian dinámicamente en stop-motion */}
        <div style={{
          position: 'absolute', inset: -20,
          opacity: 0.22,
          backgroundImage: `
            radial-gradient(ellipse at ${((step * 29) % 70) + 15}% ${((step * 41) % 70) + 15}%, rgba(0,0,0,0.18) 0%, transparent 55%),
            radial-gradient(ellipse at ${((step * 59) % 70) + 20}% ${((step * 19) % 70) + 20}%, rgba(255,255,255,0.3) 0%, transparent 45%),
            linear-gradient(${(step * 53) % 360}deg, transparent 46%, rgba(0,0,0,0.08) 50%, transparent 54%)
          `,
          pointerEvents: 'none'
        }} />

        {/* Resplandor ambiental de acento */}
        <div style={{
          position: 'absolute', top: -100, left: '50%', transform: 'translateX(-50%)',
          width: vertical ? 1200 : 1920, height: 600,
          background: `radial-gradient(ellipse at 50% 0%, ${accent}12 0%, transparent 70%)`,
          pointerEvents: 'none'
        }} />

        {/* Viñeta cálida editorial */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'radial-gradient(circle at 50% 50%, transparent 52%, rgba(60,50,40,0.13) 100%)',
          pointerEvents: 'none'
        }} />
      </AbsoluteFill>
    );
  }

  if (bgStyle === 'gradient') {
    return (
      <AbsoluteFill style={{overflow: 'hidden', background}}>
        <div style={{
          position: 'absolute', inset: 0,
          background: `radial-gradient(ellipse at 50% 30%, ${accent}1f 0%, transparent 70%), linear-gradient(180deg, transparent 40%, rgba(2,4,8,0.85) 100%)`,
          pointerEvents: 'none'
        }} />
      </AbsoluteFill>
    );
  }

  if (bgStyle === 'grid') {
    const gridPan = (frame * 1.6) % 80;
    return (
      <AbsoluteFill style={{overflow: 'hidden', background}}>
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

        {/* Piso 3D en perspectiva con rejilla */}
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
          <div style={{
            position: 'absolute', inset: 0, transform: 'rotateX(74deg)', transformOrigin: '50% 0%',
            background: `radial-gradient(ellipse at 50% 20%, ${accent}38 0%, transparent 65%)`,
            pointerEvents: 'none'
          }} />
        </div>

        {/* Partículas flotantes cinemáticas suaves con desvanecimiento senoidal (cero saltos bruscos) */}
        {[...Array(6)].map((_, i) => {
          const progress = (frame * 0.007 + i * 0.16) % 1;
          const x = 120 + ((i * 320 + frame * 0.25) % (1920 - 240));
          const y = 1080 - progress * 1080;
          const op = Math.sin(progress * Math.PI) * 0.22;
          return (
            <div key={i} style={{
              position: 'absolute', left: x, top: y,
              width: 3 + (i % 2), height: 3 + (i % 2), borderRadius: '50%',
              backgroundColor: accent, opacity: op,
              boxShadow: `0 0 8px ${accent}`, pointerEvents: 'none'
            }} />
          );
        })}

        {/* Viñeta cinematográfica */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(2,4,8,0.85) 100%)',
          pointerEvents: 'none'
        }} />
      </AbsoluteFill>
    );
  }

  // Estilo minimal por defecto: Iluminación cinematográfica limpia, sin rejilla universal ni elementos forzados
  return (
    <AbsoluteFill style={{overflow: 'hidden', background}}>
      {/* Luz cenital ambiental sutil y elegante */}
      <div style={{
        position: 'absolute', top: -140, left: '50%', transform: 'translateX(-50%)',
        width: vertical ? 1200 : 1920, height: 750,
        background: `radial-gradient(ellipse at 50% 0%, ${accent}20 0%, ${accent}06 40%, transparent 70%)`,
        pointerEvents: 'none'
      }} />

      {/* Brillo ambiental suave en el centro de atención */}
      <div style={{
        position: 'absolute', top: '25%', left: '10%', right: '10%', height: '50%',
        background: `radial-gradient(ellipse at 50% 50%, ${accent}0f 0%, transparent 75%)`,
        filter: 'blur(60px)', pointerEvents: 'none'
      }} />

      {/* Viñeta cinematográfica para dar profundidad */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(circle at 50% 50%, transparent 48%, rgba(2,4,8,0.78) 100%)',
        pointerEvents: 'none'
      }} />
    </AbsoluteFill>
  );
};

/** Presentador Oficial de Marca con soporte para poses dinámicas y rebote orgánico */
const PersonajePresenter = ({
  frame, fps, character, pose, vertical, plan, voiceLevel=0, speaking=false, speakingStyle='conversational'
}: {
  frame: number; fps: number; character?: CharacterData; pose?: string; vertical: boolean; plan?: CharacterPlan; voiceLevel?: number; speaking?: boolean; speakingStyle?: 'calm'|'conversational'|'emphatic';
}) => {
  if (!character && !(manifest as any)?.character) return null;
  const char = character || (manifest as any)?.character;
  const currentPose = plan?.poseChanges?.filter(c=>c.at*fps<=frame).at(-1)?.pose || pose || char?.defaultPose || 'normal';
  const src = char?.poses?.[currentPose] || char?.poses?.['normal'] || char?.src;
  if (!src || !usable(src)) return null;

  // Entrada con resorte elástico
  const enter = spring({frame, fps, config: {damping: 14, stiffness: 130}});
  // Rebote suave orgánico simulando sílabas y respiración
  const bounce = Math.sin(frame / 6) * 7 + (plan?.tooStatic ? Math.sin(frame / 36)*14 : 0);
  const tilt = Math.sin(frame / 15) * 2 + (plan?.tooStatic ? Math.sin(frame / 52)*2 : 0);
  const strength = speaking ? ({calm:.45,conversational:1,emphatic:1.5}[speakingStyle] * voiceLevel) : 0;
  const talkY = strength * (5 + 5*Math.sin(frame*.9));
  const talkTilt = strength * 1.7 * Math.sin(frame*.47);
  const talkScale = 1 + strength*.012;

  const width = plan?.position.width || (vertical ? 780 : 720);
  const height = plan?.position.height || (vertical ? 880 : 800);
  const containerStyle: React.CSSProperties = vertical ? {
    position: 'absolute',
    bottom: (1 - enter) * 160,
    left: plan?.position.x ?? '50%',
    transform: `${plan ? '' : 'translateX(-50%) '}translateY(${-bounce-talkY}px) rotate(${tilt+talkTilt}deg) scale(${enter*talkScale})`,
    width, height,
    zIndex: 25, pointerEvents: 'none',
    filter: 'drop-shadow(0 16px 28px rgba(0,0,0,0.6))'
  } : {
    position: 'absolute',
    bottom: (1 - enter) * 160,
    left: plan?.position.x,
    right: plan ? undefined : 35,
    transform: `translateY(${-bounce-talkY}px) rotate(${tilt+talkTilt}deg) scale(${enter*talkScale})`,
    width, height,
    zIndex: 25, pointerEvents: 'none',
    filter: 'drop-shadow(0 16px 28px rgba(0,0,0,0.6))'
  };

  return (
    <div style={containerStyle}>
      <Img
        src={staticFile(src)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          objectPosition: 'bottom center'
        }}
      />
    </div>
  );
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

const renderFormattedText = (raw: string, accent: string) => {
  if (!raw) return null;
  const tokens = raw.split(/(\*[^*]+\*|\[[^\]]+\]|\{logos\/[^}]+\})/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return (
        <span key={idx} style={{ color: '#F5C518', fontWeight: 900, textShadow: '0 0 14px rgba(245,197,24,0.65)' }}>
          {tok.slice(1, -1)}
        </span>
      );
    }
    if (tok.startsWith('[') && tok.endsWith(']')) {
      return (
        <span key={idx} style={{ border: '1px solid rgba(245,197,24,0.5)', background: 'rgba(245,197,24,0.18)', padding: '2px 8px', borderRadius: 8 }}>
          {tok.slice(1, -1)}
        </span>
      );
    }
    const logoM = tok.match(/\{logos\/([^}]+)\}/);
    if (logoM) {
      return <Img key={idx} src={staticFile(`logos/${logoM[1]}`)} style={{ height: '1.2em', verticalAlign: 'middle', display: 'inline-block', margin: '0 4px' }} />;
    }
    return tok;
  });
};

const KineticWord = ({
  text, isCurrent, hasSpoken, accent, foreground, vertical, captionStyle='impacto', effect, frame
}: {
  text: string; isCurrent: boolean; hasSpoken: boolean; accent: string; foreground: string; vertical: boolean; captionStyle?: Scene['captionStyle']; effect?: string; frame:number;
}) => {
  const isGold = /^\*([^*]+)\*$/.test(text);
  const isBoxed = /^\[([^\]]+)\]$/.test(text);
  const displayWord = text.replace(/^\*|\*$/g, '').replace(/^\[|\]$/g, '');
  const cleanStripped = displayWord.replace(/^[^\w$€£]+|[^\w%]+$/g, '');
  const isMetric = /^\$?\d+[\d.,]*%?$/i.test(cleanStripped) || /^\d+(?:[.,]\d+)?(?:k|m|b|usd|eur|s)?$/i.test(cleanStripped);
  const logoMatch = text.match(/\{logos\/([^}]+)\}/);

  if (logoMatch) {
    return (
      <Img
        src={staticFile(`logos/${logoMatch[1]}`)}
        style={{
          height: vertical ? '1.35em' : '1.2em',
          verticalAlign: 'middle',
          display: 'inline-block',
          margin: '0 6px',
          filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.8))'
        }}
      />
    );
  }

  // Si tiene caja de selección estilo sticker/badge viral
  if (isBoxed) {
    const badgeBg = isCurrent
      ? 'linear-gradient(135deg, #FF0055 0%, #7928CA 100%)'
      : 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)';
    return (
      <span
        style={{
          display: 'inline-block',
          margin: vertical ? '0 8px' : '0 6px',
          padding: vertical ? '4px 18px' : '2px 14px',
          background: badgeBg,
          color: '#FFFFFF',
          borderRadius: 14,
          fontWeight: 900,
          textTransform: 'uppercase',
          letterSpacing: '-0.02em',
          transform: isCurrent ? 'scale(1.15) rotate(-2deg)' : 'scale(1.0) rotate(-1deg)',
          boxShadow: isCurrent
            ? '0 8px 25px rgba(255,0,85,0.5), 0 4px 10px rgba(0,0,0,0.6)'
            : '0 6px 16px rgba(0,0,0,0.5)',
          WebkitTextStroke: '0px transparent',
          verticalAlign: 'middle'
        }}
      >
        {displayWord}
      </span>
    );
  }

  // Determinación de color dinámico de alto impacto
  let wordColor = '#FFFFFF';
  let glowColor = `${accent}88`;

  if (isGold) {
    wordColor = '#FFE600';
    glowColor = 'rgba(255, 230, 0, 0.85)';
  } else if (isMetric) {
    wordColor = '#00FF88';
    glowColor = 'rgba(0, 255, 136, 0.85)';
  } else if (isCurrent) {
    wordColor = accent || '#FFE600';
    glowColor = `${accent}99`;
  } else if (!hasSpoken) {
    // Próxima a pronunciarse: blanco ligeramente suavizado
    wordColor = 'rgba(255, 255, 255, 0.88)';
  }

  const strokeWidth = vertical ? '7px' : '5px';
  const textShadow = isCurrent
    ? `0 2px 4px rgba(0,0,0,0.95), 0 6px 18px rgba(0,0,0,0.7), 0 0 20px ${glowColor}`
    : '0 2px 4px rgba(0,0,0,0.95), 0 4px 14px rgba(0,0,0,0.7)';

  const baseStyle: React.CSSProperties = {
    color: wordColor,
    fontWeight: 900,
    textTransform: 'uppercase',
    letterSpacing: '-0.025em',
    WebkitTextStroke: `${strokeWidth} #000000`,
    paintOrder: 'stroke fill',
    textShadow,
    display: 'inline-block',
    margin: vertical ? '0 6px' : '0 4px',
    transform: isCurrent ? 'scale(1.08) translateY(-2px)' : 'scale(1.0)',
    transformOrigin: '50% 80%',
    zIndex: isCurrent ? 5 : 1
  };

  if(captionStyle==='editorial')Object.assign(baseStyle,{color:isCurrent?accent:'#172033',WebkitTextStroke:'0px transparent',textShadow:'none',textTransform:'none',fontWeight:800});
  if(captionStyle==='susurro')Object.assign(baseStyle,{color:isCurrent?'#ffffff':'#dbe2ea',WebkitTextStroke:'0px transparent',textShadow:'0 2px 8px #0008',textTransform:'none',fontWeight:600,transform:isCurrent?'scale(1.05)':'scale(1)'});
  if(captionStyle==='dato'&&isMetric)Object.assign(baseStyle,{color:'#101820',background:'#a6f3bd',padding:'0 10px',borderRadius:8,WebkitTextStroke:'0px transparent',textShadow:'none'});
  if(effect==='etiqueta')Object.assign(baseStyle,{color:'#fff',background:accent,padding:'0 12px',borderRadius:10,WebkitTextStroke:'0px transparent',textShadow:'0 4px 12px #0007'});
  if(effect==='subrayado')Object.assign(baseStyle,{textDecoration:'underline',textDecorationColor:accent,textDecorationThickness:'0.12em',textUnderlineOffset:'0.12em'});
  if(effect==='brillo'&&isCurrent)Object.assign(baseStyle,{textShadow:`0 0 12px ${accent}, 0 0 24px ${accent}80`});
  if(effect==='temblor'&&isCurrent)Object.assign(baseStyle,{transform:`translate(${Math.sin(frame*1.6)*2}px,${Math.cos(frame*1.4)*1.5}px) rotate(${Math.sin(frame*1.2)*1.2}deg)`});
  return <span style={baseStyle}>{displayWord}</span>;
};

function Layout({scene, frame, frames, p, index, isLight}: {scene: Scene; frame: number; frames: number; p: Props; index: number; isLight?: boolean}) {
  const vertical = p.format === 'vertical';
  const accent = p.theme.accent;
  const foreground = isLight ? '#0F172A' : p.theme.foreground;
  const enter = spring({frame, fps: p.fps, config: {damping: 18, mass: .7}});
  const lift = interpolate(enter, [0, 1], [60, 0]);
  const emphasis = scene.emphasis?.length ? scene.emphasis : [];
  const pad = vertical ? '100px 50px 380px' : '70px 240px 140px 90px';
  const titleSize = vertical ? 74 : 84;
  const upper = p.style === 'el-diff' || p.style === 'documental-ev1';
  const titleStyle: React.CSSProperties = {fontSize: titleSize, fontWeight: 900, lineHeight: 1.05, textTransform: upper ? 'uppercase' : 'none', letterSpacing: -1, textShadow: scene.media ? '0 3px 25px #000' : undefined};
  const layout = scene.layout || 'titular';
  const box = (children: React.ReactNode, justify: React.CSSProperties['justifyContent'] = 'center') =>
    <AbsoluteFill style={{padding: pad, justifyContent: justify, transform: `translate(${scene.x || 0}px, ${(scene.y || 0) + lift}px) scale(${scene.scale || 1})`, opacity: enter}}>{children}</AbsoluteFill>;

  const render3D = null;

  // Si la escena tiene modelo 3D, el mundo 3D y los subtítulos son los protagonistas (cero títulos de escena estorbando)
  if (scene.model3d) return null;

  if (layout === 'portada') return box(<>
    {render3D}
    <div style={{width: interpolate(frame, [0, 20], [0, vertical ? 280 : 420], clamp), height: 10, background: accent, marginBottom: 35}}/>
    <div style={{...titleStyle, fontSize: vertical ? 92 : 118}}>{p.title}</div>
  </>);

  if (layout === 'cifra' && scene.stat?.value) return box(<>
    {render3D}
    <div style={{fontSize: vertical ? 180 : 240, fontWeight: 900, color: accent, lineHeight: .95, letterSpacing: -6, fontVariantNumeric: 'tabular-nums'}}><Counter value={scene.stat.value} frame={frame} fps={p.fps}/></div>
    {scene.stat.label ? <div style={{fontSize: vertical ? 44 : 52, fontWeight: 700, marginTop: 26, maxWidth: 1250, lineHeight: 1.2, opacity: interpolate(frame, [12, 26], [0, 1], clamp)}}>{scene.stat.label}</div> : null}
  </>);

  if (layout === 'lista' && scene.items?.length) {
    const each = Math.max(6, Math.min(frames / (scene.items.length + 1), p.fps * 1.6));
    return box(<>
      {scene.items.map((item, i) => {
        const shown = interpolate(frame, [i * each + 6, i * each + 18], [0, 1], clamp);
        return <div key={i} style={{display: 'flex', alignItems: 'center', gap: 24, marginBottom: 20, opacity: shown, transform: `translateX(${(1 - shown) * -60}px)`}}>
          <div style={{minWidth: vertical ? 60 : 68, height: vertical ? 60 : 68, borderRadius: 14, background: accent, color: p.theme.background, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: vertical ? 32 : 36}}>{i + 1}</div>
          <div style={{fontSize: vertical ? 40 : 46, fontWeight: 700, lineHeight: 1.15}}>{item}</div>
        </div>;
      })}
    </>);
  }

  if (layout === 'cita' && (scene.quote || scene.text)) return box(<>
    <div style={{fontSize: vertical ? 200 : 250, lineHeight: .6, color: accent, fontFamily: 'Georgia, serif', height: vertical ? 100 : 130}}>“</div>
    <div style={{fontSize: vertical ? 54 : 66, fontStyle: 'italic', fontFamily: 'Georgia, serif', lineHeight: 1.25, maxWidth: 1350}}>{scene.quote || scene.text}</div>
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
    return render3D ? box(<>{render3D}</>) : null;
  }

  const showText = !(p.words?.length) && p.captions !== false;
  const words = scene.text.split(/\s+/).filter(Boolean);
  const chunks = Array.from({length: Math.max(1, Math.ceil(words.length / 14))}, (_, i) => words.slice(i * 14, (i + 1) * 14).join(' '));
  const caption = chunks[Math.min(chunks.length - 1, Math.floor(frame / frames * chunks.length))];
  return box(<>
    {render3D}
    {showText ? <div style={{fontSize: scene.textSize || (vertical ? 40 : 44), lineHeight: 1.35, maxWidth: vertical ? '100%' : 1350}}>{renderFormattedText(caption, accent)}</div> : null}
  </>, layout === 'medio' ? 'flex-end' : 'center');
}

function SceneView({scene, frames, index, p}: {scene: Scene; frames: number; index: number; p: Props}) {
  const frame = useCurrentFrame();
  const vertical = p.format === 'vertical';
  const globalFrame=framesOf(p).slice(0,index).reduce((a,b)=>a+b,0)+frame;
  const voiceLevel=scene.characterSpeaking ? (p.voiceMotion?.[globalFrame]?.level||0) : 0;
  const accent = p.theme.accent;
  const edge = Math.min(10, frames / 3);
  
  let transitionStyle: React.CSSProperties = {};
  if (scene.transition === 'fade') {
    // Solo fade-in en el arranque absoluto del video (index === 0) y fade-out al terminar (última escena).
    // Entre escenas intermedias, corte limpio sin destellos a negro estroboscópicos.
    if (index === 0) {
      const fadeIn = interpolate(frame, [0, edge], [0, 1], clamp);
      transitionStyle = {opacity: fadeIn};
    } else if (index === p.scenes.length - 1) {
      const fadeOut = interpolate(frame, [Math.max(frames - edge, 0), frames], [1, 0], clamp);
      transitionStyle = {opacity: fadeOut};
    } else {
      transitionStyle = {opacity: 1};
    }
  } else if (scene.transition === 'slide') {
    const slide = interpolate(frame, [0, 14], [120, 0], clamp);
    transitionStyle = {transform: `translateX(${slide}px)`};
  } else if (scene.transition === 'zoom' && !scene.model3d) {
    const zoom = interpolate(frame, [0, Math.min(18, frames)], [1.06, 1.0], clamp);
    transitionStyle = {transform: `scale(${zoom})`};
  } else if (scene.transition === 'parallax') {
    const pan = interpolate(frame, [0, frames], [-50, 50], clamp);
    transitionStyle = {transform: `translateX(${pan}px)`};
  }

  const effectiveBgStyle = (scene.bgStyle && ['white', 'paper', 'minimal', 'grid', 'gradient', 'none'].includes(scene.bgStyle))
    ? scene.bgStyle
    : (index % 2 === 1 ? 'paper' : 'white');
  const isLight = effectiveBgStyle === 'white' || effectiveBgStyle === 'paper';
  const defaultBg = effectiveBgStyle === 'white' ? '#F8FAFC' : effectiveBgStyle === 'paper' ? '#F3EFE6' : (p.theme?.background || '#F8FAFC');
  const currentBg = scene.color || defaultBg;
  const currentFg = isLight ? '#0F172A' : (p.theme?.foreground || '#FFFFFF');

  const hasMedia = scene.media && usable(scene.media.path);
  return <AbsoluteFill style={{backgroundColor: currentBg, color: currentFg, ...transitionStyle, fontFamily: 'Inter, Arial, sans-serif', overflow: 'hidden'}}>
    {/* Fondo cinematográfico adaptativo */}
    {hasMedia ? (
      <AbsoluteFill style={{transform: `scale(${1 + frame / Math.max(1, frames) * .06})`}}>
        <MediaFill media={scene.media} />
        <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,.2) 40%, rgba(0,0,0,.92) 100%)'}}/>
      </AbsoluteFill>
    ) : (
      <StudioBackground frame={frame} accent={accent} vertical={vertical} bgStyle={effectiveBgStyle} background={currentBg} />
    )}

    {scene.model3d ? <div style={{position:'absolute',top:0,left:0,width:p.width,height:p.height}}><World scene={scene} width={p.width} height={p.height} fps={p.fps}/></div> : null}

    {/* Maquetación del contenido de la escena */}
    <Layout scene={scene} frame={frame} frames={frames} p={p} index={index} isLight={isLight}/>

    {/* Personaje / Presentador dinámico sincronizado */}
    <PersonajePresenter frame={frame} fps={p.fps} character={scene.character || p.character || (manifest as any).character} pose={scene.pose} plan={scene.characterPlan} vertical={vertical} voiceLevel={voiceLevel} speaking={scene.characterSpeaking===true} speakingStyle={scene.speakingStyle} />
  </AbsoluteFill>;
}

/** Subtítulos virales cinéticos palabra a palabra estilo TikTok / Reels. */
function Captions({p}: {p: Props}) {
  const frame = useCurrentFrame();
  const vertical = p.format === 'vertical';

  // Chunking dinámico: 3-4 palabras en vertical para máxima retención; 5-6 en horizontal
  const phrases = useMemo(() => {
    const out: Word[][] = [];
    let current: Word[] = [];
    const max = vertical ? 3 : 5;
    for (const word of p.words || []) {
      const last = current[current.length - 1];
      const gap = last ? word.start - last.end : 0;
      const isPunctuation = last ? /[.!?;:,]$/.test(last.text) : false;
      if (current.length && (current.length >= max || gap > 0.42 || isPunctuation)) {
        out.push(current);
        current = [];
      }
      current.push(word);
    }
    if (current.length) out.push(current);
    return out;
  }, [p.words, vertical]);

  const t = frame / p.fps;
  let sceneStart=0;
  const scene=p.scenes.find(s=>{const inside=t>=sceneStart&&t<sceneStart+s.duration;sceneStart+=s.duration;return inside;});
  const captionStyle=scene?.captionStyle||'impacto';
  const currentChunkIndex = phrases.findIndex(ph => {
    const start = ph[0].start - 0.08;
    const end = ph[ph.length - 1].end + 0.35;
    return t >= start && t <= end;
  });

  if (currentChunkIndex < 0) return null;
  const phrase = phrases[currentChunkIndex];
  const normalized=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9%]+/g,' ').trim();
  const effects=new Map<number,string>();
  const tokens=phrase.map(w=>normalized(w.text));
  for(const h of scene?.captionHighlights||[]){
    const needle=normalized(h.text).split(' ').filter(Boolean);
    for(let i=0;i<=tokens.length-needle.length;i++)if(needle.every((part,j)=>tokens[i+j]===part))for(let j=0;j<needle.length;j++)effects.set(i+j,h.effect);
  }

  // Entrada pop del bloque de subtítulo
  const chunkStartFrame = Math.round((phrase[0].start - 0.08) * p.fps);
  const popProgress = spring({
    frame: frame - chunkStartFrame,
    fps: p.fps,
    config: {damping: 14, stiffness: 220, mass: 0.6}
  });
  const popScale = interpolate(popProgress, [0, 1], [0.88, 1.0], clamp);

  const containerStyle: React.CSSProperties = vertical ? {
    position: 'absolute',
    top: 320,
    left: 0,
    right: 0,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'none',
    zIndex: 35
  } : {
    position: 'absolute',
    bottom: 85,
    left: 0,
    right: 0,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'none',
    zIndex: 35
  };

  const textBlockStyle: React.CSSProperties = {
    maxWidth: vertical ? 960 : 1300,
    padding: vertical ? '0 40px' : '0 60px',
    textAlign: 'center',
    fontSize: vertical ? 66 : 48,
    fontWeight: 900,
    lineHeight: 1.15,
    fontFamily: '"Montserrat", "Inter", "Arial Black", system-ui, sans-serif',
    transform: `scale(${popScale})`,
    transformOrigin: '50% 50%',
    textWrap: 'balance'
  };
  if(captionStyle==='editorial')Object.assign(textBlockStyle,{background:'#ffffffed',borderRadius:20,padding:vertical?'12px 28px':'10px 24px',boxShadow:'0 8px 28px #0002',fontSize:vertical?56:42});
  if(captionStyle==='susurro')Object.assign(textBlockStyle,{background:'#111827bb',borderRadius:18,padding:'10px 22px',fontSize:vertical?48:38,fontWeight:600});
  if(captionStyle==='dato')Object.assign(textBlockStyle,{background:'#102027eb',borderRadius:14,padding:'10px 24px',fontSize:vertical?60:46});

  return (
    <div style={containerStyle}>
      <div style={textBlockStyle}>
        {phrase.map((word, i) => {
          const isCurrent = t >= word.start && t <= word.end + 0.06;
          const hasSpoken = t > word.end + 0.06;
          return (
            <React.Fragment key={i}>
              <KineticWord
                text={word.text}
                isCurrent={isCurrent}
                hasSpoken={hasSpoken}
                accent={p.theme.accent}
                foreground={p.theme.foreground}
                vertical={vertical}
                captionStyle={captionStyle}
                effect={effects.get(i)}
                frame={frame}
              />
              {i < phrase.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

const VideoProject = (p: Props) => {
  const frames = framesOf(p);
  let start = 0;
  return <AbsoluteFill style={{backgroundColor: p.theme?.background || '#F8FAFC'}}>
    {p.scenes.map((scene, index) => {
      const from = start; start += frames[index];
      return <Sequence key={scene.id} name={scene.title || `Escena ${index + 1}`} from={from} durationInFrames={frames[index]}><SceneView scene={scene} frames={frames[index]} index={index} p={p}/></Sequence>;
    })}
    {p.words?.length && p.captions !== false ? <Captions p={p}/> : null}
    {usable(p.audio.path) ? <Audio src={staticFile(p.audio.path)}/> : null}
    {p.music && usable(p.music.path) ? <Audio src={staticFile(p.music.path)} volume={p.music.volume} loop/> : null}
  </AbsoluteFill>;
};

const Root = () => (
  <>
    <Composition id="TramaVideo" component={VideoProject as any} defaultProps={manifest as any}
      calculateMetadata={({props}: {props: any}) => ({durationInFrames: totalFrames(props), fps: props.fps, width: props.width, height: props.height})}
      durationInFrames={totalFrames(manifest as any)} fps={(manifest as any).fps} width={(manifest as any).width} height={(manifest as any).height}/>
    <Composition id="FocalVideo" component={VideoProject as any} defaultProps={manifest as any}
      calculateMetadata={({props}: {props: any}) => ({durationInFrames: totalFrames(props), fps: props.fps, width: props.width, height: props.height})}
      durationInFrames={totalFrames(manifest as any)} fps={(manifest as any).fps} width={(manifest as any).width} height={(manifest as any).height}/>
  </>
);
registerRoot(Root);
