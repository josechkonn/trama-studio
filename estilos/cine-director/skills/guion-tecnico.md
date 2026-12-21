# Guion técnico (guion.md) — ficha de director por plano

Plantilla: `plantillas/guion.md`. Ejemplos: `ejemplo/pulso-un-ano-de-pan/guion.md` (cámara y digital) y `ejemplo/tension-renuncia/guion.md` (cámara). Antes de escribir se lee `skills/camara-o-digital.md`. Check: `checks/guion.mjs`. Vocabulario cerrado: `recursos/vocabulario.json`.

## La tabla (una fila por plano, columnas en este orden)
| # | escena | t (s) | dur | siente | fuente | escala | ángulo | movimiento | lente | luz | paleta | acción y actuación | narración | audio | texto · zona | transición |

- **siente**: intención de la lista cerrada, la misma que su escena en color.md.
- **t (s)** y **dur**: continuos (cada plano empieza donde acaba el anterior). Decimales con coma o punto.
- **fuente**: el medio que mejor cuenta el plano. rodaje-persona, rodaje-objeto, digital (escena 2D con los archivos reales: sin escala, ángulo, movimiento, lente, luz ni texto, que van con «—»; en acción «momentos: …; archivos: …»), pantalla (monitor, móvil o reflejo FILMADO con cámara: se ve marco, bisel o mano), captura (imagen plana de una pantalla o terminal: solo frontal, ángulo normal, fijo o push-in; estas dos solo con «medio: motivo — qué añade la cámara»), generado-ia, 3d, grafico, recorte+fondo.
- **escala**: gran plano general, plano general, plano medio, primer plano, primerisimo primer plano, detalle, inserto. Se puede añadir detalle tras « · » (p. ej. «primer plano · aire invertido»).
- **ángulo**: normal, picado, contrapicado, cenital, holandés. El holandés lleva sus grados: «holandés · 10°» (8–15°). Un cambio de eje horizontal se escribe «normal · eje 45°».
- **movimiento**: fijo, en mano, push-in, pull-out, paneo, travelling, orbital, whip pan.
- **lente**: mm y su equivalente del móvil (`recursos/lentes-movil.md`). Si el plano reencuadra material grabado, «· reencuadre 1,2x» (máximo 1,3x).
- **luz**: dura o suave + dirección + motivo + K. En recorte+fondo, además «· borde {color} desde {lado}» del mismo lado que la fuente del fondo.
- **paleta**: la de su escena (si cambia, «ROMPE:» en acción).
- **acción y actuación**: qué pasa, gesto concreto y la intensidad «N/5». Todo plano rodado escribe «lugar: …» y «hecho: …» o «solo aquí: …» (lo que no serviría para otro video). En Pulso, los planos > 2,5 s llevan «cambios: N».
- **narración**: texto exacto entre comillas o «—».
- **audio**: de dónde sale lo que se oye en ese plano. «off» (por defecto): la narración es voz en off. «escena»: se oye el sonido grabado en la propia toma o clip (lo que la persona dice a cámara, el audio de un video viejo que se muestra); su «…» es lo que se dice en el plano y no se manda a la voz en off. Solo vale en material grabado con sonido (rodaje-persona, rodaje-objeto, pantalla, recorte+fondo, captura o digital con un video con audio). El director lo propone y el creador lo puede cambiar en el estudio.
- **texto · zona**: texto en pantalla y su zona libre reservada: «"3:07 a. m." · aire superior». Máximo 3 líneas de 22 caracteres, separadas con « / »: lo que no cabe se abrevia antes de componer, nunca lo corta el borde. Zonas: aire superior, aire inferior, aire izquierdo, aire derecho, franja superior, franja inferior, pantalla completa. «—» si no hay texto.
- **transición**: de salida (vocabulario en `recursos/vocabulario.json`); el último plano dice «final».

