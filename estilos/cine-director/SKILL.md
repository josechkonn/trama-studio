---
name: cine-director
description: Estilo cinematográfico de autor donde la intención emocional de cada escena decide escala, luz, paleta, ritmo y sonido. Primero preproducción completa (tratamiento con límites, color script, guion técnico plano a plano, plan de rodaje con fondos y lista de tomas) y después el material. En cada plano elige el medio que mejor lo cuenta: cámara (persona, objetos, lugares) o escena digital 2D hecha con los archivos reales (comparar videos, fotos, cifras, novedades), además de fondos generados y recortes. Tres modos cerrados con prohibiciones: Pulso, Tensión y Contemplativo. Cada etapa tiene su check.
---

# Cine de Director

Video cinematográfico corto (25–40 s de base, escalable) que mezcla rodaje propio de la persona y sus objetos, escenas digitales construidas con archivos reales, planos generados (IA o 3D) y recortes sobre fondos generados. La regla central: no se elige una técnica porque sí. Primero se decide qué debe sentir el espectador y de ahí sale todo lo demás.

## Contrato del director (no negociable)
1. **Nunca se pide una grabación al empezar.** Primero tema, límites y modo; luego los documentos en orden. El material se pide solo con `tomas.md` aprobada (`skills/arranque.md`).
2. **Límites antes que modo:** formato y duración, equipo real y qué se puede rodar sin ayuda.
3. **Un modo por video** (Pulso, Tensión o Contemplativo) con sus rangos y sus prohibiciones (`skills/modos.md`).
4. **Una intención por escena**, de la lista cerrada: tensión, revelación, intimidad, euforia, contemplación (`skills/intencion.md`). La ficha de cada plano empieza por «siente».
5. **Continuidad de luz:** en todo plano sobre fondo generado, el fondo define la luz primero y la toma se graba igual.
6. **Sello:** el plano 1 declara su apertura (imagen imposible, archivo real, palabra gigante, cifra, acción a medias, objeto fuera de sitio o pregunta a cámara), distinta de la de los últimos videos, y la narración plantea el conflicto antes del segundo 1,5.
7. **Historia, no ánimo:** si el tema es del creador, la historia sale de su testimonio (hitos reales) y de sus rastros concretos. Cada acto y cada escena muestran un hecho que se graba o que ya existe (objeto, acción, pantalla o archivo real, «hecho:» en el guion). Sin ese material falta rodaje; no se tapa con intertítulos. Cada acto deja un «Dato legible» (qué es la idea, qué problema resuelve, qué se decidió) que un espectador no técnico entiende sin pausar; commits, código y terminal son textura, nunca el mensaje.
8. **Rodaje de verdad:** al menos 2 posiciones físicas de cámara para la persona, una toma de objeto o pantalla, una toma por escala y reencuadre máximo 1,3x (`skills/encuadre.md`, `skills/rodaje.md`). Una pantalla solo se filma si la cámara añade algo («medio: motivo»), y pantalla + captura ≤ 33 % del metraje. Una pantalla en ángulo se filma en un soporte real; una captura va frontal, nunca como lámina girada.
9. **Plano nuevo de verdad:** entre planos seguidos cambia la escala un paso, el ángulo o el eje ≥ 30°; color o franjas no cuentan. Holandés de 8–15° reales. Si la persona abre y cierra, el cierre cambia escala o eje. Un plano elegido por un gesto entra antes de que el gesto empiece.
10. **Recorte integrado:** borde contraído y desenfocado, sujeto etalonado con la paleta del fondo, luz de borde del lado de la fuente, sombra de contacto o suelo, grano igualado y borde inferior resuelto (`skills/fondos-y-recortes.md`).
11. **Texto legible y fuera de la cara:** zona libre reservada en el guion, ≥ 4 % del alto, peso regular o más, contraste ≥ 7:1 (velo local sobre fondos con textura); la línea que se lee cabe entera en el 90 % seguro (≤ 3 líneas de 22 caracteres), frontal y en foco; el j-cut adelanta la voz, no el texto. Aire sobre la cabeza medido en el fotograma final de cada acercamiento.
12. **La música cierra con un evento** (acento, resolución o fade ≥ 0,5 s), nunca con el archivo.
13. **Se juzga el fotograma, no el parámetro:** antes de entregar, `checks/fotogramas.mjs` y out/revision.md llenado mirando cada imagen.
14. **El medio se elige plano a plano** (`skills/camara-o-digital.md`): lo que ya existe como archivo y solo hay que ver o comparar es una escena `digital`; lo que pasa en un lugar, pesa o le ocurre a alguien, es cámara. Cada escena tiene algo de verdad, filmado o digital. **Lo que la voz enseña se ve:** si la frase dice «así salió mi primer video», «este es el último» o «mira cómo quedó», en pantalla está ESE archivo durante toda la frase, nunca un clip generado ni una metáfora.
15. **Nada de planos de archivo:** cada plano rodado dice dónde pasa y qué tiene que no serviría para otro video. Teclear, mirar el monitor, la libreta y la sonrisa satisfecha, una vez como mucho cada uno.
16. **Cada etapa termina con su check en verde** (código 0). Si falla, se corrige el documento, no el check.

