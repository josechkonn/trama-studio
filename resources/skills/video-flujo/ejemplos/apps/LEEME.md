# Ejemplo · «Hazla encontrable»

Un video de ~20 s sobre por qué las apps que se encuentran ganan, en los dos formatos. Pasa las dos auditorías
(`comprobar-partitura` sin ✘ y, renderizado, tramo quieto máximo 0,87 s en vertical y 0,37 s en horizontal, sin
cortes secos). El personaje (un blob verde con boca cerrada y abierta) es un SVG original de este ejemplo.

La cadena: «Cada día» → el contador rueda hasta +100.000 → **zoom** a través del número → golpe de color naranja →
«una de cada diez» palabra a palabra, el anillo del 10 % → **forma**: un círculo se abre desde el anillo → el
personaje cae y salta, el buscador entra girando y se escribe con la cámara encima → **hilo** de luz del buscador a
la lista → «Tu app» sube al primer puesto, aparece el chip «Top 1» → **morph** del chip al cierre «Hazla
encontrable.» que se enciende y late.

```bash
cd resources/skills/video-flujo/ejemplos/apps
node ../../../../motor/flujo/comprobar-partitura.mjs guiones/flujo-vertical.json --formato vertical
node ../../../../motor/flujo/probar.mjs guiones/flujo-vertical.json /tmp/flujo-ejemplo --formato vertical
```
