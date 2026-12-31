// TRAMA's own 3D pieces for the explainer. Each one is about one unit tall, centred on the origin, and receives:
//   seg: second of the scene · desde: second it came in · separa: 0..1 how far it is taken apart · luz: 0..1 how lit it is
import React, {Suspense, useLayoutEffect, useMemo, useRef} from 'react';
import {useLoader} from '@react-three/fiber';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {azar, clamp01, tramo} from '../coreografia';

export const PALETA = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6'];
type P3 = [number, number, number];
type Comun = {seg: number; desde: number; separa: number; luz: number; color: string; texto?: string};

const FISICA: Record<string, any> = {
 plastico: {roughness: .42, metalness: .05}, metal: {roughness: .24, metalness: .88}, madera: {roughness: .72, metalness: 0},
 piedra: {roughness: .92, metalness: 0}, tela: {roughness: 1, metalness: 0}, luz: {roughness: .3, metalness: 0},
 vidrio: {roughness: .06, metalness: .05, transparent: true, opacity: .62}
};
/** The studio light washes colours out; a deeper base brings back the one that was asked for. */
const hondo = (color: string) => new THREE.Color(color).multiplyScalar(.62);
const Material = ({color, tipo = 'plastico', luz = 0}: {color: string; tipo?: string; luz?: number}) =>
 <meshStandardMaterial color={tipo === 'luz' ? color : hondo(color)} {...FISICA[tipo]} emissive={color} emissiveIntensity={tipo === 'luz' ? 1 + luz : luz * .45}/>;

/** Bevelled box: the bevel catches the light, which is what makes an edge look real. */
function Caja({medidas, pos = [0, 0, 0], rot = [0, 0, 0], color, tipo, luz, bisel = .03}: {medidas: P3; pos?: P3; rot?: P3; color: string; tipo?: string; luz?: number; bisel?: number}) {
 const forma = useMemo(() => new RoundedBoxGeometry(...medidas, 3, Math.min(bisel, Math.min(...medidas) * .45)), [medidas.join(), bisel]);
 return <mesh geometry={forma} position={pos} rotation={rot} castShadow receiveShadow><Material color={color} tipo={tipo} luz={luz}/></mesh>;
}
const Cilindro = ({radio, alto, pos = [0, 0, 0], rot = [0, 0, 0], color, tipo, luz}: {radio: number; alto: number; pos?: P3; rot?: P3; color: string; tipo?: string; luz?: number}) =>
 <mesh position={pos} rotation={rot} castShadow receiveShadow><cylinderGeometry args={[radio, radio, alto, 40]}/><Material color={color} tipo={tipo} luz={luz}/></mesh>;

/** Flat drawing used as the face of a piece. */
function useLamina(ancho: number, alto: number, pintar: (c: CanvasRenderingContext2D) => void, clave: string) {
 return useMemo(() => {
  const lienzo = document.createElement('canvas'); lienzo.width = ancho; lienzo.height = alto;
  pintar(lienzo.getContext('2d')!);
  const t = new THREE.CanvasTexture(lienzo); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
 }, [ancho, alto, clave]);
}
/** Largest size at which the text fits in the width. */
function ajustar(c: CanvasRenderingContext2D, texto: string, ancho: number, tam: number, peso = 800) {
 do {c.font = `${peso} ${tam}px Inter, Arial, sans-serif`; tam -= 2;} while (c.measureText(texto).width > ancho && tam > 12);
}
const Rotulo = ({texto, medidas, pos, rot, color = '#ffffff'}: {texto: string; medidas: [number, number]; pos: P3; rot?: P3; color?: string}) => {
 const w = 512, h = Math.round(512 * medidas[1] / medidas[0]);
 const lamina = useLamina(w, h, (c) => {ajustar(c, texto, w * .92, h * .8); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(texto, w / 2, h / 2);}, texto + color);
 return <mesh position={pos} rotation={rot}><planeGeometry args={medidas}/><meshBasicMaterial map={lamina} transparent toneMapped={false}/></mesh>;
};

