# Color — color script y etalonaje

Se lee en **Color script** (color.md) y en **Montaje y etalonaje**. Plantilla: `plantillas/color.md`. Paletas base: `recursos/paletas.md`. Check: `checks/color.mjs`.

## Color script (color.md)
Una fila por escena: | escena | intención | paleta | colores | K | contraste | paso a la siguiente |
- **paleta**: cálida, fría, desaturada, monocromo, saturada o neutra (debe estar permitida por la intención y por el modo).
- **colores**: exactamente 3 HEX: sombra, medio y luz (`#0E1A24 #3A5568 #C9D6DF`).
- **K**: temperatura de la escena dentro del rango de su intención.
- **contraste**: bajo, medio o alto.
- **paso a la siguiente**: corte seco a otra temperatura, barrido, cambio dentro del plano… Debajo de la tabla va `## Curva emocional` con la intensidad (1–5) por escena.

## Reglas de color
1. Base: grade natural (saturación y contraste normales, negros sanos), como el rodaje medido en la Ref 3.
2. Cada escena aplica su paleta; el cambio de color narra: otra temperatura = otro tiempo, otro lugar u otra emoción.
3. Transición entre paletas: barrido o fundido de 4–8 fotogramas, o corte seco en los golpes. En Tensión solo corte seco.
4. Revelación: ≥ 800 K de diferencia con la escena anterior o cambio de luz dentro del plano.
5. Monocromo con un solo color de acento solo para énfasis y tensión.
6. Los fondos generados usan los 3 HEX de su escena en el prompt.

## Etalonaje que aplica el motor (medido en la referencia del creador)
- Base fílmica en cada plano: negros levantados (curva 0 → 0,04), altas luces suaves (1 → 0,93), saturación 0,84, sombras hacia teal y altas luces cálidas.
- La K de cada escena de color.md se aplica con colortemperature al 35 %; contraste alto → 1,08, bajo → 0,97.
- Sobre el video unido: halación suave en altas luces (mezcla en RGB), viñeta y grano fino.

## Etalonaje (en montaje)
- Orden: balance de blancos a la K de la escena → exposición (piel a 55–65 IRE en primeros planos) → contraste → paleta (curvas por canal o LUT suave al 60–80 %) → texturas.
- Texturas finales: grano fino (intensidad 8–15 %), halación suave solo en altas luces y contraluces, viñeta −10 a −15 %. Ninguna al máximo.
- Letterbox 2.39:1 solo en 16:9 y solo en clímax o flashback; las franjas entran animadas en 8–12 fotogramas y salen al terminar la escena.
- Comprobar que el texto mantiene contraste AA (4,5:1) sobre el fondo graduado.
