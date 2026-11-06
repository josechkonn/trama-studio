// Conversación de la IA de autoría visual que sobrevive a cortes: se recuerda en visual-audit/sesion-ia.json
// (qué sesión, en qué paso y si terminó) para que un reintento la retome en vez de empezar otra y repetir instrucciones.
import fs from 'node:fs/promises';
import {join} from 'node:path';

export const PEDIR_INSTRUCCIONES='NECESITO_INSTRUCCIONES';

const textoContinuar=etapa=>`El turno anterior de esta conversación (paso «${etapa}») se cortó antes de terminar (cancelación, cuota o caída del proceso). Continúa exactamente donde lo dejaste: revisa el estado actual de los archivos, no repitas lo que ya está hecho y termina la tarea de ese turno con la respuesta final que pedía. Si en tu historial no aparece la instrucción de ese turno, responde solo ${PEDIR_INSTRUCCIONES}.`;

/**
 * ejecutar({prompt,images,reanudar,onSession,...extra}) abre un turno nuevo (o retoma la sesión de `reanudar`)
 * y devuelve el resultado de runAcpSession; si trae continuar(), los pasos siguientes van en la misma sesión.
 */
export function crearRunAutoria({dir,firma,ejecutar}) {
 const ruta=join(dir,'visual-audit','sesion-ia.json');
 let sesion=null;
 // Escritura atómica: un corte a mitad de escritura no deja el archivo vacío.
 const marcar=async estado=>{await fs.mkdir(join(dir,'visual-audit'),{recursive:true});const temp=`${ruta}.${process.pid}.${Date.now()}.tmp`;await fs.writeFile(temp,JSON.stringify({firma,...estado}));await fs.rename(temp,ruta);};
 async function run({prompt,images=[],etapa,model,...extra}) {
  if(sesion) {
   const actual=sesion;sesion=null;
   await marcar({sessionId:actual.sessionId,model,etapa,terminado:false});
   try {
    const result=await actual.continuar({userPrompt:prompt,images});
    sesion=actual;
    await marcar({sessionId:actual.sessionId,model,etapa,terminado:true});
    return result;
   } catch(error) {if(error.code!=='SESION_CERRADA')throw error;} // el proceso terminó entre pasos: se retoma desde el archivo
  }
  let guardada=null;
  try {guardada=JSON.parse(await fs.readFile(ruta,'utf8'));} catch {}
  const valida=!!guardada?.sessionId&&guardada.firma===firma&&guardada.model===model;
  const cortado=valida&&guardada.etapa===etapa&&!guardada.terminado;
  const reanudar=valida?{sessionId:guardada.sessionId,texto:cortado?textoContinuar(etapa):prompt,imagenes:cortado?[]:images}:null;
  let enCurso=Promise.resolve();
  let result;
  try {result=await ejecutar({...extra,model,prompt,images,reanudar,onSession:sessionId=>{enCurso=marcar({sessionId,model,etapa,terminado:false}).catch(()=>{});}});}
  finally {await enCurso;} // la marca «paso en curso» queda escrita aunque el turno falle
  // El agente no guardó la instrucción del turno cortado: se le da completa, en la misma sesión.
  if(cortado&&result.reanudada&&String(result.chatText||'').includes(PEDIR_INSTRUCCIONES)&&result.continuar)result={...await result.continuar({userPrompt:prompt,images}),continuar:result.continuar,cerrar:result.cerrar,sessionId:result.sessionId};
  if(result.continuar)sesion=result;
  if(result.sessionId)await marcar({sessionId:result.sessionId,model,etapa,terminado:true});
  return result;
 }
 return {run,cerrar(){sesion?.cerrar?.();sesion=null;},olvidar:()=>fs.rm(ruta,{force:true})};
}
