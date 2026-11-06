---
name: coreografia-3d-dinamica
description: Cómo dar a las escenas 3D de TRAMA Studio el ritmo de un explicativo moderno — roturas, desarmado con tornillos, vistas explosionadas, giros, cortes transversales, flujos de partículas y cámara por golpes sincronizados con cada palabra. Úsala al escribir src/Escenarios.tsx y camera-plan.json, y en cada ronda de evaluación visual.
---

# Coreografía 3D dinámica (TRAMA Studio)

El estándar de referencia es un explicativo vertical sobre baterías de laptop: en 16 s pasan más de 20 cosas.
Nunca hay un objeto quieto con la cámara flotando: **cada palabra importante dispara una acción física**.

| s | Palabra | Qué pasa | Cámara |
|---|---|---|---|
| 0.0 | «Stop» | Macro del conector MagSafe, poca profundidad | travelling lateral pegado a la pieza |
| 1.0 | «on» | Se descubre el puerto de la laptop | sigue desplazándose |
| 1.5 | «charger» | Se ve la laptop entera cargando | **revelación** (se aleja) |
| 2.5 | «destroying» | La tapa **se rompe en esquirlas** con grietas incandescentes; dentro brilla la placa | leve sacudida |
| 3.0 | «battery» | Las esquirlas **salen despedidas**, chispas | se acerca al núcleo |
| 3.6 | — | **Barrido** con desenfoque a un mundo claro | whip |
| 4.0 | «Nope / outdated» | La laptop **gira en el aire** y enseña la base | vuelta |
| 6.0 | «really» | Los **tornillos se desenroscan y salen volando** | macro |
| 6.4 | «wears» | La tapa inferior **se desliza** y deja ver la placa | sigue |
| 6.8 | «battery» | La **batería sale** hacia cámara | push-in |
| 7.5 | «see» | La cámara **entra** por el borde de la batería | dolly-through |
| 8.0 | «works» | **Corte transversal** microscópico: cobre, grafito, separador, cátodo, aluminio | — |
| 9–13 | «lithium ions… anode… cathode» | **Partículas** viajan entre capas; **etiquetas** aparecen al nombrarlas | macro de cada capa |
| 15.5 | «detour» | Se aleja y revela el **circuito externo** con la laptop | reveal |

Reglas que salen de ahí:
1. **Un golpe cada 0.4–1 s**, anclado a una palabra (`momento(scene, 'palabra')`).
2. **Las piezas actúan**: rotura, separación, salida, giro, corte, flujo. La cámara acompaña, no sustituye.
3. **Progresión de escala**: exterior → piezas → interior → microestructura → vuelta al sistema.
4. **Cada acción deja un estado nuevo** (abierto, roto, separado): no vuelve atrás sin motivo.
5. **Nada de pulsar la escala del protagonista** ni rotación perpetua sin sentido.

---

## 1. La API (`src/coreografia.tsx`, ya está en el proyecto)

```tsx
import {tramo, claves, anim, momento, golpes, azar, pulso, curvas,
  Fractura, Tornillo, Explosionado, CorteTransversal, FlujoParticulas, Chispas, Aparece, Etiqueta3D, useTexturaMicro} from './coreografia';

export const SceneObjects = ({scene, frame, fps}: any) => {
  const seg = frame / fps;                          // segundos dentro de la escena
  const tRompe = momento(scene, 'destru', 1.2);     // cuándo se dice «destruyendo» (prefijo, sin tildes)
  const rompe = tramo(seg, tRompe, 0.9, 'salida');  // 0→1 en 0.9 s desde esa palabra
  ...
};
```

| Herramienta | Para qué |
|---|---|
| `tramo(seg, inicio, dur, curva)` | progreso 0→1 de una acción |
| `claves(seg, [[t, valor, curva?], …])` | un valor por claves de tiempo |
| `anim(seg, {rotY:[[0,0],[1,Math.PI,'rebote']], y:[…]})` | varias pistas a la vez |
| `momento(scene, 'palabra', defecto, n)` | segundo en que se dice la palabra (n = ocurrencia) |
| `golpes(scene)` | inicios de todas las palabras de la escena |
| `curvas` | `suave`, `salida`, `salidaExpo`, `rebote`, `elastico`, `golpe`, `entrada` |
| `azar(i, sal)` | aleatorio estable (nunca `Math.random`) |
| `pulso(seg, centro, ancho)` | destello de luz/emisión en un instante |
| `<Fractura>` | losa que se agrieta (grietas incandescentes) y estalla en esquirlas desde un punto de impacto |
| `<Tornillo>` | se desenrosca girando y sale volando |
| `<Explosionado>` | separa sus hijos a lo largo de un eje (capas, carcasa/placa/batería) |
| `<CorteTransversal>` | plano de corte que barre el objeto y revela el interior |
| `<FlujoParticulas>` | iones, electrones, datos o energía que recorren un camino |
| `<Chispas>` | ráfaga de chispas o escombros con gravedad |
| `<Aparece>` | entrada con rebote de elementos **secundarios** |
| `<Etiqueta3D>` | rótulo que mira a cámara (ánodo, cátodo…) |
| `useTexturaMicro('escamas'/'esferas'/'fibras'/'grano')` | microestructuras para los planos «dentro del material» |

