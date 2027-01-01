---
name: video-cine-secuencia
description: Estilo Realista. Dirige una escena fotorrealista generada con IA en Google Flow, horizontal o vertical, donde cada clip continúa en el último cuadro del anterior y solo hay corte cuando cambia la toma. Cada momento se compone antes en una guía 3D simple, se pinta como imagen clave y luego se anima. Lleva acabado de película, cámara firme, efectos y música original sincronizada con los golpes. Úsala cuando pidan una escena cinematográfica, un cortometraje, un tráiler, una secuencia de acción o un video «como de película», mudo, con voz en off o con personajes que hablan.
---

# Realista

Todo parece filmado de verdad: luz, materiales, peso y cámara reales, con acabado de película. Vale igual en 9:16 y en 16:9: compón para el formato del pedido (en vertical, el sujeto alto y centrado, manos y caras cerca; en horizontal, el lugar a los lados). Nada de dibujo ni de aspecto 3D, tampoco cuando el personaje venga de un juego o una caricatura: conserva su diseño y vuelve real su materia.

**Primero se dirige.** Lee la skill `direccion-cine` (`../direccion-cine/SKILL.md`) antes que nada: la historia, los momentos, el recorrido, las manos y la actuación salen de ahí. Esta skill dice cómo se genera, se une y se monta.

La calidad sale de decidir ANTES de generar. Cada pieza tiene un solo trabajo:

| Pieza | Decide |
|---|---|
| Dirección (`direccion`) | qué pasa, dónde, qué cambia y qué hacen las manos |
| Guía 3D (`cine/guias/<clave>.js`) | encuadre, tamaño, poses, peso, inclinación |
| Imagen clave (`cine/claves/<clave>.png`) | reparto, ropa, luz, color, textura |
| Prompt del tramo | la acción completa del clip y el movimiento de cámara |
| Voces (`voces`) | lo que se dice, quién y en qué segundo |
| Montaje (`acabado`, `eventos`, `musica`) | ritmo, golpes, grano, sonido |

## La regla de la secuencia

- Una **toma** es continua: dentro de ella cada **tramo** (un clip) empieza en el último cuadro REAL del anterior. Lo hace el motor.
- Solo una **toma nueva** es un corte, y empieza con su propia imagen clave (`desde`).
- Corta cuando cambia el lugar, el tiempo o el punto de vista, o cuando un plano nuevo dice algo que el anterior no puede. Si no hay motivo, no cortes.
- **Lo normal es continuar.** La acción principal ocurre en una toma de dos o más tramos encadenados: subir una escalera y llegar a la palanca es UNA toma con la cámara siguiendo al personaje, no dos planos. Una película donde cada clip es una toma nueva está mal planteada, salvo que el usuario pida un montaje de planos sueltos.
- Al cortar, cambia de verdad el tamaño o el ángulo (más de 30°) y conserva el lado de la pantalla y la dirección del movimiento.

### Que se vea como una sola escena

Lo que más rompe la continuidad es obligar al modelo a llegar a una imagen pintada aparte: funde una con otra, los faroles saltan y el personaje cambia de tamaño. Por eso:

