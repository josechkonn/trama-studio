import test from 'node:test';
import assert from 'node:assert/strict';
import {interseccion, planificarEncuadre} from '../resources/motor/personaje-encuadre.mjs';

test('la intersección mide píxeles y da cero cuando las cajas no se tocan',()=>{
  assert.equal(interseccion({x:0,y:0,w:100,h:100},{x:50,y:50,w:100,h:100}),2500);
  assert.equal(interseccion({x:0,y:0,w:100,h:100},{x:101,y:0,w:10,h:10}),0);
});

test('elige un lado que no tape la zona prioritaria y conserva dos poses en una escena',()=>{
  const scene={duration:8,layout:'diagrama',pose:'normal',poseChanges:[{at:0,pose:'normal'},{at:3,pose:'señala'}],protectedAreas:[{x:0,y:950,w:700,h:970,importance:'high'}]};
  const plan=planificarEncuadre(scene,1080,1920);
  assert.equal(plan.poseCount,2);
  assert.deepEqual(plan.position,{x:510,bottom:0,width:550,height:650});
  // Cruce: (700-510) × 650 = 123 500 px². Zona: 700 × 970 = 679 000 px², peso 10.
  assert.ok(Math.abs(plan.obstruction-(10*123500/679000))<1e-10);
  assert.equal(plan.poseChanges[1].at,3);
});

test('detecta quietud prolongada y permite movimiento suave',()=>{
  const plan=planificarEncuadre({duration:10,layout:'diagrama',pose:'normal'},1920,1080);
  assert.equal(plan.tooStatic,true);
  assert.equal(plan.staticSeconds,10);
});
