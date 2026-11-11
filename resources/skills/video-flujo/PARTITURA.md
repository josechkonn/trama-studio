# La partitura (`guiones/flujo.json`)

Todo el video en un JSON: escenas en orden, cada una con su locución, su fondo, su cámara, sus elementos y su
transición a la siguiente. Los ejemplos completos están en `ejemplos/`.

```json
{
  "titulo": "Hazla encontrable",
  "paleta": { "fondo": "#0a0b10", "texto": "#f5f6f8", "acento": "#3ee88a", "secundario": "#7c5cff", "suave": "#16181f" },
  "tipografia": "Avenir Next",
  "identidad": { "nombre": "Manual técnico de los 80", "porque": "…", "tipografiaTitulos": "DIN Condensed", "mayusculas": true, "espaciado": 0.04, "esquinas": 0, "sombra": "dura", "borde": 3, "superficie": "blanca", "movimiento": "mecanico", "acabado": "escaneo" },
  "hilo": { "color": "#3ee88a", "grosor": 6, "brillo": 1 },
  "cola": 1.2,
  "portada": { "titulo": "Hazla encontrable", "destacado": "encontrable", "t": 17.5 },
  "escenas": [ { "locucion": "…", "fondo": {…}, "camara": {…}, "elementos": […], "transicion": {…}, "hilo": {…}, "lectura": […] } ]
}
```

- `paleta`: un fondo, un texto, **un** acento (lo que importa), un secundario (opcional) y `suave` (fondo de
  tarjetas). Un color, un significado en todo el video.
- `identidad`: **la forma propia de este video**, inventada para su tema (ver abajo). Sin ella sale el look de
  serie y `comprobar-partitura` lo avisa.
- `tipografia`: la del texto corrido (de la lista de abajo).
- `hilo`: el color y grosor del hilo de luz si el video lo usa (o `null`).
- `cola`: segundos de reposo después de la última palabra (0,4–2,5; por defecto 1,2).
- `portada.t`: el segundo del cuadro de portada (si no, el de la primera escena ya entrada).

## Escenas de autor (`lienzo`)

**La forma principal de hacer una escena de calidad.** En vez de armarla con piezas del kit, la diseñas entera como un
componente tuyo a pantalla completa (`flujo/componentes/<Nombre>.tsx`), con la técnica que pida la idea
([TECNICAS.md](TECNICAS.md)): 3D, collage, isometría, tipografía cinética, stop motion, UI… El motor la ancla a la voz,
la encadena con las transiciones y la audita igual que el resto. Los `elementos` del kit son opcionales y van encima.

```json
{
  "locucion": "Le pasé mi idea a la inteligencia artificial y abrió el estudio.",
  "lienzo": { "nombre": "CieloPortatil", "momentos": { "abre": "abrió el estudio" }, "props": { "pedido": "Hazme un video cinematográfico" } },
  "elementos": [ { "id": "c1", "tipo": "chip", "texto": "Le pasé mi idea", "x": 0.27, "y": 0.2, "entra": { "en": "Le pasé" } } ],
  "transicion": { "tipo": "foco" }
}
```

- `nombre`: el componente (PascalCase). `props`: lo que le pasas (textos, rutas de recursos, colores).
- `momentos`: nombres → palabras de su locución; el componente los recibe **ya en segundos absolutos** (`momentos.abre`).
- `camara: true` lo pone dentro de la cámara de la escena (empuje, enfoca); por defecto va fijo a pantalla completa.
  `delante: true` lo pinta encima de los elementos.
- El `fondo` se ignora en la práctica (el lienzo cubre la pantalla): ponlo del color base por si el lienzo tarda.

El componente recibe:

```tsx
// t: segundo del video · local: segundo dentro de la escena · inicio, fin, dura · cuadro
// momentos: {nombre: segundo} · palabras: [{p, t}] cada palabra dicha con su segundo · en('palabras', mas?) → segundo
// ancho, alto (px del cuadro) · paleta · fuente, fuenteTitulos (familias CSS) · amplitud (de la voz, 0–1) · kit (curvas)
import { tramo, outExpo, Particulas, Texto3D, Cursor, Sticker, Grano, iso, BloqueIso, DefsLiquido, DefsHervor, aPasos, azar } from '../kit/autor'
export default function MiEscena({ t, inicio, momentos, en, ancho, alto, paleta, fuenteTitulos }: any) {
  const llega = outExpo(tramo(t, en('la palabra'), 0.5))
  return <div style={{ position: 'absolute', inset: 0, background: '#f4f1ea' }}>…</div>
}
```

