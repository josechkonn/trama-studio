# Fondos generados, planos IA y recortes

Se lee en **Plan de rodaje** (para escribir los fondos) y en **Rodaje, fondos y recortes**. Fórmulas de prompt: `recursos/prompts-fondos.md`.

## Fondos generados (F01…)
1. Se generan antes del rodaje desde la fila de `rodaje.md › ## Fondos`.
2. El prompt incluye: formato (9:16 o 16:9, o 16:9 con el centro protegido para recortar a 9:16), lugar, dirección y dureza de la luz, K, los 3 HEX de la escena, profundidad (fondo desenfocado detrás del sujeto) y un hueco libre donde irá la persona.
3. Resolución mínima 1080x1920 (vertical) o 1920x1080; si se hará parallax, 10 % más grande por lado.
4. Si el fondo sale con la luz distinta a la pedida, se regenera: no se corrige la toma para adaptarse a un fondo equivocado.

## Planos generados (generado-ia, 3d)
- Sirven para lo imposible o lo que los límites no permiten rodar. Los de IA se hacen con `generar_escena_omni` (deja material/G<plano>.mp4 y su fila); las tomas que fallan en algo del entorno, con `retocar_toma_omni` (`skills/camara-o-digital.md` › «Planos con Gemini Omni»).
- Cada plano generado lleva en su prompt la escala, el ángulo, el movimiento y la luz de su ficha.
- Se generan con 1 s más que el plano (3 s como mínimo) para poder elegir el tramo: cada segundo gasta créditos.
- La IA de video no lleva voz: la narración se graba o se sintetiza aparte.

## Recortes (RC01…)
- Recorte con IA de segmentación (persona u objeto) sobre la toma de tela lisa; refinar bordes con 1–2 px de feather.
- Composición: el recorte sobre su fondo con **parallax 2.5D** (el fondo se mueve un 2–4 % más lento que el sujeto), **sombra de contacto** (opacidad 35–55 %, desenfoque 20–40 px, en la dirección contraria a la luz del fondo) y una **luz de borde** del color de la luz del fondo.
- Igualar el negro y la temperatura del recorte a los del fondo antes del grade global.
- El grano final se aplica sobre todo el cuadro para unir recorte y fondo.

## Integración mínima de todo recorte (no se entrega sin las 4)
1. **Borde:** contracción del mate 1–2 px y desenfoque del borde 1–2 px.
2. **Etalonaje del sujeto con la paleta del fondo:** negros, temperatura y tinte del sujeto igualados al fondo (K a ≤ 300 K) antes del grade global.
3. **Luz de borde visible** del color de la luz del fondo y del mismo lado que su fuente (la que dice la columna luz del guion: «· borde fría desde la izquierda»).
4. **Sombra de contacto** visible (35–55 %), opuesta a la fuente del fondo, o un degradado de suelo bajo el sujeto si el plano no muestra los pies.
5. **Grano igualado:** el recorte recibe el mismo grano que el fondo; la imagen plana de webcam no se deja limpia sobre un fondo con textura.
6. **Borde inferior resuelto:** el cuerpo no termina en seco en el borde: viñeta, desenfoque o el suelo del fondo cubren el corte. Respaldos de silla y objetos del cuarto original se borran del mate.
7. **Fondo con volumen detrás del sujeto:** la niebla, la luz o la profundidad rodean al sujeto por los dos lados, no solo por uno.

## Pantallas en ángulo
- Una pantalla en ángulo se filma de verdad (monitor, móvil o reflejo) o se compone DENTRO de un objeto con marco, bisel y reflejo que llene el cuadro. Nunca una lámina 2D girada con cuñas negras o su borde visible.
- Una captura plana va frontal y llenando el cuadro; si hace falta movimiento, push-in.

## Comprobación sobre el fotograma renderizado
- `checks/fotogramas.mjs` saca el fotograma de inicio, medio y final de cada plano al 50 % en out/revision/. Se abren y se anota en out/revision.md: «halo al 50 %» = no y «recorte asentado» = sí (sombra o suelo, grano igual, borde inferior resuelto), o el recorte vuelve a componerse. En pantallas, «lámina sin bordes» = sí.
- La sombra del sujeto cae del mismo lado que las sombras del fondo; no hay halo claro, verde o gris en pelo ni hombros.