/** Project picture, fitted inside the face without stretching it. */
function Foto({archivo, medidas, pos}: {archivo: string; medidas: [number, number]; pos: P3}) {
 const mapa = useLoader(THREE.TextureLoader, staticFile(`assets/${archivo}`));
 mapa.colorSpace = THREE.SRGBColorSpace;
 const {width, height} = mapa.image as any, k = Math.min(medidas[0] / width, medidas[1] / height);
 return <mesh position={pos}><planeGeometry args={[width * k, height * k]}/><meshBasicMaterial map={mapa} transparent toneMapped={false}/></mesh>;
}

/** Lines of text that write themselves in, one after another. */
function Lineas({lineas, medidas, pos, tinta, acento, p}: {lineas: string[]; medidas: [number, number]; pos: P3; tinta: string; acento: string; p: number}) {
 const alto = medidas[1] / lineas.length;
 return <>{lineas.map((linea, i) => {
  const visto = clamp01(p * lineas.length - i);
  return visto > 0 ? <group key={i} position={[pos[0] - (1 - visto) * .08, pos[1] + medidas[1] / 2 - alto * (i + .5), pos[2]]}>
   <Rotulo texto={linea} medidas={[medidas[0], Math.min(alto * .8, .2)]} pos={[0, 0, 0]} color={i ? tinta : acento}/>
  </group> : null;
 })}</>;
}

function Pantalla({seg, desde, separa, luz, color, lineas, imagen}: Comun & {lineas?: string[]; imagen?: string}) {
 return <group>
  <Caja medidas={[1.16, .74, .05]} pos={[0, .1, -separa * .25]} color="#20242c" tipo="metal"/>
  <Caja medidas={[1.08, .66, .03]} pos={[0, .1, .022 + separa * .12]} color={imagen ? '#f4f6fa' : '#0b1220'} luz={luz * .3} bisel={.012}/>
  {imagen ? <Suspense fallback={null}><Foto archivo={imagen} medidas={[.96, .54]} pos={[0, .1, .042 + separa * .25]}/></Suspense>
   : <Lineas lineas={lineas!} medidas={[.94, .54]} pos={[0, .1, .042 + separa * .25]} tinta="#e8edf6" acento={color} p={tramo(seg, desde + .2, 1.4, 'lineal')}/>}
  <Caja medidas={[1.08, .018, .012]} pos={[0, -.215, .045 + separa * .12]} color={color} tipo="luz" luz={luz} bisel={.004}/>
  <Caja medidas={[.1, .2, .05]} pos={[0, -.35 - separa * .06, -.03]} color="#3a404b" tipo="metal"/>
  <Caja medidas={[.42, .035, .24]} pos={[0, -.46 - separa * .12, 0]} color="#2a2f38" tipo="metal" bisel={.015}/>
  {[-.5, .5].flatMap((x) => [-.2, .4].map((y) => <Cilindro key={`${x}${y}`} radio={.012} alto={.02} pos={[x * 1.09, y, .03]} rot={[Math.PI / 2, 0, 0]} color="#8b93a1" tipo="metal"/>))}
 </group>;
}

function Documento({seg, desde, separa, luz, color, lineas, imagen}: Comun & {lineas?: string[]; imagen?: string}) {
 return <group rotation={[0, 0, .03]}>
  {[2, 1].map((i) => <Caja key={i} medidas={[.78, 1.04, .012]} pos={[i * .03 + separa * i * .2, -i * .02, -i * .03 - separa * i * .1]} rot={[0, 0, -i * .035]} color="#dfe3ea" bisel={.005}/>)}
  <Caja medidas={[.78, 1.04, .014]} color="#ffffff" luz={luz * .25} bisel={.006}/>
  <Caja medidas={[.78, .1, .02]} pos={[0, .47, .002]} color={color} luz={luz} bisel={.006}/>
  {imagen ? <Suspense fallback={null}><Foto archivo={imagen} medidas={[.66, .5]} pos={[0, .1, .012]}/></Suspense>
   : <Lineas lineas={lineas!} medidas={[.66, .52]} pos={[0, .1, .012]} tinta="#273142" acento="#0f172a" p={tramo(seg, desde + .2, 1.4, 'lineal')}/>}
  {[0, 1, 2, 3].map((i) => <Caja key={i} medidas={[i === 3 ? .34 : .62, .018, .006]} pos={[i === 3 ? -.14 : 0, -.25 - i * .06, .01]} color="#c3cad6" bisel={.002}/>)}
 </group>;
}

