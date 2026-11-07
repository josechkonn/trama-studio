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
9. **Variedad: cada escena es otro cuadro.** Moverse mucho no basta: si todas las escenas ponen el título arriba, el
   subtítulo debajo y el personaje en el centro sobre el mismo fondo, el video se siente como una plantilla con otro
   texto aunque todo lata. Por escena cambian **el encuadre** (el número enorme a un lado y el personaje al otro, el
   objeto llenando la pantalla, el texto abajo, la cámara que entra a un detalle), **el fondo** (cambia con la idea:
   `rayos` para el dato que deslumbra, `anillos` para energía o alcance, `lineas` para velocidad o urgencia,
   `particulas` para lo técnico, `malla` para el giro, `rejilla` para datos, una foto oscurecida para un lugar real, un
   color de base distinto para cambiar de mundo) y **el sitio del personaje** (a un lado, abajo, grande en primer
   plano, asomado en una esquina; que salga y vuelva). Antes de escribir, dibuja cada escena en una línea: «número
   enorme arriba a la izquierda, gato abajo a la derecha señalándolo, rayos detrás».
10. **Algo que mirar en cada escena.** Un dato tiene su imagen: barras que crecen para comparar, un anillo que se
    llena para un porcentaje, el mapa o la foto del lugar, el logo real, una captura, un ícono grande. Una tarjeta
    con solo un título y una línea gris no se lee en un teléfono: llénala con `hijos` (un gráfico, un número, íconos)
    o una captura. Si declaras `hilo`, que aparezca en una de cada tres o cuatro escenas y cosa el video.
11. **Que no parezca hecho con IA.** Luces de neón sobre un fondo oscuro en todas las escenas es lo primero que sale
    y lo que más delata un video genérico. Mezcla mundos: una escena de papel o blanco con texto oscuro, un golpe en
    negro puro, la foto real del lugar en duotono, una textura de hormigón o metal, un recorte con borde de tijera.
    El neón es un recurso más, no el estilo entero. Y los recursos, reales: la foto de la central, no el ícono de una
    fábrica; la ciudad de noche, no un mapa de una tinta.
12. **Cierre que reposa.** La última escena trae el remate (la marca, la frase de cierre) con una acción final (pulso,
   resalta, el logo que se arma) y reposa como mucho 2 s.
13. **Sonido.** El motor pone whoosh en cada transición orgánica, pop en lo que llega con resorte y golpe en los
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
| Mismo fondo en todo el video | `el mismo fondo … tres veces seguidas` / `Solo N tipo(s) de fondo` | Cambia el tipo o el color de base cuando cambia la idea (punto 9) |
| Escenas que son la misma plantilla | `la misma composición … tres veces seguidas` | Recompón el encuadre o haz que la cámara viaje (`desde`/`hasta` distintos, `enfoca`) |
| Personaje clavado en el centro | `El personaje está en el mismo sitio y con el mismo tamaño` | Cámbialo de sitio y tamaño por escena; `mueve` dentro de la escena |
| Diapositivas de texto | `escenas solo tienen texto` | Un gráfico, ícono grande, foto, logo o interfaz por escena |
| Tarjeta vacía | `la tarjeta solo tiene título` | `hijos` con un gráfico o un número, o una captura en `src` |
| El personaje encima del texto o de un gráfico | `«pj» tapa el N % de …` (partitura) y la hoja de revisión | Otra `y`, el otro lado o más pequeño; si salta, deja aire encima |
| Dos escenas que en el render se ven iguales | `se ven casi iguales` (revisar.mjs) | Cambia fondo, encuadre o sitio de las cosas en una de las dos |
| Todo neón oscuro | `escenas son luces de neón sobre fondo oscuro` | Papel, blanco, negro, textura o foto en al menos dos escenas (punto 11) |
| Solo íconos | `escenas tienen una imagen real` | Fotos de lo que se nombra, recortadas y tratadas (RECURSOS.md) |
| Final eterno | `El final se queda quieto` | Una acción final o menos `cola` |
| Movimiento medio bajo en el render | `Se siente lento` (comprobar-movimiento) | Más viajes (`mueve`), cámara con más recorrido (`desde`/`hasta`), entradas más grandes |
| Micro-movimiento solo (escribir, resaltar) | `Casi quieto` en el render aunque la partitura pasa | Acompáñalo de cámara: `enfoca` al escribir, `mueve` de otro elemento |

## Antes de entregar la fase 1

- [ ] `comprobar-partitura.mjs` sin ✘ (con la voz estimada; con la real se vuelve a comprobar en el montaje).
- [ ] Ensayaste con `probar.mjs`, abriste `revision/escenas.png` y las siete preguntas de `REVISAR.md` salen sí.
- [ ] La cadena de transiciones se puede contar en una frase y el elemento conductor está al principio y al final.
- [ ] Cada recurso existe, lo miraste y tiene su crédito.
- [ ] Si hay personaje: hace algo cada 2–3 s, sus poses existen y no está en el mismo sitio en todas las escenas.
- [ ] Ninguna escena es la anterior con otro texto: cambia el encuadre, el fondo o la cámara.
- [ ] Si hay componentes propios: `probar.mjs` compila y su hoja se ve bien.
- [ ] En vertical, nada importante en los 480 px de abajo ni en los 160 de la derecha.
- [ ] El primer segundo ya engancha (algo grande entrando, un número, el personaje cayendo), no un fondo vacío.
