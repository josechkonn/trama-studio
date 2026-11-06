import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';

const idOf=name=>name.replace(/\.tsx$/,'');
export async function generateModelPreviews({projectDir,workspaceRoot,runtimeRoot}){
 const sourceDir=join(projectDir,'src','modelos');
 if(!existsSync(sourceDir))return {generated:0,failed:[]};
 const sourceNames=(await fs.readdir(sourceDir)).filter(name=>name.endsWith('.tsx')&&!['comun.tsx','texturas.tsx'].includes(name));
 if(!sourceNames.length)return {generated:0,failed:[]};
 const modelsDir=join(workspaceRoot,'modelos-3d');await fs.mkdir(modelsDir,{recursive:true});
 const staging=await fs.mkdtemp(join(tmpdir(),'trama-model-preview-'));
 const failed=[];let generated=0;
 try{
  await fs.mkdir(join(staging,'src','modelos'),{recursive:true});
  await fs.cp(sourceDir,join(staging,'src','modelos'),{recursive:true});
  await fs.writeFile(join(staging,'package.json'),JSON.stringify({name:'trama-model-previews',private:true,type:'module'}));
  await fs.symlink(join(runtimeRoot,'node_modules'),join(staging,'node_modules'),'dir');
  const publicDir=join(projectDir,'public');
  if(existsSync(publicDir))await fs.symlink(publicDir,join(staging,'public'),'dir');
  else await fs.mkdir(join(staging,'public'));
  const models=[];
  for(const name of sourceNames){
   const code=await fs.readFile(join(sourceDir,name),'utf8');
   const named=[...code.matchAll(/export\s+(?:const|function)\s+(\w+)/g)].map(match=>match[1]).filter(value=>value!=='Muestra');
   if(!named.length){failed.push(`${name}: sin componente exportado`);continue;}
   models.push({name,id:idOf(name),exportName:named[0],hasMuestra:/export\s+(?:const|function)\s+Muestra\b/.test(code)});
  }
  if(!models.length)return {generated,failed};
  const imports=models.map((m,i)=>`import * as M${i} from './modelos/${m.id}';`).join('\n');
  const cases=models.map((m,i)=>`const C${i} = M${i}.${m.hasMuestra?'Muestra':m.exportName};`).join('\n');
  const comps=models.map((m,i)=>`<Composition id="Model${i}" component={()=><Preview Component={C${i}}/>} durationInFrames={30} fps={30} width={720} height={720}/>`).join('\n');
  const entry=`import React,{useRef} from 'react';\nimport {Composition,registerRoot} from 'remotion';\nimport {ThreeCanvas} from '@remotion/three';\nimport {useThree,useFrame} from '@react-three/fiber';\nimport {Box3,Group,Vector3,PerspectiveCamera} from 'three';\n${imports}\n${cases}\nfunction Fit({Component}){const ref=useRef<Group>(null);const {camera}=useThree();useFrame(()=>{if(!ref.current)return;const box=new Box3().setFromObject(ref.current);if(box.isEmpty())return;const center=box.getCenter(new Vector3());const radius=Math.max(.15,box.getSize(new Vector3()).length()/2);const cam=camera as PerspectiveCamera;const d=radius/Math.sin(cam.fov*Math.PI/360)*1.7;cam.position.set(center.x+d*.25,center.y+d*.2,center.z+d);cam.lookAt(center);cam.near=.01;cam.far=d+radius*5+10;cam.updateProjectionMatrix();cam.updateMatrixWorld()});return <group ref={ref}><Component frame={15} fps={30}/></group>}\nfunction Preview({Component}){return <div style={{width:720,height:720,background:'#101827'}}><ThreeCanvas width={720} height={720} camera={{fov:40,position:[2,2,5]}} gl={{antialias:true,preserveDrawingBuffer:true}}><ambientLight intensity={1.2}/><directionalLight position={[4,6,5]} intensity={2.3}/><Fit Component={Component}/></ThreeCanvas></div>}\nfunction Root(){return <>${comps}</>}registerRoot(Root);`;
  await fs.writeFile(join(staging,'src','index.tsx'),entry);
  const require=createRequire(join(runtimeRoot,'package.json'));
  const {bundle}=require('@remotion/bundler');
  const {renderStill,selectComposition,openBrowser}=require('@remotion/renderer');
  const chrome=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Volumes/Externo/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
  if(!chrome)throw new Error('Google Chrome no está disponible para las vistas 3D.');
  const serveUrl=await bundle({entryPoint:join(staging,'src','index.tsx'),rootDir:staging,publicDir:join(staging,'public'),outDir:join(staging,'bundle')});
  const browser=await openBrowser('chrome',{browserExecutable:chrome,chromiumOptions:{gl:'angle'},logLevel:'error'});
  try{
   for(const [i,model] of models.entries())try{
    const composition=await selectComposition({serveUrl,id:`Model${i}`,browserExecutable:chrome,puppeteerInstance:browser,chromiumOptions:{gl:'angle'}});
    const preview=join(modelsDir,`${model.id}.png`);
    await renderStill({serveUrl,composition,browserExecutable:chrome,puppeteerInstance:browser,chromiumOptions:{gl:'angle'},frame:15,output:preview,imageFormat:'png'});
    const metadata=join(modelsDir,`${model.id}.json`);
    if(existsSync(metadata)){
     const data=JSON.parse(await fs.readFile(metadata,'utf8'));
     data.thumbnailUrl=`http://localhost:4949/api/workspace/file?path=${encodeURIComponent(preview)}`;
     await fs.writeFile(metadata,JSON.stringify(data,null,2));
    }
    generated++;
   }catch(error){failed.push(`${model.id}: ${error.message}`);}
  }finally{await browser.close({silent:true});}
  return {generated,failed};
 }finally{await fs.rm(staging,{recursive:true,force:true});}
}