function Barras({seg, desde, separa, luz, color, datos}: Comun & {datos: {nombre: string; valor: number}[]}) {
 const mayor = Math.max(...datos.map((d) => d.valor), 1e-9), paso = 1.1 / datos.length, ancho = paso * .66;
 return <group>
  {datos.map((d, i) => {
   const alto = Math.max(.02, .8 * d.valor / mayor * tramo(seg, desde + .15 + i * .16, .7, 'rebote'));
   const x = (i - (datos.length - 1) / 2) * paso * (1 + separa * .25), destaca = d.valor === mayor;
   return <group key={i} position={[x, -.38, 0]}>
    <Caja medidas={[ancho * 1.12, .03, .32]} color="#39414e" tipo="metal" bisel={.01}/>
    <group position={[0, .015 + alto / 2, 0]} scale={[1, alto, 1]}><Caja medidas={[ancho, 1, .26]} color={destaca ? color : '#94a3b8'} luz={destaca ? luz + .12 : 0} bisel={.012}/></group>
    <Rotulo texto={d.nombre} medidas={[paso * .96, .1]} pos={[0, -.09, .17]} color="#ffffff"/>
    <Caja medidas={[paso * .98, .11, .02]} pos={[0, -.09, .15]} color="#1b212b" bisel={.008}/>
   </group>;
  })}
 </group>;
}

/** Thin bar between two points. */
function Union({a, b, color, grosor = .008, luz = 0}: {a: THREE.Vector3; b: THREE.Vector3; color: string; grosor?: number; luz?: number}) {
 const {pos, giro, largo} = useMemo(() => {
  const d = b.clone().sub(a);
  return {pos: a.clone().add(b).multiplyScalar(.5), largo: d.length(), giro: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())};
 }, [a, b]);
 return <mesh position={pos} quaternion={giro}><cylinderGeometry args={[grosor, grosor, largo, 8]}/><Material color={color} luz={luz}/></mesh>;
}

function Red({seg, separa, luz, color, nodos = 14}: Comun & {nodos?: number}) {
 const {puntos, uniones} = useMemo(() => {
  // Golden-angle spiral: evenly spread points on a sphere for any count.
  const puntos = Array.from({length: nodos}, (_, i) => {
   const y = 1 - 2 * (i + .5) / nodos, r = Math.sqrt(1 - y * y), g = i * 2.39996;
   return new THREE.Vector3(Math.cos(g) * r, y, Math.sin(g) * r).multiplyScalar(.36 + azar(i, 9) * .1);
  });
  const uniones = puntos.flatMap((p, i) => puntos.map((q, j) => ({i, j, d: p.distanceTo(q)})).filter((u) => u.j !== i).sort((a, b) => a.d - b.d).slice(0, 3).filter((u) => u.i < u.j));
  return {puntos, uniones};
 }, [nodos]);
 return <group scale={1 + separa * .35} rotation={[0, seg * .25, 0]}>
  <mesh castShadow><icosahedronGeometry args={[.13, 1]}/><Material color={color} tipo="metal" luz={.3 + luz}/></mesh>
  {uniones.map((u, k) => <Union key={k} a={puntos[u.i]} b={puntos[u.j]} color="#9fb4d1" luz={luz * .6}/>)}
  {puntos.map((p, i) => <group key={i}>
   <mesh position={p} castShadow><sphereGeometry args={[.036 + azar(i, 4) * .024, 20, 16]}/><Material color={i % 3 ? color : '#e2e8f0'} luz={Math.max(luz, Math.sin(seg * 3 - i) * .4)}/></mesh>
   {i % 3 ? null : <Union a={new THREE.Vector3()} b={p} color={color} grosor={.005} luz={luz}/>}
  </group>)}
 </group>;
}