## Reglas
0. **Voz en off o sonido de escena:** propón «escena» cuando el plano gana oyendo lo que pasa de verdad (una frase dicha a cámara, la voz o el sonido de un video que se muestra como prueba); el resto va en «off». Un plano «escena» cuenta como voz para la presencia y los huecos de la regla 4.
1. El plano 1 escribe «apertura: …» en acción (tipos en `skills/camara-o-digital.md`), distinta de la de los últimos videos, y la narración arranca antes de 1,5 s.
2. Escala, ángulo y paleta salen de la intención (`skills/intencion.md`).
3. Ritmo y prohibiciones del modo (`skills/modos.md`).
4. **Voz casi continua:** la narración se escribe para llenar la duración de cada plano, sin huecos: Pulso ~3,0 palabras/s y 90–100 % del video con voz; Tensión ~2,7 palabras/s y 85–100 %; Contemplativo ~2,5 palabras/s y 80–95 %. Ningún tramo pasa de 1,5 s sin narración (Contemplativo 2,5 s); en una ráfaga la frase va en el primer plano y corre por encima de los cortes. Las escenas, los planos y sus duraciones no se cambian para meter texto: se añaden palabras dentro de cada plano.
5. Se corta sobre la frase o la acción, no a ciegas en el beat.
6. Formato dual: el sujeto y todo texto caen en el cuadrado central de 1080x1080. Si un plano solo funciona en un formato, se anota en acción «9:16: …» / «16:9: …».
7. La duración total coincide con la del tratamiento (±10 %). Excepción: con voz grabada por el creador, al editarla los tiempos del guion se reescriben sobre la voz limpia (`skills/sonido.md`, «Voz grabada por el creador») y la duración pasa a ser la suya.
8. **Idea de encuadre:** cada plano de 0,5 s o más escribe en acción «composición: <recurso> — <qué cuenta>» con un recurso de `skills/encuadre.md`; dos planos seguidos no repiten recurso y al menos el 30 % tiene profundidad (algo entre la cámara y el sujeto).
9. **Historia, no ánimo:** cada escena tiene al menos un plano marcado «hecho: …» en acción, con fuente rodaje-objeto, digital o pantalla, o un detalle/inserto rodado. Ni un intertítulo ni un fondo generado cuentan como hecho.
10. **Plano nuevo de verdad:** entre dos planos seguidos cambia la escala al menos un paso, o el ángulo, o el eje ≥ 30°. Un cambio de color, de franjas o de etalonaje no es un plano nuevo. La escala escrita es la que se ve en el fotograma, de principio a fin.
11. **Acercamientos:** con push-in o si la persona se acerca o se inclina, «aire final: N %» (N ≥ 3) en acción: aire sobre la coronilla en el último fotograma, sin tocar borde ni franja. Solo un primerísimo primer plano deliberado puede cortar la cabeza.
12. **Cierre musical:** el último plano dice «música: acento | resolución | fade N s» (N ≥ 0,5) alineado con el último texto o gesto.
13. **Texto:** nunca sobre cara, barbilla, cuello ni torso. Entra y sale en los cortes de su plano; el j-cut adelanta solo la voz. Si un texto cruza un corte, se escribe en las dos filas con la misma zona y tiene que caber libre en los dos encuadres.
14. **Dato legible:** cada escena deja en narración o texto una frase que un espectador no técnico entiende sin pausar (la del «Dato legible» de su acto). Narración y texto no usan jerga técnica ni hashes (lista en `recursos/vocabulario.json › jerga`). Todo plano de pantalla o captura lleva esa frase: lo técnico es textura, la frase es el mensaje.
15. **El medio que toca:** cada escena tiene al menos un plano con algo de verdad, rodado o digital con archivos reales. Comparar, enseñar o enumerar archivos que existen es digital. Pantalla + captura no pasan del 33 % del metraje. Una pantalla en ángulo se filma en un soporte real; nunca se gira una lámina plana.
16. **Antes y después:** si la persona abre y cierra el video, su último plano cambia escala, ángulo o eje ≥ 30° respecto al primero.
17. **Gesto:** si el plano se elige por un gesto (recostarse, girarse, mirar), se escribe «gesto: …» en acción y el plano empieza antes de que el gesto arranque; una pose ya hecha no es un gesto.
