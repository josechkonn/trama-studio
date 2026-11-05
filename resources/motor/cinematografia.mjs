// Pure, frame-addressable camera choreography. Units are relative to the focal radius.
const kinds=['push-in','truck','pull-out','orbit','rise'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createCameraPlan(scene,index=0,proposal) {
 const duration=Number(scene.duration);
 if(!Number.isFinite(duration)||duration<=0)throw new Error('Duración cinematográfica inválida');
 const count=Math.max(1,Math.ceil(duration/4));
 const requested=proposal?.moves;
 const moves=Array.from({length:count},(_,i)=>{
  const proposed=requested?.[i];
  let type=kinds.includes(proposed?.type)?proposed.type:kinds[(index+i)%kinds.length];
  // Do not reverse a dolly immediately or repeat the same movement.
  return {type,duration:duration/count};
 });
 for(let i=1;i<moves.length;i++){
  const prev=moves[i-1].type,cur=moves[i].type;
  if(prev===cur||(['push-in','pull-out'].includes(prev)&&['push-in','pull-out'].includes(cur)))moves[i].type='truck';
  if(moves[i].type===prev)moves[i].type='orbit';
 }
 let state={distance:1.42,yaw:-.18,pitch:.1,targetX:0,targetY:0};
 let t=0;
 const shots=moves.map((move,i)=>{
  const from={...state};
  if(move.type==='push-in')state.distance=1.18;
  if(move.type==='pull-out')state.distance=1.52;
  if(move.type==='truck')state.targetX=state.targetX<=0?.13:-.13;
  if(move.type==='orbit')state.yaw=state.yaw<=0?.24:-.24;
  if(move.type==='rise')state.pitch=state.pitch<.2?.34:.08;
  // A dolly must actually change scale, even after earlier moves.
  if(Math.abs(state.distance-from.distance)<.08&&['push-in','pull-out'].includes(move.type)){move.type='truck';state.targetX=state.targetX<=0?.13:-.13;}
  const shot={...move,start:t,end:t+move.duration,from,to:{...state}};t=shot.end;return shot;
 });
 return {version:1,duration,shots};
}
export function sampleCamera(plan,seconds){
 const shot=plan.shots.find(s=>seconds<s.end)||plan.shots.at(-1);
 const u=clamp((seconds-shot.start)/(shot.end-shot.start),0,1);
 const ease=u*u*(3-2*u);
 return Object.fromEntries(Object.keys(shot.from).map(key=>[key,shot.from[key]+(shot.to[key]-shot.from[key])*ease]));
}
export function auditCameraPlan(plan){
 const failures=[];
 for(const [i,shot] of plan.shots.entries()){
  const d=Math.abs(shot.to.distance-shot.from.distance),yaw=Math.abs(shot.to.yaw-shot.from.yaw),pitch=Math.abs(shot.to.pitch-shot.from.pitch),truck=Math.abs(shot.to.targetX-shot.from.targetX);
  if(Math.max(d,yaw,pitch,truck)<.08)failures.push(`Movimiento ${i+1} demasiado estático`);
  if(shot.duration<1.2&&plan.duration>=1.2)failures.push(`Movimiento ${i+1} demasiado rápido`);
  if(i&&Object.keys(shot.from).some(k=>Math.abs(shot.from[k]-plan.shots[i-1].to[k])>1e-6))failures.push(`Salto de cámara en movimiento ${i+1}`);
 }
 const counts=Object.fromEntries(kinds.map(k=>[k,plan.shots.filter(s=>s.type===k).length]));
 return {passed:!failures.length,failures,counts,movements:plan.shots.length,duration:plan.duration};
}

// Measures the screen-space footprint of the focal object in actual renderer samples.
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