function Chip({seg, separa, luz, color, texto = 'IA'}: Comun) {
 const pistas = useLamina(512, 512, (c) => {
  c.fillStyle = '#0d3b2e'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#2f9e74'; c.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
   const lado = i % 4, a = 40 + azar(i, 2) * 432, fin = 90 + azar(i, 3) * 70;
   c.save(); c.translate(256, 256); c.rotate(lado * Math.PI / 2); c.translate(-256, -256);
   c.beginPath(); c.moveTo(a, 0); c.lineTo(a, fin * .5); c.lineTo(a + (a < 256 ? 26 : -26), fin * .5 + 26); c.lineTo(a + (a < 256 ? 26 : -26), fin + 30); c.stroke();
   c.fillStyle = '#d6a84b'; c.beginPath(); c.arc(a, 14, 8, 0, 7); c.fill(); c.restore();
  }
 }, 'pistas');
 const s = separa * .3;
 // Tilted towards the viewer: a chip seen edge-on is only a line.
 return <group rotation={[1.05, 0, .12]}>
  <Caja medidas={[1, .05, 1]} pos={[0, -s, 0]} color="#14533f" bisel={.015}/>
  <mesh position={[0, .027 - s, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{parteDelObjeto: true}}><planeGeometry args={[.96, .96]}/><meshStandardMaterial map={pistas} color="#a8a8a8" roughness={.5}/></mesh>
  <Caja medidas={[.64, .05, .64]} pos={[0, .055, 0]} color="#2a2f3a" bisel={.014}/>
  <Caja medidas={[.4, .03, .4]} pos={[0, .095 + s * .5, 0]} color={color} luz={.25 + luz} bisel={.01}/>
  <Caja medidas={[.56, .05, .56]} pos={[0, .13 + s * 1.5, 0]} color="#b9c1cd" tipo="metal" luz={luz * .2} bisel={.018}/>
  <Rotulo texto={texto} medidas={[.46, .2]} pos={[0, .157 + s * 1.5, 0]} rot={[-Math.PI / 2, 0, 0]} color="#1b2230"/>
  {Array.from({length: 40}, (_, i) => {
   const lado = Math.floor(i / 10), k = (i % 10 - 4.5) * .09, g = lado * Math.PI / 2;
   return <group key={i} rotation={[0, g, 0]}><Caja medidas={[.03, .02, .11]} pos={[k, -s, .53]} color="#d9b15a" tipo="metal" luz={luz * .5 + Math.max(0, Math.sin(seg * 5 - i * .5)) * .25} bisel={.006}/></group>;
  })}
  {[-.4, .4].flatMap((x) => [-.4, .4].map((z) => <Cilindro key={`${x}${z}`} radio={.035} alto={.05} pos={[x, .05 - s, z]} color="#cfd6e0" tipo="metal"/>))}
 </group>;
}

