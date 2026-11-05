import React, {useMemo, useRef} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree, useFrame} from '@react-three/fiber';
import {Box3, Group, PerspectiveCamera, Vector3, PCFShadowMap} from 'three';
import {useCurrentFrame} from 'remotion';
import {createCameraPlan, sampleCamera} from './cinematografia.mjs';
import {SceneObjects} from './Escenarios';

// Frame-driven camera fit: every vertex's enclosing box must fit within the safe
// viewport, in both aspect ratios. No wall-clock animation or CSS imitation of 3D.
function FittedObjects({scene, frame, fps}: any) {
 const ref=useRef<Group>(null);
 const reference=useRef<Group>(null);
 const plan=useMemo(()=>scene.cameraPlan || createCameraPlan(scene),[scene]);
 const {camera,gl}=useThree();
 useFrame(()=>{
  if(!ref.current)return;
  ref.current.updateWorldMatrix(true,true);
  const bounds=new Box3().setFromObject(ref.current);
  if(bounds.isEmpty())throw new Error(`La escena ${scene.id} no contiene geometría 3D.`);
  reference.current?.updateWorldMatrix(true,true);
  const focal=reference.current?.getObjectByName('focal');
  const encuadre=focal?new Box3().setFromObject(focal):new Box3().setFromObject(reference.current!);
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
  const target=center.clone().add(new Vector3(motion.targetX*radius,motion.targetY*radius,0));
  cam.position.copy(target).add(new Vector3(Math.sin(motion.yaw)*Math.cos(motion.pitch)*distance,Math.sin(motion.pitch)*distance,Math.cos(motion.yaw)*Math.cos(motion.pitch)*distance));
  cam.near=Math.max(.001,distance-radius*2);cam.far=distance+radius*4+10;
  cam.lookAt(target);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  const liveFocal=ref.current.getObjectByName('focal');
  const liveBounds=liveFocal?new Box3().setFromObject(liveFocal):bounds;
  const corners=[];
  for(const x of [liveBounds.min.x,liveBounds.max.x])for(const y of [liveBounds.min.y,liveBounds.max.y])for(const z of [liveBounds.min.z,liveBounds.max.z])corners.push(new Vector3(x,y,z).project(cam));
  if(corners.some(v=>Math.abs(v.x)>1||Math.abs(v.y)>1||v.z < -1||v.z>1))throw new Error(`Geometría fuera de cámara en ${scene.id}.`);
  const context=gl.getContext(),ext=context.getExtension('WEBGL_debug_renderer_info');
  console.log('FOCAL_GEOMETRY '+JSON.stringify({scene:scene.id,frame,camera:motion,projection:corners.map(v=>[v.x,v.y]),objects:ref.current.children.length,focal:!!focal,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},renderer:ext?context.getParameter(ext.UNMASKED_RENDERER_WEBGL):context.getParameter(context.RENDERER),passed:true}));
 });
 return <><group ref={ref}><SceneObjects scene={scene} frame={frame} fps={fps}/></group><group ref={reference} visible={false}><SceneObjects scene={scene} frame={0} fps={fps}/></group></>;
}
export function World({scene,width,height,fps}:any) {
 const frame=useCurrentFrame();
 const camera=useMemo(()=>new PerspectiveCamera(40,width/height,.01,1000),[width,height]);
  return <ThreeCanvas width={width} height={height} dpr={1} shadows={{type:PCFShadowMap}} camera={camera} gl={{antialias:true,alpha:true,preserveDrawingBuffer:true}}>
  <ambientLight intensity={.45}/><directionalLight position={[4,6,5]} intensity={2.2} castShadow shadow-mapSize={[2048,2048]}/><directionalLight position={[-4,2,3]} intensity={.7}/><pointLight position={[-2,3,-4]} intensity={1.4} color="#cde8ff"/>
  <FittedObjects scene={scene} frame={frame} fps={fps}/>
 </ThreeCanvas>;
}