1. **Mismo lugar y momento = una sola toma, y la toma recorre el lugar.** Sin cortes no quiere decir quieta: se entra, se gira, se agacha, se sale. Solo la primera clave se usa como cuadro inicial; los demás tramos continúan del último cuadro real. Al **cruzar un umbral** hacia un sitio que aún no se ha visto, píntalo como clave desde el mismo eje, visto a través de la puerta ya abierta, y úsalo de `hasta` en el tramo que la abre, con la toma siguiente `unida`: la hoja de la puerta tapa el cambio.
2. **Sin `hasta`**, salvo en un giro (punto 6). Cuenta la acción en el `prompt`. Úsalo solo si las dos imágenes tienen la misma cámara, el mismo tamaño y cada objeto en el mismo sitio.
3. **Un clip por acción, de 4 a 8 s, y se unen donde todo está quieto.** Una acción puede ser una cadena de gestos del mismo cuerpo (llega, agarra, empuja, la puerta se abre). El modelo aguanta varios segundos de una sola cosa; con cuatro o cinco acciones en 15 s se salta partes, junta otras o deforma a los personajes. Aguanta bien: caminar hacia algo quieto (6 a 8 s), una mirada, una caricia (6 a 8 s). Se rompe pronto: un giro completo (3 a 4 s, solo en su clip), levantar o entregar un objeto (3 a 4 s), dos personajes que hacen cosas distintas. En el `prompt`:
   - Di quién se mueve y quién no: «only the viewer moves; they stay as still as statues». Si solo dices que caminamos hacia ellos, puede ponerlos a caminar.
   - Todo objeto que se levanta se apoya en algo: «the palm slides under it and lifts it», o saldrá flotando.
   - **El último medio segundo antes de una unión, cámara y personajes quietos** («during the last second the camera is completely still»), y el clip siguiente empieza quieto. Ahí TRAMA solapa los dos clips, alineados, y no se ve el paso.
   - Para rehacer el clip de ANTES de una unión sin tocar el siguiente: guarda como clave el primer cuadro real del siguiente y ponla en `hasta`.
   - Un solo clip de 11 a 15 s (`"referencias": ["llegada", "cara", "final"]` en la toma, sin `desde` ni `hasta`) solo si el usuario lo pide y hay dos o tres acciones sencillas: cada segundo desde el 11 cuesta el doble, pide un plan de Google AI y es el que más falla.
4. **Lo que cambia, cambia a la vista.** Si el personaje se gira, se levanta o se enciende una luz, dilo en el prompt («he slowly turns around to face the camera»). Nada aparece ya cambiado.
5. **Una acción que el modelo puede hacer desde el cuadro anterior.** No saltes de estar lejos a tenerlo en la mano: primero se acerca, luego extiende la mano.
6. **El modelo solo conoce lo que muestran sus imágenes.** Un personaje conocido que empieza de espaldas o lejos sale con otra cara al girarse. En este orden:
   - **Que ya se le vea la cara en la primera clave**, de lado o en tres cuartos, también de lejos. La soledad se cuenta igual y toda la escena sigue en una toma.
   - **Si empieza de espaldas, el giro se ve y llega a su cara real.** El tramo del giro es el único que lleva `hasta`: una clave de frente pintada con `pintar_clave` y `sobre` (el cuadro donde está la cámara al llegar), así cámara, lugar y tamaños no cambian. Lo que viene después es otra toma con `"desde"` esa misma clave y `"unida": true`: no hay corte.
7. **`"unida": true`** en una toma dice que su `desde` es la imagen en la que termina la anterior: imagen, encuadre y sonido siguen como una sola toma. También sirve para reparar una escena ya pagada: guarda como clave el cuadro donde dejas de usar el primer clip y pide solo un clip puente de 3 o 4 s con `desde` ese cuadro y `hasta` la clave del siguiente.
8. **El color se iguala solo.** Flow devuelve cada clip algo más oscuro o teñido; dentro de una toma (tramos que continúan y tomas `unida`) TRAMA mide la unión y le devuelve el color del anterior. No lo corrijas con el prompt ni con `acabado`.
9. **La cámara tampoco frena de golpe.** Lo mejor es que se detenga dentro del clip, a la vista. Si una unión cae en movimiento, TRAMA mide la velocidad a los dos lados y reparte la diferencia, pero encaja peor.
10. **Si dos partes no se pueden unir, en este orden:**
    1. Clip puente corto entre las dos (`unida`, punto 7).
    2. **Cambio de encuadre o de cámara con motivo**: un corte a otro tamaño y otro ángulo (más de 30°) en mitad de un gesto, un detalle (la mano, los ojos, la bufanda) o lo que mira el personaje. Es una toma nueva con su clave. Un corte claro se lee como dirección; dos imágenes casi iguales, como un fallo.
    3. Algo que cruza y tapa el lente (nieve, una manga, humo).
    4. **El parpadeo, LA ÚLTIMA OPCIÓN**, y solo si lo pide el usuario o nada de lo anterior sirve: `"parpadeo": [[1.9, 2.8]]` en un tramo o `true` en una toma. Es rápido y natural (un cuarto de segundo). Con `"unida": true` se pone encima de la unión sin quitar imagen. Va donde algo se ROMPE (un objeto que flota, una mano que se deforma, un vaho que tapa la cara), quitando justo ese trozo con `[[inicio, fin]]`, y nunca sobre una unión que ya se ve limpia. Uno por escena suele bastar.
    Si el usuario pidió todo seguido, no pases del punto 1 sin preguntarle.

