// Poses de personaje que faltan: se generan con Nano Banana (modelos de imagen de Gemini) a partir de las
// poses que ya existen como referencia, o se sustituyen por la pose disponible más parecida. Nunca detienen la producción.
import fs from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join, extname} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);

// Nano Banana 2.1, Nano Banana 2, Nano Banana Pro… (se prueba en orden; TRAMA_NANO_BANANA_MODEL tiene prioridad).
export const MODELOS_NANO_BANANA=[process.env.TRAMA_NANO_BANANA_MODEL,'gemini-nano-banana-2.1','gemini-3.1-flash-image','gemini-3.1-flash-image-preview','gemini-3-pro-image','gemini-3-pro-image-preview'].filter(Boolean);

const normal=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export const slugPersonaje=normal;

// Pose pedida → poses parecidas (en orden de preferencia) y descripción para generarla.
const POSES={
 analista:{parecidas:['lentes','lupa','detective','mentor','reojo'],desc:'analizando datos con expresión concentrada, una mano en la barbilla, mirada atenta e inteligente'},
 analiza:{parecidas:['lentes','lupa','detective'],desc:'analizando con expresión concentrada y mano en la barbilla'},
 investiga:{parecidas:['lupa','detective','lentes'],desc:'investigando con una lupa, curioso'},
 detective:{parecidas:['lupa','lentes'],desc:'detective con lupa, mirada sagaz'},
 explica:{parecidas:['mentor','pata','normal'],desc:'explicando con un gesto abierto de la mano, como un profesor amable'},
 mentor:{parecidas:['explica','pata','lentes'],desc:'mentor explicando con un dedo levantado'},
 presenta:{parecidas:['mentor','pata','normal'],desc:'presentando algo con el brazo extendido hacia un lado'},
 senala:{parecidas:['pata','mentor','presenta'],desc:'señalando hacia un lado con el brazo extendido'},
 hero:{parecidas:['heroe','feliz','normal'],desc:'pose heroica de frente, pecho erguido, seguro y sonriente'},
 heroe:{parecidas:['hero','feliz','normal'],desc:'pose heroica de frente, pecho erguido, seguro y sonriente'},
 celebracion:{parecidas:['feliz','magia','arriba'],desc:'celebrando con los brazos arriba, muy feliz'},
 celebra:{parecidas:['celebracion','feliz','magia'],desc:'celebrando con los brazos arriba, muy feliz'},
 feliz:{parecidas:['celebracion','normal'],desc:'feliz, sonrisa amplia'},
 sorpresa:{parecidas:['susto','ladea','magia'],desc:'sorprendido, ojos muy abiertos y boca abierta'},
 asombro:{parecidas:['sorpresa','susto','magia'],desc:'asombrado, ojos muy abiertos'},
 susto:{parecidas:['sorpresa','ladea'],desc:'asustado, encogido y con ojos muy abiertos'},
 alerta:{parecidas:['susto','cartel','sorpresa'],desc:'en alerta, tenso, mirando con atención'},
 piensa:{parecidas:['ladea','lentes','reojo'],desc:'pensativo, mirando hacia arriba con una mano en la barbilla'},
 duda:{parecidas:['ladea','reojo','piensa'],desc:'dudando, cabeza ladeada y ceja levantada'},
 triste:{parecidas:['acostado','ladea'],desc:'triste, orejas y hombros caídos'},
 dinero:{parecidas:['billetes','moneda'],desc:'sosteniendo billetes con alegría'},
 magia:{parecidas:['celebracion','feliz'],desc:'haciendo un gesto mágico con chispas en las manos'},
 normal:{parecidas:['feliz','mentor'],desc:'de pie, postura neutral y amable, mirando a cámara'}
};

export function describirPose(pose){
 const key=normal(pose);
 return POSES[key]?.desc||`en la pose «${pose}», expresiva y clara, que se entienda a tamaño de móvil`;
}

/** La pose disponible más parecida (nunca null si hay alguna). */
export function poseMasCercana(pose,disponibles){
 const keys=Object.keys(disponibles||{});
 if(!keys.length)return null;
 const k=normal(pose);
 const candidatos=[...(POSES[k]?.parecidas||[])];
 for(const [nombre,info] of Object.entries(POSES))if(info.parecidas.includes(k))candidatos.push(nombre);
 for(const c of candidatos){const hit=keys.find(x=>normal(x)===c||normal(x).endsWith(`_${c}`));if(hit)return hit;}
 const parcial=keys.find(x=>normal(x).includes(k)||k.includes(normal(x)));
 if(parcial)return parcial;
 return keys.find(x=>normal(x)==='normal')||keys[0];
}

/** Elige hasta 3 imágenes de referencia: la pose normal primero y luego variadas. */
export function elegirReferencias(disponibles,max=3){
 const entradas=Object.entries(disponibles||{}).filter(([,v])=>v?.fullPath&&existsSync(v.fullPath));
 const unicas=[];const vistos=new Set();
 const orden=[...entradas.filter(([k])=>normal(k)==='normal'),...entradas.filter(([k])=>normal(k)!=='normal')];
 for(const [,v] of orden){if(vistos.has(v.fullPath))continue;vistos.add(v.fullPath);unicas.push(v.fullPath);if(unicas.length>=max)break;}
 return unicas;
}

