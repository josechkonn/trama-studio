import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraPlan,sampleCamera,auditCameraPlan} from '../resources/motor/cinematografia.mjs';
test('camera paths stay continuous, finite and visibly dynamic at arbitrary frame order',()=>{
 for(const duration of [1,3,8,10,30,120])for(let index=0;index<5;index++){
  const plan=createCameraPlan({duration},index);
  assert.equal(auditCameraPlan(plan).passed,true,JSON.stringify(plan));
  for(const time of [duration,.3,0,duration/2])assert.ok(Object.values(sampleCamera(plan,time)).every(Number.isFinite));
  for(const shot of plan.shots.slice(1)){
   const before=sampleCamera(plan,shot.start-.000001),after=sampleCamera(plan,shot.start);
   assert.ok(Object.keys(before).every(k=>Math.abs(before[k]-after[k])<.0001));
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