function Servidor({seg, separa, luz, color}: Comun) {
 return <group rotation={[0, -.35, 0]}>
  {[-1, 1].map((l) => <Caja key={l} medidas={[.035, 1.1, .56]} pos={[l * (.33 + separa * .12), 0, 0]} color="#2b313c" tipo="metal" bisel={.012}/>)}
  {[-1, 1].map((l) => <Caja key={l} medidas={[.7, .035, .56]} pos={[0, l * .55, 0]} color="#2b313c" tipo="metal" bisel={.012}/>)}
  {Array.from({length: 7}, (_, i) => {
   const z = .02 + separa * (i % 2 ? .3 : .12);
   return <group key={i} position={[0, .44 - i * .146, z]}>
    <Caja medidas={[.61, .122, .5]} color={i % 3 === 1 ? '#3b4453' : '#474f5e'} tipo="metal" bisel={.01}/>
    {Array.from({length: 7}, (_, k) => <Caja key={k} medidas={[.026, .07, .01]} pos={[-.24 + k * .05, 0, .253]} color="#12161d" bisel={.003}/>)}
    {[0, 1, 2].map((k) => <mesh key={k} position={[.15 + k * .05, .018, .256]}><sphereGeometry args={[.013, 12, 10]}/><Material color={k === 2 ? '#34d399' : color} tipo="luz" luz={luz * 2 + (Math.sin(seg * (6 + k) + i * 2.3 + k) > 0 ? 1.4 : -1)}/></mesh>)}
    <Caja medidas={[.13, .012, .012]} pos={[.2, -.03, .256]} color="#a8b1bf" tipo="metal" bisel={.004}/>
   </group>;
  })}
 </group>;
}

function Globo({seg, separa, luz, color}: Comun) {
 const mapa = useLamina(1024, 512, (c) => {
  const mar = c.createLinearGradient(0, 0, 0, 512); mar.addColorStop(0, '#1d5fa8'); mar.addColorStop(.5, '#1b74c5'); mar.addColorStop(1, '#174f8c');
  c.fillStyle = mar; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#4c9f5b';
  // Simplified coastlines as [longitude, latitude]; enough to recognise the continents at phone size.
  const tierras = [
   [[-165, 65], [-130, 70], [-95, 72], [-62, 58], [-55, 50], [-75, 40], [-81, 26], [-97, 26], [-97, 18], [-84, 10], [-105, 20], [-122, 36], [-130, 55]],
   [[-80, 8], [-60, 9], [-35, -7], [-40, -22], [-58, -36], [-68, -54], [-74, -45], [-71, -18], [-81, -5]],
   [[-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -12], [33, -27], [19, -35], [12, -16], [8, 4], [-8, 5]],
   [[-10, 37], [-2, 48], [8, 57], [22, 70], [60, 70], [100, 77], [140, 73], [178, 67], [160, 58], [140, 50], [127, 38], [121, 30], [108, 18], [104, 2], [97, 17], [88, 22], [78, 8], [70, 22], [57, 26], [45, 13], [36, 33], [26, 38], [12, 42]],
   [[114, -22], [131, -12], [143, -12], [153, -27], [148, -38], [135, -34], [116, -34]], [[-50, 60], [-22, 70], [-30, 82], [-60, 80]]
  ];
  for (const t of tierras) {c.beginPath(); t.forEach(([lon, lat], i) => (i ? c.lineTo : c.moveTo).call(c, (lon + 180) / 360 * 1024, (90 - lat) / 180 * 512)); c.closePath(); c.fill();}
  c.fillStyle = '#eef5fb'; c.fillRect(0, 484, 1024, 28); c.fillRect(0, 0, 1024, 12);
 }, 'tierra');
 const puntos = useMemo(() => [[-3, 40], [-99, 19], [-74, 40], [-58, -34], [116, 40], [77, 28], [28, -26], [139, 35]].map(([lon, lat]) => {
  const f = (90 - lat) * Math.PI / 180, l = (lon + 180) * Math.PI / 180;
  return new THREE.Vector3(-Math.cos(l) * Math.sin(f), Math.cos(f), Math.sin(l) * Math.sin(f)).multiplyScalar(.455);
 }), []);
 return <group rotation={[.15, 0, .2]}>
  <group rotation={[0, seg * .35 - 1.2, 0]}>
   <mesh castShadow><sphereGeometry args={[.45, 64, 48]}/><meshStandardMaterial map={mapa} color="#a8a8a8" roughness={.6} emissive={color} emissiveIntensity={luz * .3}/></mesh>
   {puntos.map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[.016 + luz * .012, 12, 10]}/><Material color="#ffe08a" tipo="luz" luz={luz * 2 + Math.sin(seg * 4 + i) * .6}/></mesh>)}
  </group>
  {[0, 1, 2].map((i) => <mesh key={i} rotation={[Math.PI / 2 + i * .5 - .5, i * .6, 0]} scale={1 + separa * (.15 + i * .1)}><torusGeometry args={[.53 + i * .025, .0045, 8, 96]}/><Material color={color} tipo="luz" luz={luz}/></mesh>)}
 </group>;
}