const MIME={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};

/**
 * Genera la pose con Nano Banana usando las referencias. Devuelve {ruta, modelo}. Lanza si ningún modelo responde.
 * La imagen sale sobre fondo magenta plano, que luego se vuelve transparente.
 */
export async function generarPoseNanoBanana({apiKey,referencias=[],personaje,pose,salida,signal,descripcion=''}){
 if(!apiKey)throw new Error('No hay API key de Gemini configurada para Nano Banana.');
 if(!referencias?.length&&!descripcion)throw new Error('No hay imágenes de referencia ni descripción del personaje.');
 const prompt=!referencias?.length?`Crea un personaje original para presentar un video explicativo: ${personaje||'un personaje'}. ${descripcion}
Estilo: ilustración limpia tipo sticker/mascota, líneas definidas, colores planos con sombreado suave, expresivo y reconocible.
Dibújalo de cuerpo entero ${describirPose(pose)} (pose «${pose}»).
Fondo: un único color magenta plano #FF00FF que llene todo el fondo, sin degradados, sin sombras, sin suelo, sin texto ni marcos. El personaje centrado, completo, ocupando ~80 % de la altura.`:`Usa EXACTAMENTE el mismo personaje de las imágenes de referencia (${personaje||'el personaje'}): mismo diseño, proporciones, colores, ropa, accesorios, estilo de ilustración y grosor de línea. No cambies su identidad ni añadas personajes.
Dibújalo de cuerpo entero ${describirPose(pose)} (pose «${pose}»).
Fondo: un único color magenta plano #FF00FF que llene todo el fondo, sin degradados, sin sombras, sin suelo, sin texto ni marcos. El personaje centrado, completo (sin cortar cabeza, patas ni cola), ocupando ~80 % de la altura.`;
 const parts=[{text:prompt}];
 for(const ref of referencias.slice(0,3)){
  const data=await fs.readFile(ref);
  parts.push({inlineData:{mimeType:MIME[extname(ref).toLowerCase()]||'image/png',data:data.toString('base64')}});
 }
 let ultimo;
 for(const modelo of MODELOS_NANO_BANANA){
  try{
   const resp=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,{
    method:'POST',signal,
    headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
    body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{responseModalities:['IMAGE'],imageConfig:{aspectRatio:'1:1'}}})
   });
   if(!resp.ok){
    const txt=await resp.text();
    ultimo=new Error(`${modelo}: HTTP ${resp.status} ${txt.slice(0,180)}`);
    // Modelo inexistente o sin acceso: probar el siguiente. Clave inválida o cuota: no tiene sentido seguir.
    if([400,404,403].includes(resp.status)&&!/API key not valid|PERMISSION_DENIED.*key/i.test(txt))continue;
    if(resp.status===429||resp.status>=500)continue;
    throw ultimo;
   }
   const json=await resp.json();
   const partes=json.candidates?.[0]?.content?.parts||[];
   const img=[...partes].reverse().find(p=>(p.inlineData||p.inline_data)&&!p.thought);
   const b64=img?.inlineData?.data||img?.inline_data?.data;
   if(!b64){ultimo=new Error(`${modelo}: no devolvió imagen`);continue;}
   const cruda=`${salida}.cruda.png`;
   await fs.writeFile(cruda,Buffer.from(b64,'base64'));
   return {ruta:cruda,modelo};
  }catch(error){if(error.name==='AbortError')throw error;ultimo=error;}
 }
 throw ultimo||new Error('Ningún modelo de Nano Banana respondió.');
}

/** Quita el fondo magenta (o blanco) conectado a los bordes y deja un PNG con transparencia. */
export async function quitarFondo(python,entrada,salida){
 // Fondo magenta (#FF00FF): se elimina en toda la imagen (también en huecos entre brazos y cuerpo) y se
 // neutraliza el halo magenta del contorno. Luego se recorta al contenido.
 const script=`
import sys
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]
im=Image.open(src).convert('RGBA')
px=im.load()
w,h=im.size
for y in range(h):
    for x in range(w):
        r,g,b,a=px[x,y]
        spill=min(r,b)-g
        if spill>110 and r>150 and b>150:
            px[x,y]=(0,0,0,0)
        elif spill>40:
            # halo: baja la saturación magenta y suaviza la opacidad
            k=max(0.0,min(1.0,(spill-40)/70.0))
            px[x,y]=(g+int((r-g)*(1-k)*0.4),g,g+int((b-g)*(1-k)*0.4),int(a*(1-k*0.85)))
bb=im.getbbox()
if bb: im=im.crop(bb)
im.save(dst)
`;
 await exec(python,['-B','-c',script,entrada,salida],{maxBuffer:8*1024*1024});
}