### Caminar en primera persona

- En el `prompt`: «first-person view walking forward at a calm pace, each step heard on the boards, the ground passes below». El avance dura todo el clip: si se queda quieta a mitad, no parece una caminata.
- `"paso": [0.4, 2]` en el tramo marca mientras se camina: el montaje baja y mece la mirada en cada pisada. Empieza en la primera pisada que se oye y acaba cuando se detiene. Es gratis.
- Fuera de ahí la cámara queda firme. `acabado.camara` mayor que 1 añade temblor: solo en acción o si lo piden.

### Uniones que no se notan

- En una escena de acción, una unión se nota cuando el movimiento muere en ella. **Si usas clave de llegada, es un cuadro robado a mitad de la acción**, no una pose terminada: el cuerpo desequilibrado, la tela volando, la cámara todavía viajando. El tramo siguiente sigue ese mismo movimiento, en la misma dirección.
- Menos uniones, mejor: el segundo cuesta igual en un clip largo. Si la acción cabe en un tramo de 6 a 8 s, no la partas en dos de 3.
- **Dos claves seguidas de una toma tienen que poder unirse con un movimiento de cámara real en esos segundos.** Si cambian mucho el ángulo o el tamaño (de lado a vista desde arriba), el modelo no viaja: corta por su cuenta. Dale 5 s o más, pon una clave intermedia o haz ahí el cambio de toma.
- En el prompt, di qué hace la cámara desde el primer cuadro hasta el último y que llega en movimiento. En una escena de acción la unión va en pleno movimiento; en una tranquila, donde todo está quieto (punto 3).

- Para cambiar mucho de ángulo dentro de una toma, que algo tape el lente al cruzar (una ola, humo, un cuerpo que pasa): el modelo cambia de lugar ahí dentro. Si en ese instante se ve doble, `tapar: [2.05]` en el tramo pone un barrido en ese segundo del clip. No gasta créditos.
- Después de rehacer un clip, vuelve a mirar en qué segundo cae cada evento: los golpes se quedan en los tiempos del clip viejo.

## Dirigir la escena

Lo decide `direccion-cine`. Al llevarlo a clips:

1. Curva: contención → amenaza → respiro → golpe → liberación → cola. Un solo clímax.
2. **Una acción por tramo**, de 4 a 8 s, con sus gestos en orden y sus segundos. Un tramo de 3 s no da para ir de una clave a otra lejana.
3. En una toma continua, los tamaños cambian porque la cámara o el personaje se acercan y se alejan, no solo con `encuadre`.
4. Alterna tamaños: lugar, cuerpo entero, rostro, detalle. El rostro decide el momento.
5. Poses extremas y desequilibradas en las claves: el peso y la caída se leen en la silueta. Una pose neutra parece alguien de pie.
6. La cámara tiene un motivo: sigue, llega tarde, choca. Nunca flota porque sí.
7. Que el sujeto se distinga al instante: un color suyo que no se repita cerca. En acción o en un paisaje, pocos elementos y paleta casi monocroma. En un hogar o un recuerdo, lo contrario: el lugar lleno de cosas concretas, con una luz fría y otra cálida. El look no apaga la escena: caras y manos siempre se leen.

## ¿Lleva voz?

Decídelo antes de escribir las tomas. Manda este orden: lo que pidió el usuario, la idea aprobada (`idea.json`), el video de referencia y, si nada lo dice, la historia.

- **Con voz**: alguien le habla a alguien (un reencuentro, una disculpa, una despedida), la cámara es los ojos de una persona que habla, hay un narrador, o sin las palabras no se entiende qué pasa.
- **Muda**: acción, persecución, paisaje o tráiler que se entiende solo con la imagen, o el usuario la pide sin voz.

Las frases van en `voces`. Si es muda, `"voces": []`.

