# Cámara, composición y luz

Se lee en **Guion técnico** y **Plan de rodaje**. Lentes del móvil: `recursos/lentes-movil.md`.

## Composición
- Tercios, aire en la mirada y eje de 180° siempre. Se rompen solo con intención: holandés para tensión (8–15° reales, medidos en las verticales del fondo del fotograma renderizado: con menos no se percibe); centrado simétrico para autoridad o contemplación; aire invertido para incomodidad.
- Área protegida para formato dual: cuadrado central de 1080x1080. Sujeto y texto siempre dentro; en 16:9 los laterales dan aire y espacio negativo.
- Aire sobre la cabeza: se mide en el fotograma final de cualquier push-in o acercamiento, nunca en el inicial; la coronilla no toca el borde ni la franja de letterbox.
- Texto: solo en zonas libres reservadas en el guion (aire o franja), nunca sobre la cara ni el cuerpo.
- Ojos en el tercio superior en primeros planos (vertical: entre el 30 y el 38 % de la altura).

## Escala y lente por intención
- 16–24 mm: espacio, tensión, deformación cercana.
- 35 mm: narrativo.
- 50 mm: natural.
- 85 mm o más: retrato, aislamiento, intimidad.

## Movimiento
- Pulso: 60 % en mano sutil, 40 % estabilizado (Ref 3: 63 / 37 %). El pull-out es el recurso para revelar.
- Tensión y Contemplativo: trípode; la mano solo si la intención la pide (y nunca en Contemplativo).
- Push-in digital en montaje: 2–5 % por plano (Contemplativo ≤ 2 %). El reencuadre digital de material grabado no pasa de 1,3x: más cerca se graba, no se amplía.
- Objetos: rotación lenta en tocadiscos o push-in del 2–5 %.

## Luz
- Base (medida en Ref 3): contraluz o fondo más brillante que el sujeto; principal dura, lateral-frontal a 45° y algo desde abajo (pantalla o mesa); relación 1,5–2:1; 5000 K.
- Tensión: lateral dura a 90°, relación ≥ 4:1, sin relleno.
- Intimidad: práctica cálida (lámpara) o ventana, suave, 2800–4300 K.
- Contemplación: luz difusa de ventana o rebote, relación ≤ 1,5:1.
- Euforia: contraluz fuerte que queme un poco el borde (halación en post).
- Objetos: luz rasante sobre fondo negro o liso.

## Continuidad de luz (regla del council)
Cuando un plano va sobre fondo generado, **el fondo define la luz primero** (dirección, dureza y K en `rodaje.md › ## Fondos`) y después la toma se graba igual. `checks/tomas.mjs` exige que la luz de la toma repita la dirección, la dureza y la K de su fondo.