function Cerebro({seg, separa, luz, color}: Comun) {
 const forma = useMemo(() => {
  const g = new THREE.SphereGeometry(.42, 96, 72), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
   v.fromBufferAttribute(p, i);
   const u = v.clone().normalize();
   // Folds: bands bent by a slower wave, so the grooves wander instead of running straight.
   const curva = Math.sin(u.y * 5 + Math.sin(u.z * 6) * 1.4) * 1.8 + Math.cos(u.z * 4 + u.x * 3);
   const surco = Math.abs(Math.sin(u.z * 9 + curva + Math.sin(u.y * 11) * .7));
   v.multiplyScalar(.93 + .1 * Math.pow(surco, .55));
   if (v.y < 0) v.y *= .72;
   v.set(Math.max(0, v.x) * .82, v.y * .86, v.z * 1.12);
   p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
 }, []);
 return <group rotation={[0, -.75, 0]}>
  {[1, -1].map((l) => <group key={l} position={[l * (.012 + separa * .26), .06, 0]} scale={[l, 1, 1]}>
   <mesh geometry={forma} castShadow><meshStandardMaterial color="#c4626f" roughness={.5} side={THREE.DoubleSide} emissive={color} emissiveIntensity={luz * .5}/></mesh>
   <mesh position={[.13, -.27, -.27]} scale={[1, .72, .9]} castShadow><sphereGeometry args={[.16, 32, 24]}/><Material color="#c9707f" luz={luz * .3}/></mesh>
   {Array.from({length: 9}, (_, i) => {
    const y = .05 + azar(i, 2) * .28, z = (azar(i, 3) - .5) * .7;
    return <mesh key={i} position={[.36 * Math.sqrt(Math.max(.05, 1 - (y / .38) ** 2 - (z / .5) ** 2)), y, z]}><sphereGeometry args={[.017, 12, 10]}/><Material color={color} tipo="luz" luz={luz * 2 + Math.sin(seg * 5 + i * 2 + l) * 1.2}/></mesh>;
   })}
  </group>)}
  <Cilindro radio={.06} alto={.3} pos={[0, -.36 - separa * .1, -.13]} rot={[-.25, 0, 0]} color="#d58491"/>
 </group>;
}

function Rueda({radio, dientes, giro, pos, color, luz, tipo = 'metal'}: {radio: number; dientes: number; giro: number; pos: P3; color: string; luz: number; tipo?: string}) {
 const forma = useMemo(() => {
  const s = new THREE.Shape(), paso = Math.PI * 2 / dientes, hondo = .075;
  for (let i = 0; i < dientes; i++) [[0, radio - hondo], [.28, radio - hondo], [.38, radio], [.72, radio], [.82, radio - hondo]].forEach(([f, r], k) => {
   const a = (i + f) * paso; (i || k ? s.lineTo : s.moveTo).call(s, Math.cos(a) * r, Math.sin(a) * r);
  });
  s.closePath();
  for (let i = 0; i < 5; i++) {const a = i * Math.PI * .4; s.holes.push(new THREE.Path().absarc(Math.cos(a) * radio * .52, Math.sin(a) * radio * .52, radio * .15, 0, Math.PI * 2, true) as any);}
  return new THREE.ExtrudeGeometry(s, {depth: .1, bevelEnabled: true, bevelSize: .01, bevelThickness: .012, bevelSegments: 2, curveSegments: 20}).translate(0, 0, -.05);
 }, [radio, dientes]);
 return <group position={pos} rotation={[0, 0, giro]}>
  <mesh geometry={forma} castShadow receiveShadow><Material color={color} tipo={tipo} luz={luz}/></mesh>
  <Cilindro radio={radio * .2} alto={.2} rot={[Math.PI / 2, 0, 0]} color="#e2e8f0" tipo="metal"/>
  <Cilindro radio={radio * .09} alto={.23} rot={[Math.PI / 2, 0, 0]} color="#475569" tipo="metal"/>
 </group>;
}
function Engranaje({seg, separa, luz, color}: Comun) {
 const g = seg * .9;
 return <group>
  <Rueda radio={.36} dientes={16} giro={g} pos={[-.17 - separa * .2, .12, 0]} color={color} luz={luz} tipo="plastico"/>
  <Rueda radio={.23} dientes={10} giro={-g * 1.6 + .16} pos={[.29 + separa * .2, -.2, separa * .2]} color="#a9b4c4" luz={luz * .3}/>
 </group>;
}

