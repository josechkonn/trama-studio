// Draws one scene of the plan: places each piece, brings it in on its word and plays its actions.
// Everything is a function of the second of the scene, so any frame renders the same on its own.
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {Chispas, Etiqueta3D, FlujoParticulas, azar, clamp01, curvas, pulso, tramo} from '../coreografia';
import {cuando, palabrasDichas, lugaresEn, marcoDe, seVa} from './plan.mjs';
import {PIEZA, PALETA} from './piezas';

/** Unseen box: gives the camera a steady size to frame while the real pieces move. */
const Marco = ({name, medidas, posicion = [0, 0, 0]}: {name?: string; medidas: [number, number, number]; posicion?: [number, number, number]}) =>
 <mesh name={name} position={posicion}><boxGeometry args={medidas}/><meshBasicMaterial visible={false}/></mesh>;

/** Pieces of a broken object: thrown out from the centre, falling and fading in size. */
function Fragmentos({progreso, color, semilla}: {progreso: number; color: string; semilla: number}) {
 const ref = useRef<THREE.InstancedMesh>(null);
 const n = 48;
 useLayoutEffect(() => {
  const malla = ref.current;
  if (!malla) return;
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
   const giro = azar(i, semilla) * Math.PI * 2, alto = azar(i, semilla + 1) * 2 - 1, fuerza = .7 + azar(i, semilla + 2) * 1.1;
   const plano = Math.sqrt(1 - alto * alto), r = .18 + curvas.salida(progreso) * fuerza;
   o.position.set(Math.cos(giro) * plano * r, alto * r - 1.1 * progreso * progreso, Math.sin(giro) * plano * r);
   o.rotation.set(progreso * 9 * azar(i, 5), progreso * 7 * azar(i, 6), giro);
   o.scale.setScalar(Math.max(.0001, (.05 + azar(i, 7) * .1) * (1 - progreso)));
   o.updateMatrix(); malla.setMatrixAt(i, o.matrix);
  }
  malla.instanceMatrix.needsUpdate = true;
 });
 return <instancedMesh ref={ref} args={[undefined, undefined, n]} frustumCulled={false} castShadow>
  <boxGeometry args={[1, .7, .35]}/><meshStandardMaterial color={color} roughness={.4} metalness={.25}/>
 </instancedMesh>;
}

/** State of a piece at this second: the sum of every action it has played so far. */
function estadoDe(acciones: any[], entra: number, seg: number, i: number) {
 const e = {escala: tramo(seg, entra, .5, 'rebote'), giro: Math.sin(seg * .55 + i * 1.7) * .22, separa: 0, luz: 0, dx: 0, dy: Math.sin(seg * .9 + i) * .025, roto: -1, chispas: -1};
 if (entra === 0) e.escala = 1;
 for (const a of acciones) {
  if (seg < a.t) continue;
  const p = (dur: number, curva: any = 'suave') => tramo(seg, a.t, dur, curva);
  switch (a.hace) {
   case 'ilumina': e.luz = Math.max(e.luz, .35 * p(.25) + .65 * pulso(seg, a.t + .25, .4)); break;
   case 'gira': e.giro += p(1.2, 'golpe') * Math.PI * 2; break;
   case 'separa': e.separa = p(.8, 'salidaExpo'); break;
   case 'une': e.separa *= 1 - p(.5, 'golpe'); break;
   case 'crece': e.escala *= 1 + .15 * p(.5, 'rebote'); break;
   case 'encoge': e.escala *= 1 - .4 * p(.5, 'salida'); break;
   case 'sacude': {const k = 1 - clamp01((seg - a.t) / .7); e.dx += Math.sin((seg - a.t) * 55) * .07 * k; e.giro += Math.sin((seg - a.t) * 47) * .08 * k; break;}
   case 'chispas': e.chispas = clamp01((seg - a.t) / 1.1); break;
   case 'estalla': e.roto = clamp01((seg - a.t) / 1.4); e.escala *= seg - a.t < .06 ? 1.08 : 0; break;
   case 'sale': e.escala *= 1 - p(.4, 'entrada'); break;
  }
 }
 return e;
}

