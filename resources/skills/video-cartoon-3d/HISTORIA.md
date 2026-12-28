# Cómo se escribe el corto (cartoon/)

`cartoon/` es una copia de la plantilla (`cp -R <motor>/plantilla cartoon`). El motor la pone encima de la plantilla
al montar, así que lo que no cambies se queda como en el puente. No toques `datos/` (lo escribe el motor) ni el look
(`lights.ts`, `shade.ts`, `ink.ts`, `lensblur.ts`, `grade.ts`, `cardshade.ts`, `paint.ts`, `Bridge.tsx`).
El ejemplo entero, probado en los dos formatos: `ejemplos/puente/`.

## La voz: `palabras.ts`

```ts
import { pal, palFin, seg, totalCon, HORIZONTAL } from "./palabras";
pal("perno")          // cuadro donde empieza «perno», 2 cuadros antes (la reacción cae 0–3 cuadros antes)
pal("puente", 3)      // la 3.ª vez que dice «puente»
pal("puente entero")  // varias palabras seguidas
palFin("agua")        // cuadro donde termina
seg("perno")          // en segundos (para tau y KICKS)
export const TOTAL = totalCon(0.5);   // la voz + medio segundo de cola (la referencia acaba en la última palabra)
```

Ancla a palabras del guion, no a cifras. Si la palabra sale más de una vez («cuando»), `pal()` cae en la primera y
`comprobar-historia` avisa: usa `pal("cuando", 2)` o dos palabras seguidas (`pal("cuando volvieron")`). Las palabras de más de 3 letras casan por el principio («march» ≈ «marchaban»).
Si una palabra no está, `pal()` da 0 y `comprobar-historia` lo marca con ✘. Antes de la voz se usa una estimada a
3 palabras/s; con la voz real todo se mueve solo.

## `story.ts`

Lo que exporta (los nombres los leen `Bridge.tsx`, `world.ts`, `cast.ts` y las comprobaciones):

| Export | Qué es |
|---|---|
| `FPS`, `TOTAL` | 30 y `totalCon()` |
| `SHOTS` | `{ id, a, b, light: "day"\|"golden", crowd, tau, towns?, rol? }`, ids 1, 2, 3… en orden, sin huecos, la última acaba en `TOTAL` |
| `XFADE` | `{ [id]: cuadros }` fundido al entrar en esa toma (6–8) |
| `FLASH_AT` | cuadro del flash blanco de 4 cuadros (justo tras el gancho) |
| `CAMS` | `{ [id]: Key[] }`, `Key = { f, dur?, cut?, s: f => { pos, look, fov?, roll? } }` |
| `KICKS` | `[[segundo, fuerza], …]` sacudidas de impacto |
| `DOF`, `dofAt`, `focusAt` | desenfoque por golpe `{ f, dur?, cInf, focus? }` |
| `FOREGROUND` | `{ a, b, kit, pos, s?, yaw? }` objetos Kenney cerca de la lente, dentro de una sola toma |
| `camAt`, `layersAt`, `shotAt`, `keyEnd`, `rol` | como en la plantilla |
| física | `front`, `marchPhase`, `amp`, `SNAP`, `DROP0`… si usas el mundo del puente |

### Cámara (gramática medida)
- `dolly(pos, look, k)` acerca la cámara al punto mirado; `zoom(pos, look, fov, k)` cierra el fov sin moverse (junto a
  paredes o torres); `pushK(f, f0, ritmo, golpe?, n?)` es el empuje desde `f0`: ritmo 0,0015–0,0035 por cuadro, 0,006
  en las palabras de golpe. **Todo encuadre lleva su `pushK`** (ningún hold quieto ≥ 4 cuadros).
- Llave sin `cut`: glide smootherstep de `dur` (18–40) **centrado en la palabra** (`f: pal(x) - dur/2`).
- Salto mayor que media pantalla o 40 % de zoom: `cut: true` en la palabra. Si `comprobar-historia` da > 25 px/cuadro
  en un glide, alárgalo o hazlo corte.
- `rolled(s, 0.035)`: roll de 4° en un golpe. Lente baja; barandillas a la altura de las piernas (~2,5 m).
- **Horizontal**: `HORIZONTAL` permite otros encuadres; el ejemplo cierra el fov un 18 % en `camAt`. Pon al sujeto a
  un tercio y deja ver el mundo.

### El mundo del puente y `rol`
Si la historia pasa en el pueblo del puente (calle, río, parque, puente colgante), no hace falta tocar el mundo: cada
toma apunta con `rol` al comportamiento que necesita y `tau` dice qué momento de la historia del puente se ve.