```json
"voces": [
  { "tramo": "muelle", "en": 0.6, "texto": "¿Siguen aquí?", "tono": "íntima, nostálgica, contenida" },
  { "tramo": "mirada", "en": 1, "texto": "Les dije que volvía en cinco minutos... y crecí." },
  { "tramo": "puerta", "en": 1, "quien": "camara", "personaje": "the old woman", "texto": "Pensé que no vendrías.", "voz": "low, warm, raspy voice of a 70-year-old woman, slow pace", "tono": "tired, tender" }
]
```

- `texto` en español, tal como se oye. `en` es el segundo del clip en que empieza.
- `quien: "off"` (lo normal): narrador, pensamiento o la persona que sostiene la cámara en un POV. Lo dice la voz del estudio que eligió el usuario, no gasta créditos y lleva subtítulos (`"subtitulos": false` los quita). `voz` cambia de voz solo si hay otra persona en off; es el nombre de una voz del estudio.
- `quien: "camara"`: se le ven los labios. Lo genera Flow dentro del clip: `voz` y `tono` van en inglés, una sola frase corta por tramo y la cara visible. No lleva subtítulos, ni `lento`, ni `usar`. En el `prompt` di que habla; la frase la pone TRAMA.
- La misma persona suena igual en todo el video. En off sus frases se graban en una sola toma con un solo `tono` (el de su primera frase): la emoción la llevan las palabras. Evita «susurro» y «gritando», que cambian el timbre. A cámara cada clip se genera aparte, así que quien hable en más de uno lleva el mismo `personaje` y la misma `voz`, letra por letra (edad, timbre, ritmo). Si puedes, deja una sola frase a cámara por personaje y el resto en off de otra persona; nadie habla en off y a cámara a la vez. TRAMA escucha el resultado y avisa si una frase falta o la voz cambió.
- Escribe como se habla: frases cortas, una idea por frase, y deja aire para mirar. Unas 2 palabras por segundo de escena como mucho (15 s: 25 a 32 palabras).
- La primera frase es el gancho y suena en los primeros 2 segundos. No describas lo que ya se ve; di lo que no se ve.
- No pongas una frase encima de un `impacto`: el silencio antes del golpe se la come.

## `cine/secuencia.json`

```json
{
  "titulo": "Rescate",
  "look": "underexposed 16 mm film, cold slate and storm green, lifted blacks, soft halation, coarse grain",
  "reparto": "a man in his thirties, short dark wet hair, rust-orange hooded jacket, dark trousers and boots; a being of white light with a smooth faceless head and large glowing wings",
  "iluminacion": {
    "contraste": "medio",
    "materiales": "soaked cotton and wet skin with small sharp highlights, dense cloud that light goes through",
    "principal": "the glowing being, a soft white source above him on the right, the brightest thing in every frame",
    "relleno": "dim slate-blue storm light from above; his left side and the lower clouds stay almost black",
    "contraluz": "distant lightning draws a cold edge on hair and shoulders",
    "practicas": "the wings, lighting only what is within three metres",
    "rebote": "the white light bounces off the nearest cloud onto his jacket",
    "oclusion": "soft darkening in the folds of the jacket, under the collar and between the feathers",
    "reflejos": "the wings, small, in his wet eyes",
    "aire": "thin rain and mist, visible only near the being",
    "camara": "35mm lens, exposed for the wings, far clouds out of focus",
    "color": "storm-green shadows, muted midtones, clean white highlights"
  },
  "decorado": "open sky between two layers of storm clouds, black sea far below; nothing else",
  "animo": "tenso",
  "musica": "original", "musicaPorque": "persecución en el aire: la historia pide tensión",
  "originales": [],
  "acabado": { "estilo": "pelicula", "grano": 1, "halos": 1, "vineta": 1, "camara": 1 },
  "claves": [
    { "id": "cae", "descripcion": "High in storm clouds the man falls towards the camera, back arched, arms thrown wide, screaming" },
    { "id": "orilla", "descripcion": "Black pebble beach at dusk. The man from behind, small, facing the hovering being" }
  ],
  "tomas": [
    { "id": "T1", "desde": "cae", "tramos": [
      { "id": "caida", "segundos": 5, "prompt": "He tumbles through the clouds; the being dives in from above and snatches him at full speed, the wings snap open and the fall stops dead. The camera falls with them and overshoots." }
    ] },
    { "id": "T2", "desde": "orilla", "camara": "quieta", "tramos": [
      { "id": "despedida", "segundos": 4, "prompt": "The being rises out of frame and only embers drift down; he lifts a hand. The camera barely breathes." }
    ] }
  ],
  "voces": [],
  "eventos": [ { "tramo": "caida", "en": 2, "tipo": "impacto" }, { "tramo": "despedida", "en": 1.5, "tipo": "aire" } ]
}
```