Ejemplos completos y renderizados en `ejemplos/autor/` (partitura + componentes): úsalos para ver **cómo se construye**
un lienzo de calidad, no como look.

## Tipografías propias (`fuentes`)

Cualquier tipografía de Google Fonts o Fontshare: `node <skill>/scripts/buscar-recursos.mjs fuente "Clash Display"
--pesos 600,700` la baja a `recursos/fuentes/` y te da el bloque para la partitura:

```json
"fuentes": [ { "familia": "Clash Display", "src": "recursos/fuentes/clash-display-700.woff2", "peso": "700" } ],
"tipografia": "Inter Tight", "identidad": { "tipografiaTitulos": "Clash Display" }
```

Se cargan antes del primer cuadro y valen en los elementos del kit y en tus lienzos (`fuenteTitulos`, o
`fontFamily: "'Clash Display'"`). Para texto 3D, la misma con `--ttf`.

## Identidad (`identidad`)

Cada video tiene su carácter, sacado de un referente que pegue con el tema (un manual técnico, un cartel suizo, una
libreta, un letrero de neón, un fanzine…). El kit la aplica a todo, así que con pocos campos cambia el video entero:

| Campo | Qué cambia | Valores |
|---|---|---|
| `nombre`, `porque` | Nombre del look y por qué encaja (lo leen los videos siguientes para no repetirlo) | texto |
| `tipografiaTitulos` | Titulares (texto ≥ 60 px o peso ≥ 750) y títulos de tarjeta; `tipografia` (arriba) es la del resto | Inter, Avenir Next, Avenir Next Condensed, Futura, Helvetica Neue, Gill Sans, Optima, Trebuchet MS, Verdana, DIN Alternate, DIN Condensed, Impact, Rockwell, Didot, Bodoni 72, Baskerville, Georgia, Palatino, Charter, New York, American Typewriter, Courier New, Menlo, Copperplate, Marker Felt, Chalkboard SE, Phosphate, Silom |
| `mayusculas`, `espaciado`, `peso`, `alinear` | Tratamiento de los titulares y alineación por defecto | bool · −0,04…0,2 em · 300…900 · izquierda/centro/derecha |
| `esquinas` | Redondeo por defecto de tarjetas, fotos y videos | 0 (recto) … 80 px |
| `sombra` | Sombra de tarjetas y fotos | `suave` (flota), `dura` (desplazada, de cartel), `brillo` (halo del acento), `ninguna` |
| `borde` | Contorno de tinta (color del texto) en tarjetas y fotos | 0…10 px |
| `superficie` | Relleno de las tarjetas | `blanca`, `vidrio`, `tinta` (el acento), `oscura` |
| `movimiento` | Cómo llega lo que no dice `entra.como` | `elastico` (rebote), `seco` (máscara rápida), `flotante` (desenfoque lento), `mecanico` (desliza) |
| `acabado` | Textura sobre toda la imagen | `grano`, `escaneo`, `papel`, `vineta`, `ninguno` |

La identidad también decide lo que no está en la tabla: la paleta, qué fondos se usan, el trato de las fotos y las
transiciones preferidas. Los ejemplos de `ejemplos/` enseñan el formato, no un look.

## Tiempo: `en`, `mas` y `t`

Todo lo que ocurre (entradas, acciones, salidas, el hilo, las lecturas) dice **cuándo** con `en`: 1–4 palabras
**copiadas** de la `locucion` de su escena. El motor busca esas palabras en la voz real y lo pone en el segundo en
que se dicen. `mas` desplaza en segundos (`"mas": -0.3` llega un poco antes de la palabra: así se ve cuando se oye;
`"mas": 0.4` espera). `t` (segundos desde que empieza la escena) solo si no hay palabra que nombrarlo. Sin `en` ni
`t`, una entrada cae al principio de su escena (escalonadas 0,12 s).