| rol | Qué hace en world.ts / cast.ts |
|---|---|
| 1, 13 | la columna marchando, riendo y silbando (notas que flotan) |
| 2, 3 | la columna marchando, caras serias y sonrisas |
| 4–7 | la columna marchando; sus caras cambian (susto, risa, silbido, nervios) en los segundos del corto del puente (16–31 s), así que en otra historia cambia esos tiempos en `exprMarch` de `cast.ts` |
| 8 | el perno salta (`SNAP`), el tablero cae (`DROP0`→`DROP1`) y caen todos |
| 9, 10 | sentados en el río (contentos en 9, doloridos con estrellas en 10), sombreros flotando |
| 11 | vaivén dorado del puente vacío |
| 12 | el parque: el columpio con el niño y su padre |
| 14 | la orilla con soldados aturdidos y el oficial clavando el letrero (aparece el letrero) |
| 15 | turistas paseando por el puente rehecho |

`crowd` elige quién sale ("march", "fall", "water", "bank", "tourists", "none"); `towns: true` añade gente del pueblo.

### Cualquier sitio y cualquier personaje (`escena.ts`)

No hay catálogo: el estilo puede contar una historia en cualquier lugar (una cocina, un barco, Marte, un pueblo
medieval) y con cualquier personaje (un panadero, un astronauta, un gato, una tostadora con cara). Lo que no cambia
es el **look**, que ya ponen la plantilla y el post. Ejemplo entero en un sitio nuevo: `ejemplos/pisa/` (la Plaza de
los Milagros, la torre que crece y se dobla, obreros con boina, turistas).

1. **`world.ts`** pasa a ser el escenario genérico con tu escena (3 líneas; el puente queda sin usar):
   ```ts
   import { Escenario } from "./escenario"; import { escena } from "./escena"; import type { Kit } from "./build";
   export { loadKit } from "./escenario";
   export class World extends Escenario { constructor(kit: Kit) { super(kit, escena); } }
   ```
   `Escenario` pone el cielo de 5 tonos, el sol relativo a la cámara y congelado por toma (`sunAz`/`sunEl` en la toma
   lo giran), la luz de dos tonos de `lights.ts`, la niebla, las nubes, la cámara, `FOREGROUND` y coloca personajes y
   efectos. `cielo: false` en la escena para interiores cerrados.
2. **`escena.ts`** exporta **una función** que crea la escena, `export const escena = () => new MiEscena()` (cada capa
   de un fundido es otro mundo; una escena compartida hace que la capa que entra se lleve la geometría y, tras el
   fundido, desaparezca). La clase implementa `Escena`:
   - `construir({ root, kit, rayos })`, una vez: llama `usarRayos(rayos)` y arma la geometría en un `Batch`
     (`b.add(geo, material)`, `b.build(root)`) o como mallas propias si se van a mover. Herramientas: `boxGeo`, `quad`,
     `house()` (casas con fachada pintada), `prop()` (Kenney: árboles y arbustos en versión cartoon, farolas, carro,
     puestos, banderas, molino, canoa), `lam(clave, () => ({ map | color }))` (material a dos tonos),
     `ctex(clave, w, h, dibujo)` para **pintar tus texturas** en Canvas2D (con las juntas pintadas como tintes
     oscuros), y las de `paint.ts`: `grassHD`, `cobbleHD`, `stoneHD`, `roofHD`, `facadeHD`, `planksHD`, `beamHD`.
   - `animar(ctx)`, cada cuadro: lo que se mueve (en Pisa la torre crece por pisos y se inclina; `ctx.id`, `ctx.t`).
   - `reparto(ctx)`, cada cuadro: `empezarReparto(ctx.light, ctx.info)` y luego `out.places.push(person(...))`,
     `blob(out, x, y, z)` (sombra de contacto) y efectos en `out.fx` (`fxBurst`, `fxStars`, `fxNote`, `fxSplash`,
     `fxPuff`, `fxRing`, `fxCreak`…).
