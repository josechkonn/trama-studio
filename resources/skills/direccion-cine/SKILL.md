---
name: direccion-cine
description: Dirección de cine y cortometraje para escenas realistas. Decide qué pasa en cada momento, por dónde se mueve la cámara, qué hacen las manos, qué guarda el lugar y cómo reacciona el personaje, antes de escribir claves o prompts. Úsala siempre con «Realista», y para revisar por qué una escena se siente plana, quieta o vacía.
---

# Dirección de cine

Una escena bonita donde nadie hace nada es una postal. Aquí decides **qué pasa**; la skill `video-cine-secuencia` dice cómo se genera y se une. Dirige primero, en papel; luego escribe claves y prompts.

## 1. La escena en una frase

> **[Quien mira] quiere ___, pero ___, y al final ___.**

«Vuelve al iglú a ver si su mascota sigue ahí, pero ella está dolida y él tiene que irse; al final se la lleva.» Si no hay un *pero*, no hay escena: hay una visita. El final tiene que ser una **decisión que se ve** (cruzar una puerta, tomar algo, soltarlo), no solo una frase o una luz que se enciende.

Escribe también el **giro**: la emoción cambia de signo al menos una vez a mitad (alegría → enfado → juego → miedo a perderlo → alivio). Una sola emoción de principio a fin aburre aunque sea la correcta.

## 2. El lugar es un personaje

**Una sola toma no significa un solo sitio.** Que la cámara no corte es justo lo que permite recorrer.

- **Recorrido con 3 paradas o más** desde 15 s: afuera → umbral → adentro → un rincón → salida. Menos de 15 s: dos.
- **Cruza un umbral** (puerta, cortina, escalera, esquina). Promete algo, lo esconde y lo entrega. También es el mejor sitio para cambiar de imagen clave: la puerta tapa el paso.
- **Tres planos de profundidad** en cada cuadro: algo cerca (manos, marco, sillón), el sujeto, y un fondo con vida (ventana, fuego, luces). Un fondo vacío solo si la historia es el vacío.
- **Viste el lugar con pruebas de vida**, no con adornos: 6 a 10 objetos concretos que digan quién vive ahí y qué pasó (el plato vacío, el sillón roto, el calcetín en la chimenea). Escríbelos en `decorado` con cantidad y sitio.
- **Dos luces que se peleen**: una fría de afuera y una cálida de adentro. Cada luz tiene un origen que se puede señalar. El recorrido va de una a otra según lo que se siente.
- **Vuelve al principio cambiado**: salir por la misma puerta, ahora acompañado, dice más que cualquier frase.

## 3. Cada 2 o 3 segundos cambia algo

Escribe la lista de momentos antes de las claves. Cada uno responde: **¿qué sabe o siente quien mira que no sabía antes?** Si nada, bórralo.

- 15 s: 5 a 7 momentos. 30 s: 10 a 13.
- **Gancho en el primer segundo**: algo ya está pasando y se toca (una mano quita la nieve de un letrero). Nunca abras con un plano general quieto donde se espera a llegar.
- **Esconde y revela**: se oye o se ve una parte (un mechón detrás del sillón) antes que el todo. La búsqueda dura al menos dos segundos.
- **Siembra y cosecha**: un objeto que se ve al principio como parte del lugar vuelve después con sentido (una foto de los dos, la pelota de siempre). Uno basta; máximo dos.
- **Un silencio**: un instante sin palabras ni acción grande justo antes de la decisión.

Un clip aguanta una **cadena de gestos de una misma acción y un solo cuerpo** (la mano llega, agarra el pomo, empuja y la puerta se abre). No aguanta dos acciones de cuerpos distintos a la vez. Los momentos son más que los clips: caben 2 o 3 encadenados en uno de 6 a 8 s, con sus segundos en el prompt.

## 4. Primera persona: la cámara tiene cuerpo

Si la cámara es alguien, ese alguien **tiene manos y las usa**. Una cámara que flota y observa no es primera persona.

