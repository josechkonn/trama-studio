// Geometría de pantalla en píxeles. Las zonas protegidas son aproximaciones conservadoras
// de la maqueta; las zonas de un modelo 3D se pueden declarar en scene.protectedAreas.
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const area = b => Math.max(0, b.w) * Math.max(0, b.h);
export const interseccion = (a, b) => Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) * Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));

export function zonasProtegidas(scene, width, height) {
  const vertical = height > width;
  const zonas = [];
  if (scene.layout !== 'diagrama' && !scene.model3d) {
    if (scene.layout === 'portada') zonas.push({x:vertical?45:85,y:height*.31,w:vertical?width-90:width*.72,h:height*.38,peso:10});
    else if (scene.layout === 'cifra') zonas.push({x:vertical?45:85,y:height*.30,w:vertical?width-90:width*.68,h:height*.38,peso:10});
    else if (['lista','cita','palabras'].includes(scene.layout)) zonas.push({x:vertical?45:85,y:height*.27,w:vertical?width-90:width*.72,h:height*.45,peso:9});
    else if (scene.text) zonas.push({x:vertical?45:85,y:height*.36,w:vertical?width-90:width*.7,h:height*.25,peso:8});
  }
  // Los subtítulos y los elementos declarados como importantes tienen prioridad alta.
  if (scene.captionArea) zonas.push({...scene.captionArea,peso:10});
  for (const z of scene.protectedAreas || []) zonas.push({...z,peso:z.importance === 'low'?1:z.importance === 'medium'?5:10});
  return zonas;
}

export function planificarEncuadre(scene, width, height, fps=30) {
  const vertical = height > width;
  const defaultPose = scene.pose || 'normal';
  const raw = Array.isArray(scene.poseChanges) && scene.poseChanges.length ? scene.poseChanges : [{at:0,pose:defaultPose}];
  const changes = raw.map(c=>({at:clamp(Number(c.at)||0,0,Math.max(0,scene.duration-.001)),pose:c.pose})).sort((a,b)=>a.at-b.at);
  if (changes[0].at > 0) changes.unshift({at:0,pose:defaultPose});
  const minHold = 0.75;
  const still = changes.some((c,i)=> (i+1<changes.length?changes[i+1].at:scene.duration)-c.at > Math.min(4,Math.max(2.5,scene.duration*.65)));
  const zones = zonasProtegidas(scene,width,height);
  const sx=width/(vertical?1080:1920), sy=height/(vertical?1920:1080);
  const sizes = (vertical ? [[780,880],[660,760],[550,650]] : [[720,800],[600,680],[500,580]])
    .map(([w,h])=>[Math.round(w*sx),Math.round(h*sy)]);
  const centers = vertical ? [.18,.5,.82] : [.16,.5,.84];
  let best;
  for (const [w,h] of sizes) for (const center of centers) {
    const box={x:clamp(center*width-w/2,20,width-w-20),y:height-h,w,h};
    const obstruction=zones.reduce((sum,z)=>sum+z.peso*interseccion(box,z)/Math.max(1,area(z)),0);
    const score=obstruction*100 + (1-w/sizes[0][0])*22 + Math.abs(center-(vertical?.5:.84))*3;
    if (!best || score<best.score) best={box,score,obstruction};
  }
  return {poseChanges:changes,poseCount:new Set(changes.map(c=>c.pose)).size,staticSeconds:Math.max(...changes.map((c,i)=>(i+1<changes.length?changes[i+1].at:scene.duration)-c.at)),tooStatic:still,position:{x:Math.round(best.box.x),bottom:0,width:best.box.w,height:best.box.h},obstruction:best.obstruction,protectedZones:zones.length,minHoldSeconds:minHold};
}
