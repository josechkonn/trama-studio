# Cámara o digital — el medio de cada plano

Se lee al escribir el tratamiento y el guion. Este estilo no es «todo filmado»: es elegir, plano a plano, el medio que mejor cuenta esa frase. Se comprueba con `checks/guion.mjs`.

## La pregunta, en este orden
1. **¿Lo que hay que ver ya existe como archivo?** (un video, una foto, una captura, un mensaje, un dato). Entonces es **digital**: se ve entero, nítido y puede compararse. Filmar un monitor que lo reproduce solo le quita calidad.
2. **¿La frase habla de algo que pasa en un lugar, pesa, se toca o le ocurre a una persona?** Entonces es **cámara**.
3. **¿La cámara añade algo a una pantalla?** Solo entonces se filma: `mano` (alguien la usa y el gesto importa), `reacción` (cara y pantalla en el mismo cuadro), `lugar` (dónde está esa pantalla cuenta la historia), `aparato` (el aparato es el protagonista) o `directo` (pasa en ese momento y no hay archivo). Se escribe «medio: mano — el dedo que no se atreve a pulsar».
4. **¿Es imposible de rodar y no existe?** `generado-ia` (Google Flow), `3d` o `recorte+fondo`. En acción: «imposible: …» con el motivo real (otra época, otra escala, peligroso, un lugar al que no se llega). «Me ahorra grabarlo» no es un motivo. Que el personaje sea imposible tampoco basta: si la frase nombra algo que existe (un video, una foto, una app), se enseña eso. Si no se conserva, «sin archivo: motivo».
5. **¿La toma vale y solo falla algo del entorno?** Se graba igual y se retoca: «retoque: quitar el cable de la pared».

| la frase dice… | medio | por qué |
|---|---|---|
| «un mes entre este video y este» | digital · comparar | los dos archivos existen: enteros, a la vez, con su etiqueta |
| «salía con los letreros cortados» | digital · pleno + marca | hay que ver el fallo exacto, rodeado a mano |
| «lo borré todo a las tres de la mañana» | cámara | importa quién, dónde y el gesto |
| «así salió mi primer video» | digital · pleno, o el clip del archivo tal cual | se promete enseñarlo: se ve ese video durante toda la frase, no un personaje ni una metáfora |
| «37 intentos» | digital · cifra o mosaico | la cantidad se entiende viéndola junta |
| «se lo enseñé a mi madre» | cámara · pantalla, motivo reacción | su cara mientras lo ve |
| «mi oficina era una jaula» | generado-ia | la oficina entera vista desde el techo no se puede grabar |
| «y esa noche llovía» (la toma buena salió con sol) | cámara + retoque | la actuación es real; solo cambia el clima |
| «esto es lo nuevo» | digital · lista | cada novedad con su archivo real |

Mal: filmar el monitor para comparar dos videos. Mal: «así salió mi primer video» sobre un gato mago generado; el espectador espera el video y no lo ve.

Prueba de cada plano, con la voz delante: *¿qué espera ver quien oye esta frase?* Si es algo concreto, eso es el plano. Lo generado queda para frases que no enseñan nada («trabajaba a ciegas»). Vale también cuando el creador pide más IA o rehacer un video: se cambian los otros planos. Mal: una escena digital con títulos bonitos y ningún archivo real. Mal: digital para lo que emociona por estar vivo.

## Cómo se escribe un plano digital
Fuente `digital`. Escala, ángulo, movimiento, lente, luz y «texto · zona» van con «—»: la composición la calcula el motor, distinta en 9:16 y en 16:9. En acción:
- `momentos: frase + comparar` — cada momento dice una cosa y dura 0,8–4 s; un plano digital dura como mucho 9 s.
- `archivos: fuentes/…, fuentes/…` — los de verdad. Si el creador no los ha subido, búscalos en su ordenador con las herramientas que tengas o pídeselos.
- `hecho: …` — qué se ve en ellos que cuenta la historia.
- Audio «escena» si se oye el sonido del archivo.

Momentos: **frase** (el clip es una palabra más de la frase), **pleno** (llena la pantalla con una marca a mano sobre lo que hay que mirar), **golpe** (una palabra gigante; con `recorte`, la persona o el objeto pasa por delante de la letra), **comparar**, **cifra**, **lista**, **mosaico**, **libre** (composición propia). Detalle y ejemplo: herramienta `formato_escena_digital`.