- **Manos a la vista en al menos dos de cada tres clips**, siempre haciendo algo con motivo. Cuando no salen, es por algo: descubrir el lugar, quedarse quieto de la impresión.
- **Los verbos cuentan la relación**, en este orden: *tocar el lugar* (limpiar, abrir) → *ofrecer* (palma arriba, esperar a que se acerque) → *recibir* (sostenerlo con las dos manos) → *cuidar* (acariciar, secar) → *jugar* (rodar, devolver) → *decidir* (levantarlo y llevárselo). No saltes de observar a abrazar.
- **La mano pide, el otro responde.** Tiende la palma y espera: que el personaje decida venir vale más que ir a tocarlo.
- **Baja a su altura**: de pie, agachado, sentado con él en el regazo, de pie otra vez. Cada cambio de altura es un cambio de relación. Que se vean las rodillas o las mangas.
- **La mirada va antes que el cuerpo**: primero se gira hacia algo, luego camina hacia ello. Mirar al suelo, a la ventana, volver a él: eso es navegar.
- **Contacto con física**: el pelo se hunde bajo los dedos, la nieve cae al tocarla, el peso baja las manos al recibirlo.
- Mismas manos y mismas mangas en toda la escena: descríbelas en `reparto`.
- La altura de los ojos (1,6 m de pie, 0,8 agachado) y el largo del brazo (70 cm) mandan: si algo está más lejos, primero hay que acercarse.

Prompt: `First-person view with a real body: [which hand] in [sleeve] enters from the lower right, [verb + contact + what the touched thing does]. Then the view [turns / lowers / steps] towards [next thing].`

## 5. Cámara vista desde fuera

Si la cámara no es nadie, cada movimiento tiene una causa en la escena:

| Lo que importa | Cámara |
|---|---|
| Descubrir un lugar | avanza con el personaje, a su espalda, y se abre cuando él se detiene |
| Una decisión | se acerca despacio a la cara y se queda |
| Soledad, pérdida | se aleja o se queda quieta mientras él se va |
| Peligro | ángulo bajo, llega tarde, algo la tapa |
| Intimidad | a la altura de los ojos, lente 50–85, casi quieta |
| Escala | algo de tamaño conocido dentro del cuadro |
| Confrontación | los dos en cuadro, uno más alto o más cerca; que cambie quién manda |

Un movimiento principal por clip, con principio, final y velocidad. Si quitarlo no cambia nada, déjala quieta. Mantén el lado de la pantalla y la dirección en la que se avanza.

## 6. El personaje actúa, no posa

- Dale un **objetivo propio** en cada momento (esconderse, comprobar si eres tú, castigarte, hacerte jugar, no dejarte ir).
- Escribe **acciones, no emociones**. No «he looks sad»: «his ears drop, he looks away, then back at us». Una emoción es algo que el cuerpo hace.
- Reacción en tres pasos: lo nota → duda → actúa. La duda es donde está la emoción.
- Todo el cuerpo: orejas, peso, respiración, distancia. Que **se mueva por el lugar**: se asoma, corre, se esconde, trae algo.
- Contraste: un gesto cómico justo antes de lo triste hace más triste lo triste.
- Las palabras no repiten la imagen. La frase cae sobre la reacción, no sobre la acción, y casi nunca pasa de siete palabras.

- **Quien cambia de sitio se ve irse.** Si al empezar un clip está en la banca y al final en la puerta, cuenta que baja y sale de cuadro, y que la banca queda vacía. Si no, el modelo dibuja un segundo personaje.
- **Un cuerpo sin patas no salta**: al saltar el modelo se las inventa. Que ruede, se deslice o se deje levantar, siempre tocando el suelo o la mano.
- **Lo que se cruza en el camino se cuenta** (la alfombra pasa bajo nosotros y sale por abajo): si no, el clip da un salto para llegar.

## 7. Qué puede hacer hoy el modelo

| Se logra | Arriesgado: dale su propio clip | Sustituye |
|---|---|---|
| acercarse, mirar alrededor, una mano que toca o acaricia, abrir una puerta, asomarse, bajar a su altura, girar con él en las manos | levantar o recibir algo, rodar una pelota y que vuelva, girar de espaldas a cara | dedos que escriben o anudan → plano de lo ya hecho; dos cuerpos con caminos distintos → uno se mueve y el otro espera; salir y volver a entrar con la misma cara → que asome una parte |

