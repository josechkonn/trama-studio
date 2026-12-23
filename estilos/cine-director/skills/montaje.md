# Montaje y etalonaje

Se lee en **Montaje y etalonaje**. Antes se ejecuta `checks/material.mjs`; al terminar, `checks/video.mjs`.

## Orden de trabajo
1. Línea de tiempo con la voz y la música; si la voz es del creador, ya editada y con el guion realineado a ella (`skills/sonido.md`); los planos se colocan en los t del guion (encaje al fotograma: 25 fps → 0,04 s; 30 fps → 0,033 s).
2. Se elige el tramo de cada toma: la acción empieza 2–4 fotogramas después del corte. Si el plano se elige por un gesto, el corte de entrada cae en la pose de partida (0,3–0,8 s antes de que el gesto arranque): el espectador tiene que verlo ocurrir; una pose ya completada no es un gesto.
3. Recortes y fondos (ver `skills/fondos-y-recortes.md`).
   Las escenas digitales las reajusta el motor a la voz real y al formato: no se recortan, no se etalonan ni llevan movimiento de cámara, y ya escriben su texto.
4. Cambios internos de los planos largos (Pulso): uno cada ~0,5 s: push-in del 2–5 %, revelado de un elemento, texto clave, cambio de color.
5. Transiciones de la ficha. Cada corte cambia escala, ángulo o eje como dice el guion; un plano no se fabrica cambiando solo el color o las franjas, y ningún reencuadre pasa de 1,3x.
6. Etalonaje por escena (ver `skills/color.md`), texturas al final.
7. Texto y stickers; mezcla; exportación en los dos formatos.

## Qué hace el motor de montaje con la columna «transición»
- «corte» entre dos planos de 0,6 s o más: se alterna corte seco y desenfoque; si cambia la escena, desenfoque.
- «desenfoque», «fundido», «barrido»: la toma sale desenfocada 3–4 fotogramas y la siguiente entra desenfocada 3–4 fotogramas (`gblur` gaussiano 18 → 9 → 3 solo en cambios de escena, saltos temporales o transiciones de idea), con un whoosh audible y nivelado.
- «whip pan» / «barrido»: desenfoque direccional `dblur` (0° horizontal o 35° diagonal) + **snap-zoom de entrada/salida** (`+7–8 %`), reservado a cambios rápidos de energía o paso a pantalla en modo Pulso, con swish.
- **Criterio de director para zoom y desenfoque (prohibido aplicarlo por igual a todo el video):**
  - `push-in` (acercamiento 6–10 %): intimidad, atención creciente o frase clave de argumento; nunca si la toma ya tiene cámara en mano rápida.
  - `pull-out` (apertura 6–10 %): respiro tras plano cerrado, revelación espacial o cierre que muestra el conjunto.
  - `snap-zoom` (+7–8 % en 0,20 s): solo en cortes `barrido` o `flash` de giro narrativo (máx. 1–2 veces en el video, nunca en Tensión ni Contemplativo).
  - `fijo` / `en mano` (0 % zoom artificial): ráfagas cortas (`< 0,7 s`), planos con movimiento físico real o capturas de UI donde la lectura manda.
- «smash cut», «flash», «golpe»: destello con halo de 2 fotogramas, con golpe sonoro.
- «corte en beat», «corte seco» o planos de menos de 0,6 s: corte seco (ráfagas).
- Push-in dentro del plano: 6 % si la ficha dice push-in, 5 % en imágenes fijas y 3 % en planos de 1,4 s o más.
- **Edición rápida tras entrega**: los ajustes puntuales (`desde` de un plano, quitar música o recortar `fin`) se aplican mediante `edicion.json` reutilizando los planos que no cambian.

## Técnicas (cada una se justifica por la intención del plano)
| técnica | cuándo | medida |
|---|---|---|
| corte seco | siempre que nada pida otra cosa | — |
| match cut | continuidad de forma, movimiento o color entre escenas | coincidencia de posición ±5 % del cuadro |
| j-cut / l-cut | voz que adelanta o arrastra | 4–8 fotogramas |
| whip pan | euforia, cambio de lugar (solo Pulso) | 4–6 fotogramas con desenfoque direccional |
| speed ramp | acción física en Pulso | de 100 % a 30 % y vuelta en 6–10 fotogramas |
| smash cut a silencio | tensión, revelación | el audio cae a −∞ en el mismo fotograma |
| flash blanco o negro | golpes (Refs 1 y 2) | 1–2 fotogramas; como mucho uno de 0,5 s por video |
| barrido o desenfoque de color | cambio de paleta | 4–8 fotogramas (Ref 1: desenfoque 0,3 s) |
| letterbox animado | clímax o flashback en 16:9 | entra en 8–12 fotogramas |

