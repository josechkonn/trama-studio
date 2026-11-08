# Ejemplo · «Hazla encontrable»

Un video de ~22 s sobre por qué las apps que se encuentran ganan, en los dos formatos, escrito con los números de
[MEDIDAS.md](../../MEDIDAS.md): 16 escenas de 2–3 palabras (una cada ~0,9–1,4 s), tipografía cinética centrada, un
solo acento verde (en papel, un verde oscuro que se lea), aire alrededor de un protagonista por pantalla, fondos que
alternan negro, blanco, papel real, foto tratada y luz, y transiciones de 0,45 s (las de 0,25 s se leían como cortes).
Pasa `comprobar-partitura`, la medición de movimiento, la revisión visual y `comprobar-estilo` sin ✘ en los dos
formatos; quedan dos ⚠ de estilo: velocidad de lo que más se mueve (0,62–0,64 frente a 1,3–1,5 de las referencias:
falta algo vivo de fondo en las escenas de solo texto) y 4 colores con peso (el golpe verde a pantalla completa).

La cadena: «Cada día» letra a letra → +100.000 rueda sobre rayos → **forma**: un círculo se abre al teléfono real
recortado → «pero solo» → golpe de **color** a negro → «una de cada diez» con el hilo → **forma** desde el anillo del
10 % → «la diferencia» en blanco → «no está en el código» sobre la foto del código en duotono → papel arrugado → el
buscador entra girando y se escribe, el personaje rebota → **hilo** a la lista, «Tu app» sube al primero → **morph** a
la copa y «primer puesto» → golpe verde «se lo llevan» → «casi todo.» enorme → **forma** que se cierra → «hazla» →
«encontrable.» con brillo y subrayado de luz. Recursos con su licencia en `recursos/creditos.json` (Openverse /
Wikimedia: CC BY, CC BY-SA, dominio público); el personaje es un SVG original de este ejemplo.

```bash
cd resources/skills/video-flujo/ejemplos/apps
node ../../../../motor/flujo/comprobar-partitura.mjs guiones/flujo-vertical.json --formato vertical
node ../../../../motor/flujo/probar.mjs guiones/flujo-vertical.json /tmp/flujo-ejemplo --formato vertical
```
