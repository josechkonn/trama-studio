import test from 'node:test';
import assert from 'node:assert/strict';
import {interseccion, planificarEncuadre, auditarPersonaje, completarPoses, auditarPoses, obstruccion, zonasEn} from '../resources/motor/personaje-encuadre.mjs';
import {posicionPersonaje, zonaSubtitulos} from '../resources/motor/encuadre-escena.mjs';

const caja = p => ({x: p.x, y: p.y, w: p.width, h: p.height});

test('la intersección mide píxeles y da cero cuando las cajas no se tocan',()=>{
  assert.equal(interseccion({x:0,y:0,w:100,h:100},{x:50,y:50,w:100,h:100}),2500);
  assert.equal(interseccion({x:0,y:0,w:100,h:100},{x:101,y:0,w:10,h:10}),0);
});

test('no tapa la zona prioritaria y conserva las poses del guion',()=>{
  const scene={duration:8,layout:'diagrama',pose:'normal',poseChanges:[{at:0,pose:'normal'},{at:3,pose:'señala'}],protectedAreas:[{x:0,y:950,w:700,h:970,importance:'high'}]};
  const plan=planificarEncuadre(scene,1080,1920);
  assert.equal(plan.poseCount,2);
  assert.equal(plan.poseChanges[1].at,3);
  assert.ok(plan.obstruction<.05,`obstrucción ${plan.obstruction}`);
  assert.equal(auditarPersonaje({...scene,id:'a',characterPlan:plan},1080,1920).passed,true);
});

test('se mueve por la escena cuando lo importante cambia de sitio, sin saltos cortos',()=>{
  // Primero importa la derecha-abajo, después la izquierda-abajo: el personaje debe cambiar de lado.
  const scene={id:'m',duration:8,layout:'diagrama',pose:'normal',protectedAreas:[
    {x:1100,y:420,w:820,h:660,importance:'high',desde:0,hasta:4},
    {x:0,y:420,w:820,h:660,importance:'high',desde:4,hasta:8}]};
  const plan=planificarEncuadre(scene,1920,1080);
  assert.ok(plan.moves.length>=2,JSON.stringify(plan.moves));
  for(let i=1;i<plan.moves.length;i++)assert.ok(plan.moves[i].at-plan.moves[i-1].at>=1.25-1e-9);
  const a=caja(posicionPersonaje(plan,2)),b=caja(posicionPersonaje(plan,6));
  assert.equal(interseccion(a,scene.protectedAreas[0]),0);
  assert.equal(interseccion(b,scene.protectedAreas[1]),0);
  // La transición es continua: medio segundo después del cambio está entre ambos sitios.
  const m=plan.moves[1];const mid=posicionPersonaje(plan,m.at+.35);const prev=plan.moves[0];
  assert.ok(Math.min(prev.x,m.x)<=mid.x&&mid.x<=Math.max(prev.x,m.x));
  assert.equal(auditarPersonaje({...scene,characterPlan:plan},1920,1080).passed,true);
});

test('puede ir arriba o en medio cuando la parte de abajo está ocupada',()=>{
  const scene={id:'arriba',duration:5,layout:'diagrama',protectedAreas:[{x:0,y:900,w:1080,h:1020,importance:'high'}]};
  const plan=planificarEncuadre(scene,1080,1920);
  assert.notEqual(plan.moves[0].anchor,'abajo');
  assert.equal(obstruccion(caja(posicionPersonaje(plan,1)),scene.protectedAreas.map(z=>({...z,peso:10}))),0);
});

test('en escenas 3D evita lo que enfoca la cámara y los subtítulos',()=>{
  const scene={id:'3d',duration:6,model3d:{type:'generated'},pose:'normal'};
  const plan=planificarEncuadre(scene,1080,1920,30,{subtitulos:true});
  const zonas=zonasEn(scene,1080,1920,1,{subtitulos:true});
  assert.ok(zonas.some(z=>z.tipo==='foco')&&zonas.some(z=>z.tipo==='subtitulos'));
  const p=caja(posicionPersonaje(plan,1));
  assert.ok(interseccion(p,zonaSubtitulos(1080,1920))===0);
  assert.equal(auditarPersonaje({...scene,characterPlan:plan},1080,1920,{subtitulos:true}).passed,true);
});

test('detecta quietud prolongada',()=>{
  const plan=planificarEncuadre({duration:10,layout:'diagrama',pose:'normal'},1920,1080);
  assert.equal(plan.tooStatic,true);
  assert.equal(plan.staticSeconds,10);
});

test('completa al menos 3 poses acordes a lo que se dice',()=>{
  const poses=['normal','piensa','senala','sorpresa','feliz'];
  const palabras=[{text:'¿Por',t:.2},{text:'qué?',t:.5},{text:'Mira',t:2.1},{text:'esto',t:2.4},{text:'¡increíble!',t:4.2}];
  const cambios=completarPoses({duration:6,pose:'normal'},poses,palabras);
  assert.ok(new Set(cambios.map(c=>c.pose)).size>=3);
  const en=pose=>cambios.find(c=>c.pose===pose)?.at;
  assert.equal(en('senala'),2.1);
  assert.equal(en('sorpresa'),4.2);
  for(let i=1;i<cambios.length;i++)assert.ok(cambios[i].at-cambios[i-1].at>=.9);
  const plan=planificarEncuadre({duration:6,pose:'normal'},1920,1080,30,{poses,palabras});
  assert.equal(auditarPoses({id:'p',duration:6,characterPlan:plan},poses).passed,true);
  // Conserva lo que decidió la IA y no inventa poses que no existen.
  const guion=completarPoses({duration:6,poseChanges:[{at:0,pose:'feliz'},{at:3,pose:'piensa'}]},poses,[]);
  assert.deepEqual(guion.slice(0,1).map(c=>c.pose),['feliz']);
  assert.ok(guion.every(c=>poses.includes(c.pose))&&new Set(guion.map(c=>c.pose)).size===3);
  // Escenas muy cortas o personajes con pocas poses: lo que se pueda.
  assert.equal(new Set(completarPoses({duration:1.2},poses,[]).map(c=>c.pose)).size,1);
  assert.equal(auditarPoses({id:'c',duration:6,characterPlan:{poseChanges:[{at:0,pose:'normal'}]}},poses).passed,false);
});