- `look`, `reparto`, `descripcion` y `prompt` van en inglés. `reparto` describe a cada quien igual en toda la película.
- `iluminacion` (inglés) es la luz por capas: cómo se escribe está en direccion-cine, «La luz por capas». Va igual a todas las imágenes y clips; cambiarla vuelve a cobrar los clips. `luz` en una clave o un tramo dice qué cambia ahí.
- `decorado` (inglés) es el inventario del lugar: qué objetos hay, **cuántos**, cómo son y dónde están respecto a los demás («two lamp posts on the left, four metres apart, along one white railing with three bars»). Si la película pasa por varios lugares, ponlo dentro de cada toma. TRAMA lo repite en cada clave y cada clip. Es lo que evita que el fondo cambie solo.
- `segundos`: enteros de 3 a 15 (más de 10 solo con un plan de Google AI, y 10 como mucho si lleva `hasta`). `hasta` es opcional y casi siempre sobra (ver «Que se vea como una sola escena»).
- `modelo`: sin él se usa **Omni**. `"veo"` solo para un plano libre: una toma de un tramo, sin `desde` ni `hasta` (un paisaje, un elemento). Dura hasta 8 s.
- El motor mide el movimiento y quita solo la parte congelada de cada unión. `ritmo: "pausa"` la conserva: úsalo únicamente si el usuario pide un momento detenido. `usar: [inicio, fin]` recorta un clip sin volver a pagarlo.
- `camara: "quieta"` en una toma calma el temblor. `version: 2` en un tramo lo vuelve a generar igual; hazlo solo si el usuario lo pide.
- Un tramo cambia de precio cero a su precio completo si tocas su prompt, su duración, su clave o el `look`, y arrastra a los que continúan de él.

## Postproducción: lo que pida el usuario, gratis

Nada de esto gasta créditos; solo repite el montaje.

- `acabado.estilo`: `pelicula` (frío, 16 mm), `limpio` (nítido, publicidad), `calido` (atardecer, recuerdo), `noir` (blanco y negro duro). Con `iluminacion` escrita usa `limpio`: el color ya viene pintado, y `calido` encima amarillea la nieve, la piel y los azules. `grano`, `halos`, `vineta` y `camara` van de 0 a 2. `fundido: false` quita el fundido final.
- `musica`: no hay una fija. Decide en este orden y escribe la razón en `musicaPorque`:
  1. **Lo que pida el usuario** (género, canción, artista, o un audio que mande: ese archivo es la pista).
  2. **Su referencia**: escúchala con `escuchar_musica` y busca algo que suene igual (mismos instrumentos, tempo y ambiente).
  3. **La historia**: un reencuentro no suena como una persecución.
  Primero `biblioteca`: busca con sonido-trama y guarda la pista con escribir_plan_sonido. Si no aparece ninguna que encaje, `original`: el motor la compone con `animo` `nostalgico` (caja de música lejana, recuerdo, onírica), `sereno` (piano tranquilo), `alegre`, `misterio`, `epico` o `tenso` (acción, golpes). `ninguna` solo si el usuario no quiere música. Si la canción de la referencia es comercial, no la copies: dile su nombre para que la añada en TikTok al publicar o te mande el archivo.
- `eventos`: `impacto` (golpe, destello, sacudida y respiro previo), `golpe` (menor, sin respiro), `aire` (algo pasa cerca), `latigazo` (gesto rápido), `subida` (termina en ese segundo). `en` es el segundo del clip; `vol` opcional.

### Dirigir en el montaje

El primer montaje ya sale dirigido: no entregues una escena vista siempre desde la misma distancia.

