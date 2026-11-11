# Técnicas de motion graphics: elige la que mejor cuente ESTE video

Flujo no es un look: es un motor que ancla cualquier animación a la voz. **Tú eliges la técnica** (o la mezcla) que
mejor cuenta el tema, el tono y el público; ninguna es la de serie. Cada técnica se hace con una **escena de autor**
(`"lienzo"`: un componente tuyo a pantalla completa, ver [PARTITURA.md](PARTITURA.md#escenas-de-autor-lienzo)) usando
el **kit de autor** (`import { … } from '../kit/autor'`) y las librerías del runtime. Los elementos del kit (texto,
chip, tarjeta…) van encima cuando sirven, no como base.

**Decide en `fuentes/concepto.md`**: `Técnica principal: … — por qué encaja con el tema` y, por escena, la técnica
secundaria si cambia. Una principal + una o dos de apoyo da un video con carácter; diez técnicas distintas, un
muestrario sin identidad.

| Técnica | Cuándo encaja | Cómo se hace en TRAMA | Lo que la hace premium |
|---|---|---|---|
| **2D vectorial (flat)** | Explicativos, apps, finanzas personales, onboarding | SVG en el lienzo: formas, íconos (`buscar-recursos icono`), `@remotion/shapes` | Paleta de 3–4 colores, formas geométricas con sombra plana, movimiento con anticipación y rebote (`outBack`), escalonado 40–80 ms |
| **3D CGI** | Producto, tecnología, el dato héroe, logos | `ThreeCanvas` de `@remotion/three` + `three`: geometrías, `meshStandardMaterial`/`meshPhysicalMaterial`, luces; cámara movida por `t` (ver `CieloPortatil`) | Luz principal + relleno + contraluz del color del acento; sombra de contacto; cámara con dolly y órbita corta; fondo real (foto o degradado) detrás |
| **Tipografía cinética** | Frases potentes, citas, ganchos, música | Lienzo con cada palabra en su `en(…)`: escala, peso, máscara, tracking; `@remotion/layout-utils` (`fitText`) para llenar el ancho; tipografía bajada con `buscar-recursos fuente` | Pareja de fuentes con contraste (display gruesa + serif o fina), la clave 2–4× más grande, cambios de palabra en el mismo sitio, nada centrado por defecto |
| **Texto 3D** | Títulos, golpes, marcas | `Texto3D` del kit (fuente `.ttf`: `buscar-recursos fuente "<familia>" --ttf`), en un `ThreeCanvas`; o extrusión CSS (10–20 copias desplazadas y oscurecidas) | Lados del color del acento (`lados`), bisel, luz rasante, llega girando y estalla (`Particulas tipo="explosion"`) |
| **Stop motion** | Artesanal, comida, hogar, educación infantil, nostalgia | Fotos/recortes reales (`foto --recortar`) movidos con `aPasos(t, 10)` (el tiempo avanza a saltos) + `azar(cuadro)` para un temblor de ±2 px y ±1° por paso; textura de papel/madera de fondo | 8–12 imágenes por segundo, sombras duras de cada objeto, pequeñas imperfecciones; el sonido de cada paso (clic suave) |
| **Cut-out (recortables)** | Historias, personajes, humor, sátira | Piezas separadas (SVG o recortes PNG) con su punto de giro (`transformOrigin`) rotando con curvas; ver [PERSONAJES.md](PERSONAJES.md) | Piezas con borde blanco y sombra, movimientos «a dos» (`aPasos(t, 12)`), cabeza que rebota al hablar (`amplitud`) |
| **Rotoscopia** | Deportes, baile, gestos humanos, estilo cómic | De un clip real (`buscar-recursos clip …`): fotogramas con FFmpeg (`ffmpeg -i clip.mp4 -vf "fps=12,edgedetect=low=0.1:high=0.3,negate" recursos/roto/%04d.png` para línea, o `rembg` (Python de TRAMA) para la silueta) y el lienzo muestra el de `aPasos(t, 12)` | Pocas tintas (posterizado), línea que «hierve» (`DefsHervor`), color plano encima de la silueta |
| **Whiteboard (dibujado a mano)** | Explicar procesos, educación, consultoría | SVG con `evolvePath` de `@remotion/paths` (el trazo se dibuja) + la mano o el rotulador en la punta (`getPointAtLength`); `DefsHervor` para el pulso | Trazo que se dibuja al ritmo de la voz, rellenos con textura de rotulador, fondo papel con grano fijo (`Grano vivo={false}`) |
| **Isometría** | Procesos, ciudades, logística, infraestructura, «cómo funciona» | `iso()` y `BloqueIso` del kit en SVG (ver `CiudadIso`); bloques que crecen escalonados | Tres tonos por bloque (luz superior), escena ordenada de atrás adelante, un acento solo en lo que importa, cursor o caminos que recorren |
| **Compositing** | Producto en el mundo real, noticias, documentales | Clip o foto real de fondo (`clip`, `foto`) + gráficos encima con `mixBlendMode`, sombras y grano igualados; recorte del sujeto (`--recortar` o `rembg`) para texto detrás de la persona | El gráfico «vive» en la toma: misma luz, mismo grano (`Grano`), perspectiva de la escena |
| **Cel animation** | Personajes expresivos, anime, humor | Poses dibujadas en SVG cambiadas «a dos» (`aPasos(t, 12)`), `DefsHervor` para el temblor de línea, colores planos | Anticipación y exageración (estirar y aplastar), ciclos de 4–8 poses, línea que hierve |
| **Morphing** | Transformaciones, antes/después, evolución | `interpolatePath` de `@remotion/paths` entre dos `d` de SVG; transición `morph` del kit entre escenas | Formas con un número parecido de puntos, curva `inOutCubic`, el color cambia a la vez que la forma |
| **Collage animado** | Cultura, historia, opinión, editorial, música | Recortes (`foto --recortar`) + texturas (`textura paper`) + papel rasgado (máscara SVG con borde de `noise2D`) + medios tonos; `Sticker` del kit | Capas con sombras reales, rotaciones pequeñas, cinta adhesiva, tipografía de recorte; nada perfectamente alineado |
| **Procedural** | Tecnología, IA, datos, música, abstractos | `@remotion/noise` (`noise2D/3D`), funciones de `t` para física cerrada (caída: `y = y0 + v·t + ½g·t²`), rejillas generativas, `Particulas` del kit | Reglas simples con muchas instancias, semilla fija, un solo color de acento sobre fondo neutro |
| **UI / HUD motion** | Apps, SaaS, ciberseguridad, ciencia ficción | Capturas reales (`captura`) en marcos + interfaz rehecha en JSX/SVG; `Cursor` del kit con clics; anillos HUD en SVG con `evolvePath`; datos que cuentan | Datos reales, zoom al detalle con desenfoque del resto, cursor con arco natural y onda en el clic, sonido de clic sincronizado |
| **Liquid motion** | Bebidas, belleza, marcas jóvenes, transiciones orgánicas | `DefsLiquido` del kit (gooey) sobre círculos que se mueven con `noise2D`; transiciones de mancha que cubre la pantalla | Gotas que se separan y se funden, colores saturados con brillo especular, velocidades que frenan (`outExpo`) |
| **Mockups de interfaz** | Lanzamiento de producto, tutoriales | Teléfono/portátil en 3D (`CieloPortatil`) o en CSS con perspectiva (`rotateX/rotateY`); la pantalla con la interfaz real | El dispositivo llega girando y se asienta; reflejo de la pantalla; la interfaz se usa (escribe, desliza, toca) |
| **Cursor** | Demos, «haz clic aquí», tutoriales | `Cursor` del kit con `puntos` `[x, y, t, clic]` anclados a las palabras con `en(…)` | Trayectoria en arco, se frena antes del clic, onda + sonido de clic en el mismo cuadro |
| **Stickers** | Redes, humor, juventud, UGC | `Sticker` del kit sobre recortes (`foto --recortar`), emojis como SVG (Iconify «fluent-emoji») | Borde blanco grueso, sombra, entrada con rebote y giro, despegue de esquina |
| **Partículas** | Celebraciones, magia, energía, polvo de ambiente | `Particulas` del kit: `polvo`, `confeti`, `explosion` (con `origen` y `desde` en el momento) | Pocas y con propósito: estallan en el golpe, el polvo de ambiente casi invisible |
| **Lottie** | Íconos animados, detalles, personajes listos | Elemento `lottie` del kit o `@remotion/lottie` en el lienzo (`buscar-recursos lottie`) | Recolorear con la paleta o elegir uno que ya combine; nunca el protagonista de todo el video |

## Cómo se elige

1. **El tema manda el material**: algo físico o artesanal → stop motion o collage; un producto → 3D o mockup; un
   proceso → isometría o whiteboard; datos → procedural, UI/HUD o tipografía con contadores; emoción o cita →
   tipografía cinética; lo humano en movimiento → rotoscopia o compositing.
2. **El tono manda el acabado**: serio → luz limpia, poca partícula, curvas suaves; juvenil → stickers, colores
   saturados, rebotes; premium → 3D con luz cuidada, mucho aire, una sola tipografía display.
3. **La plataforma manda el ritmo** (DIRECCION-MOTION.md, intensidad).
4. **Los ejemplos** de `ejemplos/autor/` (portátil 3D sobre cielo real, portada editorial con televisor, contador de
   puntos, lupa que cambia una palabra, texto 3D con chispas, ciudad isométrica con cursor) enseñan **cómo se
   construye** un lienzo de calidad: no se copian como look.

## Reglas de oficio para cualquier lienzo

- **Todo depende de `t`**: sin `setTimeout`, sin `Date`, sin `Math.random` (usa `azar('semilla')`), sin estado que se
  acumule entre cuadros. El ensayo y el render final dan el mismo cuadro.
- **Ancla a la voz**: `momentos` (nombrados en la partitura) o `en('palabras')` dentro del lienzo. Lo importante
  ocurre en la palabra que lo nombra.
- **Nada quieto**: siempre respira algo (cámara que empuja, deriva con `noise2D`, partículas de ambiente). La
  auditoría de movimiento mide el render cuadro a cuadro.
- **Responde al formato**: usa `ancho`/`alto` (en vertical la cámara se aleja y las cosas van en columna), una unidad
  `u = ancho / 1080` para tamaños.
- **Avisos que no son fallos**: un contador de puntos o de dígitos que rueda puede marcar «Parpadeo» (cambia cada pocos cuadros a propósito); las líneas «Estilo ·» comparan con anuncios hiperactivos. Un «Quieto» o un «Corte seco» sí se arreglan.
- **Piezas auxiliares**: un lienzo puede importar otros archivos tuyos de `flujo/componentes/` (`import { Sello } from './Sello'`).
- **Mira el resultado** en `escenas.png` y `escena-NN.png` del ensayo: si no está al nivel de un anuncio
  profesional, rehazlo (más luz, más aire, mejor tipografía, menos cosas).
