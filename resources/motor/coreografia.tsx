// Coreografía 3D determinista para TRAMA Studio (Remotion + React Three Fiber).
// Todo es función del tiempo de la escena (segundos = frame / fps): nada de Math.random, relojes ni useFrame acumulativo.
// Se copia a <proyecto>/src/coreografia.tsx. Importa desde Escenarios.tsx: import {...} from './coreografia';
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';

// ─────────────────────────────── Tiempo y curvas ───────────────────────────────
export const curvas = {
 lineal: (t: number) => t,
 suave: (t: number) => t * t * (3 - 2 * t),
 entrada: (t: number) => t * t * t,
 salida: (t: number) => 1 - Math.pow(1 - t, 3),
 salidaExpo: (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
 rebote: (t: number) => {const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);},
 elastico: (t: number) => (t <= 0 || t >= 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
 golpe: (t: number) => (t < .5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2),
};
export type Curva = keyof typeof curvas;
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;

/** Progreso 0→1 de un tramo que empieza en `inicio` segundos y dura `dur` segundos. */
export function tramo(seg: number, inicio: number, dur: number, curva: Curva = 'suave') {
 return curvas[curva](clamp01((seg - inicio) / Math.max(1e-4, dur)));
}

/** Interpola un valor entre claves [segundo, valor, curva?]. Antes de la primera y después de la última se mantiene. */
export function claves(seg: number, lista: Array<[number, number, Curva?]>) {
 if (!lista.length) return 0;
 if (seg <= lista[0][0]) return lista[0][1];
 for (let i = 1; i < lista.length; i++) {
  const [t1, v1, c] = lista[i];
  const [t0, v0] = lista[i - 1];
  if (seg <= t1) return mezcla(v0, v1, curvas[c || 'suave'](clamp01((seg - t0) / Math.max(1e-4, t1 - t0))));
 }
 return lista[lista.length - 1][1];
}

/** Varias pistas a la vez: anim(seg, {rotY:[[0,0],[1,Math.PI,'rebote']], y:[[0,0],[.5,.3]]}). */
export function anim<T extends string>(seg: number, pistas: Record<T, Array<[number, number, Curva?]>>) {
 const out = {} as Record<T, number>;
 for (const k in pistas) out[k] = claves(seg, pistas[k]);
 return out;
}

/** Pseudo-aleatorio estable 0..1 para el índice i (misma entrada → mismo valor en todos los cuadros). */
export function azar(i: number, sal = 0) {
 const x = Math.sin(i * 127.1 + sal * 311.7) * 43758.5453123;
 return x - Math.floor(x);
}

// ─────────────────────────── Sincronía con la locución ───────────────────────────
type Palabra = {text: string; t: number; fin: number};
const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]/g, '');

/** Segundo (relativo a la escena) en que se dice `palabra`. Coincide por prefijo, sin tildes. `n` = ocurrencia. */
export function momento(scene: any, palabra: string, defecto = 0, n = 0) {
 const lista: Palabra[] = scene?.palabras || [];
 const buscada = normal(palabra);
 const hits = lista.filter(p => normal(p.text).startsWith(buscada));
 return hits[n]?.t ?? defecto;
}

/** Inicio de cada palabra de la escena: úsalo para repartir golpes de animación al ritmo de la voz. */
export function golpes(scene: any): number[] {
 return (scene?.palabras || []).map((p: Palabra) => p.t);
}

// ─────────────────────────────── Piezas animadas ───────────────────────────────

/** Separa sus hijos a lo largo de `eje` (vista explosionada / capas). progreso 0 = ensamblado, 1 = separado. */
export function Explosionado({name, progreso, eje = [0, 1, 0], separacion = 0.25, escalonado = 0.12, centrado = true, children}: {
 name?: string; progreso: number; eje?: [number, number, number]; separacion?: number; escalonado?: number; centrado?: boolean; children: React.ReactNode;
}) {
 const hijos = React.Children.toArray(children);
 const n = hijos.length;
 const dir = new THREE.Vector3(...eje).normalize();
 return <group name={name}>{hijos.map((hijo, i) => {
  const orden = centrado ? i - (n - 1) / 2 : i;
  const local = curvas.salida(clamp01((progreso - Math.abs(orden) * escalonado / Math.max(1, n)) / Math.max(.2, 1 - escalonado)));
  const d = orden * separacion * local;
  return <group key={i} name={name ? `${name}-capa-${i}` : undefined} position={[dir.x * d, dir.y * d, dir.z * d]}>{hijo}</group>;
 })}</group>;
}

