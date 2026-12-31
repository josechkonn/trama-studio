---
name: modelado-threejs-detallado
description: Cómo construir y autoevaluar modelos 3D procedurales DETALLADOS con Three.js / React Three Fiber para los videos de TRAMA Studio (Remotion). Úsala siempre que escribas src/Escenarios.tsx o src/modelos/*.tsx, y en cada una de las 3 rondas de revisión visual. Prohíbe pisos, suelos y planos de base.
---

# Modelado 3D detallado con Three.js (TRAMA Studio)

Tu trabajo es que cada protagonista 3D se reconozca **al instante, a tamaño de móvil, sin leer el título**, y que se
vea como un objeto de producto bien hecho, no como un ensamblaje de primitivas. Esta skill te dice cómo construirlo y
cómo evaluarlo en las 3 rondas de revisión que hace el motor.

Referencia de calidad que debes igualar o superar: `../modelos-3d/modelos/reloj-despertador/reloj-despertador.tsx`
(léelo antes de empezar: textura de esfera dibujada en canvas, latón con metalicidad, campanas con perfil torneado,
patas, martillo, agujas, tornillos y biseles).

---

## 0. Reglas que el motor hace cumplir (no negociables)

1. **CERO PISOS.** No crees suelos, pisos, losas, alfombras, tarimas, pedestales anchos, `planeGeometry` horizontales,
   `gridHelper`, cajas planas gigantes debajo del objeto ni "escenarios" con piso. Nada de `color="#000"`,
   `#111`, `#1a1a1a` en superficies grandes.
   - El motor ya pone una **sombra de contacto transparente** (`ShadowMaterial`) debajo del protagonista y una luz
     principal con sombra. Tú solo pon `castShadow` en las piezas.
   - Si el motor detecta un plano horizontal más ancho que el objeto y por debajo de él, lo convierte en sombra
     invisible y la auditoría lo marca como defecto (`floorsRemoved`, "piso oscuro"). Esa ronda NO puede aprobarse.
   - Si una pieza plana **es parte del objeto** (la placa de un chip, una bandeja, la tapa de una caja) márcala con
     `userData={{parteDelObjeto: true}}` y que no sea más ancha que el resto del objeto.
2. **Fondo = el del video.** El lienzo es transparente; no pongas `<color attach="background">`, cúpulas, esferas
   de cielo ni paredes negras detrás. Si necesitas contexto (un rack detrás de un servidor), que sean objetos con
   forma, más pequeños y fuera del grupo `focal`, nunca un plano de fondo.
   - El motor ya carga un **entorno de estudio** (`scene.environment`) para que los metales reflejen y no salgan
     negros. No lo reemplaces ni añadas `scene.background`; un metal sin reflejos es un defecto.
3. **Grupo `focal`.** El protagonista y sus piezas esenciales van en `<group name="focal">`. La cámara encuadra ese
   grupo. Decorado secundario fuera de él.
4. **Determinista.** Todo se calcula con `frame`/`fps` (o `useCurrentFrame`). Prohibido `Math.random`, `Date`,
   `performance.now`, `requestAnimationFrame`, `useFrame` que acumule estado. Si necesitas variación, usa un
   pseudo-aleatorio con semilla (`const r = (i) => (Math.sin(i * 12.9898) * 43758.5453) % 1`).
5. **Escala.** El protagonista mide entre 1 y 2 m, con su base en `y = 0` y centrado en `x = z = 0`.
6. **No pulses la escala** para simular vida. Anima piezas: tapas que se abren, engranajes que giran, LEDs que
   cambian, cables con pulsos, piezas que se separan (vista explosionada).

---

## 1. Método de construcción (en este orden)

### Paso 1 — Ficha de referencia mental (escríbela en plan-visual.json)
Antes de escribir código, lista para cada protagonista:
- **Silueta**: ¿qué contorno lo identifica a 200 px de alto? (ej. GPU = rectángulo largo + 2-3 ventiladores circulares + bracket metálico en un extremo).
- **5–10 rasgos distintivos** que un humano esperaría ver (puertos, botones, ranuras, logos, tornillos, rejillas, cables, pantallas, etiquetas, juntas).
- **Materiales reales** de cada parte (aluminio cepillado, plástico ABS mate, vidrio, goma, PCB verde, cobre, latón).
- **Dimensiones reales** proporcionadas (una GPU es ~4:1:0.5; una batería de litio 18650 es un cilindro 65×18 mm).

### Paso 2 — Bloqueo de la silueta
Construye primero las 2–4 masas principales con las geometrías correctas (ver tabla) y comprueba proporciones.

| Necesitas | Usa | Evita |
|---|---|---|
| Cajas con cantos suaves | `RoundedBoxGeometry` (`three/examples/jsm/geometries/RoundedBoxGeometry.js`) radio 2–6 % | `boxGeometry` desnudo para la carcasa |
| Perfiles torneados (botellas, campanas, torres, lámparas, tornillos) | `LatheGeometry` con 12–30 puntos de perfil | apilar cilindros |
| Contornos con forma (logos, carcasas, engranajes, piezas recortadas) | `Shape` + `ExtrudeGeometry` con `bevelEnabled`, `bevelSize` 1–3 %, `bevelSegments` 3+ | planos con textura |
| Cables, tuberías, asas | `TubeGeometry` sobre `CatmullRomCurve3` | cilindros rectos encadenados |
| Rejillas, ventiladores, aletas | arrays de piezas con `.map` (8–40 instancias), o `InstancedMesh` | una textura plana de rejilla |
| Pantallas, etiquetas, caras, esferas de reloj | `CanvasTexture` dibujada en canvas 1024 px | texto con `Html` o CSS |

### Paso 3 — Detalle secundario (presupuesto mínimo)
Un protagonista aceptable tiene **como mínimo**:
- **≥ 12 mallas** distintas (un objeto realmente detallado suele tener 25–80).
- **≥ 3 materiales** distintos con roughness/metalness coherentes.
- **≥ 1 superficie con información** (textura en canvas, pantalla, etiqueta, serigrafía, display numérico).
- **Biseles** en todos los cantos visibles de carcasas.
- **Detalle de borde**: tornillos, juntas, ranuras, separación entre paneles (un `RoundedBox` un 2 % más pequeño y
  hundido para simular un panel), rejillas de ventilación.

### Paso 4 — Materiales (siempre `meshPhysicalMaterial` o `meshStandardMaterial`)
| Material | color | roughness | metalness | extras |
|---|---|---|---|---|
| Aluminio cepillado | `#c9ccd1` | 0.35 | 1.0 | `anisotropy` 0.6 si es physical |
| Acero oscuro | `#4a4f57` | 0.4 | 0.9 | |
| Latón / oro | `#c9a14a` | 0.3 | 1.0 | |
| Cobre | `#b86b3c` | 0.35 | 1.0 | |
| Plástico mate | color de marca | 0.6–0.75 | 0 | |
| Plástico brillante | color | 0.25 | 0 | `clearcoat` 0.6 |
| Vidrio / pantalla apagada | `#0e1116` | 0.05 | 0 | `clearcoat` 1, `transmission` solo si se ve |
| Goma | `#2a2a2a` | 0.9 | 0 | |
| PCB | `#1f6b3a` | 0.55 | 0.1 | pistas en canvas |

Reglas: **nada de colores negro puro (#000) en superficies grandes** (usa `#2a2d33` o más claro para que la luz
dibuje volumen). Emisivo solo en LEDs, pantallas o filamentos, con `emissiveIntensity` ≤ 1.5, nunca en toda la pieza.

### Paso 5 — Texturas en canvas (patrón seguro)
```tsx
function useTexturaPantalla(dibuja: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: any[]) {
  return useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d'); if (!ctx) return null;
    dibuja(ctx, c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, deps);
}
```
Dibuja gradientes, rejillas finas, números, iconos y texto real del episodio (cifras y marcas del guion, nunca
inventadas). Si la textura depende del cuadro, cuantiza (cada 3–5 cuadros) para no recrearla en cada frame.

### Paso 6 — Animación con propósito
Cada escena tiene un **cambio de estado** ligado a la locución: se enciende, se abre, se desarma en capas, fluye
energía por un cable, sube una barra. Usa `interpolate(frame, [ini, fin], [0, 1], {extrapolateLeft:'clamp', extrapolateRight:'clamp'})`
y `Easing`. La pose del cuadro 0 debe ser la más reconocible (3/4 frontal, ligeramente desde arriba).

### Paso 7 — Contexto sin piso
Para situar el objeto usa elementos con forma **alrededor**, no debajo: cables que salen del cuadro, partículas
deterministas, iconos 3D, pequeñas piezas flotando en vista explosionada, paneles verticales con capturas reales.
Nunca un plano horizontal.

---

## 2. Anti-patrones que hacen fallar la revisión
- Protagonista = 1 caja / 1 esfera / 1 cilindro / 1 torus / moneda genérica.
- Piso o tarima (de cualquier color) debajo del objeto. Planos negros. Horizonte visible.
- Texto o "detalle" puesto como un plano plano pegado delante en vez de formar parte de la superficie.
- Todo del mismo color o material; todo emisivo; todo negro.
- Proporciones falsas (un smartphone cúbico, una GPU cuadrada).
- Partes intersectándose de forma visible, caras con z-fighting (separa 0.001–0.003 m o usa `polygonOffset`).
- Animación que es solo rotar el objeto entero o pulsar su escala.

---

## 3. Protocolo de las 3 rondas de evaluación visual

El motor renderiza un fotograma real de cada escena y te lo envía junto con las auditorías automáticas. En **cada
ronda** debes:

1. **Mirar cada imagen** (no supongas). Para cada escena, puntúa de 0 a 10:
   - `reconocible` — ¿se sabe qué objeto es sin leer el título?
   - `detalle` — ¿tiene las piezas distintivas de la ficha (Paso 1) y el presupuesto mínimo (Paso 3)?
   - `materiales` — ¿se distinguen metal/plástico/vidrio; hay volumen y contraste, sin negros planos?
   - `encuadre` — tamaño correcto, sin recortes, pose 3/4 legible.
   - `limpieza` — **sin pisos ni planos de base**, sin artefactos, sin z-fighting, sin fondo negro añadido.
   - `dinamismo` — mira las **tiras de contacto** (6 momentos por escena): ¿pasa algo nuevo cada 0.5–1 s, al ritmo de
     la voz? ¿se mueven las piezas (giran, se separan, salen, se rompen) y no solo la cámara? Recetas en la skill
     `coreografia-3d-dinamica`.
2. **Escribe** `visual-audit/evaluacion-ronda-N.json` (N = número de ronda que te indica el motor) con:
   ```json
   {"ronda": N, "escenas": [{"id": "...", "reconocible": 8, "detalle": 7, "materiales": 8, "encuadre": 9, "limpieza": 10, "dinamismo": 6,
     "defectos": ["faltan los puertos HDMI", "carcasa sin biseles"], "cambios": ["añadí 3 puertos extruidos", "RoundedBox r=0.03"]}],
    "veredicto": "RETRY"}
   ```
3. **Decide**:
   - Si **alguna** puntuación es < 8, o la auditoría automática reporta `issues`, `floorsRemoved` no vacío,
     geometría fallida o problemas de dinamismo → corrige el código (`src/Escenarios.tsx`, `src/modelos/*`), compila, `"veredicto": "RETRY"`
     y termina tu respuesta con `VISUAL_QA: RETRY`.
   - Solo si **todas** las puntuaciones son ≥ 8 y las auditorías pasan → no toques ningún archivo de código,
     `"veredicto": "PASS"` y termina con `VISUAL_QA: PASS`.
4. **Prioriza** en cada ronda: (a) eliminar pisos/planos y fallos de auditoría, (b) reconocibilidad de silueta,
   (c) detalle distintivo, (d) materiales y luz, (e) animación.
5. Lee las evaluaciones de rondas anteriores (`visual-audit/evaluacion-ronda-*.json`) para no repetir errores ni
   deshacer mejoras ya hechas.

Nunca marques PASS por compilar. Nunca declares PASS sobre una imagen que no has mirado.

---

## 4. Lista de verificación final (antes de responder)
- [ ] Ningún plano/caja horizontal ancha debajo del objeto; ningún `gridHelper`; ningún fondo añadido.
- [ ] `<group name="focal">` envuelve al protagonista.
- [ ] ≥ 12 mallas, ≥ 3 materiales, ≥ 1 superficie con información, biseles visibles.
- [ ] Silueta reconocible a 200 px.
- [ ] Animación determinista basada en `frame`, con golpes de coreografía al ritmo de la voz (`src/coreografia.tsx`).
- [ ] Compila con el esbuild local.
- [ ] Cada objeto en su archivo de `src/modelos/`, con comentario inicial y `Muestra`, como dice la skill `modelos-3d`.
