# Los videos de referencia, medidos

Cuatro videos de motion graphics que mandó el usuario (noviembre de 2026), revisados cuadro a cuadro (hojas cada
0,08–0,5 s) y medidos con `comprobar-movimiento.mjs`. Aquí está **cómo se mueven**, no su material: sus marcas,
textos y diseños son de otros y no se copian.

| | R1 · anuncio de agencia local | R2 · spot de app de idiomas | R3 · demo de producto (agente IA) | R4 · spot de app de música |
|---|---|---|---|---|
| Formato | 720×1280, 25 fps | vertical (pantalla 16:9 filmada) | vertical (pantalla 16:9 filmada) | 1276×718, 30 fps |
| Duración | 24,2 s | 21,9 s | 52,6 s | 8,9 s |
| Movimiento medio por cuadro¹ | 4,61 | 1,78 | 1,27 | 2,83 |
| Cuadros casi quietos | 30 % | 26 % | 30 % | 21 % |
| Tramo quieto más largo (sin el final) | 0,72 s | 0,43 s | 0,90 s | 0,23 s |
| Reposo final | 1,0 s | 1,7 s | 0,8 s | 1,1 s |
| Cortes secos | 10, todos «de color» en una palabra² | 0 | 2 | 0 |
| Cambio de escena cada | ~1,5–2,5 s | ~2–3 s | ~2–4 s | ~1–2 s |

¹ Diferencia media por píxel entre cuadros (gris, 96×96, 0–255). ² El fondo cambia de golpe (blanco → gradiente
naranja → blanco) mientras la palabra sigue en su sitio: el golpe va con la voz. En la partitura es la transición
`color`, con motivo.

**Lo que se toma como norma** (y miden las dos auditorías): ningún tramo quieto de más de ~0,7–1 s fuera del final
y de lo que se lee; reposo final de 1–2 s; cero cortes secos salvo golpes de color con motivo; un cambio de escena
cada 1,5–3 s; 1–2 eventos visibles por segundo.

## Lo que hace cada uno

**R1 · anuncio de agencia local (texto cinético + interfaz).** Fondo oscuro con un gradiente morado que respira.
Las palabras entran una a una desde el desenfoque, sincronizadas con la voz; la palabra clave en un color de neón
con brillo. Esa palabra se desenfoca y de ella crece una barra de búsqueda que se escribe sola (con su cursor) y se
encoge mientras sube; un teléfono entra girando en 3D con desenfoque de movimiento y muestra el resultado; la
tarjeta del resultado se enciende con un borde de color. Una tarjeta oscura con borde luminoso se inclina en
perspectiva, se vuelve un mapa que llena la pantalla y se recorta en una cuña con pines de colores que laten. La
tarjeta gira como una carta y del otro lado sale otra, blanca. Golpes de fondo (blanco ↔ gradiente naranja-rosa) en
las palabras fuertes; una foto real entra entre dos palabras que se separan para hacerle sitio. Cierra: la escena
se encoge en un círculo sobre naranja y de ahí sale el logo, que se arma con brillo y reposa.
→ Entradas `palabra`/`desenfoque`, `buscador` + `escribe`, `gira3d`, `tarjeta` con `resalta`, transiciones
`morph`, `zoom`, `giro`, `color`, `forma` (`cierra`).

**R2 · spot de app de idiomas (el hilo de luz).** Fondo negro-verde. Una **línea de luz verde** cose todo el video:
dibuja el subrayado del logo, se vuelve el camino por el que llega un teléfono, envuelve la racha de días, subraya la
fila del ranking, se vuelve la onda de audio de una videollamada, se ramifica en un árbol de habilidades (cada rama
termina en un ícono de color) y subraya la frase final. La mascota aparece con un estallido de rayos y vuelve al
final. Un contador de racha rueda (2 → 86 → 286 → 365) mientras los días de la semana se encienden uno a uno. En el
ranking, la fila «tú» sube del 7.º al 1.º. Entre escenas, desenfoque de movimiento siguiendo a la luz.
→ `hilo` de escena y transición `hilo`, `contador`, `lista` con `reordena`, `personaje` que vuelve, `linea`.

**R3 · demo de producto (interfaz real, cámara viva).** Un contador de vistas rueda hasta 718.348 debajo de un video
que se vuelve teléfono; paneles de la interfaz real (estadísticas, página web, planificador, publicación) se suceden
con empujes de cámara lentos y constantes, desenfoque de foco (la tarjeta de atrás borrosa, la de delante nítida),
tarjetas que se apilan, textos que se escriben en un campo, un cursor que pulsa. Casi nada de corte: cada pantalla
nace del desenfoque de la anterior.
→ `ui`/`tarjeta` con `marco` y capturas (`buscar-recursos captura`), `contador`, `foco`, `aparta`, cámara `enfoca`.

**R4 · spot de app de música (forma que se transforma).** El logo cae desde arriba y se acomoda mientras el titular
se escribe letra a letra desde el desenfoque. El círculo del logo se vuelve el avatar de un artista (la forma lleva
de una escena a la otra); los demás avatares aparecen a los lados. Todo el bloque sube como un lienzo continuo
(título → párrafo → lista de canciones). Una píldora «All» sube desde abajo, aparecen «Friends» y «Podcasts», la
elegida se enciende, se agranda en una mancha verde que llena la pantalla y de ella sale la frase siguiente. Cierra
con el logo y su nombre.
→ `letra`, `morph` por forma, `paneo`, `chip` con `resalta`, `forma` que crece desde un elemento.

## El oficio común

De las referencias se toma el oficio (ritmo, curvas, continuidad, jerarquía), no su aspecto: la línea de R2, la
tipografía sans o la paleta corta son decisiones de esos videos, no reglas. Cada video elige las suyas.


- **Una paleta corta**: fondo (negro, blanco roto o un gradiente), texto, un acento con brillo.
- **Tipografía sans geométrica**, pesos 600–800, poco espacio entre letras en los titulares.
- **Profundidad**: sombras suaves, desenfoque de lo que está detrás, brillo del acento, grano fino, viñeta.
- **Curvas**: arranque rápido y llegada suave (ease-out), resortes en lo que «aterriza», nada lineal.
- **La cámara nunca se detiene**: empuje lento constante entre golpes.
- **Música con golpes** y efectos de aire (whoosh) en cada transición.

Para efectos concretos con su coreografía cuadro a cuadro (treinta, de maquetas 2,5D a tipografía), ver
[RECETAS.md](RECETAS.md).