3. **Personajes nuevos** con la misma tinta ciruela y las mismas reglas (cabeza de frijol, 3,5 cabezas, sin rubor):
   - `Outfit` libre: colores de chaqueta, pantalón, botas, `build` (adult, stout, kid), `dress`, `moustache`,
     `hat` (shako, cap, hair, tophat, bonnet o `null`), y dos ganchos para lo que no exista:
     `sombrero: (p, g) => …` dibuja cualquier cosa en la cabeza (boina, casco, gorro de cocinero, corona, orejas) con
     `g.cx, g.crown, g.W, g.HH, g.u, g.R(), g.ow`; `encima: (p, g) => …` dibuja sobre el cuerpo (delantal, mochila,
     herramienta) en el lienzo de 600×1000 con las suelas en y = 975.
   - `person(info, { i, o: traje, okey: "clave-única-del-traje" }, x, y, z, vista, opcionesFrente, opcionesPerfil)`:
     14 expresiones (`expr`), `mode` stand/stroll/march/sit/fall, `wave`, `prop` (`["hammer", golpe]`, icecream),
     `blink: lidAt(t, i)` (parpadeos de la referencia).
   - **Algo que no es una persona** (un animal, un objeto con cara, un vehículo cartoon): un `Place` con tu propia
     función `draw: (p: Pen) => …` en el lienzo de 600×1000 — `p.poly`, `p.ell`, `p.shadedFill` (relleno con su sombra
     según `light`), `p.inkRing` (contorno de ancho variable), `p.stroke`, `p.arc`, `p.dot`, en tinta `INK`.
4. **Escenas ricas** (obligatorio; `comprobar-look.py` mide el «vacío»: ≤ 55 % por toma, ✘ desde 65 %; el puente, 29 %).
   Un personaje liso delante de un cielo o un suelo liso se ve barato. En **cada toma**:
   - **Tres capas**: primer plano (algo que asome por un borde: `FOREGROUND`, una guirnalda, un barril), plano medio
     (muebles, máquinas, vallas, gente) y fondo (`horizonte()` o las paredes de `sala()`). Nunca un horizonte vacío.
   - **También los primeros planos**: detrás de la cabeza se ve algo reconocible, aunque esté desenfocado.
   - **Tomas desde arriba o de un objeto**: el suelo o la mesa llevan cosas alrededor (herramientas, piedras, papeles,
     pies, sombras) y el objeto tiene piezas de verdad (tornillos, cables, bordes), no tres cajas lisas.
   - **Ropa de `vestuario.ts` en todos los personajes con nombre**: traje, chaleco, delantal, overol, uniforme, bata,
     abrigo, estampado, gafas. Cada uno se reconoce por su silueta y su color.
   - **Acción secundaria**: algo más se mueve (humo, banderas, un ayudante que trabaja, agua, hojas) en `animar`/`reparto`.
   - **Objetos de la época y del oficio**, no relleno al azar: 5 o más objetos propios del sitio por escenario.

   `decorado.ts` trae las piezas ya entintadas y se aparta solo de las líneas de visión:
   ```ts
   import { Decorado } from "./decorado";
   const d = new Decorado(b, root, kit, rayos);            // en construir(), antes de b.build(root)
   d.horizonte({ cx: 0, cz: 0, r: 46, tipo: "campo" });     // campo, bosque, montes, ciudad, desierto; uno por escenario
   d.sala({ x0: -4, x1: 4, z0: -3, z1: 5, h: 3.4, pared: "#c9a271" });  // interior con zócalo, ventanas y vigas
   d.prado([-9, 9, -12, -5], 70); d.valla(-14, -13, 14, -13, "estacas"); d.guirnalda([-7, 4.6, -6], [7, 4.6, -9], 0.9, "farol");
   d.monton(3, 0, -2); d.mesa(0, 0, -1); d.estante(-3, 0, -2.7, 1.5, 2.1, 0, "libros"); d.maquina(4, 0, -3);
   d.salpicar(26, [-5, 7, -4, 6], (x, z, a) => d.roca(x, 0, z, 0.08 + a * 0.1));
   ```
   También `cajon`, `barril`, `saco`, `maceta`, `silla`, `escalera`, `cuadro`, `lampara`, `cartel`, `roca`, `mata`, y
   `pieza(x, y, z, yaw, radio, alto, pon => pon(geometría, material))` para lo que inventes. Ropa:
   `const DOC: Outfit = { pants, boots, hat: "hair", hair, ...traje("#34427a", { chaleco: "#8c3b4a", corbata: "#d89a3a" }), ...gafas() }`.
   Para una prenda que no exista, usa el gancho `ropa: (p, g) => …` del `Outfit` (recortado al torso).