/** Tornillo con cabeza ranurada y rosca. progreso 0→0.55 se desenrosca (gira y sube), 0.55→1 sale volando girando. */
export function Tornillo({name, posicion = [0, 0, 0], progreso = 0, largo = 0.07, radio = 0.012, color = '#9aa0a8', semilla = 0, orientacion = [0, 1, 0]}: {
 name?: string; posicion?: [number, number, number]; progreso?: number; largo?: number; radio?: number; color?: string; semilla?: number; orientacion?: [number, number, number];
}) {
 const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...orientacion).normalize()), [orientacion[0], orientacion[1], orientacion[2]]);
 const rosca = useMemo(() => {
  const pts: THREE.Vector3[] = [];
  const vueltas = 7;
  for (let i = 0; i <= vueltas * 24; i++) {const a = i / 24 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * radio * .78, -largo * (i / (vueltas * 24)), Math.sin(a) * radio * .78));}
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), vueltas * 24, radio * .16, 6, false);
 }, [largo, radio]);
 const des = curvas.salida(clamp01(progreso / .55));
 const vuelo = curvas.entrada(clamp01((progreso - .55) / .45));
 const lado = azar(semilla, 3) * Math.PI * 2;
 const giro = des * Math.PI * 2 * 3 + vuelo * (6 + azar(semilla, 5) * 6);
 const y = des * largo * 1.05 + vuelo * (0.35 + azar(semilla, 7) * .3);
 const x = Math.cos(lado) * vuelo * (0.4 + azar(semilla, 9) * .4);
 const z = Math.sin(lado) * vuelo * (0.4 + azar(semilla, 11) * .4);
 const metal = {color, metalness: 1, roughness: .32};
 return <group position={posicion} quaternion={q}>
  <group name={name} position={[x, y, z]} rotation={[vuelo * (2 + azar(semilla, 13) * 3), giro, vuelo * (1 + azar(semilla, 15) * 2)]}>
   <mesh castShadow position={[0, radio * .35, 0]}><cylinderGeometry args={[radio * 1.9, radio * 2, radio * .7, 28]}/><meshStandardMaterial {...metal}/></mesh>
   <mesh position={[0, radio * .72, 0]}><boxGeometry args={[radio * 3.2, radio * .25, radio * .5]}/><meshStandardMaterial color="#3b3f45" metalness={.8} roughness={.5}/></mesh>
   <mesh castShadow position={[0, -largo / 2, 0]}><cylinderGeometry args={[radio * .72, radio * .6, largo, 18]}/><meshStandardMaterial {...metal}/></mesh>
   <mesh geometry={rosca}><meshStandardMaterial {...metal}/></mesh>
  </group>
 </group>;
}

type Esquirla = {geo: THREE.ExtrudeGeometry; c: THREE.Vector2; seed: number};
function cortar(poligono: THREE.Vector2[], p: THREE.Vector2, dir: THREE.Vector2) {
 const n = new THREE.Vector2(-dir.y, dir.x);
 const a: THREE.Vector2[] = [], b: THREE.Vector2[] = [];
 for (let i = 0; i < poligono.length; i++) {
  const v = poligono[i], w = poligono[(i + 1) % poligono.length];
  const dv = v.clone().sub(p).dot(n), dw = w.clone().sub(p).dot(n);
  (dv >= 0 ? a : b).push(v);
  if ((dv >= 0) !== (dw >= 0)) {const t = dv / (dv - dw); const x = v.clone().lerp(w, t); a.push(x); b.push(x.clone());}
 }
 return [a, b].filter(q => q.length >= 3);
}
const area = (q: THREE.Vector2[]) => Math.abs(q.reduce((s, v, i) => {const w = q[(i + 1) % q.length]; return s + v.x * w.y - w.x * v.y;}, 0) / 2);

/**
 * Losa que se rompe en esquirlas (tapa, pantalla, vidrio, chip). Determinista por `semilla`.
 * progreso: 0 intacta · 0→0.18 aparecen grietas incandescentes · 0.18→1 las esquirlas salen despedidas desde `impacto` girando.
 * La losa está en el plano XZ (acostada), centrada en el origen, con su cara superior en y = grosor.
 */
