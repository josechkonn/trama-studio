# Fórmulas de prompt (fondos y planos generados)

Los prompts se escriben en inglés; textos en pantalla en el idioma del video. Describir lo que se quiere, no lo que no se quiere.

## Fondo para recorte (F01…)
```
{Vertical 9:16 | Horizontal 16:9 with a protected center square}, {place}, {time of day},
{hard|soft} light from {direction}, {K}K color temperature, {low|high} key,
palette {HEX shadow} {HEX mid} {HEX light}, shallow depth of field behind the subject area,
empty space at {center|left third} at {eye|waist} height for a person, fine film grain, natural grade
```

## Plano generado (G01…)
```
{scale} shot, {angle} angle, {movement} camera, {lens}mm lens look,
{subject and action}, {hard|soft} light from {direction}, {K}K,
palette {HEX} {HEX} {HEX}, {duration ×1.5} seconds, no on-screen text, no dialogue
```

## Plano 3D (3D01…)
Misma estructura; añadir material (papel, metal, plástico mate), cámara virtual con el mm de la ficha y desenfoque de movimiento de 180°.

## Notas
- Siempre la misma dirección de luz que la toma que irá encima.
- Para parallax, pedir 10 % de margen por lado o generar en 16:9 y recortar.
- Guardar el prompt usado en la columna nota de material/indice.md.