## Formato
- Vertical 9:16, 1080x1920; horizontal 16:9, 1920x1080. 25 o 30 fps (24 si todo es rodaje propio).
- El creador elige 9:16, 16:9 o ambos. Las escenas digitales tienen una composición propia para cada formato.
- Se rueda para los dos: el área protegida es el cuadrado central de 1080x1080 donde caen siempre el sujeto y el texto. En 16:9 los laterales dan aire y espacio negativo.
- Letterbox 2.39:1 opcional, solo en 16:9 y solo en clímax o flashback; entra animado.
- Las referencias son 4:3: se toma su ritmo y su composición, no la relación de aspecto.

## Voz en off o sonido de escena
Cada plano del guion dice en la columna **audio** si se oye la voz en off («off») o el sonido grabado en su propia toma o clip («escena»). El director lo propone; el creador lo cambia en el estudio. Detalle: `skills/guion-tecnico.md` y `skills/sonido.md`.

## Etapas, qué se lee y qué se comprueba
| etapa | fase | se lee | plantilla | check |
|---|---|---|---|---|
| Tratamiento → tratamiento.md | idea | skills/arranque.md, skills/camara-o-digital.md, skills/modos.md, skills/intencion.md, skills/tratamiento.md | plantillas/tratamiento.md | checks/tratamiento.mjs |
| Color script → color.md | idea | skills/color.md, skills/intencion.md, recursos/paletas.md | plantillas/color.md | checks/color.mjs |
| Guion técnico → guion.md | guion | skills/camara-o-digital.md, skills/guion-tecnico.md, skills/encuadre.md, skills/camara-y-luz.md, skills/modos.md, recursos/vocabulario.json, recursos/lentes-movil.md, referencias/ritmo-medido.md | plantillas/guion.md | checks/guion.mjs |
| Plan de rodaje → rodaje.md (antes: referencias de plano con el MCP referencias-plano) | guion | skills/rodaje.md, skills/fondos-y-recortes.md, recursos/prompts-fondos.md | plantillas/rodaje.md | — (se comprueba con tomas) |
| Lista de tomas → tomas.md | guion | skills/rodaje.md, skills/camara-y-luz.md | plantillas/tomas.md | checks/tomas.mjs |
| Voz → audio/voz.wav | sonido | skills/sonido.md | — | nativo: audio |
| Música y SFX → audio/mezcla.wav | sonido | skills/sonido.md, referencias/ritmo-medido.md | — | nativo: audio |
| Rodaje, escenas digitales, fondos y recortes → material/indice.md | video | skills/camara-o-digital.md, skills/fondos-y-recortes.md, skills/rodaje.md | plantillas/material-indice.md | checks/material.mjs |
| Montaje y etalonaje → out/video.mp4 | video | skills/montaje.md, skills/color.md, skills/sonido.md, skills/encuadre.md | — | checks/video.mjs + nativos |
| Revisión sobre fotogramas → out/revision.md | video | skills/encuadre.md, skills/fondos-y-recortes.md | plantillas/revision.md | checks/fotogramas.mjs |
| Portada → portada.png | entrega | skills/portada.md | — | nativo: contraste |