export function Fractura({name = 'fractura', ancho = 1.6, fondo = 1.1, grosor = 0.04, piezas = 26, semilla = 1, progreso = 0, impacto = [0, 0], fuerza = 1,
 color = '#c9ccd1', metalness = .9, roughness = .35, colorGrieta = '#ff7a1a', luzInterior = true}: {
 name?: string; ancho?: number; fondo?: number; grosor?: number; piezas?: number; semilla?: number; progreso?: number; impacto?: [number, number]; fuerza?: number;
 color?: string; metalness?: number; roughness?: number; colorGrieta?: string; luzInterior?: boolean;
}) {
 const esquirlas = useMemo<Esquirla[]>(() => {
  let polys: THREE.Vector2[][] = [[new THREE.Vector2(-ancho / 2, -fondo / 2), new THREE.Vector2(ancho / 2, -fondo / 2), new THREE.Vector2(ancho / 2, fondo / 2), new THREE.Vector2(-ancho / 2, fondo / 2)]];
  const imp = new THREE.Vector2(impacto[0], impacto[1]);
  let k = 0;
  while (polys.length < piezas && k < piezas * 6) {
   k++;
   polys.sort((a, b) => area(b) - area(a));
   const q = polys.shift()!;
   const c = q.reduce((s, v) => s.add(v), new THREE.Vector2()).divideScalar(q.length);
   // Cortes que tienden a pasar cerca del impacto: grietas radiales + anulares.
   const haciaImpacto = c.clone().sub(imp);
   const ang = azar(k, semilla) < .6 ? Math.atan2(haciaImpacto.y, haciaImpacto.x) + (azar(k, semilla + 1) - .5) * .7 : azar(k, semilla + 2) * Math.PI;
   const punto = c.clone().add(new THREE.Vector2((azar(k, semilla + 3) - .5) * .2, (azar(k, semilla + 4) - .5) * .2));
   const partes = cortar(q, punto, new THREE.Vector2(Math.cos(ang), Math.sin(ang)));
   if (partes.length === 2 && partes.every(p => area(p) > ancho * fondo * .004)) polys.push(...partes); else polys.push(q);
  }
  return polys.map((q, i) => {
   const c = q.reduce((s, v) => s.add(v), new THREE.Vector2()).divideScalar(q.length);
   const shape = new THREE.Shape(q.map(v => v.clone().sub(c).multiplyScalar(.985)));
   const geo = new THREE.ExtrudeGeometry(shape, {depth: grosor, bevelEnabled: true, bevelThickness: grosor * .15, bevelSize: grosor * .12, bevelSegments: 2});
   geo.rotateX(-Math.PI / 2);
   return {geo, c, seed: i};
  });
 }, [ancho, fondo, grosor, piezas, semilla, impacto[0], impacto[1]]);
 const grieta = clamp01(progreso / .18);
 const vuelo = curvas.salida(clamp01((progreso - .18) / .82));
 const imp = new THREE.Vector2(impacto[0], impacto[1]);
 const lado = useMemo(() => new THREE.MeshStandardMaterial({color: '#2a2016', emissive: new THREE.Color(colorGrieta), emissiveIntensity: 0}), [colorGrieta]);
 lado.emissiveIntensity = 2.2 * grieta * (1 - vuelo * .6);
 const cara = useMemo(() => new THREE.MeshStandardMaterial({color, metalness, roughness}), [color, metalness, roughness]);
 return <group name={name}>
  {esquirlas.map(({geo, c, seed}) => {
   const d = c.clone().sub(imp);
   const dist = d.length();
   const dir = dist > 1e-3 ? d.normalize() : new THREE.Vector2(azar(seed, 1) - .5, azar(seed, 2) - .5).normalize();
   const empuje = fuerza * vuelo * (0.35 + 0.9 / (0.6 + dist * 2)) * (0.7 + azar(seed, semilla) * .6);
   const sube = fuerza * (vuelo * (0.5 + azar(seed, 4) * .6) - vuelo * vuelo * 0.35);
   return <mesh key={seed} name={`${name}-esquirla-${seed}`} geometry={geo} material={[cara, lado]} castShadow
    position={[c.x + dir.x * empuje, sube, c.y + dir.y * empuje]}
    rotation={[vuelo * (azar(seed, 5) - .5) * 5 * fuerza, vuelo * (azar(seed, 6) - .5) * 4, vuelo * (azar(seed, 7) - .5) * 5 * fuerza]}/>;
  })}
  {luzInterior && grieta > 0 ? <pointLight position={[imp.x, grosor * .5 - .05, imp.y]} color={colorGrieta} intensity={6 * grieta * (1 - vuelo * .5)} distance={Math.max(ancho, fondo) * 1.4}/> : null}
 </group>;
}