## Cómo se construye
1. Con el guion aprobado: `previsualizar_escena_digital` por cada plano digital. Mira la imagen que devuelve y corrige.
2. `crear_escena_digital`: deja material/GR<plano>.mp4 y su fila en material/indice.md. No lleva toma.
3. En el montaje se vuelve a ajustar sola a la voz real y al formato elegido. Se escribe entera con su voz: no lleva subtítulos encima.

## Planos con Google Flow (Veo, Omni…)
El selector «Video con IA» manda: No · Solo imposibles · Imposibles y retoque. Herramientas: `saldo_omni`, `generar_escena_omni`, `retocar_toma_omni`, `estado_omni`.
1. Al escribir el guion mira `saldo_omni`: dice qué modelos hay, qué cuestan y para cuántos clips alcanza. No elijas `modelo` salvo que el creador pida uno: sin él sale el más barato que sirve. Veo hace clips de 4, 6 u 8 s; Omni, de 3 a 15 s, y es el que retoca. Si no alcanza, menos segundos o menos planos, no peor idea.
2. Con el guion aprobado, di qué planos se generan o retocan y el total de créditos. Espera el sí del creador.
3. **Generar:** el prompt lleva la ficha del plano (escala, ángulo, movimiento, lente, luz, paleta) y el grano del estilo. Si sigue a una toma real, `primerCuadro` es un fotograma de esa toma: así no salta la luz ni el lugar.
4. **Retocar:** solo el tramo que se usa (`desde`, `hasta`), una cosa por retoque, y escribe qué se queda igual. La cara, el cuerpo y lo que hizo la persona no se tocan. La toma original se conserva.
5. Mira los fotogramas que devuelve la herramienta. Si está deformado, corrige el prompt y rehazlo una vez; si vuelve a fallar, cambia el medio.
- Un generado entre dos planos reales dura poco (1–4 s) y no lleva la prueba de la historia: el «hecho» se ve en lo rodado o en lo digital, salvo que la escena entera sea imposible.

## Un solo idioma visual
- Editorial y de cartel, no de aplicación: papel, tinta, un acento y un color de golpe (los de color.md › «Escenas digitales»), los mismos en todo el video. Una sola letra gigante.
- El mismo clip viaja de un momento a otro. Marcas a mano: una por momento, sobre lo que hay que mirar.
- Lo que quedó atrás va en gris; lo que vale, en color.
- Al pasar de cámara a digital o al revés, une algo: el mismo objeto, la misma palabra, el mismo color o el sonido que sigue.
- «golpe» una o dos veces por video. Dos escenas digitales seguidas no repiten momento.

## Nada de planos de archivo
Prueba de cada plano rodado: *si sirve igual para otro video, se cambia*.
- Cada uno escribe `lugar: …` y `hecho: …` o `solo aquí: …` (el detalle que solo existe en esta historia).
- Teclear, mirar una pantalla, recostarse en la silla, manos quietas, libreta con tachones, taza de café y sonrisa satisfecha: cada tópico, como mucho una vez, y entre todos no pasan de una cuarta parte de lo rodado. Si es la historia misma, «ROMPE: motivo».
- De 4 planos rodados en adelante, 2 lugares distintos; de 8 en adelante, 3. La idea no ocurrió solo en el escritorio: dónde estaba, con quién, qué llevaba en la mano.
- Ningún encuadre (fuente + escala + ángulo) más de dos veces.
- Para llegar a un plano propio, escribe tres opciones y descarta la primera: es la que se le ocurre a cualquiera.

## La apertura cambia de un video a otro
El plano 1 declara «apertura: …» y el conflicto suena antes de 1,5 s:
- **imagen imposible** (recorte+fondo, IA o 3D) · **archivo real**, **palabra gigante** o **cifra** (digital) · **acción a medias** (rodaje: empieza ya empezada) · **objeto fuera de sitio** (rodaje-objeto) · **pregunta a cámara** (rodaje-persona).
Elige la que presenta esta historia, no la que quedó bien la última vez: el check avisa si coincide con los dos últimos videos.

## Mezcla
El selector «Mezcla» del estudio pone los límites: Auto (digital hasta 60 %), Más cámara (hasta 30 %), Más digital (35–85 %). Dentro de ellos decide la pregunta de arriba, no el porcentaje.
