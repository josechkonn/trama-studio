// The page of a digital scene. Everything on screen is a pure function of the second: `window.__poner(t)` draws that
// instant, so the render is exact and repeatable. Videos arrive as numbered frames (f1/00001.jpg…), never as <video>.
// Clips are single elements that live through the whole scene: from one moment to the next they travel, never restart.
import { componer } from './composicion.mjs';
import { contraste } from './esquema.mjs';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const FUENTES_TEXTO = [
  ['Inter', 600, 'normal', 'Inter-600.woff2'], ['Inter', 700, 'normal', 'Inter-700.woff2'], ['Inter', 900, 'normal', 'Inter-900.woff2'],
  ['Anton', 400, 'normal', 'Anton-400.ttf'], ['Playfair', '400 900', 'italic', 'PlayfairDisplay-Italic.woff2']
];

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#000}
body{font-family:Inter,sans-serif;font-weight:600;letter-spacing:-.025em;line-height:1.08;-webkit-font-smoothing:antialiased}
#fondo,.capa,#guias,#marcas{position:absolute;inset:0}
.pieza{position:absolute;overflow:hidden;will-change:transform}
.pieza img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.pieza .tinte{position:absolute;inset:0;mix-blend-mode:screen;opacity:0}
.guia{position:absolute}
.guia.v{top:0;bottom:0;width:0;border-left:calc(var(--u)*.0014) dashed currentColor}
.guia.h{left:0;right:0;height:0;border-top:calc(var(--u)*.0014) dashed currentColor}
.nodo{position:absolute;width:calc(var(--u)*.007);height:calc(var(--u)*.007);margin:calc(var(--u)*-.0035);background:currentColor}
.caja{position:absolute;display:flex}
.caja>div{max-width:100%}
.caja .w{display:inline-block;white-space:pre}
.reparto .grupo{white-space:nowrap}
.caja.sobre{text-shadow:0 0 calc(var(--u)*.03) rgba(0,0,0,.5)}
.caja.legible .w{paint-order:stroke fill;-webkit-text-stroke:.045em rgba(0,0,0,.85);text-shadow:0 .02em .08em rgba(0,0,0,.85)}
.serif{font-family:Playfair,serif;font-style:italic;font-weight:500;letter-spacing:-.02em}
.golpe{font-family:Anton,Impact,sans-serif;font-weight:400;text-transform:uppercase;line-height:1.06;letter-spacing:-.012em}
.gruesa .golpe{font-family:Inter,sans-serif;font-weight:900;text-transform:none;line-height:.92;letter-spacing:-.055em}
.reparto{justify-content:space-between}
.etiqueta{position:absolute;transform:translateY(-100%);padding:.24em .5em .26em;font-weight:700;letter-spacing:-.01em;white-space:nowrap;line-height:1.1}
.bloque{position:absolute;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.bloque .cifra{font-weight:700;letter-spacing:-.06em;line-height:.95;white-space:nowrap;font-variant-numeric:tabular-nums;width:max-content}
.bloque .cifra i{font-style:normal;font-size:.42em;letter-spacing:-.03em;margin-left:.1em}
.bloque p{margin-top:.5em;max-width:100%}
.lista{position:absolute;display:flex;flex-direction:column;justify-content:center;gap:calc(var(--z)*.5);font-size:var(--z)}
.punto b{display:block;font-weight:700;font-size:1em;line-height:1.02;letter-spacing:-.04em}
.punto span{display:block;font-size:.46em;line-height:1.25;letter-spacing:-.015em;margin-top:.35em}
.cursor{position:absolute;width:calc(var(--z)*.3);height:calc(var(--z)*.3)}
.parpado{position:absolute;left:0;right:0;height:50%;background:#000}
#libre{position:absolute;inset:0}
`;

const MOTOR = String.raw`
const E=D.escena,C=D.comp,M=D.medios,L=D.lienzo,u=Math.min(L.ancho,L.alto),vertical=L.alto>L.ancho;
const $$=(s,e=document)=>[...e.querySelectorAll(s)],$=(s,e=document)=>e.querySelector(s);
const lim=(x)=>Math.min(1,Math.max(0,x)),mezcla=(a,b,p)=>a+(b-a)*p;
const salir=(x)=>1-Math.pow(1-lim(x),4),suave=(x)=>{x=lim(x);return x<.5?8*x*x*x*x:1-Math.pow(-2*x+2,4)/2};
const tramo=(t,a,d,f=salir)=>f((t-a)/d);
const nuevo=(cls,padre,estilo='')=>{const e=document.createElement('div');e.className=cls;e.style.cssText=estilo;padre.appendChild(e);return e};
const mundo=$('#mundo'),piezas={};
E.fuentes.forEach((f,i)=>{const el=nuevo('pieza',mundo,'display:none');const im=new Image();im.dataset.fuente=i+1;im.style.objectPosition=f.centro.map(c=>c*100+'%').join(' ');el.appendChild(im);const ti=nuevo('tinte',el);ti.style.background=E.colores.acento;piezas[i+1]={el,im,ti}});
/** File a source shows at the second t. Its first frame is the one on screen when it first appears. */
const cuadro=(n,t)=>{const m=M[n-1];if(m.imagen)return m.imagen;const s=Math.max(0,t-m.inicio);let f;
 if(m.porSalto){const q=Math.floor(s/m.cada+1e-6),k=q%Math.round(m.cuadros/m.porSalto);f=k*m.porSalto+Math.min(m.porSalto-1,Math.floor((s-q*m.cada)*D.fps+1e-6))}
 else{f=Math.floor(s*D.fps+1e-6);f=m.bucle?f%m.cuadros:Math.min(m.cuadros-1,f)}
 return m.carpeta+'/'+String(f+1).padStart(5,'0')+m.ext};
const TRATO={color:[0,1,1,0],gris:[1,.92,1.06,0],oscuro:[1,.36,1.15,0],duotono:[1,.8,1.25,1]};
/** Gray, light, contrast and tint of a clip; it goes darker when words are written on it. Outlined lettering reads over
 the clip as it is: grey and duotone keep their look, and «oscuro», which only dims for the words, lets it be seen. */
const luces=(m,p)=>{const v=[...TRATO[p.trato]];if(p.fondoTexto)return p.trato==='oscuro'?[0,.86,1,0]:[v[0],.86,v[2],v[3]];if(p.pleno&&p.trato!=='oscuro'&&m.textos.length)v[1]*=.66;if(m.apagado)v[1]*=.4;return v};
const actual=(t)=>{let k=0;C.forEach((m,i)=>{if(t>=m.t-1e-6)k=i});return k};
const VIAJE=.52;

function ponerPieza(n,t,k){
 const A=k?C[k-1]:null,B=C[k],a=A&&A.piezas[n],b=B.piezas[n],{el,im,ti}=piezas[n];
 const dt=t-B.t,p=B.corte==='viaje'?tramo(t,B.t,VIAJE,suave):1;
 let c=null,recorte='',v=null,z=2;
 if(B.lista&&b){ // one window whose file changes with the point being told
  const q=puntosDe(B),act=q.filter(x=>x.fuente&&t>=x.t).at(-1)||q.find(x=>x.fuente),previo=q.filter(x=>x.fuente&&x.t<act.t).at(-1);
  if(act.fuente===n){c=b;v=luces(B,b);z=3;const s=tramo(t,Math.max(B.t,act.t),.45);recorte=s<1?'inset('+100*(1-s)+'% 0 0 0)':'';if(a&&act===q.find(x=>x.fuente)){c=viajar(a,b,p);recorte=''}}
  else if(previo&&previo.fuente===n&&t-act.t<.45){c=b;v=luces(B,b)}
 }else if(a&&b){c=viajar(a,b,p);const x=luces(A,a),y=luces(B,b);v=x.map((q,i)=>mezcla(q,y[i],p));}
 else if(b){c=b;v=luces(B,b);
  const orden=b.orden!=null?b.orden*Math.min(.06,.7/Object.keys(B.piezas).length):Object.keys(B.piezas).indexOf(String(n))*.09;
  if(b.delante){const s=tramo(t,B.t,.5);c={...b,y:b.y+b.h*.12*(1-s)};el.style.opacity=lim(dt/.12)}
  else if(B.corte==='viaje'&&!(k===0&&b.pleno)){const s=tramo(t,B.t+orden,.5);recorte='inset('+50*(1-s)+'% 0)';if(s<=0)c=null}
 }else if(a&&B.corte==='viaje'&&dt<.3){const s=suave(dt/.3);c=a;v=luces(A,a);recorte='inset('+50*s+'% 0)';z=1}
 if(!c){el.style.display='none';return}
 if(!b||!b.delante)el.style.opacity=1;
 el.style.cssText+=';display:block;left:'+c.x+'px;top:'+c.y+'px;width:'+c.w+'px;height:'+c.h+'px;z-index:'+(b&&b.delante?6:b&&b.pleno?1:z)+';clip-path:'+(recorte||'none');
 const [g,l,q,d]=v;im.style.filter=g||l!==1||q!==1?'grayscale('+g+') brightness('+l+') contrast('+q+')':'none';ti.style.opacity=d;
 const quieto=B.marcas.some(m=>m.caja);im.style.transform='scale('+(quieto||(b&&b.delante)?1:1+.035*lim(dt/5))+')';
}
const viajar=(a,b,p)=>({x:mezcla(a.x,b.x,p),y:mezcla(a.y,b.y,p),w:mezcla(a.w,b.w,p),h:mezcla(a.h,b.h,p)});
const puntosDe=(m)=>m.puntos;

// ---- texts, labels, figures and marks: one layer per moment
C.forEach((m,k)=>{
 const capa=m._capa=nuevo('capa',mundo,'z-index:4;display:none;color:'+m.color.tinta),alta=m._alta=nuevo('capa',mundo,'z-index:7;display:none;color:'+m.color.tinta);
 m.textos.forEach((x)=>{
  const al={izq:'flex-start',der:'flex-end',centro:'center'}[x.al]||'flex-start',v={arriba:'flex-start',abajo:'flex-end',centro:'center'}[x.v]||'center';
  const caja=nuevo('caja'+(x.sobre?' sobre':'')+(x.reparto?' reparto':''),x.golpe||!x.pegado?capa:alta,'left:'+x.x+'px;top:'+x.y+'px;width:'+x.w+'px;height:'+x.h+'px;justify-content:'+(x.reparto?'space-between':al)+';align-items:'+(x.reparto?(vertical?'stretch':'center'):v)+(x.reparto&&vertical?';flex-direction:column':''));
  if(m.contrasteLocal)caja.classList.add('legible');
  const poner=(ws,padre)=>ws.forEach((w,i)=>{const s=document.createElement('span');s.className='w'+(x.golpe?' golpe':w.serif?' serif':'');s.textContent=w.p;s.dataset.t=w.t;if(x.golpe)s.style.color=m.color.golpe;else if(w.serif&&x.acento!==false&&!m.sobreClip)s.style.color=m.color.acento;padre.append(s,i<ws.length-1?' ':'')});
  if(x.reparto){const n=Math.min(vertical?5:4,x.palabras.length),g=[];x.palabras.forEach((w,i)=>{const j=Math.min(n-1,Math.floor(i*n/x.palabras.length));(g[j]=g[j]||[]).push(w)});
   g.forEach((ws,i)=>{const d=nuevo('grupo',caja,vertical?'padding-left:'+[0,22,44,14,34][i]+'%':'');poner(ws,d)})}
  else{const d=nuevo('',caja,'text-align:'+({izq:'left',der:'right',centro:'center'}[x.al]||'left'));poner(x.palabras,d)}
  x._el=caja;
 });
 m.etiquetas.forEach((e)=>{e._el=nuevo('etiqueta',capa,'left:'+e.x+'px;top:'+e.y+'px;font-size:'+e.tam+'px;'+(e.gana?'background:'+m.color.acento+';color:'+D.sobreAcento[k]:'color:'+m.color.tinta+';padding-left:0;opacity:.75'));e._el.textContent=e.texto});
 m.bloques.forEach((b)=>{const el=b._el=nuevo('bloque',capa,'left:'+b.x+'px;top:'+b.y+'px;width:'+b.w+'px;height:'+b.h+'px;padding:0 '+b.margen+'px;'+(b.llena?'background:'+m.color.acento+';color:'+D.sobreAcento[k]:''));
  const c=nuevo('cifra',el,'font-size:'+Math.min(b.h*.62,u*.42)+'px');c.append(b.prefijo||'',b._n=document.createElement('span'));if(b.sufijo){const i=document.createElement('i');i.textContent=b.sufijo;c.append(i)}
  const q=document.createElement('p');q.textContent=b.etiqueta;q.style.fontSize=u*(vertical?.044:.036)+'px';el.append(q)});
 if(m.lista){const li=m._li=nuevo('lista',capa,'left:'+m.lista.x+'px;top:'+m.lista.y+'px;width:'+m.lista.w+'px;height:'+m.lista.h+'px;padding-left:'+u*.06+'px;--z:'+u*.1+'px');
  m.puntos.forEach((q)=>{const d=nuevo('punto',li),b=document.createElement('b');b.textContent=q.titulo;d.append(b);if(q.detalle){const s=document.createElement('span');s.textContent=q.detalle;d.append(s)}});m._cur=nuevo('cursor',li,'left:0;background:'+m.color.acento)}
});
const guias=$('#guias');for(let i=0;i<4;i++){nuevo('guia v',guias);nuevo('guia h',guias)}for(let i=0;i<8;i++)nuevo('nodo',guias);
const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');svg.id='marcas';svg.setAttribute('viewBox','0 0 '+L.ancho+' '+L.alto);svg.style.zIndex=8;mundo.appendChild(svg);
// Hand strokes: the wobble comes from the position of the mark, so every render draws the same line.
const azar=(s)=>{let x=Math.sin(s*127.1)*43758.5453;return x-Math.floor(x)-.5};
function trazo(tipo,c,s){
 const P=[],o=u*.012;
 if(tipo==='circulo'){const rx=c.w/2+o*2.2,ry=c.h/2+o*2,cx=c.x+c.w/2,cy=c.y+c.h/2;for(let i=0;i<=26;i++){const a=-2.3+i/26*Math.PI*2.16,r=1+.035*Math.sin(a*2+s)+.05*(i/26)*(azar(s)+.4);P.push([cx+Math.cos(a)*rx*r,cy+Math.sin(a)*ry*r])}}
 else if(tipo==='subrayado'){for(let i=0;i<=8;i++)P.push([c.x-o*.5+(c.w+o)*i/8,c.y+c.h+o*.5+Math.sin(i*.8+s)*o*.28-i*o*.05])}
 else if(tipo==='tachado'){for(let i=0;i<=6;i++)P.push([c.x-o+(c.w+2*o)*i/6,c.y+c.h*(.6-.12*i/6)+azar(s+i)*o*.5])}
 else{const izq=c.x+c.w/2>L.ancho/2,x1=izq?c.x-o*.8:c.x+c.w+o*.8,y1=c.y+c.h/2,d=(izq?-1:1)*u*.2;for(let i=0;i<=10;i++){const q=i/10;P.push([x1+d*(1-q),y1+u*.13*Math.pow(1-q,2)])}}
 const suaveP=(p)=>'M'+p[0].map(n=>n.toFixed(1))+p.slice(1).map((q,i)=>{const a=p[i],b=p[i+2]||q;const m=p[i-1]||a;return'C'+[a[0]+(q[0]-m[0])/6,a[1]+(q[1]-m[1])/6,q[0]-(b[0]-a[0])/6,q[1]-(b[1]-a[1])/6,q[0],q[1]].map(n=>n.toFixed(1)).join(' ')}).join('');
 let d=suaveP(P);if(tipo==='flecha'){const [x,y]=P.at(-1),h=Math.sign(P[0][0]-x)*u*.034;d+='M'+[x+h,y-u*.02]+'L'+[x,y]+'L'+[x+h*.8,y+u*.036]}
 return d}
window.__poner=async(t)=>{
 if(C[0].tipo==='libre'){if(typeof window.animar==='function')window.animar(t,{tramo,lim,mezcla,salir,suave,dur:E.dur,ancho:L.ancho,alto:L.alto,colores:E.colores,escena:E})}
 else{
 const k=actual(t),m=C[k],A=k?C[k-1]:null,p=m.corte==='viaje'?tramo(t,m.t,VIAJE,suave):1;
 $('#fondo').style.background=m.color.base;
 for(const n in piezas)ponerPieza(Number(n),t,k);
 C.forEach((q,i)=>{q._capa.style.display=q._alta.style.display=i===k?'block':'none'});
 for(const x of m.textos)for(const s of $$('.w',x._el)){const w=Number(s.dataset.t);
  if(m.sostener){s.style.opacity=1;s.style.transform='none';s.style.filter='none';continue}
  if(x.golpe){const e=tramo(t,w,.2);s.style.opacity=t>=w-1e-6?1:0;s.style.transform='scale('+(1.16-.16*e)+')';s.style.filter=e<1?'blur('+(1-e)*u*.008+'px)':'none'}
  else{const e=tramo(t,w,.22);s.style.opacity=lim((t-w)/.1);s.style.transform='translateY('+.18*(1-e)+'em)'}}
 m.etiquetas.forEach((e,i)=>{const a=m.t+(m.corte==='viaje'?.3:.05)+i*.09;e._el.style.clipPath='inset(0 '+100*(1-tramo(t,a,.3))+'% 0 0)'});
 m.bloques.forEach((b,i)=>{const a=m.t+.06+i*Math.min(.5,(m.fin-m.t)*.22),q=tramo(t,a,Math.min(1,(m.fin-m.t)*.45));b._el.style.clipPath=b.llena?'inset(0 '+100*(1-tramo(t,a,.38))+'% 0 0)':'none';b._el.style.opacity=t>=a?1:0;b._n.textContent=(b.valor*q).toLocaleString('es',{minimumFractionDigits:b.decimales,maximumFractionDigits:b.decimales})});
 if(m._li){const q=puntosDe(m),fs=$$('.punto',m._li);let a=0;q.forEach((x,i)=>{if(t>=x.t)a=i});
  fs.forEach((f,i)=>{const e=tramo(t,q[i].t,.4),sig=i<a?tramo(t,q[Math.min(a,i+1)].t,.3,suave):0;f.style.clipPath='inset(-5% 0 '+105*(1-e)+'% 0)';f.style.opacity=1-.62*sig;f.style.transform='translateY('+(1-e)*30+'%)'});
  const y=(i)=>fs[i].offsetTop+parseFloat(getComputedStyle(m._li).fontSize)*.36;m._cur.style.top=mezcla(a?y(a-1):y(0),y(a),tramo(t,q[a].t,.35,suave))+'px'}
 // guides glide from the boxes of one moment to those of the next
 const G=(e)=>(i)=>{const b=m.guias[e],a=A&&A.guias[e].length?A.guias[e]:null,B=b.length?b:a;if(!B)return null;const y=B[i%B.length],x=a?a[i%a.length]:y;return mezcla(x,y,p)};
 const gv=G('v'),gh=G('h'),hay=m.guias.v.length?1:0,abre=A?1:tramo(t,0,.7,suave);
 guias.style.color=m.sobreClip?m.color.tinta:m.color.acento;guias.style.opacity=hay*(m.sobreClip?.28:.5);guias.style.zIndex=m.sobreClip?3:0;
 $$('.guia.v').forEach((g,i)=>{const x=gv(i);g.style.display=x==null?'none':'';g.style.left=x+'px';g.style.transform='scaleY('+abre+')'});
 $$('.guia.h').forEach((g,i)=>{const y=gh(i);g.style.display=y==null?'none':'';g.style.top=y+'px';g.style.transform='scaleX('+abre+')'});
 $$('.nodo').forEach((g,i)=>{const n=Math.floor(i/4),x=gv(n*2+(i%2)),y=gh(n*2+((i%4)>>1));g.style.display=x==null?'none':'';g.style.left=x+'px';g.style.top=y+'px'});
 $$('path',svg).forEach((q)=>{const es=Number(q.dataset.k)===k,a=Number(q.dataset.t);q.style.display=es&&t>=a?'':'none';q.style.strokeDashoffset=1-tramo(t,a,.42,suave)});
 // the eyelid closes at the end of a moment and opens on the next one
 const sig=C[k+1];let cierra=0;if(sig&&sig.corte==='parpado')cierra=lim((t-(sig.t-.14))/.12);if(m.corte==='parpado'&&k)cierra=Math.max(cierra,1-tramo(t,m.t,.26));
 $$('.parpado').forEach((q,i)=>{q.style.transform='translateY('+(i?1:-1)*100*(1-cierra)+'%)'});
 }
 await Promise.all($$('[data-fuente]').map(async(im)=>{const n=Number(im.dataset.fuente);if(!M[n-1]||im.parentElement.style.display==='none')return;const s=cuadro(n,t);if(im.dataset.s===s)return;im.dataset.s=s;im.src=s;await im.decode()}));
};
window.__preparar=async()=>{
 await Promise.all([...document.fonts].map(f=>f.load()));
 if(C[0].tipo==='libre')return;
 for(const m of C){
  m._capa.style.display=m._alta.style.display='block';
  const cabe=(x)=>{const c=x._el;if(x.reparto)return vertical?$$('.grupo',c).reduce((s,g)=>s+g.offsetHeight,0)<=x.h*.96&&$$('.grupo',c).every(g=>g.scrollWidth<=x.w+1):$$('.grupo',c).reduce((s,g)=>s+g.scrollWidth,0)<=x.w*.94;const d=c.firstChild;return d.scrollWidth<=x.w+1&&d.offsetHeight<=x.h+1};
  for(const x of m.textos){let z=x.tam;x._el.style.fontSize=z+'px';while(!cabe(x)&&z>u*.026){z*=.96;x._el.style.fontSize=z+'px'}x._z=z}
  // the words of one sentence share a size, whatever the gap each one got
  const f=m.textos.filter(x=>!x.golpe&&!x.pegado),k=Math.min(...f.map(x=>x._z/x.tam));for(const x of f)x._el.style.fontSize=x.tam*k+'px';
  const g=m.textos.find(x=>x.golpe);if(g){const d=g._el.firstChild;for(const x of m.textos.filter(q=>q.pegado)){const b=x._el;if(x.pegado==='arriba')b.style.top=g._el.offsetTop+d.offsetTop-b.offsetHeight-u*.004+'px';else b.style.top=g._el.offsetTop+d.offsetTop+d.offsetHeight+u*.012+'px'}}
  if(m.bloques.length){let z=Math.min(...m.bloques.map(b=>{const c=$('.cifra',b._el);b._n.textContent=b.valor.toLocaleString('es',{minimumFractionDigits:b.decimales,maximumFractionDigits:b.decimales});const w=b.w-2*b.margen;let s=parseFloat(c.style.fontSize);while(c.offsetWidth>w&&s>u*.06){s*=.95;c.style.fontSize=s+'px'}return s}));m.bloques.forEach(b=>{$('.cifra',b._el).style.fontSize=z*(b.llena?1:.82)+'px'})}
  if(m._li){let z=u*.1;const alto=()=>{const f=$$('.punto',m._li);return f.at(-1).offsetTop+f.at(-1).offsetHeight-f[0].offsetTop};while(alto()>m.lista.h&&z>u*.04){z*=.95;m._li.style.setProperty('--z',z+'px')}}
  m.etiquetas.forEach(e=>{const w=e._el.offsetWidth;if(w>e.w)e._el.style.fontSize=e.tam*e.w/w+'px'});
  const norm=(s)=>s.normalize('NFD').replace(/[^\p{L}\p{N} ]/gu,'').toLowerCase().trim();
  m.marcas.forEach((q,i)=>{let c=q.caja,enGolpe=false;
   if(q.palabra){const busca=norm(q.palabra).split(/\s+/),ws=$$('.w',m._capa).concat($$('.w',m._alta));const j=ws.findIndex((_,i)=>busca.every((b,h)=>ws[i+h]&&norm(ws[i+h].textContent)===b));if(j<0){(window.__faltan=window.__faltan||[]).push(q.palabra);return}
    enGolpe=ws[j].classList.contains('golpe');const r=ws.slice(j,j+busca.length).map(w=>w.getBoundingClientRect());c={x:Math.min(...r.map(a=>a.left)),y:Math.min(...r.map(a=>a.top))};c.w=Math.max(...r.map(a=>a.right))-c.x;c.h=Math.max(...r.map(a=>a.bottom))-c.y;q.t=Math.max(q.t,...ws.slice(j,j+busca.length).map(w=>Number(w.dataset.t)+.12))}
   if(!c)return;const d=document.createElementNS(NS,'path');d.setAttribute('d',trazo(q.tipo,c,Math.round(c.x+c.y+i)));for(const[a,b]of Object.entries({fill:'none',stroke:enGolpe?m.color.tinta:D.marca[C.indexOf(m)],'stroke-width':u*(enGolpe?.017:.0085),'stroke-linecap':'round','stroke-linejoin':'round',pathLength:1,'stroke-dasharray':'1 1'}))d.setAttribute(a,b);d.dataset.k=C.indexOf(m);d.dataset.t=q.t;svg.appendChild(d)});
  m._capa.style.display=m._alta.style.display='none';
 }
};
/** What a viewer could not read at this instant: text cut by the frame, too small, or written over another text. */
window.__revisar=()=>{
 const malos=[],vistos=new Map(),w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){const el=w.currentNode.parentElement,txt=w.currentNode.textContent.trim();if(!txt||/^(SCRIPT|STYLE)$/.test(el.tagName))continue;
  let o=1;for(let e=el;e&&e!==document.body;e=e.parentElement){const s=getComputedStyle(e);o*=s.display==='none'?0:Number(s.opacity)}if(o<.3)continue;
  const g=document.createRange();g.selectNodeContents(el);const q=g.getBoundingClientRect(),alto=parseFloat(getComputedStyle(el).fontSize),aire=el.classList.contains('golpe')?Math.max(0,(q.height-alto*.95)/2):0,r={left:q.left,right:q.right,width:q.width,top:q.top+aire,bottom:q.bottom-aire};if(r.width<1)continue;
  if(r.left<-1||r.top<-1||r.right>L.ancho+1||r.bottom>L.alto+1)malos.push('«'+el.textContent.slice(0,30)+'» se sale del cuadro');
  else if(alto<u*.024)malos.push('«'+el.textContent.slice(0,30)+'» es demasiado pequeño para leerse ('+Math.round(alto)+' px)');
  const caja=el.closest('.caja,.etiqueta,.bloque,.lista');if(caja){const a=vistos.get(caja);vistos.set(caja,a?{l:Math.min(a.l,r.left),t:Math.min(a.t,r.top),r:Math.max(a.r,r.right),b:Math.max(a.b,r.bottom),x:a.x+' '+txt}:{l:r.left,t:r.top,r:r.right,b:r.bottom,x:txt})}
 }
 const v=[...vistos.values()],g=u*.012;v.forEach((a,i)=>v.slice(i+1).forEach(b=>{if(a.l+g<b.r&&b.l+g<a.r&&a.t+g<b.b&&b.t+g<a.b)malos.push('«'+a.x.slice(0,24)+'» y «'+b.x.slice(0,24)+'» se pisan')}));
 for(const f of window.__faltan||[])malos.push('la marca busca «'+f+'» y no está en el texto del momento');
 return [...new Set(malos)]};
`;

/** Full HTML of the scene. `medios`: [{aspecto, imagen} | {aspecto, carpeta, cuadros, ext, inicio, bucle, porSalto?, cada?}] relative to the page. */
export function paginaEscena(escena, medios, { lienzo, fps, libre = '' }) {
  const comp = componer(escena, medios, lienzo);
  const u = Math.min(lienzo.ancho, lienzo.alto);
  const datos = JSON.stringify({ escena, comp, medios, lienzo, fps, ...coloresDeMarca(comp, escena) }).replace(/</g, '\\u003c');
  const caras = FUENTES_TEXTO.map(([familia, peso, estilo, ruta]) => `@font-face{font-family:'${familia}';font-weight:${peso};font-style:${estilo};src:url('${ruta}')}`).join('\n');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(`Plano ${escena.numero}`)}</title><style>${caras}
:root{--u:${u}px;--papel:${escena.colores.papel};--tinta:${escena.colores.tinta};--acento:${escena.colores.acento};--golpe:${escena.colores.golpe}}
${CSS}</style></head><body class="${escena.letra}">
<div id="fondo"></div><div id="mundo" style="position:absolute;inset:0"><div id="guias"></div>${libre ? `<div id="libre">${libre}</div>` : ''}</div>
<div class="parpado" style="top:0;transform:translateY(-100%)"></div><div class="parpado" style="bottom:0;transform:translateY(100%)"></div>
<script>const D=${datos};</script><script>${MOTOR}</script></body></html>`;
}

/** Text on the filled label or block, and stroke of the hand marks, per moment: both must stand out from what is under them. */
function coloresDeMarca(comp, { colores }) {
  const mejor = (base) => [colores.papel, colores.tinta].sort((a, b) => contraste(base, b) - contraste(base, a))[0];
  return { sobreAcento: comp.map((m) => mejor(m.color.acento)), marca: comp.map((m) => (m.sobreClip || contraste(m.color.base, colores.golpe) >= 2.2 ? colores.golpe : m.color.tinta)) };
}
