import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraPlan,sampleCamera,auditCameraPlan} from '../resources/motor/cinematografia.mjs';
test('camera paths stay continuous, finite and visibly dynamic at arbitrary frame order',()=>{
 for(const duration of [1,3,8,10,30,120])for(let index=0;index<5;index++){
  const plan=createCameraPlan({duration},index);
  assert.equal(auditCameraPlan(plan).passed,true,JSON.stringify(plan));
  for(const time of [duration,.3,0,duration/2])assert.ok(Object.values(sampleCamera(plan,time)).filter(v=>typeof v==='number').every(Number.isFinite));
  for(const shot of plan.shots.slice(1)){
   const before=sampleCamera(plan,shot.start-.000001),after=sampleCamera(plan,shot.start);
   assert.ok(['distance','yaw','pitch','targetX','targetY'].every(k=>Math.abs(before[k]-after[k])<.0001));
  }
 }
});
test('AI proposals cannot introduce unsupported moves or repeated dolly oscillation',()=>{
 const p=createCameraPlan({duration:12},0,{moves:[{type:'push-in'},{type:'pull-out'},{type:'shake'}]});
 assert.equal(p.shots[1].type,'truck');assert.equal(auditCameraPlan(p).passed,true);
});
test('audit rejects frozen and discontinuous choreography',()=>{
 const p=createCameraPlan({duration:8});p.shots[0].to={...p.shots[0].from};
 assert.equal(auditCameraPlan(p).passed,false);
});

import {auditRenderedMotion} from '../resources/motor/cinematografia.mjs';
test('render audit distinguishes visible movement from a frozen focal footprint',()=>{
 const rows=[0,30,60].map(frame=>({scene:'a',frame,projection:[[-.5,-.5],[.5,.5]]}));
 assert.equal(auditRenderedMotion(rows)[0].passed,false);
 rows[2].projection=[[-.7,-.7],[.7,.7]];
 assert.equal(auditRenderedMotion(rows)[0].passed,true);
});

test('los zooms sin objetivo o fuera de lugar se sanean y la auditoría los detecta',()=>{
 const p=createCameraPlan({duration:6},0,{moves:[{type:'macro',duration:1},{type:'dolly-through',duration:1},{type:'macro',focus:'tapa',duration:1},{type:'reveal',duration:1}]});
 assert.equal(p.shots[0].type,'push-in');
 assert.notEqual(p.shots[1].type,'dolly-through');
 assert.equal(p.shots[2].type,'macro');assert.equal(p.shots[2].to.target,'tapa');
 assert.equal(auditCameraPlan(p).passed,true);
 assert.match(auditCameraPlan(p,{targets:['base']}).failures.join(),/"tapa" no existe/);
 const malo=structuredClone(p);malo.shots[0].type='macro';malo.shots[0].to.target=null;
 assert.match(auditCameraPlan(malo).failures.join(),/macro sin objetivo/);
});
test('el ajuste de encuadre solo se suelta durante un dolly-through final',()=>{
 const p=createCameraPlan({duration:4},0,{moves:[{type:'push-in',target:'a',duration:2},{type:'dolly-through',target:'a',duration:2}]});
 assert.equal(p.shots.at(-1).type,'dolly-through');
 assert.equal(sampleCamera(p,1).ajuste,1);
 assert.ok(sampleCamera(p,3.99).ajuste<.05);
 for(let i=0;i<4;i++)assert.ok(createCameraPlan({duration:12},0,{moves:Array(6).fill({type:'pull-out'})}).shots.every(s=>s.to.distance<=2.2));
});
