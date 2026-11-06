import React, {useMemo, useRef} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree, useFrame} from '@react-three/fiber';
import {Box3, DirectionalLight, Group, Matrix4, Mesh, Object3D, PerspectiveCamera, Quaternion, ShadowMaterial, Vector3, PCFShadowMap} from 'three';
import {useCurrentFrame, getInputProps} from 'remotion';
import {PMREMGenerator} from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {createCameraPlan, sampleCamera} from './cinematografia.mjs';
import {SceneObjects} from './Escenarios';

// ───────────────────────────────────────────────────────────────────────────────
// Guardia anti-piso: el motor NO admite pisos, suelos, losas ni planos de base.
// Cualquier malla horizontal y plana que se extienda por debajo del protagonista
// y sea más ancha que él se considera "piso" y se convierte en un receptor de
// sombra transparente (ShadowMaterial). Así desaparecen los pisos negros/opacos
// sin perder la sombra de contacto, y el piso no infla el encuadre de la cámara.
// ───────────────────────────────────────────────────────────────────────────────
const PISO = '__tramaPisoEliminado';
const tmpBox = new Box3();
const tmpSize = new Vector3();

function meshBounds(mesh: Object3D) {
 const geometry = (mesh as Mesh).geometry;
 if (!geometry) return null;
 if (!geometry.boundingBox) geometry.computeBoundingBox();
 if (!geometry.boundingBox) return null;
 return tmpBox.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld).clone();
}

/** Caja de las mallas sólidas (sin pisos detectados ni receptores de sombra). */
function boundsSinPisos(root: Object3D) {
 const out = new Box3();
 root.traverse(obj => {
  const mesh = obj as Mesh;
  if (!(mesh as any).isMesh || !mesh.visible || mesh.userData[PISO]) return;
  const mat: any = mesh.material;
  if (mat && !Array.isArray(mat) && mat.isShadowMaterial) return;
  const b = meshBounds(mesh);
  if (b && !b.isEmpty()) out.union(b);
 });
 return out;
}

function esPlanoHorizontal(b: Box3) {
 b.getSize(tmpSize);
 const footprint = Math.max(tmpSize.x, tmpSize.z);
 return footprint > 0 && tmpSize.y <= Math.max(0.02, footprint * 0.04);
}

function dentroDeFocal(obj: Object3D) {
 for (let o: Object3D | null = obj; o; o = o.parent) if (o.name === 'focal') return true;
 return false;
}

/** Detecta y neutraliza pisos. Devuelve los nombres de las mallas convertidas. */
function eliminarPisos(root: Object3D, sceneId: string) {
 root.updateWorldMatrix(true, true);
 // 1. Caja de referencia: todas las mallas que no son planos horizontales.
 const solidos = new Box3();
 const candidatos: Array<{mesh: Mesh; b: Box3}> = [];
 root.traverse(obj => {
  const mesh = obj as Mesh;
  if (!(mesh as any).isMesh || !mesh.visible) return;
  if (mesh.userData[PISO]) {candidatos.push({mesh, b: meshBounds(mesh)!}); return;}
  // Exclusión explícita: piezas planas que SON parte del objeto (placa de un chip, tapa, bandeja).
  if (mesh.userData.parteDelObjeto) {const b = meshBounds(mesh); if (b && !b.isEmpty()) solidos.union(b); return;}
  const b = meshBounds(mesh);
  if (!b || b.isEmpty()) return;
  if (esPlanoHorizontal(b)) candidatos.push({mesh, b});
  else solidos.union(b);
 });
 if (solidos.isEmpty() || !candidatos.length) return [] as string[];
 const s = solidos.getSize(new Vector3());
 const areaSolidos = Math.max(1e-4, s.x * s.z);
 const umbralY = solidos.min.y + s.y * 0.15;
 const eliminados: string[] = [];
 for (const {mesh, b} of candidatos) {
  if (!b) continue;
  const size = b.getSize(new Vector3());
  const area = size.x * size.z;
  const debajo = b.max.y <= umbralY;
  // Dentro del grupo focal se exige más margen para no confundir placas o bases propias del objeto.
  const factor = dentroDeFocal(mesh) ? 2.5 : 1.3;
  const masAncho = area >= areaSolidos * factor || Math.max(size.x, size.z) >= Math.max(s.x, s.z) * Math.sqrt(factor) * 1.1;
  if (!(debajo && masAncho)) continue;
  if (!mesh.userData[PISO]) {
   const vieja: any = mesh.material;
   if (Array.isArray(vieja)) vieja.forEach(m => m?.dispose?.()); else vieja?.dispose?.();
   mesh.material = new ShadowMaterial({opacity: 0.22, transparent: true, depthWrite: false});
   mesh.castShadow = false;
   mesh.receiveShadow = true;
   mesh.userData[PISO] = true;
  }
  eliminados.push(mesh.name || mesh.uuid.slice(0, 8));
 }
 if (eliminados.length) console.log('TRAMA_FLOOR ' + JSON.stringify({scene: sceneId, removed: eliminados}));
 return eliminados;
}

