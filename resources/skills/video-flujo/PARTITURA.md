# La partitura (`guiones/flujo.json`)

Todo el video en un JSON: escenas en orden, cada una con su locución, su fondo, su cámara, sus elementos y su
transición a la siguiente. Los ejemplos completos están en `ejemplos/`.

```json
{
  "titulo": "Hazla encontrable",
  "paleta": { "fondo": "#0a0b10", "texto": "#f5f6f8", "acento": "#3ee88a", "secundario": "#7c5cff", "suave": "#16181f" },
  "tipografia": "Inter",
  "hilo": { "color": "#3ee88a", "grosor": 6, "brillo": 1 },
  "cola": 1.2,
  "portada": { "titulo": "Hazla encontrable", "destacado": "encontrable", "t": 17.5 },
  "escenas": [ { "locucion": "…", "fondo": {…}, "camara": {…}, "elementos": […], "transicion": {…}, "hilo": {…}, "lectura": […] } ]
}
```

- `paleta`: un fondo, un texto, **un** acento (lo que importa), un secundario (opcional) y `suave` (fondo de
  tarjetas). Un color, un significado en todo el video.
- `hilo`: el color y grosor del hilo de luz si el video lo usa (o `null`).
- `cola`: segundos de reposo después de la última palabra (0,4–2,5; por defecto 1,2).
- `portada.t`: el segundo del cuadro de portada (si no, el de la primera escena ya entrada).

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
| `imagen` | Foto, captura, ilustración | `src`, `ancho`, `alto`, `ajuste` (`cubre`/`contiene`), `redondeo`, `sombra` |
| `logo` | Un logo con su color | `src`, `ancho`, `brillo` |
| `icono` | SVG de una tinta, teñido con la paleta | `src`, `ancho`, `color`, `brillo` |
| `tarjeta` / `ui` | Panel, pantalla de app, ventana | `marco` (`telefono`, `ventana`, `ninguno`), `src` (la captura), `titulo`, `subtitulo`, `texto`, `relleno`, `vidrio`, `hijos` (elementos dentro, con x/y relativos a la tarjeta) |
| `lista` | Ranking, tabla, opciones | `filas`: [{`texto`, `valor`, `icono`, `color`, `yo`}], `tam` |
| `chip` | Píldora/botón/etiqueta | `texto`, `tam`, `relleno` (se enciende con `resalta`) |
| `buscador` | Barra de búsqueda que se escribe | `texto` o la acción `escribe`, `tam` |
| `forma` | Círculo, píldora, rectángulo, anillo, mancha | `forma`, `relleno`, `trazo`, `brillo` |
| `linea` | Trazo que se dibuja (flecha, camino, conexión) | `puntos` [[x,y],…] en fracciones del cuadro, `trazo`, `tam` (grosor) |
| `grafico` | Barras, línea, anillo | `grafico`, `datos`, `etiquetas` |
| `video` | Un clip (sin sonido) | `src` |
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

`tipo`: `vivo` (manchas de luz que derivan: el de casi siempre), `malla` (gradiente de varios colores que se mueve,
para golpes de color), `degradado`, `plano`, `rejilla` (puntos que se desplazan), `imagen`/`video` (+ `src`,
`oscurecer` 0–1). `colores`: el primero es la base, los demás las luces (con transparencia: `#3ee88a55`). `grano`
(0–0,15), `velocidad`. Varía el fondo cuando cambia la idea; un golpe de color (`malla`) marca el giro.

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

Todo depende de `t` (sin estado ni `useEffect`), solo React, SVG y CSS (sin librerías nuevas). Los recursos, con
`staticFile('recursos/...')` de `remotion`. Pruébalo con `probar.mjs` antes de entregar la fase.
