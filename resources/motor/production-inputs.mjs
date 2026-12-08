import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join, resolve, isAbsolute, relative} from 'node:path';
import {createHash} from 'node:crypto';
import {escenasDeTablaTecnica} from './guion-en-disco.mjs';

const narration = scenes => scenes.map(s=>s.locucion||s.text||'').join(' ').normalize('NFKC').replace(/\s+/g,' ').trim();

function parseRelaxedJson(text) {
 try { return JSON.parse(text); } catch {
  return JSON.parse(
   text
    .replace(/"(?:\\.|[^"\\])*"|([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g,(m,p,k)=>k?`${p}"${k}":`:m)
    .replace(/"(?:\\.|[^"\\])*"|,(\s*[}\]])/g,(m,c)=>c?c:m)
  );
 }
}

// The director's root technical script is the approved one: the app can still hold an older draft.
export async function approvedScenes(body) {
 const fromApp=Array.isArray(body.guionEscenas)?body.guionEscenas:[];
 if(!body.researchPath)return fromApp;
 const technicalScript=join(resolve(body.researchPath),'guion.md');
 if(!existsSync(technicalScript))return fromApp;
 const technical=escenasDeTablaTecnica(await fs.readFile(technicalScript,'utf8'));
 return technical.length?technical:fromApp;
}

// Only the matching episode may contribute resources. Never choose the first directory
// or the globally "active" script: those can belong to another open project.
export async function collectProductionInputs({dir,body,root,input}) {
 let source = body.researchPath ? resolve(body.researchPath) : root;
 const segments = join(source,'guiones','segments.json');
 const technicalScript = join(source,'guion.md');
 // Match the root technical script the studio displays, not obsolete generated segments.
 const technicalScenes = body.researchPath && existsSync(technicalScript)
  ? escenasDeTablaTecnica(await fs.readFile(technicalScript,'utf8')) : [];
 if(technicalScenes.length || existsSync(segments)) {
  const saved=technicalScenes.length ? technicalScenes : parseRelaxedJson(await fs.readFile(segments,'utf8'));
  if(narration(Array.isArray(saved)?saved:saved.escenas||[])!==narration(input)) {
   if(body.researchPath)throw new Error('Los recursos pertenecen a otro guion. Actualiza la investigación del proyecto antes de producir.');
   source=null; // A shared legacy workspace is not evidence of project ownership.
  }
 } else if(!body.researchPath) source=null;
 const inventory=[];
 async function snapshot(from,to) {
  if(!existsSync(from))return;
  const entries=await fs.readdir(from,{withFileTypes:true});
  for(const entry of entries) {
   const src=join(from,entry.name),dest=join(to,entry.name);
   if(entry.isSymbolicLink())throw new Error(`El recurso debe ser un archivo local, no un enlace: ${src}`);
   if(entry.isDirectory()){await snapshot(src,dest);continue;}
   if(!entry.isFile())continue;
   const bytes=await fs.readFile(src);
   const sha256=createHash('sha256').update(bytes).digest('hex');
   await fs.mkdir(resolve(dest,'..'),{recursive:true});
   await fs.writeFile(dest,bytes);
   inventory.push({source:src,path:relative(dir,dest),sha256,size:bytes.length});
  }
 }
 // Snapshot per preparation, so regeneration cannot overwrite a previous render's assets.
 const revisionRoot=join(dir,'inputs',String(Date.now()));
 if(source)for(const folder of ['fuentes','guiones','public'])await snapshot(join(source,folder),join(revisionRoot,folder));
 await fs.mkdir(revisionRoot,{recursive:true});
 await fs.writeFile(join(revisionRoot,'approved.json'),JSON.stringify({projectId:body.projectId,title:body.title,scenes:input,guionMd:body.guionMd,idea:body.ideaData,resources:body.recursosInvestigacion},null,2));
 return {inventory,mediaFor(scene) {
  if(!scene.media)return undefined;
  const path=scene.media.path;
  if(isAbsolute(path))return scene.media;
  if(!source)throw new Error(`No se conoce la carpeta de origen del recurso ${path}.`);
  const local=resolve(revisionRoot,'public',path.replace(/^public\//,''));
  if(!local.startsWith(resolve(revisionRoot,'public')+'/'))throw new Error('Recurso fuera del proyecto.');
  return {...scene.media,path:local};
 }};
}

export async function fingerprintInputs(source) {
 const entries=[];
 async function walk(dir) {
  if(!existsSync(dir))return;
  for(const item of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
   const path=join(dir,item.name);
   if(item.isDirectory())await walk(path);
   else if(item.isFile())entries.push([relative(source,path),createHash('sha256').update(await fs.readFile(path)).digest('hex')]);
  }
 }
 for(const folder of ['guiones','fuentes','public'])await walk(join(source,folder));
 return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