Los checks se ejecutan con `node checks/<nombre>.mjs <carpeta-del-proyecto>`; salen con 0 si pasa, 1 con la lista de fallos y 2 si falta un archivo o una herramienta (ffmpeg).

## Mapa del paquete
- `skills/` — reglas especializadas: arranque, camara-o-digital, intencion, modos, tratamiento, color, guion-tecnico, encuadre, camara-y-luz, rodaje, fondos-y-recortes, sonido, montaje, portada.
- `recursos/` — datos de máquina que usan los checks (`intenciones.json`, `modos.json`, `vocabulario.json`) y guías (`paletas.md`, `lentes-movil.md`, `prompts-fondos.md`).
- `plantillas/` — el formato exacto de cada documento (los checks leen esas tablas).
- `referencias/ritmo-medido.md` — números medidos en las 3 referencias, con su carpeta.
- `ejemplo/tension-renuncia/` (todo cámara, modo Tensión) y `ejemplo/pulso-un-ano-de-pan/` (cámara y digital, modo Pulso) — preproducciones completas que pasan todos los checks de documentos: úsalas como vara de calidad.
- `checks/` — verificadores por etapa; `checks/lib/comun.mjs` es la lectura de tablas compartida.

## Resumen de la ficha de plano
| # | escena | t (s) | dur | siente | fuente | escala | ángulo | movimiento | lente | luz | paleta | acción y actuación | narración | texto · zona | transición |

## Resumen de los modos
- **Pulso** (medido en las referencias): plano medio 0,8–1,8 s (Refs 1,27 / 1,24 / 0,86 s); gancho en ráfaga de planos de 0,12–0,20 s o plano fuerte; respiros con un cambio interno cada ~0,5 s; revelación al 75–87 %; cierre de 3,5–4,2 s con 7–12 cambios internos; 120–175 BPM (jazz rápido, jazz-hop o electrónica ágil desde YouTube sin copyright, entrando directo en el tramo energético `inicioSugerido`, a −7 dB bajo la voz y −1 dB en huecos con realce de bajos); 6–12 acentos SFX audibles y limpios; voz en off 90–100 %; solo el 15–25 % de los cortes en el beat.
- **Tensión**: planos de 3–6 s; holandés, aire invertido, sujeto al borde; luz lateral dura; voz en off casi continua sobre grave; sin stickers, ráfagas, whip pan ni paletas saturadas.
- **Contemplativo**: planos de 4–8 s; cámara fija y simétrica; luz suave; desaturado; voz en off casi continua sobre ambiente o < 100 BPM; sin cámara en mano, flashes ni cortes en el beat.

## Checks antes de entregar
- **SFX obligatorios en Cine audiovisual:** no entregues un video sin efectos variados que se distingan en la mezcla final sin tapar la voz. Sincronizá cada ataque con un corte, movimiento, impacto o revelación que realmente ocurra; no pongas un efecto en cada corte. En Pulso de 30–45 s, verificá 6–12 acentos colocados. Si faltan, se pierden en la mezcla o están desfasados, corregí y volvé a exportar. Seguí `skills/sonido.md`.
- Los 7 checks del paquete en verde (incluido fotogramas.mjs con out/revision.md) y los nativos (audio, guion, contraste, formato).
- No se pidió ninguna grabación antes de aprobar la lista de tomas.
- Los dos formatos revisados con el sujeto dentro del área protegida.
- −14 LUFS, pico ≤ −1 dBTP, y el video dura lo mismo que el guion (±0,2 s).
