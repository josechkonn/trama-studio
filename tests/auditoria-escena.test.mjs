import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {analizarEnfoque, analizarEtiquetas, analizarBordes, leerPNG} from '../resources/motor/auditoria-escena.mjs';
import {separarEtiquetas, interseccionRect} from '../resources/motor/encuadre-escena.mjs';

const fila = (frame, caja, extra={}) => ({frame, camera:{type:'push-in'}, focus:{names:[null,'tapa'],missing:[],projection:[[caja[0],caja[1]],[caja[2],caja[3]]]}, ...extra});

test('enfoque: detecta lo importante recortado, diminuto o con un target inexistente',()=>{
  assert.equal(analizarEnfoque([fila(0,[-.5,-.5,.5,.5])]).passed,true);
  assert.match(analizarEnfoque([fila(30,[-.2,-.2,1.8,.6])]).issues.join(),/se ve solo/);
  assert.match(analizarEnfoque([fila(30,[-.05,-.05,.05,.05])]).issues.join(),/demasiado lejano/);
  assert.match(analizarEnfoque([{...fila(0,[-.5,-.5,.5,.5]),focus:{names:['x','x'],missing:['x'],projection:[[-.5,-.5],[.5,.5]]}}]).issues.join(),/"x"/);
  // Un dolly-through atraviesa el objeto a propósito.
  assert.equal(analizarEnfoque([{...fila(0,[-3,-3,3,3]),camera:{type:'dolly-through'}}]).passed,true);
  // El personaje encima de lo enfocado se informa.
  const plan={moves:[{at:0,x:700,y:300,width:500,height:500}]};
  assert.match(analizarEnfoque([fila(0,[-.3,-.3,.3,.3])],{width:1920,height:1080,characterPlan:plan}).issues.join(),/personaje tapa/);
});

test('rótulos: separarEtiquetas deja de montarlos y los mantiene dentro del cuadro',()=>{
  const etiquetas=[{id:0,x:500,y:300,w:200,h:50},{id:1,x:520,y:305,w:200,h:50},{id:2,x:510,y:310,w:180,h:50},{id:3,x:1900,y:10,w:220,h:50}];
  const res=separarEtiquetas(etiquetas,{width:1920,height:1080});
  const cajas=res.map(r=>({x:r.x-r.w/2,y:r.y-r.h/2,w:r.w,h:r.h}));
  for(let i=0;i<cajas.length;i++)for(let j=i+1;j<cajas.length;j++)assert.equal(interseccionRect(cajas[i],cajas[j]),0);
  for(const c of cajas)assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=1920&&c.y+c.h<=1080);
  assert.equal(res[0].dx,0);assert.equal(res[0].dy,0); // el primero no se mueve
  // Evita la zona del personaje.
  const lejos=separarEtiquetas([{id:0,x:1500,y:800,w:200,h:50}],{width:1920,height:1080,evitar:[{x:1300,y:500,w:600,h:580}]})[0];
  assert.equal(interseccionRect({x:lejos.x-100,y:lejos.y-25,w:200,h:50},{x:1300,y:500,w:600,h:580}),0);
  // Determinista.
  assert.deepEqual(separarEtiquetas(etiquetas,{width:1920,height:1080}),res);
});

test('rótulos: la auditoría detecta montados y fuera de cuadro',()=>{
  const r={frame:0,width:1920,height:1080,labels:[{n:'a',x:100,y:100,w:200,h:50},{n:'b',x:120,y:110,w:200,h:50},{n:'c',x:1850,y:100,w:200,h:50}]};
  const res=analizarEtiquetas([r]);
  assert.equal(res.passed,false);
  assert.match(res.issues.join(),/"a" y "b" se montan/);
  assert.match(res.issues.join(),/"c" se sale/);
});

function png(width,height,pintar){
  const fila=width*3,raw=Buffer.alloc((fila+1)*height);
  for(let y=0;y<height;y++){raw[y*(fila+1)]=y%2?2:1;// filtros sub/up para probar el decodificador
   const prev=Buffer.alloc(fila),cur=Buffer.alloc(fila);
   for(let x=0;x<width;x++)cur.set(pintar(x,y),x*3);
   for(let x=0;x<width;x++)for(let y2=0;y2<0;y2++);
   for(let i=0;i<fila;i++){const v=cur[i];const ref=y%2?(y?pixelsPrev[i]:0):(i>=3?cur[i-3]:0);raw[y*(fila+1)+1+i]=(v-ref)&255;}
   pixelsPrev=cur;}
  const chunk=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'ascii');d.copy(b,8);return b;};
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
let pixelsPrev=Buffer.alloc(0);

test('bordes: el lienzo magenta en un lado es una barra; en todo el cuadro es un fondo translúcido',()=>{
  const limpio=leerPNG(png(80,40,()=>[30,60,90]));
  assert.deepEqual([...limpio.datos.subarray(0,3)],[30,60,90]);
  assert.deepEqual(analizarBordes(limpio).barras,[]);
  const barra=leerPNG(png(80,40,x=>x<4?[255,0,255]:[200,200,200]));
  assert.deepEqual(analizarBordes(barra).barras,['izquierda']);
  const translucido=leerPNG(png(80,40,()=>[255,0,255]));
  assert.deepEqual(analizarBordes(translucido).barras,[]);
});