/** Ráfaga de chispas/escombros desde `origen` con gravedad. progreso 0→1. */
export function Chispas({name, origen = [0, 0, 0], cantidad = 60, progreso = 0, semilla = 2, color = '#ffb347', alcance = 1, tam = 0.012, gravedad = 1.2}: {
 name?: string; origen?: [number, number, number]; cantidad?: number; progreso?: number; semilla?: number; color?: string; alcance?: number; tam?: number; gravedad?: number;
}) {
 const ref = useRef<THREE.InstancedMesh>(null);
 const m = useMemo(() => new THREE.Matrix4(), []);
 useLayoutEffect(() => {
  const inst = ref.current; if (!inst) return;
  for (let i = 0; i < cantidad; i++) {
   const a = azar(i, semilla) * Math.PI * 2, e = azar(i, semilla + 1) * 1.2 + .2, v = (.4 + azar(i, semilla + 2)) * alcance;
   const t = clamp01(progreso * (0.8 + azar(i, semilla + 3) * .4));
   const x = Math.cos(a) * Math.cos(e) * v * t, z = Math.sin(a) * Math.cos(e) * v * t, y = Math.sin(e) * v * t - gravedad * t * t * .5;
   const s = (1 - t) * (progreso > 0 && progreso < 1 ? 1 : 0);
   m.makeScale(s, s, s).setPosition(origen[0] + x, origen[1] + y, origen[2] + z);
   inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;
 });
 return <instancedMesh name={name} ref={ref} args={[undefined, undefined, cantidad]}>
  <sphereGeometry args={[tam, 6, 6]}/>
  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5}/>
 </instancedMesh>;
}