Una mano que ya se ve en el cuadro inicial sale mejor que una que aparece de la nada: ponla en la clave y en su guía 3D (`manos`).

## 8. Cómo se escribe en `cine/secuencia.json`

No cuesta créditos y `revisar_secuencia` lo comprueba.

```json
"direccion": {
  "historia": "Vuelve a ver si sigue ahí, pero él está dolido y hay que irse; al final se lo lleva.",
  "mirada": "primera-persona",
  "lugares": ["entrada", "umbral", "sala", "alfombra", "salida"],
  "siembra": [{ "objeto": "yellow ball", "aparece": "umbral", "vuelve": "juego" }],
  "logica": [{ "objeto": "yellow ball", "origen": "by the bed since we open the door", "mueve": "the right hand picks it up, on camera", "porque": "to invite him to play" }],
  "sinSonido": "Alguien vuelve a casa, juega con el que lo esperaba y se lo lleva."
}
```

y en cada tramo:

```json
"direccion": { "lugar": "umbral", "cambia": "La casa sigue encendida: alguien la cuida", "manos": "la derecha gira el pomo y empuja" }
```

- `mirada`: `primera-persona` o `testigo` (la cámara no es nadie).
- `aparece` y `vuelve` son ids de tramo. El objeto va escrito en el prompt o el decorado de los dos.
- `manos` solo en primera persona. Si no se ven: `"no: se queda quieto al verlo"`. Lo que diga aquí tiene que estar en el `prompt`, en inglés.

## 9. La luz por capas (`iluminacion`)

El modelo no calcula la luz: copia lo que lee. «Luz cinematográfica, 8K, Unreal» no dice nada y sale todo alumbrado por igual. Escribe la luz como se ilumina una película 3D: **una capa sobre otra, en este orden**, una frase en inglés por capa. TRAMA la manda igual a cada imagen y a cada clip.

| Capa | Decide |
|---|---|
| `materiales` | rugosa, pulida, mojada; pelo hebra por hebra; luz que atraviesa nieve, piel u orejas |
| `principal` | la única fuente que manda: qué es, lado y altura, dura o suave, color |
| `relleno` | la luz ambiente, más débil, y qué lado queda en sombra **sin dejar de verse** |
| `contraluz` | qué fuente dibuja el borde del personaje |
| `practicas` | las luces que se ven (fuego, lámpara, ventana) y hasta dónde alcanzan |
| `rebote` | qué superficie tiñe a cuál |
| `oclusion` | la oclusión ambiental: el oscurecido suave en juntas, pliegues, rincones y donde dos cosas se tocan. Es lo que da peso; sin ella todo flota |
| `reflejos` | qué se refleja en el suelo, los ojos, un metal |
| `aire` | polvo, vaho, niebla, y la luz que los revela |
| `camara` | lente, para qué se expone, qué queda fuera de foco |
| `color` | sombras, medios y luces |

`contraste`: `medio` (3:1, **lo normal**), `bajo` (2:1, día claro, comedia) o `alto` (5:1, solo si la historia es de noche, miedo o drama fuerte).

- **Que se vea todo.** Se mira en un teléfono: personajes, caras, manos y lugar se reconocen al instante. La sombra da volumen, no esconde. Realista no es oscuro.
- **Pero no parejo.** Cada cosa tiene un lado con luz y otro en sombra: decide cuál es cuál.
- **La fuente que se ve tiene que alumbrar.** Un fuego pequeño que no tiñe el piso ni las paredes deja todo gris: di hasta dónde llega su color y qué toca.
- **`fuente` en la clave** cuando un fuego o una lámpara sale en el cuadro: `"fuente": { "x": 0.92, "y": 0.6, "alcance": 0.6 }` (posición de 0 a 1; alcance 1 = el ancho del cuadro). TRAMA tiñe de cálido lo cercano, enfría lo lejano y marca el contacto. Sin fuente a la vista, no la pongas.
- **Las luces respiran**: un halo suave y algo de aire cálido alrededor. Color profundo en ropa, pelo y objetos, nada lavado.
- **Compara con la referencia del usuario lado a lado**, si la hay: de dónde viene la luz, qué tiñe, cuánto se ve en las sombras.
- **Una sola principal**, del lado contrario a la cámara o de costado. De frente aplana.
- **Dos temperaturas**: principal cálida con relleno frío, o al revés.
- Si una capa no existe: `"no: overcast noon"`.
- `luz` en una clave o en un tramo dice lo propio de ese momento: `"the door opens and a warm wedge of light sweeps over the floor"`.
- En la guía 3D llama a `luz({ principal, practicas, relleno })` con las fuentes en el mismo sitio: la imagen copia esas sombras.
- `pintar_clave` mide la imagen y avisa si salió plana o demasiado oscura: repinta con lo que falte. `reiluminar: true` cambia solo la luz de una imagen ya buena.