export function EscenaDelPlan({plan, escena, seg}: {plan: any; escena: any; seg: number}) {
 const {size} = useThree();
 const vertical = size.height > size.width;
 const personaje = !!escena.characterPlan;
 const {piezas, conexiones, marco} = useMemo(() => {
  const dichas = palabrasDichas(escena, escena.palabras);
  const lista = plan.piezas.map((p: any, i: number) => ({
   ...p, color: p.color || PALETA[i % PALETA.length], entra: p.en === undefined ? 0 : cuando(dichas, p.en) ?? 0,
   acciones: (plan.acciones || []).filter((a: any) => a.pieza === p.id).map((a: any) => ({...a, t: cuando(dichas, a.en) ?? Infinity})).sort((a: any, b: any) => a.t - b.t)
  })).map((p: any) => ({...p, sale: seVa(p.acciones)}));
  const de = (id: string) => lista.find((p: any) => p.id === id);
  return {
   piezas: lista,
   conexiones: lista.flatMap((p: any) => p.acciones.filter((a: any) => a.hace === 'conecta').map((a: any) => ({...a, de: p, a: de(a.hacia)}))).filter((c: any) => c.a).map((c: any) => ({...c, fin: Math.min(c.de.sale, c.a.sale, c.t + 2.6)})),
   marco: marcoDe(vertical, personaje)
  };
 }, [plan, escena.palabras, vertical, personaje]);

 const lugares: Record<string, {x: number; y: number; k: number}> = lugaresEn(piezas, seg, vertical, personaje);
 const nada = {x: 0, y: 0, k: 1};

 return <group>
  <group name="focal"><Marco medidas={[marco.ancho, marco.alto, .3]} posicion={[0, marco.y, 0]}/></group>
  {piezas.map((p: any, i: number) => {
   const Pieza = (PIEZA as any)[p.tipo];
   const e = estadoDe(p.acciones, p.entra, seg, i);
   const presente = clamp01((seg - p.entra) / .5);
   const visible = e.escala > .02;
   const l = lugares[p.id] || nada;
   return <group key={p.id} name={p.id} position={[l.x, l.y, 0]} scale={l.k}>
    {visible ? <group position={[e.dx, e.dy, 0]} rotation={[.08, e.giro, 0]} scale={e.escala}>
     <Pieza {...p} seg={seg} desde={p.entra} separa={e.separa} luz={e.luz}/>
    </group> : null}
    {e.roto >= 0 && e.roto < 1 ? <Fragmentos progreso={e.roto} color={p.color} semilla={i + 3}/> : null}
    {e.chispas >= 0 && e.chispas < 1 ? <Chispas progreso={e.chispas} semilla={i + 1} cantidad={70} alcance={.9} tam={.014}/> : null}
    {p.etiqueta && visible && seg >= p.entra ? <Etiqueta3D name={`rotulo-${p.id}`} texto={p.etiqueta} posicion={[0, .68, .2]} progreso={presente || 1} alto={.13} acento={p.color}/> : null}
   </group>;
  })}
  {conexiones.map((c: any, i: number) => {
   if (seg < c.t || seg >= c.fin) return null;
   const a = lugares[c.de.id] || nada, b = lugares[c.a.id] || nada;
   return <FlujoParticulas key={i} name={`flujo-${i}`} seg={seg - c.t} aparicion={Math.min(tramo(seg, c.t, .4), 1 - tramo(seg, c.fin - .4, .4))} color={c.de.color} cantidad={26} velocidad={.55} radio={.022}
   puntos={[[a.x, a.y, .3], [(a.x + b.x) / 2, (a.y + b.y) / 2, .6], [b.x, b.y, .3]] as any}/>;
  })}
 </group>;
}