/** Partículas que fluyen por un recorrido (iones, electrones, datos, energía). `seg` = segundos de escena. */
export function FlujoParticulas({name, puntos, cantidad = 40, seg, velocidad = 0.25, radio = 0.02, color = '#7fd4ff', emisivo = 1.2, dispersion = 0.05, semilla = 3, aparicion = 1, cerrado = false}: {
 name?: string; puntos: Array<[number, number, number]>; cantidad?: number; seg: number; velocidad?: number; radio?: number; color?: string; emisivo?: number; dispersion?: number; semilla?: number; aparicion?: number; cerrado?: boolean;
}) {
 const curva = useMemo(() => new THREE.CatmullRomCurve3(puntos.map(p => new THREE.Vector3(...p)), cerrado), [JSON.stringify(puntos), cerrado]);
 const ref = useRef<THREE.InstancedMesh>(null);
 const m = useMemo(() => new THREE.Matrix4(), []);
 useLayoutEffect(() => {
  const inst = ref.current; if (!inst) return;
  for (let i = 0; i < cantidad; i++) {
   const u = ((azar(i, semilla) + seg * velocidad * (0.8 + azar(i, semilla + 1) * .4)) % 1 + 1) % 1;
   const p = curva.getPointAt(u);
   const visible = azar(i, semilla + 2) < aparicion ? 1 : 0;
   m.makeScale(visible, visible, visible).setPosition(p.x + (azar(i, semilla + 3) - .5) * dispersion, p.y + (azar(i, semilla + 4) - .5) * dispersion, p.z + (azar(i, semilla + 5) - .5) * dispersion);
   inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;
 });
 return <instancedMesh name={name} ref={ref} args={[undefined, undefined, cantidad]}>
  <sphereGeometry args={[radio, 12, 10]}/>
  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={emisivo} roughness={.3}/>
 </instancedMesh>;
}

/**
 * Corte transversal: un plano de recorte barre el objeto y deja ver su interior.
 * eje: normal del plano. `posicion` va de `desde` a `hasta` según progreso. El motor activa el recorte local.
 */
export function CorteTransversal({name, progreso, eje = [-1, 0, 0], desde = 1, hasta = 0, children}: {
 name?: string; progreso: number; eje?: [number, number, number]; desde?: number; hasta?: number; children: React.ReactNode;
}) {
 const plano = useMemo(() => new THREE.Plane(new THREE.Vector3(...eje).normalize(), desde), [eje[0], eje[1], eje[2]]);
 plano.constant = mezcla(desde, hasta, clamp01(progreso));
 const ref = useRef<THREE.Group>(null);
 useLayoutEffect(() => {
  ref.current?.traverse(o => {
   const mat: any = (o as THREE.Mesh).material;
   for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {x.clippingPlanes = [plano]; x.clipShadows = true; x.side = THREE.DoubleSide;}
  });
 });
 return <group name={name} ref={ref}>{children}</group>;
}

/** Elemento secundario que entra con un "pop" con rebote (no usar en el protagonista para simular vida). */
export function Aparece({name, progreso, children, desde = [0, -0.1, 0]}: {name?: string; progreso: number; children: React.ReactNode; desde?: [number, number, number]}) {
 const s = progreso <= 0 ? 0.0001 : curvas.rebote(clamp01(progreso));
 const k = 1 - clamp01(progreso);
 return <group name={name} scale={s} position={[desde[0] * k, desde[1] * k, desde[2] * k]}>{children}</group>;
}

/** Rótulo 3D que siempre mira a cámara (anodo, cátodo, electrón…). Texto real del guion.
 *  El motor (world.tsx) lo mantiene dentro del cuadro y lo aparta si se monta sobre otro rótulo, el personaje o los subtítulos. */
export function Etiqueta3D({name, texto, posicion = [0, 0, 0], progreso = 1, alto = 0.09, color = '#ffffff', fondo = 'rgba(14,17,22,0.86)', acento = '#7fd4ff'}: {
 name?: string; texto: string; posicion?: [number, number, number]; progreso?: number; alto?: number; color?: string; fondo?: string; acento?: string;
}) {
 const {tex, aspecto} = useMemo(() => {
  if (typeof document === 'undefined') return {tex: null, aspecto: 4};
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const fs = 64; ctx.font = `700 ${fs}px Inter, Arial, sans-serif`;
  const w = Math.ceil(ctx.measureText(texto).width) + fs * 1.2; c.width = w; c.height = fs * 1.7;
  ctx.font = `700 ${fs}px Inter, Arial, sans-serif`;
  ctx.fillStyle = fondo; const r = c.height / 2;
  ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, c.height, r); ctx.arcTo(w, c.height, 0, c.height, r); ctx.arcTo(0, c.height, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.fill();
  ctx.fillStyle = acento; ctx.fillRect(fs * .35, c.height * .3, fs * .12, c.height * .4);
  ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(texto, fs * .65, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return {tex: t, aspecto: w / c.height};
 }, [texto, color, fondo, acento]);
 if (!tex || progreso <= 0) return null;
 const s = curvas.rebote(clamp01(progreso));
 // userData.base: world.tsx parte de aquí en cada cuadro y separa en pantalla los rótulos que se montarían.
 return <sprite name={name || `etiqueta-${texto}`} position={posicion} userData={{etiqueta: true, base: posicion, escala: [alto * aspecto * s, alto * s, 1], texto}} scale={[alto * aspecto * s, alto * s, 1]} renderOrder={10}>
  <spriteMaterial map={tex} transparent depthTest={false}/>
 </sprite>;
}

/** Texturas procedurales para microestructuras (grafito en escamas, esferas de cátodo, fibras de separador, grano metálico). */
export function useTexturaMicro(tipo: 'escamas' | 'esferas' | 'fibras' | 'grano', colores: string[] = ['#c8a24a', '#8a6a24', '#f2d27a'], semilla = 1, tam = 512) {
 return useMemo(() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = tam;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colores[1] || colores[0]; ctx.fillRect(0, 0, tam, tam);
  const n = tipo === 'esferas' ? 420 : tipo === 'fibras' ? 260 : tipo === 'grano' ? 2600 : 700;
  for (let i = 0; i < n; i++) {
   const x = azar(i, semilla) * tam, y = azar(i, semilla + 1) * tam, col = colores[i % colores.length];
   if (tipo === 'esferas') {
    const r = 6 + azar(i, semilla + 2) * 16;
    const g = ctx.createRadialGradient(x - r * .35, y - r * .35, r * .1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.25, col); g.addColorStop(1, '#0b0b0b');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
   } else if (tipo === 'fibras') {
    ctx.strokeStyle = col; ctx.globalAlpha = .55; ctx.lineWidth = 1 + azar(i, semilla + 3) * 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 30, y + 40 * (azar(i, 7) - .5), x - 20, y + 60, x + 10, y + 90); ctx.stroke(); ctx.globalAlpha = 1;
   } else if (tipo === 'grano') {
    ctx.fillStyle = col; ctx.globalAlpha = .25; ctx.fillRect(x, y, 2, 2); ctx.globalAlpha = 1;
   } else {
    ctx.save(); ctx.translate(x, y); ctx.rotate(azar(i, semilla + 4) * Math.PI);
    const w = 8 + azar(i, semilla + 5) * 22, h = 3 + azar(i, semilla + 6) * 8;
    const g = ctx.createLinearGradient(-w, -h, w, h); g.addColorStop(0, '#fff6d0'); g.addColorStop(.4, col); g.addColorStop(1, '#2a1d08');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
   }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
 }, [tipo, colores.join(','), semilla, tam]);
}

/** Pulso de luz/emisión ligado a la voz o a un evento (no escala el objeto). */
export function pulso(seg: number, centro: number, ancho = 0.35) {
 const d = (seg - centro) / Math.max(1e-3, ancho);
 return Math.exp(-d * d);
}