## Texto y gráficos
- Mínimo: títulos de capítulo o palabras clave, 1–4 palabras, sans serif condensada o serif de cine.
- Tamaño: cuerpo ≥ 4 % del alto del cuadro (≥ 77 px en 9:16, ≥ 64 px en 16:9) y nunca menos de 64 px; peso regular o más, nunca light ni thin.
- La línea que hay que leer cabe entera en el 90 % seguro (máx. 3 líneas de 22 caracteres), frontal y en foco, y es lo único con contraste máximo. Hashes, fechas y código quedan pequeños y desenfocados como textura.
- Pantallas: una captura plana va frontal llenando el cuadro; si el plano pide ángulo, se usa la toma de pantalla filmada. Nunca una lámina girada con cuñas negras.
- Contraste ≥ 7:1 contra su zona; si la zona es irregular, franja o sombra detrás.
- Zona: la del guion (aire o franja), nunca sobre cara, barbilla ni torso; comprobado en el fotograma de los dos formatos.
- El texto entra y sale en el corte de su plano. El j-cut adelanta solo la voz, nunca el texto.
- **Animaciones de entrada, parpadeo y caja de selección (`contornee`):** además de entrar palabra por palabra de desenfocada a nítida, las frases alternadas de apoyo entran deslizadas **desde abajo hacia arriba** con máscara (`slide-up`); con moderación (**2–3 veces por video** cada uno), las palabras clave destacadas usan una **caja de selección punteada amarilla con 4 puntos en las esquinas** (`contornee`, `indice % 10 === 1`) o una entrada con **parpadeo de contorno** (`indice % 10 === 4`), ambos acompañados de su sonido `clave`.
- **Dónde va el texto (como en la referencia, según lo que hay en pantalla):** el motor recorta el sujeto de cada plano (rembg) y elige:
  - *a los lados de la cabeza* cuando la persona está centrada: las líneas alternan izquierda y derecha a la altura de los ojos («cómo · PUEDES · pasar»);
  - *apilado en el lado vacío* cuando el sujeto está a un lado («la / SOMBRA» junto al perfil);
  - *grande sobre la mitad vacía* cuando el sujeto es pequeño en un plano abierto («un / FOCO», «a / 45°»);
  - *grande al centro* cuando no hay sujeto (una pantalla, una textura);
  - *franja inferior* cuando el sujeto llena el cuadro o el análisis no está disponible.
- **Colores, pesos y lockup pegado (por el papel de cada palabra):** sin contorno negro; sombra suave desenfocada e interlineado superpuesto (`0,52`, con la línea inferior en capa superior y su sombra cayendo sobre la línea de arriba para crear el efecto de recorte/solape tipo `que / tengo` y `de / fondo`) con tracking apretado para que las líneas queden pegadas y ajustadas entre sí. Dentro de una misma línea, los conectores van en peso ligero (`Poppins Regular`, ~74 % del tamaño) junto al sustantivo/verbo en `SemiBold`/`ExtraBold` (como «de **fondo**»). Blanco para el resto; la palabra clave (una cifra o la palabra más larga) en amarillo #E6F03C y grande; cifras y claves de planos abiertos, gigantes; negaciones («sin», «no») en rojo, mayúsculas Black Italic («SIN FOCO»); cuando la oración cierra en su palabra clave en un plano lateral, libre o de franja, la clave va como etiqueta en caja (oscura con texto blanco o amarilla con texto oscuro, alternando, inclinada 2–3°).
- Los textos de la columna «texto · zona» se dibujan solo donde no hay voz (el texto sigue al audio), en la composición de su plano y al menos 1,2 s; un título que caería encima de la narración no aparece.
- Stickers o gráficos animados: 1–6 por video, 1–3 s, como mucho el 15 % del ancho (Refs: 10–15 % de ancho, 1,0–2,8 s). Prohibidos en Tensión y Contemplativo.

## Exportación
- `out/video.mp4`: H.264, 1080x1920 (o 1920x1080), 25 o 30 fps (24 si todo es rodaje), AAC 48 kHz 320 kbps.
- La versión del otro formato se saca del mismo proyecto reencuadrando el área protegida, no estirando.
- La duración del video y la del guion coinciden (±0,2 s).

## Revisión sobre fotogramas (antes de entregar)
`node checks/fotogramas.mjs <proyecto>` saca el fotograma de inicio, medio y final de cada plano al 50 %. Se abre cada imagen y se llena out/revision.md (`plantillas/revision.md`): holandés medido, halo y asentado del recorte, bordes de lámina en pantallas, línea entera y en foco, alto del texto, texto fuera de la cara, contraste, coronilla libre y si el gesto empieza dentro del plano. Se juzga el fotograma, no el parámetro.