**Pon `name` a toda pieza que se mueva o a la que la cámara deba apuntar** (`name="tornillo-1"`, `name="bateria"`). La
telemetría mide el movimiento por nombre y `camera-plan.json` usa esos nombres como `target`.

---

## 2. Recetas

### 2.1 Rotura con grietas incandescentes («destruyendo»)
```tsx
const t0 = momento(scene, 'destru', 1);
<group name="focal">
  <Carcasa name="base" />                                   {/* la parte que queda */}
  <group name="placa-interior" position={[0, 0.02, 0]}>   {/* lo que brilla debajo */}
    <PlacaBase brillo={pulso(seg, t0 + .3, .5)} />
  </group>
  <group name="tapa" position={[0, 0.06, 0]}>
    <Fractura ancho={1.5} fondo={1.0} grosor={0.035} piezas={30} semilla={7}
      progreso={tramo(seg, t0, 1.1, 'lineal')} impacto={[0.1, -0.05]} fuerza={1.1} color="#cfd3d8"/>
  </group>
  <Chispas origen={[0.1, .1, -.05]} progreso={tramo(seg, t0 + .2, .9, 'salida')} cantidad={80}/>
</group>
```
En `camera-plan.json` un `push-in` corto justo después del impacto.

### 2.2 Giro en el aire para mostrar otra cara («nope», «pero»)
```tsx
const g = anim(seg, {
  rotX: [[0, -0.35], [momento(scene,'nope',.4), -0.35], [momento(scene,'nope',.4) + .9, Math.PI - 0.35, 'rebote']],
  y:    [[0, 0], [momento(scene,'nope',.4) + .45, 0.25, 'salida'], [momento(scene,'nope',.4) + 1.1, 0.1]],
});
<group name="laptop" rotation-x={g.rotX} position-y={g.y}>…</group>
```

### 2.3 Desarmado: tornillos → tapa → componente
```tsx
const t = momento(scene, 'really', .5);
const tornillos = [[-.6,-.4],[.6,-.4],[-.6,.4],[.6,.4],[0,.42]];
{tornillos.map(([x,z], i) =>
  <Tornillo key={i} name={`tornillo-${i}`} posicion={[x, .03, z]} semilla={i}
    progreso={tramo(seg, t + i * .07, .8, 'lineal')} />)}
<group name="tapa-inferior" position={[0, 0, claves(seg, [[t+.6, 0], [t+1.2, 1.4, 'salida']])]}>…</group>
<group name="bateria" position={[0, claves(seg, [[t+1.3, 0], [t+1.9, .6, 'rebote']]), 0]}>…</group>
```

### 2.4 Vista explosionada por capas
```tsx
<Explosionado progreso={tramo(seg, momento(scene,'capas',1), 1.2, 'salida')} eje={[0,1,0]} separacion={.18}>
  <Capa name="carcasa" … /> <Capa name="placa" … /> <Capa name="celdas" … /> <Capa name="base" … />
</Explosionado>
```

### 2.5 Entrar en el material: corte transversal y microestructura
```tsx
const corte = tramo(seg, 0, 1.0, 'salida');
<CorteTransversal progreso={corte} eje={[-1,0,0]} desde={0.6} hasta={-0.6}>
  <Celda name="celda" />
</CorteTransversal>
// Plano microscópico: columnas texturizadas con useTexturaMicro
const grafito = useTexturaMicro('escamas', ['#c8a24a','#7b5b1f','#f2d27a'], 3);
const catodo  = useTexturaMicro('esferas', ['#9aa0a8','#3a3d42','#c9ccd1'], 5);
<mesh name="anodo"><boxGeometry args={[.5, 2, .4]}/><meshStandardMaterial map={grafito} roughness={.6}/></mesh>
```