function Moneda({seg, desde, separa, luz, color, texto = '$'}: Comun) {
 const oro = color === PALETA[0] || !color ? '#e8b13a' : color;
 const Una = ({cara}: {cara?: boolean}) => <>
  <Cilindro radio={.27} alto={.055} color={oro} tipo="metal" luz={luz * .4}/>
  <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, .028, 0]}><torusGeometry args={[.24, .012, 10, 48]}/><Material color={oro} tipo="metal" luz={luz * .5}/></mesh>
  {cara ? [1, -1].map((l) => <Rotulo key={l} texto={texto} medidas={[.34, .26]} pos={[0, l * .03, 0]} rot={[-l * Math.PI / 2, 0, 0]} color="#6b4708"/>) : null}
 </>;
 return <group>
  {Array.from({length: 7}, (_, i) => {
   const cae = tramo(seg, desde + i * .07, .4, 'entrada');
   return <group key={i} position={[(azar(i, 1) - .5) * .05 + .18, -.45 + i * (.06 + separa * .07) + (1 - cae) * .7, -.05]}><Una/></group>;
  })}
  <group position={[-.2, .12, .22]} rotation={[Math.PI / 2, 0, Math.sin(seg * 1.3) * .5]} scale={1.15}><Una cara/></group>
 </group>;
}

function Frasco({seg, separa, luz, color}: Comun) {
 const perfil = useMemo(() => [[0, -.46], [.36, -.46], [.4, -.42], [.39, -.36], [.13, .16], [.12, .4], [.16, .43], [.16, .46], [.13, .46]].map(([x, y]) => new THREE.Vector2(x, y)), []);
 const liquido = useMemo(() => [[0, -.44], [.34, -.44], [.37, -.41], [.36, -.36], [.24, -.1], [0, -.1]].map(([x, y]) => new THREE.Vector2(x, y)), []);
 return <group>
  <mesh castShadow><latheGeometry args={[liquido, 64]}/><Material color={color} luz={.25 + luz}/></mesh>
  <mesh renderOrder={2}><latheGeometry args={[perfil, 64]}/><meshPhysicalMaterial color="#e6f3ff" roughness={.05} transparent opacity={.28} side={THREE.DoubleSide} depthWrite={false}/></mesh>
  {[0, 1, 2, 3].map((i) => <mesh key={i} position={[0, -.32 + i * .1, .345 - i * .05]} rotation={[-.45, 0, 0]}><planeGeometry args={[.1, .008]}/><meshBasicMaterial color="#ffffff"/></mesh>)}
  {Array.from({length: 12}, (_, i) => {
   const u = (azar(i, 1) + seg * (.25 + azar(i, 2) * .3)) % 1, r = .2 * (1 - u) * azar(i, 3);
   return <mesh key={i} position={[Math.cos(i * 2.4) * r, -.4 + u * (.3 + (luz + separa) * .5), Math.sin(i * 2.4) * r]}><sphereGeometry args={[.012 + azar(i, 4) * .014, 14, 10]}/><Material color="#ffffff" tipo="luz"/></mesh>;
  })}
  <Cilindro radio={.115} alto={.13} pos={[0, .47 + separa * .25, 0]} color="#8a5a3b" tipo="madera"/>
 </group>;
}