// Frame-driven camera fit: every vertex's enclosing box must fit within the safe
// viewport, in both aspect ratios. No wall-clock animation or CSS imitation of 3D.
function FittedObjects({scene, frame, fps}: any) {
 const ref=useRef<Group>(null);
 const reference=useRef<Group>(null);
 const sombra=useRef<Mesh>(null);
 const luz=useRef<DirectionalLight>(null);
 const plan=useMemo(()=>scene.cameraPlan || createCameraPlan(scene),[scene]);
 const {camera,gl,scene:escena3d}=useThree();
 // Entorno de estudio (reflejos) para que metales y barnices no salgan negros. Determinista y sin fondo visible.
 useMemo(()=>{
  const pmrem=new PMREMGenerator(gl);
  const env=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
  escena3d.environment=env;escena3d.environmentIntensity=0.85;escena3d.background=null;
  pmrem.dispose();
  gl.localClippingEnabled=true; // Cortes transversales de coreografia.tsx
 },[gl,escena3d]);
 const telemetria=useMemo(()=>{try{return !!(getInputProps() as any)?.telemetria;}catch{return false;}},[]);
 useFrame(()=>{
  if(!ref.current)return;
  const pisosLive=eliminarPisos(ref.current,scene.id);
  if(reference.current)eliminarPisos(reference.current,scene.id);
  ref.current.updateWorldMatrix(true,true);
  const bounds=boundsSinPisos(ref.current);
  if(bounds.isEmpty())throw new Error(`La escena ${scene.id} no contiene geometría 3D.`);
  reference.current?.updateWorldMatrix(true,true);
  const focal=reference.current?.getObjectByName('focal');
  const encuadre=focal?boundsSinPisos(focal):boundsSinPisos(reference.current!);
  if(encuadre.isEmpty())throw new Error(`El objeto focal de ${scene.id} no contiene geometría 3D.`);
  const size=encuadre.getSize(new Vector3()),center=encuadre.getCenter(new Vector3());
  if(![...size.toArray(),...center.toArray()].every(Number.isFinite))throw new Error('Geometría 3D no finita.');
  const cam=camera as PerspectiveCamera;
  // Frame-zero reference bounds keep the lens independent of animated geometry.
  const radius=size.length()/2;
  const vertical=cam.fov*Math.PI/360;
  const halfAngle=Math.min(vertical,Math.atan(Math.tan(vertical)*cam.aspect));
  const motion=sampleCamera(plan,frame/fps);
  const distance=Math.max(.1,radius/Math.sin(halfAngle))*motion.distance;
  // La cámara puede apuntar a una pieza con nombre (macro de un conector, un tornillo, una capa).
  const centroDe=(name:string|null)=>{
   if(!name)return center;
   const obj=ref.current!.getObjectByName(name);
   if(!obj)return center;
   const b=boundsSinPisos(obj);
   return b.isEmpty()?center:b.getCenter(new Vector3());
  };
  const base=centroDe(motion.targetFrom).clone().lerp(centroDe(motion.targetTo),motion.mix);
  const target=base.add(new Vector3(motion.targetX*radius,motion.targetY*radius,0));
  cam.position.copy(target).add(new Vector3(Math.sin(motion.yaw)*Math.cos(motion.pitch)*distance,Math.sin(motion.pitch)*distance,Math.cos(motion.yaw)*Math.cos(motion.pitch)*distance));
  cam.near=Math.max(.001,distance-radius*2);cam.far=distance+radius*4+10;
  cam.lookAt(target);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  // Luz principal y sombra de contacto transparentes, escaladas al protagonista (sin piso visible).
  if(luz.current){
   luz.current.position.copy(center).add(new Vector3(radius*1.6,radius*2.6,radius*2));
   luz.current.target.position.copy(center);luz.current.target.updateMatrixWorld();
   const sc=luz.current.shadow.camera;const r=Math.max(1,radius*2.2);
   if(sc.right!==r){sc.left=-r;sc.right=r;sc.top=r;sc.bottom=-r;sc.near=.01;sc.far=radius*12+10;sc.updateProjectionMatrix();}
  }
  if(sombra.current){
   sombra.current.position.set(center.x,encuadre.min.y-0.002,center.z);
   sombra.current.scale.setScalar(Math.max(.5,radius*3));
  }
  const liveFocal=ref.current.getObjectByName('focal');
  const liveBounds=liveFocal?boundsSinPisos(liveFocal):bounds;
  const corners=[];
  for(const x of [liveBounds.min.x,liveBounds.max.x])for(const y of [liveBounds.min.y,liveBounds.max.y])for(const z of [liveBounds.min.z,liveBounds.max.z])corners.push(new Vector3(x,y,z).project(cam));
  // El encuadre obligatorio es el del protagonista ensamblado (cuadro 0). Las piezas que salen volando,
  // las esquirlas o los tornillos pueden abandonar el cuadro: eso es coreografía, no un error.
  const esquinasBase=[];
  for(const x of [encuadre.min.x,encuadre.max.x])for(const y of [encuadre.min.y,encuadre.max.y])for(const z of [encuadre.min.z,encuadre.max.z])esquinasBase.push(new Vector3(x,y,z).project(cam));
  const fuera=esquinasBase.some(v=>Math.abs(v.x)>1.02||Math.abs(v.y)>1.02||v.z < -1||v.z>1);
  if(fuera&&!motion.allowCrop)throw new Error(`Geometría fuera de cámara en ${scene.id}.`);
  let meshes=0;ref.current.traverse(o=>{if((o as any).isMesh&&!o.userData[PISO])meshes++;});
  const context=gl.getContext(),ext=context.getExtension('WEBGL_debug_renderer_info');
  if(telemetria){
   // Telemetría de movimiento por pieza: posición y orientación en el mundo de cada objeto con nombre o malla.
   const partes:any[]=[];const q=new Quaternion();const p=new Vector3();
   ref.current.traverse(o=>{
    if(partes.length>=160||o===ref.current)return;
    if(!((o as any).isMesh||(o as any).isInstancedMesh||o.name))return;
    if(o.userData[PISO])return;
    o.getWorldPosition(p);o.getWorldQuaternion(q);
    let visible=true;for(let x:Object3D|null=o;x;x=x.parent)if(!x.visible){visible=false;break;}
    partes.push({n:o.name||o.uuid.slice(0,6),p:[+p.x.toFixed(4),+p.y.toFixed(4),+p.z.toFixed(4)],q:[+q.x.toFixed(4),+q.y.toFixed(4),+q.z.toFixed(4),+q.w.toFixed(4)],v:visible});
    const inst=o as any;
    if(inst.isInstancedMesh){
     // Cada partícula (iones, chispas, datos) cuenta como pieza en movimiento: se muestrean hasta 8 instancias.
     const m=new Matrix4(),ip=new Vector3(),iq=new Quaternion(),is=new Vector3();
     const n=Math.min(8,inst.count||0);
     for(let k=0;k<n;k++){
      const idx=Math.floor(k*(inst.count-1)/Math.max(1,n-1));
      inst.getMatrixAt(idx,m);m.premultiply(inst.matrixWorld);m.decompose(ip,iq,is);
      partes.push({n:`${o.name||'instancias'}#${idx}`,p:[+ip.x.toFixed(4),+ip.y.toFixed(4),+ip.z.toFixed(4)],q:[+iq.x.toFixed(4),+iq.y.toFixed(4),+iq.z.toFixed(4),+iq.w.toFixed(4)],v:visible&&is.x>1e-3});
     }
    }
   });
   console.log('TRAMA_MOTION '+JSON.stringify({scene:scene.id,frame,t:frame/fps,radius,camera:{type:motion.type,distance:motion.distance,yaw:motion.yaw,pitch:motion.pitch},partes}));
  }
  console.log('TRAMA_GEOMETRY '+JSON.stringify({scene:scene.id,frame,camera:motion,projection:corners.map(v=>[v.x,v.y]),objects:ref.current.children.length,meshes,floorsRemoved:pisosLive,focal:!!focal,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},renderer:ext?context.getParameter(ext.UNMASKED_RENDERER_WEBGL):context.getParameter(context.RENDERER),passed:true}));
 });
 return <>
  <directionalLight ref={luz} intensity={2.2} castShadow shadow-mapSize={[2048,2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}/>
  <mesh ref={sombra} rotation-x={-Math.PI/2} receiveShadow renderOrder={-1} visible={scene?.fondo?.sombra!==false}>
   <circleGeometry args={[1,64]}/>
   <shadowMaterial transparent opacity={0.26} depthWrite={false}/>
  </mesh>
  <group ref={ref}><SceneObjects scene={scene} frame={frame} fps={fps}/></group>
  <group ref={reference} visible={false}><SceneObjects scene={scene} frame={0} fps={fps}/></group>
 </>;
}
export function World({scene,width,height,fps}:any) {
 const frame=useCurrentFrame();
 const camera=useMemo(()=>new PerspectiveCamera(40,width/height,.01,1000),[width,height]);
  return <ThreeCanvas width={width} height={height} dpr={1} shadows={{type:PCFShadowMap}} camera={camera} gl={{antialias:true,alpha:true,preserveDrawingBuffer:true}}>
  <ambientLight intensity={.45}/><hemisphereLight args={['#ffffff','#b9c2cf',.35]}/><directionalLight position={[-4,2,3]} intensity={.7}/><pointLight position={[-2,3,-4]} intensity={1.4} color="#cde8ff"/>
  {/* Sobre un fondo oscuro (espacio, ciudad de noche, océano…) el objeto necesita luz de contorno para despegarse:
      dos luces traseras del color de acento del fondo recortan su silueta. */}
  {scene?.fondo&&scene.fondo.claro===false?<><directionalLight position={[3,2.5,-4]} intensity={1.6} color={scene.fondo.paleta?.[2]||scene.fondo.paleta?.[1]||'#9ecbff'}/><directionalLight position={[-3.5,1.5,-3]} intensity={1.1} color="#ffffff"/><ambientLight intensity={.15}/></>:null}
  <FittedObjects scene={scene} frame={frame} fps={fps}/>
 </ThreeCanvas>;
}
