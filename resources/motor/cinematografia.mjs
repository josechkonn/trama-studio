// Coreografía de cámara pura y direccionable por cuadro. Las distancias son relativas al radio del objeto focal.
// Cada plano ("shot") es un golpe de ritmo: puede durar desde 0.25 s (barrido) hasta varios segundos.
export const CAMERA_KINDS=['push-in','truck','pull-out','orbit','rise','macro','reveal','whip','dolly-through','vuelta','tilt'];
const kinds=CAMERA_KINDS;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const MIN_SHOT={whip:.25,'dolly-through':.4};
const DEFAULT_MIN=.45;
// Curvas por tipo de movimiento: los barridos son violentos, los acercamientos macro aterrizan suave.
const EASES={
 smooth:u=>u*u*(3-2*u),
 whip:u=>u<.5?16*u**5:1-Math.pow(-2*u+2,5)/2,
 land:u=>1-Math.pow(1-u,4),
 dive:u=>u*u*u
};
const EASE_OF={whip:'whip',macro:'land',reveal:'land','dolly-through':'dive',vuelta:'smooth'};

function applyMove(state,move){
 const s={...state};
 switch(move.type){
  case 'push-in':s.distance=Math.max(.5,Math.min(.92,s.distance*.8));break;
  case 'pull-out':s.distance=Math.max(1.3,s.distance*1.25);break;
  case 'truck':s.targetX=s.targetX<=0?.13:-.13;break;
  case 'orbit':s.yaw=s.yaw<=0?.24:-.24;break;
  case 'rise':s.pitch=s.pitch<.2?.34:.08;break;
  case 'tilt':s.pitch=s.pitch<.25?.5:-.05;break;
  case 'macro':s.distance=.42;s.pitch=.16;break;
  case 'reveal':s.distance=1.4;s.pitch=.14;s.target=null;s.targetX=0;s.targetY=0;break;
  case 'whip':s.yaw=s.yaw+(s.yaw<=0?.9:-.9);break;
  case 'dolly-through':s.distance=.18;break;
  case 'vuelta':s.yaw=s.yaw+(s.yaw<=0?1.6:-1.6);break;
 }
 if(move.target!==undefined)s.target=move.target||null;
 if(Number.isFinite(move.distance))s.distance=clamp(move.distance,.12,3);
 if(Number.isFinite(move.yaw))s.yaw=clamp(move.yaw,-Math.PI,Math.PI);
 if(Number.isFinite(move.pitch))s.pitch=clamp(move.pitch,-.4,1.1);
 return s;
}

export function createCameraPlan(scene,index=0,proposal) {
 const duration=Number(scene.duration);
 if(!Number.isFinite(duration)||duration<=0)throw new Error('Duración cinematográfica inválida');
 const requested=Array.isArray(proposal?.moves)?proposal.moves.filter(m=>kinds.includes(m?.type)).slice(0,Math.max(1,Math.floor(duration/.25))):[];
 let moves;
 if(requested.length){
  // Duraciones propuestas (golpes de ritmo); se normalizan para cubrir exactamente la escena.
  const raw=requested.map(m=>Math.max(MIN_SHOT[m.type]||DEFAULT_MIN,Number(m.duration)||duration/requested.length));
  const total=raw.reduce((a,b)=>a+b,0);
  moves=requested.map((m,i)=>({type:m.type,target:typeof m.target==='string'?m.target:undefined,distance:m.distance,yaw:m.yaw,pitch:m.pitch,duration:raw[i]*duration/total}));
 } else {
  const count=Math.max(1,Math.ceil(duration/4));
  const base=['push-in','truck','pull-out','orbit','rise'];
  moves=Array.from({length:count},(_,i)=>({type:base[(index+i)%base.length],duration:duration/count}));
 }
 for(let i=1;i<moves.length;i++){
  const prev=moves[i-1],cur=moves[i];
  const sameTarget=(prev.target||null)===(cur.target||null);
  if(sameTarget&&(prev.type===cur.type||(['push-in','pull-out'].includes(prev.type)&&['push-in','pull-out'].includes(cur.type))))cur.type=prev.type==='truck'?'orbit':'truck';
 }
 let state={distance:1.1,yaw:-.18,pitch:.1,targetX:0,targetY:0,target:null};
 let t=0;
 const shots=moves.map(move=>{
  const from={...state};
  state=applyMove(state,move);
  // Un dolly debe cambiar la escala de verdad, incluso después de otros movimientos.
  if(Math.abs(state.distance-from.distance)<.08&&['push-in','pull-out'].includes(move.type)){move={...move,type:'truck'};state={...from,targetX:from.targetX<=0?.13:-.13};}
  const shot={type:move.type,duration:move.duration,start:t,end:t+move.duration,ease:EASE_OF[move.type]||'smooth',from,to:{...state}};t=shot.end;return shot;
 });
 return {version:2,duration,shots};
}