5. **Calidad en un sitio nuevo** (lo que se aprendió con Pisa; `comprobar-look.py` lo mide):
   - **Relieve de verdad**: la tinta del mundo solo dibuja siluetas, saltos de profundidad y pliegues. Lo pintado
     plano (arcos, ventanas, columnas en una textura) no tiene líneas: pon geometría suelta (columnas, cornisas que
     vuelen, marcos, objetos) y deja pintado solo el detalle fino. Pisa pasó de 2,8 % a 4,8 % de líneas así.
   - **Albedos apagados pero con croma**: nada blanco puro ni gris; crema, ocre, terracota, verdes con color. Un
     sitio blanco (mármol, nieve) sale apagado: entíbialo y deja que el cielo y la ropa pongan el color.
   - **Escala**: personajes de ~2 m; un edificio enorme junto a ellos se cuenta con perspectiva forzada (la gente
     cerca de la lente, el edificio lejos) o con cortes, no metiendo todo en un plano.
   - **Mirar lejos = `zoom`, no `dolly`**: un `dolly` hacia un punto a 70 m mueve la lente metros por segundo y se mete
     entre la gente; a lo lejos empuja con `zoom` (la skill lo hace junto a las torres).

## `sonido.json`

```json
{
  "tono": "Bb", "bpm": 120,
  "musica":   [ { "desde": "inicio", "estilo": "tutti" }, { "desde": { "en": "Marchaban" }, "estilo": "marcha" },
                { "desde": { "en": "perno" }, "estilo": "silencio" }, { "desde": { "en": "Todos" }, "estilo": "paseo", "nivel": -11 } ],
  "efectos":  [ { "en": "perno", "tipo": "metal-rompe" }, { "en": "agua", "tipo": "chapuzon", "dt": 0.15 },
                { "en": "Marchaban", "tipo": "marcha", "dur": 2.6 } ],
  "ambiente": [ { "desde": "inicio", "hasta": { "en": "Todos" }, "tipo": "dia" }, { "desde": { "en": "Todos" }, "tipo": "agua" } ]
}
```

- Momentos: `"inicio"`, `"fin"`, segundos, `{ "en": "palabra", "k": 2, "dt": -0.1, "fin": true }`, `{ "f": cuadro }`.
- Música (la banda de la skill, tema original): `tutti` (gancho), `marcha`, `tension` (sube hacia el chasquido),
  `silencio` (el golpe y el chiste seco, como en el puente), `suave` (explicación), `vals` (columpio, música de caja),
  `paseo` (remate relajado, swing). Cada sección suena hasta la siguiente; si la última llega al final, acaba con un
  acorde sobre la última palabra. `nivel` en LU respecto de la voz antes del ducking de −6 dB (por defecto −13,5 a −16,
  tope −12).
- Efectos: whoosh, whoosh-corto, flash, golpe, martillo, paso, pasos, marcha, chapuzon, crujido, madera-rompe,
  metal-rompe, cadena, tintineo, traqueteo, oof, oofs, whoa, whoas, hurra, aplausos, murmullo, columpio, empujon.
  `dur` para los que duran, `nivel` (LU ingenuo; el motor resta 6 dB), `pan` −1…1.
- Ambientes (no se reducen): dia, dorado, agua, grillos, brisa, ciudad.
- El motor añade solo el flash (`FLASH_AT`) y un golpe por cada `KICKS` (`"flash": false` / `"golpes": false` los quita).

## `subtitulos.json` (solo si el usuario pide subtítulos)

`{ "activo": true, "color": "#FFFFFF", "destacado": "#FFD23F", "posicion": "abajo", "tamano": "normal" }` — los dibuja el
motor con las palabras de la voz (la que suena se tiñe de `destacado`). `posicion`: abajo, centro, arriba; `tamano`:
pequeno, normal, grande. No los dibujes en la escena ni toques `index.tsx`, `Subtitulos.tsx` o `rotulos.ts`.

## `portada.json`

`{ "titulo": "2–5 palabras", "destacado": "una de ellas", "en": "palabra del cuadro de portada" }` (o `"cuadro": n`).

## Antes de entregar

1. `node <motor>/comprobar-historia.mjs . --formato … --voz-estimada` sin ✘.
2. `node <motor>/fotos.mjs . out/fotos/x_ <un cuadro por golpe> 0.5 --formato … --voz-estimada`, y mirar cada foto
   contra las trampas de lectura de SKILL.md.
3. `python3 <motor>/comprobar-look.py out/fotos/x_*.jpg`: luma, negros, saturación, croma, líneas de tinta, vacío, limón y
   lavanda contra la referencia. Arregla los ⚠ (los consejos dicen cómo) o déjalos decididos en fuentes/revision.md.
4. Si quieres ver el corto entero sin voz: `node <motor>/probar.mjs . out/ensayo --formato …` (voz estimada, solo
   música y efectos; deja `qa/informe.md`, `look.md` y las hojas de 2 s).