## Posición y tamaño

`x`, `y`: el **centro** del elemento, en fracciones del cuadro (0–1). `ancho`/`alto`: fracción del ancho/alto del
cuadro. `tam`: tamaño de letra en px (lienzo de lado corto 1080). `capa`: orden (mayor, delante). `rot`: grados.
`vida`: cuánto flota por su cuenta (1 por defecto, 0 para clavarlo, 2 para que se note).

## Elementos

| `tipo` | Para qué | Campos |
|---|---|---|
| `texto` | La palabra clave, el titular | `texto`, `tam`, `peso` (400–900), `color`, `destacar` (palabras en el acento), `brillo`, `alinear` |
| `contador` | Un número que rueda (frena al llegar) | `desde`, `hasta`, `prefijo`, `sufijo`, `decimales`, `tam`, `brillo` |
| `imagen` | Foto, recorte, captura, ilustración | `src`, `ancho`, `alto`, `ajuste` (`cubre`/`contiene`), `redondeo`, `sombra`, `trato`, `tonos`, `contorno` (borde de tijera; los de `recursos/recortes/` van sin caja y con sombra que sigue la silueta) |
| `logo` | Un logo con su color | `src`, `ancho`, `brillo` |
| `icono` | SVG de una tinta, teñido con la paleta | `src`, `ancho`, `color`, `brillo` |
| `tarjeta` / `ui` | Panel, pantalla de app, ventana | `marco` (`telefono`, `ventana`, `ninguno`), `src` (la captura), `titulo`, `subtitulo`, `texto`, `relleno`, `vidrio`, `hijos` (elementos dentro, con x/y relativos a la tarjeta) |
| `lista` | Ranking, tabla, opciones | `filas`: [{`texto`, `valor`, `icono`, `color`, `yo`}], `tam` |
| `chip` | Píldora/botón/etiqueta | `texto`, `tam`, `relleno` (se enciende con `resalta`) |
| `buscador` | Barra de búsqueda que se escribe | `texto` o la acción `escribe`, `tam` |
| `forma` | Círculo, píldora, rectángulo, anillo, mancha | `forma`, `relleno`, `trazo`, `brillo` |
| `linea` | Trazo que se dibuja (flecha, camino, conexión) | `puntos` [[x,y],…] en fracciones del cuadro, `trazo`, `tam` (grosor) |
| `grafico` | Barras, línea, anillo | `grafico`, `datos`, `etiquetas` |
| `video` | Un clip (sin sonido) | `src` (los de `buscar-recursos.mjs clip`) |
| `lottie` | Animación de LottieFiles (ícono o personaje animado), arranca en su `entra` | `src` (`recursos/lottie/*.json`), `ancho`, `alto`, `bucle` (true), `velocidad` (1), `retraso` (s), `filtro` (CSS, p. ej. `hue-rotate(40deg)`) |
| `personaje` | El personaje del usuario ([PERSONAJES.md](PERSONAJES.md)) | `src` o `poses`, `pose`, `boca`, `partes`, `habla`, `mira` |
| `componente` | Lo que no está aquí: lo programas tú | `nombre`, `props` (ver abajo) |

## Entradas (`entra.como`)

`desenfoque` (de borroso a nítido, la de las referencias), `sube`, `baja`, `escala` (resorte con rebote),
`mascara` (se descubre de abajo arriba), `letra` (letra a letra desde el desenfoque), `palabra` (palabra a palabra),
`escribe` (con cursor), `dibuja` (líneas, anillos), `gira3d` (llega girando en 3D, como un teléfono que entra),
`rebote` (cae y rebota), `punto` (nace de un punto), `desliza` (+ `desde`: `izquierda`…), `aparece` (solo opacidad:
casi nunca). `dura` cambia su duración. `sale` usa los mismos nombres; sin `sale`, el elemento se va con la transición.

## Acciones (`acciones`: [{`en`, `hace`, …}])