- `encuadre` en un tramo: `[{ "en": 0, "zoom": 1, "x": 0.5, "y": 0.5 }, { "en": 3, "zoom": 1.4, "x": 0.42, "y": 0.32 }]`. Viaja suave entre marcas y sigue por la unión con el tramo siguiente. Acércate a lo que decide el momento (la mano que resbala, la cara) y abre cuando algo lo desborda. Hasta 1.6; por encima de 1.45 se nota la falta de detalle.
- `lento: [inicio, fin]` pone esa parte a media velocidad. Una sola vez por escena, en el clímax: es lo que la gente vino a ver y no puede durar medio segundo.
- `acabado.barras`: formato de cine 2.39, normal en `pelicula` horizontal. Deja aire arriba y abajo en las claves. `acabado.destellos` (0 a 2): rayas de lente en las luces.
- Eventos propios, que el motor sintetiza: `relampago` (destello y trueno), `ola`, `metal` (acero que cruje), `latido`, `alas` y `apagon`. Cada uno sobre algo que se VE. Los latidos se oyen en el silencio antes del golpe.

### El sonido es la mitad de la escena

- Un solo `impacto`, o dos muy separados. El motor hunde el sonido 1,5 s antes, lo deja casi en silencio un cuarto de segundo y golpea: ese contraste hace grande el golpe. Con cinco impactos no hay ninguno.
- El subgrave puntúa, no marca todos los cortes. Pocos eventos, cada uno con una causa que se VE.
- Pon en cada prompt el sonido del lugar (viento, tela, agua, respiración): el clip lo trae y es lo que lo vuelve real.
- Cierra con un último `golpe` pequeño y deja la cola respirar.

## Guías 3D

`cine/guias/<clave>.js` exporta por defecto una función que recibe piezas y arma UN cuadro:

```js
export default ({ persona, alas, caja, suelo, mar, nubes, cielo, encuadrar }) => {
  cielo('#3c4452', [40, 300]); mar(); nubes({ cuantas: 26, radio: [40, 120], alto: [16, 45] })
  persona({ pos: [0, 6, 0], rot: [1.1, 0.3, 0.2], brazoI: [-2.2, -0.9, -0.5], brazoD: [-1.8, 1, -0.4], piernaI: [0.6, -0.2, 0.7], piernaD: [0.1, 0.2, 1.1] })
  alas({ pos: [0.1, 7.2, -0.7], largo: 4, sube: 0.35 })
  encuadrar({ desde: [3.2, 5.2, 7], hacia: [0, 6.6, 0], lente: 32, inclinar: 0.12 })
}
```

- Metros y radianes. `persona`: mide 1,75 m, `pos` es el pecho (de pie, a 1,35 de altura), +Z es su frente; brazos y piernas son `[adelante/atrás, a los lados, codo o rodilla]`; `cabeza: [arriba/abajo, giro]`; `color`; `escala`.
- `luz({ principal: { en: [x, y, z], hacia: [x, y, z], color, fuerza, abre }, practicas: [{ en, color, fuerza, alcance }], relleno: 0.15 })`: las fuentes de «iluminacion» puestas en su sitio, con sombras reales. `relleno` de 0 a 1: 0.1 a 0.2 en contraste alto, 0.3 en medio, 0.6 en bajo.
- `manos({ derecha: { en: [0.72, 0.72], lejos: 0.5, gesto: 'alcanza' }, izquierda: { … } })`: las manos de quien mira, en primera persona. `en` es el sitio en el cuadro (de 0 a 1, desde arriba a la izquierda); `lejos`, de 0.2 a 0.75 m; `gesto`: `alcanza`, `ofrece` (palma arriba), `agarra` o `sostiene` (con las dos, a los lados de lo que se sostiene). También `manga` y `color`. Úsala en toda clave donde se vean: una mano que ya está en el cuadro no se deforma al entrar.
- `caja({ tam, pos, rot, color })`, `suelo({ y })`, `mar({ y })`, `nubes`, `cielo(color, [cerca, lejos])`. También hay `T` (three.js), `escena`, `hueso(a, b, radio, mate(color))`, `bola(p, radio, mate(color))`, `V` y `azar` para lo que falte. `vertical` dice el formato.
- `lente`: 18–24 mm lugar y vértigo, 35 cuerpo, 50–85 rostro.
- Un color distinto por personaje, el mismo en todas las guías.

