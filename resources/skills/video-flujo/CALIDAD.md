# Calidad · cómo se hace un buen motion graphics en Flujo

Instrucciones para la IA que escribe la partitura. Vienen de medir los videos de referencia y de los errores que
salieron en las pruebas. Léelas antes de escribir `flujo.json` y repásalas antes de entregar.

## Las reglas son de oficio, no de contenido

Estas instrucciones dicen **cómo** tiene que moverse, leerse y encadenarse un buen motion graphics. **Qué** se ve
(qué objetos, qué metáforas, qué recursos, qué fondos, si hay o no una línea, un personaje o un logo que viaja) lo
decides tú para ESTE video, a partir de su tema y de su identidad ([PARTITURA.md](PARTITURA.md#identidad-identidad)).
Ningún elemento es obligatorio ni es la firma del estilo: ni el hilo de luz, ni los rayos, ni las tarjetas, ni el
contador. Si dos videos seguidos se parecen, falló la dirección aunque las auditorías pasen.

## El cómo (lo que no se negocia)

1. **Una cadena, no una lista de escenas.** Antes de escribir, cuenta el video como una sola frase encadenada en la
   que cada imagen sale de la anterior. Si no puedes encadenarlo, todavía no hay concepto. Qué se encadena es tuyo.
2. **Cada escena nace de la anterior.** La transición sale de algo que está en pantalla (`de`/`a`), no se pega
   encima. Elige la que pida lo que hay: algo que sigue → `morph`; algo que importa → `zoom` a través; una forma →
   `forma` desde ella; un objeto con dos caras → `giro`; una continuación → `paneo`; energía → `barrido`; un golpe
   que cuenta algo → `color` con `motivo`. Varía (nunca tres iguales seguidas; `fundido` ≤ 1 de cada 3). Si ninguna
   cuenta lo que quieres, haz un componente propio.
3. **Ritmo de palabra.** Un evento visible cada 0,5–1,2 s, anclado a la palabra que lo nombra. Escenas de 1,5–3 s,
   1–2 eventos por segundo. En pantalla la palabra clave, no la frase.
4. **Curvas con carácter.** Nada lineal ni robótico: lo que llega arranca rápido y frena, lo que se va acelera. El
   carácter exacto (rebote, seco, flotante, mecánico) lo da la identidad y es el mismo en todo el video.
5. **Jerarquía y foco.** En cada momento una cosa manda (lo que se dice), dos o tres apoyan y lo demás se aparta
   (`aparta`). El acento solo en lo que importa.
6. **Nada tapa lo que se lee.** Ningún objeto, personaje, línea o efecto pasa por encima de un texto mientras se lee
   (las auditorías lo marcan). Lo que decora va por el aire de la escena.
7. **Profundidad.** Capas, desenfoque en lo que está detrás, sombra o contorno según la identidad. Nada plano.
8. **Los datos se mueven.** Una cifra que importa se ve crecer, compararse o llenarse; cómo (contador, barras, un
   objeto que se apila, una forma propia) es tuyo.
9. **Cada escena es otro cuadro.** Cambia el encuadre, el fondo o la cámara de una escena a la siguiente: si todas
   ponen el título arriba y lo demás debajo, es una plantilla con otro texto aunque todo lata. Dibuja cada escena en
   una línea antes de escribir.
10. **Algo que mirar en cada escena.** Una imagen que cuente (la foto real, el logo, una captura, un gráfico, un
    objeto propio), no una tarjeta con un título. Los recursos, reales: la foto de la central, no el ícono de una fábrica.
11. **Que no parezca hecho con IA ni con plantilla.** Lo primero que sale (neón sobre negro, Inter, tarjetas blancas
    redondeadas, una línea que lo recorre todo) es lo que delata un video genérico. Sal de ahí a propósito.
12. **Cierre que reposa.** La última escena trae el remate con una acción final y reposa como mucho 2 s.
13. **Sonido.** El motor pone whoosh en cada transición orgánica, pop en lo que llega con resorte y golpe en los
    cortes: las transiciones y las llegadas tienen que caer en golpes del guion.

## El qué (tuyo, distinto en cada video)

Lo que hay en el kit es un repertorio para empezar, no un menú obligatorio: elementos (`texto`, `imagen`, `contador`,
`grafico`, `lista`, `tarjeta`, `ui`, `forma`, `linea`, `personaje`…), fondos (`papel`, `textura`, `negro`, una foto
tratada, `malla`, `rayos`, `anillos`…) y el `hilo` de luz. Usa lo que sirva a la idea y la identidad, y lo que falte
invéntalo con un componente propio (`flujo/componentes/<Nombre>.tsx`): un ticket que se imprime, un mapa que se
pliega, una terminal que escribe, una carta que se voltea. Un recurso que ya usó el video anterior tiene que ganarse
su sitio otra vez.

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
| Fundidos por todas partes | `el % de las transiciones son fundidos` | Ver el punto 2 |
| Una línea que tapa el texto o sale en todo | `el hilo de luz cruza «…»` / `el hilo de luz aparece en N de M escenas` | Llévala por el aire o quítala; úsala solo donde cuenta un recorrido |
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
- [ ] La cadena de transiciones se puede contar en una frase.
- [ ] Nada (personaje, línea, objeto) pasa por encima de un texto mientras se lee.
- [ ] El video no se parece a los anteriores: otra identidad, otros recursos, otra forma de encadenar.
- [ ] Cada recurso existe, lo miraste y tiene su crédito.
- [ ] Si hay personaje: hace algo cada 2–3 s, sus poses existen y no está en el mismo sitio en todas las escenas.
- [ ] Ninguna escena es la anterior con otro texto: cambia el encuadre, el fondo o la cámara.
- [ ] Si hay componentes propios: `probar.mjs` compila y su hoja se ve bien.
- [ ] En vertical, nada importante en los 480 px de abajo ni en los 160 de la derecha.
- [ ] El primer segundo ya engancha (algo grande entrando, un número, el personaje cayendo), no un fondo vacío.