| `hace` | Qué | Campos |
|---|---|---|
| `mueve` | Viaja a otra posición (con desenfoque de movimiento) | `x`, `y`, `dura` |
| `escala` | Crece o encoge | `escala` |
| `gira` | Da una vuelta | `grados` |
| `pulso` | Late una vez | — |
| `salta` | Salta (con aplastar y estirar en el personaje) | — |
| `sacude` | Se sacude (error, «no») | — |
| `resalta` | Se enciende con el acento (texto clave, chip, fila, buscador) | `dura` |
| `subraya` | Un subrayado de luz se dibuja bajo el texto | `dura` |
| `colorea` | Cambia de color | `color` |
| `aparta` / `vuelve` | Se apaga y desenfoca para dar el foco a otro / vuelve | — |
| `cuenta` | El contador rueda | `desde`, `hasta`, `dura` |
| `reordena` | La lista cambia de orden | `orden`: las filas en su orden nuevo (índices de `filas`; `[4,0,1,2,3]` sube la 5.ª al primer puesto) |
| `escribe` | El buscador o texto se escribe | `texto` |
| `enfoca` / `aleja` | La cámara va al elemento y se acerca / vuelve | `zoom` (se limita para que no se salga) |
| `pose` / `mira` / `habla` / `mueve-parte` | Del personaje | `pose`, `direccion`, `dura`, `parte` + `grados` |

## Fondo de la escena (`fondo`)

| `tipo` | Cómo se ve | Para qué |
|---|---|---|
| `vivo` | Manchas de luz que derivan despacio | La base tranquila (no más de 2 escenas seguidas) |
| `malla` | Gradiente de varios colores que se mueve rápido | El golpe de color, el giro de la historia |
| `rayos` | Haces de luz que giran desde `centro` | El dato que deslumbra, la revelación, la marca |
| `anillos` | Ondas que se abren desde `centro` | Energía, alcance, señal, algo que se expande |
| `particulas` | Polvo de luz que sube y parpadea | Lo técnico, lo pequeño, la profundidad |
| `lineas` | Estelas de velocidad en diagonal | Velocidad, urgencia, avance, «cada vez más» |
| `rejilla` | Puntos que se desplazan | Datos, planos, tecnología |
| `degradado` / `plano` | Gradiente que gira apenas / un color | Un cambio de mundo (una base clara o del acento) |
| `imagen` / `video` | Foto o clip (+ `src`, `trato`, `oscurecer`/`aclarar` 0–1) | Un lugar o una cosa real |
| `textura` | Una textura real de internet (+ `src`, `trato`) | Papel, hormigón, metal: materia, no luz |
| `papel` | Papel claro con fibra y manchas (sin archivo) | Lo explicativo, lo editorial; el texto pasa a oscuro |
| `blanco` | Estudio claro y limpio | Un dato limpio, una marca, un respiro |
| `negro` | Negro puro, solo grano | El golpe, el silencio, lo serio |

**Sobre fondo claro** (`papel`, `blanco`, una base clara o `"claro": true`) el texto y las tarjetas pasan solos a
oscuros. `paleta` en el fondo cambia colores solo en esa escena: `{"acento": "#0a6cff"}` (un acento que se lea sobre
papel), `{"texto": "#ffffff"}`. `trato` y `tonos` tratan la foto o la textura (ver RECURSOS.md).

`colores`: el primero es la base, los demás las luces (con transparencia: `#3ee88a55`); en los fondos con forma, la
primera luz es el halo y la forma toma el primer color que no sea oscuro. `centro`: `[x, y]` de donde salen rayos,
anillos y el halo (ponlo detrás de lo que importa). `grano` (0–0,15), `velocidad`. **El fondo cambia con la idea:**
nunca tres escenas seguidas con el mismo tipo y la misma base, al menos 4 tipos en un video de 12 escenas y al
menos dos escenas fuera del neón oscuro (papel, blanco, negro, textura o foto): la auditoría lo exige.

## Cámara (`camara`)

`desde` → `hasta` a lo largo de la escena: `{ "x": 0.5, "y": 0.5, "zoom": 1, "rot": 0 }` (el punto del cuadro que
queda al centro, el acercamiento y el giro). Por defecto, un empuje lento 1 → 1,06. Además la cámara **sigue la
acción** (se inclina hacia lo último que entró o actuó; `"sigue": false` para fijarla) y respira apenas. `enfoca` y
`aleja` la llevan a un elemento.