function Bateria({seg, desde, separa, luz, color, nivel = .8}: Comun & {nivel?: number}) {
 const lleno = nivel * tramo(seg, desde + .2, 1.1), tinta = nivel <= .25 ? '#ef4444' : color;
 return <group>
  <Cilindro radio={.29} alto={.06} pos={[0, -.45 - separa * .1, 0]} color="#3b424e" tipo="metal"/>
  {[0, 1, 2, 3, 4].map((i) => {
   const on = clamp01(lleno * 5 - i);
   return <Cilindro key={i} radio={.23} alto={.13} pos={[0, -.34 + i * (.155 + separa * .06), 0]} color={on > .02 ? tinta : '#39414e'} luz={on * (.35 + luz)}/>;
  })}
  <mesh renderOrder={2} position={[0, -.03 + separa * .1, 0]}><cylinderGeometry args={[.28, .28, .82, 48, 1, true]}/><meshPhysicalMaterial color="#dbeafe" transparent opacity={.24 * (1 - separa * .7)} roughness={.05} side={THREE.DoubleSide} depthWrite={false}/></mesh>
  <Cilindro radio={.29} alto={.06} pos={[0, .4 + separa * .4, 0]} color="#3b424e" tipo="metal"/>
  <Cilindro radio={.1} alto={.07} pos={[0, .465 + separa * .4, 0]} color="#d5dbe4" tipo="metal"/>
 </group>;
}

const ASPECTO: Record<string, (m: number[]) => THREE.BufferGeometry> = {
 caja: ([x, y, z]) => new RoundedBoxGeometry(x, y, z, 3, Math.min(x, y, z) * .12),
 cilindro: ([r, h]) => new THREE.CylinderGeometry(r, r, h, 40),
 cono: ([r, h]) => new THREE.ConeGeometry(r, h, 40),
 esfera: ([r]) => new THREE.SphereGeometry(r, 40, 28),
 capsula: ([r, l]) => new THREE.CapsuleGeometry(r, l, 10, 28),
 toro: ([r, g]) => new THREE.TorusGeometry(r, g, 18, 56)
};
/** Any object, described with basic shapes in whatever units: it is centred and brought to the size of the rest. */
function Objeto({separa, luz, color, partes}: Comun & {partes: any[]}) {
 const {formas, k, centro} = useMemo(() => {
  const caja = new THREE.Box3();
  const formas = partes.map((p) => {
   const g = ASPECTO[p.forma](p.medidas), pos = new THREE.Vector3(...((p.pos || [0, 0, 0]) as P3));
   const rot = new THREE.Euler(...((p.rot || [0, 0, 0]).map((v: number) => v * Math.PI / 180) as P3));
   g.computeBoundingBox();
   caja.union(g.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1))));
   return {g, pos, rot, p};
  });
  const t = caja.getSize(new THREE.Vector3());
  return {formas, k: 1 / Math.max(t.x, t.y, t.z * .8, 1e-6), centro: caja.getCenter(new THREE.Vector3())};
 }, [partes]);
 // Taken apart it opens in place: it must still fit between its neighbours.
 return <group rotation={[.1, -.5, 0]} scale={k / (1 + separa * .5)}>
  {formas.map(({g, pos, rot, p}, i) => {
   const d = pos.clone().sub(centro);
   return <mesh key={i} geometry={g} position={d.multiplyScalar(1 + separa * .7)} rotation={rot} castShadow receiveShadow userData={{parteDelObjeto: true}}><Material color={p.color || color} tipo={p.material} luz={luz * .6}/></mesh>;
  })}
 </group>;
}

export const PIEZA = {pantalla: Pantalla, documento: Documento, barras: Barras, red: Red, chip: Chip, servidor: Servidor, globo: Globo, cerebro: Cerebro, engranaje: Engranaje, moneda: Moneda, frasco: Frasco, bateria: Bateria, objeto: Objeto};