export function sampleCamera(plan,seconds){
 const shot=plan.shots.find(s=>seconds<s.end)||plan.shots.at(-1);
 const u=clamp((seconds-shot.start)/(shot.end-shot.start),0,1);
 const e=(EASES[shot.ease]||EASES.smooth)(u);
 const out={};
 for(const key of Object.keys(shot.from)){
  const a=shot.from[key],b=shot.to[key];
  if(typeof a==='number'&&typeof b==='number')out[key]=a+(b-a)*e;
 }
 out.targetFrom=shot.from.target||null;out.targetTo=shot.to.target||null;out.mix=e;
 out.type=shot.type;
 // Los planos muy cercanos o dentro del objeto pueden recortarlo a propósito.
 out.allowCrop=Math.min(shot.from.distance,shot.to.distance)<1||!!(shot.from.target||shot.to.target);
 return out;
}

export function auditCameraPlan(plan){
 const failures=[];
 for(const [i,shot] of plan.shots.entries()){
  const d=Math.abs(shot.to.distance-shot.from.distance),yaw=Math.abs(shot.to.yaw-shot.from.yaw),pitch=Math.abs(shot.to.pitch-shot.from.pitch),truck=Math.abs(shot.to.targetX-shot.from.targetX);
  const retarget=(shot.to.target||null)!==(shot.from.target||null);
  if(!retarget&&Math.max(d,yaw,pitch,truck)<.08)failures.push(`Movimiento ${i+1} demasiado estático`);
  if(shot.duration<(MIN_SHOT[shot.type]||DEFAULT_MIN)-1e-6&&plan.duration>=1.2)failures.push(`Movimiento ${i+1} demasiado rápido`);
  if(i&&Object.keys(shot.from).some(k=>shot.from[k]!==plan.shots[i-1].to[k]&&!(typeof shot.from[k]==='number'&&Math.abs(shot.from[k]-plan.shots[i-1].to[k])<=1e-6)))failures.push(`Salto de cámara en movimiento ${i+1}`);
 }
 const counts=Object.fromEntries(kinds.map(k=>[k,plan.shots.filter(s=>s.type===k).length]));
 const beatsPerSecond=plan.shots.length/Math.max(.001,plan.duration);
 return {passed:!failures.length,failures,counts,movements:plan.shots.length,duration:plan.duration,beatsPerSecond};
}

// Mide la huella en pantalla del objeto focal en muestras reales del renderizador.
export function auditRenderedMotion(reports){
 const groups=new Map();
 for(const r of reports){if(!groups.has(r.scene))groups.set(r.scene,[]);groups.get(r.scene).push(r);}
 return [...groups].map(([scene,rows])=>{
  const samples=[...new Map(rows.filter(r=>r.projection?.length).map(r=>[r.frame,r])).values()].sort((a,b)=>a.frame-b.frame).map(r=>{
   const xs=r.projection.map(p=>p[0]),ys=r.projection.map(p=>p[1]);
   const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
   return {x:(minX+maxX)/2,y:(minY+maxY)/2,span:Math.max(maxX-minX,maxY-minY)};
  });
  const range=k=>samples.length?Math.max(...samples.map(s=>s[k]))-Math.min(...samples.map(s=>s[k])):0;
  const scaleChange=samples.length?range('span')/Math.max(.001,samples[0].span):0;
  const displacement=Math.hypot(range('x'),range('y'));
  return {scene,samples:samples.length,scaleChange,displacement,passed:samples.length>=3&&(scaleChange>=.04||displacement>=.035)};
 });
}