## Transiciones (`transicion`, en cada escena menos la última)

| `tipo` | Cómo se ve | Ancla |
|---|---|---|
| `morph` | Un elemento viaja y se transforma en el de la siguiente (posición, tamaño, contenido) | `de` (id aquí), `a` (id en la siguiente). El destino no hace entrada: llega por el morph |
| `zoom` | La cámara atraviesa el elemento `de` y la siguiente nace desde dentro | `de` |
| `forma` | Un círculo/píldora se abre desde `de` y descubre la siguiente (`sentido: "cierra"`: la escena se encoge en un círculo) | `de`, `forma`, `sentido` |
| `hilo` | El hilo de luz sale de `de`, arrastra la escena y llega a `a` | `de`, `a` |
| `giro` | La escena gira como una tarjeta y del otro lado está la siguiente | `de` (eje) |
| `barrido` | Paneo rápido con desenfoque de movimiento | `direccion` |
| `paneo` | La cámara se desplaza a la siguiente como en un lienzo continuo | `direccion` (por defecto `arriba`) |
| `foco` | Desenfoque de una a otra (rack focus) | — |
| `fundido` | Fundido con escala: el último recurso | — |
| `color` | Golpe seco de fondo en una palabra, con lo demás en su sitio | `motivo` obligatorio |
| `corte` | Corte seco | `motivo` obligatorio; uno cada 15 s como mucho |

`dura` cambia su duración (se centra en el corte de la voz y nunca pasa del 90 % de una escena). La escena nueva no
puede revelarse vacía: lo primero que entra, con `"mas": -0.3`, o que lo traiga la transición.

## El hilo de luz (`hilo` de la escena)

`{ "puntos": [[0.1, 0.6], [0.5, 0.3], [0.9, 0.5]], "en": "palabras", "dura": 0.9, "color": "#hex" }`: una línea
brillante que se dibuja por esos puntos (curva suave), se queda mientras dura la escena y se va con la cola
persiguiendo a la cabeza. Úsalo para subrayar, rodear, conectar dos cosas o llevar la mirada; con la transición
`hilo`, la luz cruza de una escena a la otra.

## Lectura (`lectura`)

`[{ "en": "palabras", "segundos": 1.5 }]`: un tramo en que se permite quietud porque hay que leer (una cita, una
lista larga). Como mucho 3 s; para más, parte el texto.

## Componentes propios

Lo que no está en la tabla de elementos se programa: `flujo/componentes/<Nombre>.tsx` (en la carpeta de
investigación; nombre en PascalCase), con un `export default`. En la partitura: `{"tipo": "componente", "nombre":
"<Nombre>", "props": {…}, "x", "y", "ancho", "entra", "acciones"}`. Recibe:

```tsx
import React from 'react'
// t: segundo del video · el: el elemento de la partitura (sus entra.t y acciones[].t ya en segundos)
// est: su estado (opacidad, revelado 0–1, resalte 0–1…) · ancho/alto: el cuadro en px · paleta, fuente
// amplitud: la de la voz en este cuadro (0–1) · kit: tramo, salida, suave, resorte, campana, ruido, mezclar, limitar
export default function Mapa({ t, el, est, ancho, paleta, kit, ciudades = [] }: any) {
  const p = kit.salida(kit.tramo(t, el.entra.t, 1.2))           // 0→1 en 1,2 s desde que entra
  return <svg width={ancho * (el.ancho ?? 0.6)} viewBox="0 0 100 100">…</svg>
}
```

Todo depende de `t` (sin relojes, sin aleatorio sin semilla: `azar('semilla')` del kit de autor). Además de React, SVG y CSS puedes importar el kit de autor (`../kit/autor`) y las librerías del runtime: `gsap`, `@remotion/lottie`, `@remotion/noise`, `@remotion/shapes`, `@remotion/paths`, `@remotion/motion-blur`, `@remotion/layout-utils`, `three` y `@remotion/three` (recetas en [DIRECCION-MOTION.md](DIRECCION-MOTION.md#8-lottie-librerías-y-componentes-propios)). Los recursos, con
`staticFile('recursos/...')` de `remotion`. Pruébalo con `probar.mjs` antes de entregar la fase.