```json
"iluminacion": {
  "contraste": "medio",
  "materiales": "packed snow that glows softly where light goes through it, rough wool, dense fur with fine lit strands",
  "principal": "low sunset light through the small window, from the left and above, hard-edged, deep orange",
  "relleno": "soft cold blue dusk bouncing off the snow and filling the whole room; shadow sides turn blue but every block and object stays visible",
  "contraluz": "the window behind draws a thin warm edge on fur and shoulders",
  "practicas": "a generous fire in the stove, warming the right half of the room",
  "rebote": "the red rug throws a faint red on the fur and the ice near it",
  "oclusion": "soft deep gradients in every joint between snow blocks, under the bench, the stove and the rug edge, and where fingers sink into fur",
  "reflejos": "a long broken streak of fire on the ice floor, one small window in each eye",
  "aire": "fine ice dust, visible only inside the shaft of light",
  "camara": "35mm lens, bright exposure on the characters, background softly out of focus",
  "color": "blue shadows with detail, bright rich midtones, amber highlights, no grey veil"
}
```

## 10. Antes de pintar, revisa como director

**La cadena de causas va primero** (`logica`). Por cada cosa que se mueve, cambia o reaparece: ¿dónde estaba en el primer cuadro?, ¿quién la mueve a la vista?, ¿para qué? Si falta una respuesta, esa cosa sale de la historia.

- Un objeto importante se ve **desde el primer segundo** o entra en la mano de alguien. Nunca aparece ya puesto en otra mano o en otro sitio.
- Un letrero, una foto o una fecha solo sirve si la imagen explica quién lo dejó y qué significa. Si depende de la voz, quítalo.
- **El decorado no se mueve; se mueve la cámara.** Nunca escribas que una alfombra o un mueble «se desliza» o «sale del cuadro»: di por dónde camina la cámara. Pon la cama, la mesa o lo que importa en línea recta con la entrada, para llegar sin girar.
- Usa `hasta` solo si las dos imágenes comparten el sitio de cada cosa. Si no, deja que el clip siga del último cuadro real.
- Una sola relación y un solo objeto alcanzan para 15 s. Dos personajes con caminos propios, no.

1. Tapa el diálogo: ¿se entiende la historia solo con lo que se hace?
2. Quita cada momento, uno por uno: ¿se pierde algo?
3. ¿El primer cuadro serviría de portada y ya pasa algo en él?
4. ¿Se recorrió el lugar, o la cámara se quedó en un punto?
5. ¿Qué tocan las manos, y qué responde lo que tocan?
6. ¿Dónde cambia de signo la emoción?
7. ¿El final se ve, y es distinto del principio?

Si dos respuestas fallan, reescribe la lista de momentos, no los adjetivos del prompt. Si la historia necesita más segundos de los pedidos, no la aplastes: haz la versión corta y di en el resumen cuántos segundos y créditos llevaría la completa.

---
Algunas ideas (preguntas antes de mover la cámara, sellar cada movimiento, siembra de escala y geografía) parten de [shot-director](https://github.com/AustinZ21/cinematic-skills), © 2026 AustinZ21, licencia MIT; la tabla de lo que el modelo logra, en parte de [DirectorSKILL](https://github.com/arielshad/DirectorSKILL), licencia MIT.
