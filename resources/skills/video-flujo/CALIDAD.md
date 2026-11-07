# Calidad · cómo se hace un buen motion graphics en Flujo

Instrucciones para la IA que escribe la partitura. Vienen de medir los videos de referencia y de los errores que
salieron en las pruebas. Léelas antes de escribir `flujo.json` y repásalas antes de entregar.

## Lo que lo hace bueno

1. **Una cadena, no una lista de escenas.** Antes de escribir, cuenta el video como una sola frase encadenada: «el
   logo cae y se estira en una barra de búsqueda → la búsqueda escribe "restaurante" → el teléfono entra girando con
   el resultado → la tarjeta del resultado se acerca hasta ser un mapa → el mapa se recorta en un pin…». Si no puedes
   encadenarlo, todavía no hay concepto.
2. **Un elemento conductor.** Algo viaja por todo el video y lo cose: el hilo de luz, el logo, el personaje, una
   forma de color. Aparece en la primera escena y vuelve en la última.
3. **Cada escena nace de la anterior.** Elige la transición por lo que hay en pantalla:
   - hay un número o una imagen que importa → `zoom` a través de él;
   - el mismo objeto sigue en la siguiente (el logo, el personaje, un botón que se vuelve título) → `morph`;
   - algo redondo (un anillo, un avatar, un botón) → `forma` que se abre desde él;
   - dos ideas conectadas, un recorrido, un proceso → `hilo`;
   - una tarjeta, un teléfono, una cara y su revés → `giro`;
   - un cambio de tema con energía → `barrido`; una continuación (lo que sigue debajo) → `paneo`;
   - un golpe en una palabra (el giro de la historia) → `color`, con su `motivo`.
   Varía: nunca tres iguales seguidas; el `fundido` es el último recurso (≤ 1 de cada 3).
4. **Ritmo de palabra.** Un evento visible cada 0,5–1,2 s, anclado a la palabra que lo nombra. Las referencias
   cambian de escena cada 1,5–3 s y tienen 1–2 eventos por segundo. Escribe la palabra clave en pantalla, no la frase.
5. **Jerarquía.** En cada momento, una cosa grande y brillante (lo que se dice), dos o tres de apoyo, y lo demás
   apartado (`aparta`: se apaga y se desenfoca). El acento solo en lo que importa.
6. **Profundidad.** Capas (fondo vivo, tarjetas con sombra, el elemento delante), desenfoque en lo que está detrás,
   brillo en el acento, grano fino. Nada plano.
7. **Entradas con carácter.** Desenfoque → nítido para el texto, resorte (`escala`) para lo que «llega», `gira3d`
   para objetos (teléfonos, tarjetas), `letra`/`palabra` para el titular, `escribe` para búsquedas. Cada entrada
   ~0,5 s; las de texto largo, más (`dura`).
8. **Datos que se mueven.** Un número es un `contador` que rueda y frena; un ranking es una `lista` que se
   `reordena`; un porcentaje es un `grafico` anillo; una comparación son barras que crecen escalonadas.
9. **Cierre que reposa.** La última escena trae el remate (la marca, la frase de cierre) con una acción final (pulso,
   resalta, el logo que se arma) y reposa como mucho 2 s.
10. **Sonido.** El motor pone whoosh en cada transición orgánica, pop en lo que llega con resorte y golpe en los
    cortes: por eso las transiciones y las llegadas con `escala`/`rebote` tienen que caer en golpes del guion.

## Lo que lo arruina (y el ✘/⚠ que lo detecta)

| Error | Lo detecta | Arreglo |
|---|---|---|
| Un tramo sin nada que se mueva | `Quieto X s (a–b s)` | Una acción anclada a una palabra de ese tramo: `pulso` del número, `mueve` del título, `enfoca` la cámara, que entre un ícono. Si es para leer, `lectura` |
| Una escena que se revela vacía | `la transición la revela vacía` | Lo primero que entra, con `"mas": -0.3`, o la transición `morph`/`a` que lo trae |
| Cortes secos sin motivo | `un «corte» necesita «motivo»` / `Corte seco … que la partitura no declara` | Cambia a una orgánica. En el render, un corte no declarado suele ser una escena que termina antes de que llegue la siguiente o un elemento que aparece de golpe (`aparece`) |
| Texto que se sale (lo tapa TikTok) | `se sale de la zona segura` | En vertical, x ≈ 0,47, `ancho` ≤ 0,72, y entre 0,12 y 0,72; baja el `tam` |
| Frases enteras en pantalla | `N palabras en pantalla` | La palabra clave o el número; la frase la dice la voz |
| Texto que no se alcanza a leer | `no se alcanzan a leer` | Menos palabras o que se quede más (`sale` más tarde, `lectura`) |
| Todo entra a la vez | `Cinco cosas entran en menos de 0,3 s` | Escalona con `mas` (0,08–0,15 s entre cada una) o ánclalas a palabras distintas |
| Fundidos por todas partes | `el % de las transiciones son fundidos` | Ver el punto 3 |
| Personaje de adorno | `el personaje pasa X s con N acciones` | Que reaccione cada 2–3 s: `pose`, `salta`, `mira`, `señala` (pose), `habla` |
| Final eterno | `El final se queda quieto` | Una acción final o menos `cola` |
| Movimiento medio bajo en el render | `Se siente lento` (comprobar-movimiento) | Más viajes (`mueve`), cámara con más recorrido (`desde`/`hasta`), entradas más grandes |
| Micro-movimiento solo (escribir, resaltar) | `Casi quieto` en el render aunque la partitura pasa | Acompáñalo de cámara: `enfoca` al escribir, `mueve` de otro elemento |

## Antes de entregar la fase 1

- [ ] `comprobar-partitura.mjs` sin ✘ (con la voz estimada; con la real se vuelve a comprobar en el montaje).
- [ ] La cadena de transiciones se puede contar en una frase y el elemento conductor está al principio y al final.
- [ ] Cada recurso existe, lo miraste y tiene su crédito.
- [ ] Si hay personaje: hace algo cada 2–3 s y sus poses existen.
- [ ] Si hay componentes propios: `probar.mjs` compila y su hoja se ve bien.
- [ ] En vertical, nada importante en los 480 px de abajo ni en los 160 de la derecha.
- [ ] El primer segundo ya engancha (algo grande entrando, un número, el personaje cayendo), no un fondo vacío.