### 2.6 Flujos (iones, electrones, datos)
```tsx
<FlujoParticulas puntos={[[-.8,0,0],[0,.1,0],[.8,0,0]]} seg={seg - momento(scene,'viajan',2)}
  cantidad={50} velocidad={.4} color="#ffcf6b" aparicion={tramo(seg, momento(scene,'viajan',2), .4)} />
<Etiqueta3D texto="ánodo" posicion={[-.8, 1.1, .3]} progreso={tramo(seg, momento(scene,'ánodo',3), .35)} />
```

### 2.7 Revelar el sistema completo («desvío», «circuito»)
Al final de la idea, `reveal` en la cámara y que **aparezca** (`<Aparece>`) el resto del sistema: cables, el aparato
que alimenta y el camino de los electrones con `FlujoParticulas`.

---

## 3. Cámara por golpes (`camera-plan.json`)
```json
{
  "gancho": {"moves": [
    {"type": "macro", "target": "conector", "duration": 1.0},
    {"type": "truck", "duration": 0.6},
    {"type": "reveal", "duration": 0.9},
    {"type": "push-in", "duration": 0.8}
  ]},
  "por-dentro": {"moves": [
    {"type": "whip", "duration": 0.3},
    {"type": "vuelta", "duration": 1.4},
    {"type": "macro", "target": "tornillo-0", "duration": 0.8},
    {"type": "dolly-through", "target": "bateria", "duration": 0.6}
  ]}
}
```
- Tipos: `push-in`, `pull-out`, `truck`, `orbit`, `rise`, `tilt`, `macro`, `reveal`, `whip`, `dolly-through`, `vuelta`.
- `target` = `name` de una pieza: **es lo importante en ese golpe**. El motor garantiza que el target (o, sin target,
  el objeto completo) se vea entero: si un zoom lo recortaría, aleja la cámara lo justo. Un name que no existe es un error.
- `macro` exige `target` (sin él se convierte en `push-in`). `dolly-through` solo como último golpe de la escena (en mitad
  se convierte en `push-in`). Más allá de distancia 2.2 el objeto se lee mal y el motor lo limita.
- `<Etiqueta3D>`: el motor los mantiene en cuadro y los separa si se montan entre sí o caen sobre el personaje o los
  subtítulos. Aun así, no más de 3-4 a la vez y siempre junto a la pieza que nombran.
- Las duraciones se escalan para cubrir la escena. Ponlas en el orden de la locución (usa `scene.palabras`).
- `whip` (0.25–0.4 s) sirve para cambiar de idea; `dolly-through` justo antes de pasar a una escena interior.

---

## 4. Comprobación
- **Tú mismo, antes de entregar:** `node <motor>/comprobar-dinamismo.mjs <carpeta-del-proyecto>`. Renderiza 4 muestras
  por segundo de cada escena y mide:
  - **píxeles:** actividad media ≥ 2.2, ningún tramo quieto > 1.5 s, golpes de ritmo.
  - **piezas (telemetría):** ≥ 25 % de piezas en movimiento, giro ≥ 25° o separación ≥ 0.25 radios, eventos de piezas
    encadenados, al menos 2 tipos de cámara.
  - Deja tiras de contacto en `visual-audit/dinamismo-manual/`. **Míralas.**
- **En cada ronda de evaluación** el motor adjunta esas tiras y las métricas. Las rondas no se aprueban con problemas de
  dinamismo. Puntúa `dinamismo` de 0 a 10: 10 = el ritmo del video de referencia; < 8 = hay que añadir golpes.
- Para comparar con un video terminado o una referencia: `node comprobar-dinamismo.mjs video.mp4 [--recorte x,y,w,h]`.

- **Composición:** `node <motor>/comprobar-escena.mjs <carpeta-del-proyecto>` mide si lo enfocado se ve entero y a buen
  tamaño, si hay rótulos montados o fuera de cuadro, si el personaje tapa el foco, sus poses (≥ 3 por escena) y si algún
  borde deja ver el lienzo (barras por desplazamiento). `--estatico` revisa solo los planes, sin renderizar.

## 5. Lista final
- [ ] Cada escena tiene ≥ 1 golpe por segundo de locución, anclados con `momento()`.
- [ ] Al menos una transformación grande por escena: rotura, desarmado, explosionado, giro ≥ 90° o corte.
- [ ] Las piezas que se mueven tienen `name`; la cámara apunta a ellas en los `macro`.
- [ ] Progresión exterior → interior → sistema cuando el tema lo pide.
- [ ] Nada de `Math.random`, relojes ni escala pulsante del protagonista. Sin pisos (skill `modelado-threejs-detallado`).
- [ ] `comprobar-dinamismo.mjs` pasa y las tiras se ven como un explicativo vivo.