- **Un solo decorado para todas las guías.** Escribe el lugar una vez en `cine/guias/decorado.js` (una función que recibe las mismas piezas) y en cada guía: `import decorado from './decorado.js'`. Entre claves de un mismo lugar solo cambian la cámara y las poses. Si dos claves seguidas no comparten ningún objeto visible, el modelo inventa lo que hay en medio: deja a la vista algo común (el mismo farol, el mismo poste).

## Personajes y cosas que ya existen

Si el usuario pide un personaje, un juego, un producto o un lugar conocido, tiene que reconocerse al instante, **y el escenario tanto como el personaje**. No los describas de memoria: un iglú, una escuela o un castillo «parecidos» delatan el video en un segundo.

**Investiga primero.** Escribe en `guiones/investigacion.md` la lista de lo que la historia nombra y existe, con lo que viste y el enlace: personajes, el lugar por fuera, el lugar por dentro (qué puerta, qué ventanas, de qué son los muros, qué suelo), dos o tres objetos típicos, y cómo suena o qué se hacía allí. Una búsqueda por cosa. Si hay varias versiones, usa la clásica, la que la gente recuerda, salvo que pidan otra.

1. Búscalo con `buscar_imagenes` (MCP imagenes-web) y mira los resultados. Elige el diseño original: un personaje, de cuerpo entero, de frente y sin disfraz; un lugar, entero y sin decoración de temporada. Guárdalo con `guardar_imagen`. Si el usuario mandó una imagen, usa la suya.
2. Ponlo en la secuencia: `"originales": [{ "quien": "the blue penguin", "imagen": "recursos/referencias/pinguino.png" }, { "quien": "the classic igloo of the game", "imagen": "recursos/referencias/iglu.png", "tipo": "lugar" }]` (hasta 3 personajes y hasta 3 lugares u objetos). TRAMA los pasa solos a cada `pintar_clave`, compara las claves con ellos antes de gastar y cada clip después; si el lugar es otro, se para.
3. `reparto` describe lo que se VE en esa imagen: silueta, proporciones, ojos (blanco y pupila), pico, colores. No le inventes pelaje, ojos brillantes de animal ni anatomía real.
   `decorado` describe el lugar de su imagen: forma, material, puerta, ventanas, colores. La guía 3D se construye con esa misma forma: si el lugar es una cúpula de bloques, `decorado.js` es una cúpula, no un cuarto.
4. Compara cada clave con las imágenes originales antes de seguir: silueta, ojos y colores; muros, puerta, ventanas y materiales.
5. La imagen original suele sonreír. Escribe en cada `descripcion` el gesto de ese momento (párpados, boca, cabeza, hombros).

**Reencuentros con personajes de la infancia:** el tiempo que pasó se ve en el lugar y en lo que hacen (se esconden, se asoman, comprueban si eres tú, se enfadan, traen algo de antes), no en quedarse quietos y tristes toda la escena. Al verte dudan. Son tus palabras las que los reconfortan: el cambio de cara llega después de la frase, poco a poco, y el final es alivio, no fiesta.

## Orden de trabajo

0. Dirige con `direccion-cine`: frase, momentos, recorrido, manos, objeto que vuelve. Va en `direccion` (gratis, no cambia el precio).
1. Escribe la secuencia y `guiones/guion.md` (toma por toma, en español, con cada frase que se oye escrita entera; si es muda, di por qué).
2. Guías: `dibujar_guia` para cada clave. Míralas juntas: ¿se entiende la acción sin texto?
3. Claves: `pintar_clave`. La primera decide el reparto; en las demás pasa como `referencias` una o dos ya pintadas. Compara cara, ropa, luz y **cuenta los objetos del decorado**; repinta con `cambios` lo que no coincida, dos veces como mucho.
4. `revisar_secuencia`. Corrige los errores, resuelve los avisos de dirección, lee la lista de momentos como si fueras el público y di el precio al usuario.
5. No generes clips: TRAMA los hace cuando el usuario aprueba la cifra.

De un video de referencia toma el lenguaje: quién habla y cuánto, el punto de vista, el ritmo, el tipo de música y la cercanía. No repitas sus planos ni sus frases. Los personajes de otros solo cuando el usuario los pida; recuérdale en una frase que los derechos son de sus dueños. No pongas a personas reales reconocibles.
