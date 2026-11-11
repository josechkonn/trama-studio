---
name: video-flujo
description: Hace un video de motion graphics, vertical (TikTok, Reels, Shorts) u horizontal (YouTube), sobre cualquier tema o producto, con el estilo FLUJO. Nada se queda quieto ni un segundo (salvo lo que hay que leer) y las escenas no se cortan, se transforman una en otra (un elemento se vuelve el siguiente, una línea de luz lleva a la cámara, la cámara atraviesa un número, un círculo abre la escena nueva). Texto cinético palabra a palabra, contadores que ruedan, listas que se reordenan, interfaces rehechas, íconos, logos y fotos reales buscados en internet, y el personaje o la idea que traiga el usuario, también animado. Úsala cuando pidan motion graphics, un video animado o "tipo anuncio", un promo de producto o app, un explicativo dinámico sin mundo 3D, o un video con transiciones fluidas.
---

# Flujo · motion graphics

`<skill>` es esta carpeta, `<motor>` es `resources/motor/flujo` (el motor de Remotion del estilo) y `<base>` es
`video-base`. El proyecto de investigación (la carpeta donde arrancas) lleva `guiones/`, `fuentes/` y `recursos/`.

## La esencia

Un video que **fluye**: cada cosa llega en la palabra que la nombra, hace algo y se transforma en lo siguiente. Lo
sostienen tres leyes, sacadas de medir cuadro a cuadro los cuatro videos de referencia ([REFERENCIAS.md](REFERENCIAS.md)):

1. **Dinamismo absoluto.** Siempre se mueve algo que se ve: una entrada, un viaje, un contador, la cámara. Ningún
   tramo quieto de más de 1 s (las referencias: 0,72 s como mucho), salvo lo que hay que leer (`lectura`) y el
   reposo final (≤ 2 s). Un evento visible cada 0,5–1,2 s.
2. **Continuidad orgánica.** Las escenas no se cortan: se transforman. La siguiente nace de un elemento de la
   anterior (morph, zoom a través, forma que se abre desde él, un giro, un barrido, un paneo, o la que inventes). Un cambio seco (`corte`, `color`) solo si el golpe cuenta algo, con su `motivo`.
3. **La palabra manda.** Lo que la voz dice es lo que se mueve. Cada entrada y cada acción va anclada a sus palabras
   (`"en": "cien mil"`); la pantalla no repite la frase: escribe la palabra clave, el número, el nombre.

**Las reglas son del cómo, no del qué.** Las tres leyes dicen cómo se mueve el video; qué se ve lo decides tú en cada
video, con su propia identidad. Ningún recurso es la firma del estilo (ni el hilo de luz, ni las tarjetas, ni los
rayos): si el video se parece al anterior, falló la dirección ([CALIDAD.md](CALIDAD.md)).

**Abierto a lo que proponga el usuario.** El estilo no es un tema ni una plantilla: es una forma de moverse. Si el
usuario trae un personaje, se anima como motion graphics ([PERSONAJES.md](PERSONAJES.md)); si trae su marca, sus
colores y su logo mandan; si trae una idea rara (un mapa que se pliega, un ticket que se imprime, un gráfico que se
vuelve montaña), se hace con un componente propio ([PARTITURA.md](PARTITURA.md#componentes-propios)). Nunca digas «el
estilo no lo permite»: busca cómo hacerlo fluir.

## Cómo funciona

La IA (tú) escribe una **partitura** (`guiones/flujo.json`): las escenas, cuándo pasa cada cosa y cómo pasa cada escena
a la siguiente. **Cada escena importante es una escena de autor** (`lienzo`): un componente tuyo a pantalla completa con
la técnica que pida la idea ([TECNICAS.md](TECNICAS.md)): 3D, collage, isometría, tipografía cinética, stop motion,
UI… Los elementos del kit (texto, chip, tarjeta, contador…) son atajos para lo sencillo y van encima. El motor de TRAMA (`<motor>`) la ancla a la voz real, la pinta con
Remotion (CSS, SVG y, en tus lienzos, WebGL con three.js), le pone el sonido (whoosh en cada transición, pop en cada llegada,
golpe en los cortes), masteriza y la audita. Tú decides **qué** se ve y **cómo se mueve**; el motor garantiza que
ocurra en la palabra exacta y que nada se quede quieto.

| Archivo | Qué es |
|---|---|
| [PARTITURA.md](PARTITURA.md) | El formato completo: elementos, entradas, acciones, transiciones, fondos, cámara, hilo, componentes propios |
| [CALIDAD.md](CALIDAD.md) | Las instrucciones de calidad: lo que hace bueno a un motion graphics, lo que lo arruina y cómo arreglar cada aviso |
| [REFERENCIAS.md](REFERENCIAS.md) | Lo medido en los cuatro videos de referencia: ritmo, transiciones, recursos |
| [RECETAS.md](RECETAS.md) | Treinta efectos con su coreografía (maqueta con ruta, despiece, globo con arcos, ticket, iceberg, retícula suiza, tablero de salidas, antes y después, palabra de polvo…) y cómo hacerlos en Flujo |
| [MEDIDAS.md](MEDIDAS.md) | Histórico: las medidas de los cuatro anuncios oscuros del estilo original. **No es una guía** (lleva a texto pequeño, pantallas vacías y fondo oscuro); `comprobar-estilo.py` las compara solo a título informativo |
| [TECNICAS.md](TECNICAS.md) | **Todas las técnicas de motion graphics** (2D vectorial, 3D CGI, tipografía cinética, texto 3D, stop motion, cut-out, rotoscopia, whiteboard, isometría, compositing, cel, morphing, collage, procedural, UI/HUD, liquid, mockups, cursor, stickers, partículas, Lottie): cuándo encaja cada una y cómo se hace con escenas de autor y el kit de autor |
| [DIRECCION-MOTION.md](DIRECCION-MOTION.md) | **La dirección de motion graphics** (skill motion-video-director traducida a Flujo): intensidad por tipo de video, estructura, principios de animación, color 60-30-10, tipografía cinética, diseño sonoro, 3D en los picos, Lottie y librerías para componentes, recetas A–D y el control de calidad de director |
| [RECURSOS.md](RECURSOS.md) | Buscar íconos, logos, fotos, clips, Lottie, efectos y páginas en internet, con licencia y crédito |
| [PERSONAJES.md](PERSONAJES.md) | El personaje del usuario hecho motion graphics: poses, boca, rig por partes |
| `ejemplos/` | `autor/`: seis escenas de autor renderizadas (3D, editorial, contador de puntos, lupa, texto 3D, isometría) con su partitura; `apps/`: dos partituras hechas solo con el kit (formato del JSON) |
| `scripts/buscar-recursos.mjs` | Íconos (Iconify), logos (Simple Icons, Wikimedia), fotos (Pexels, Unsplash, Pixabay, Openverse, Commons), clips (Pexels, Pixabay), Lottie (LottieFiles), efectos (Freesound, ElevenLabs), páginas (Firecrawl), capturas (Chrome) |
| `<motor>/comprobar-partitura.mjs` | Audita la partitura antes de producir (con la voz estimada o la real) |
| `<motor>/comprobar-movimiento.mjs` | Mide el video renderizado cuadro a cuadro: tramos quietos, cortes no declarados, destellos |
| `<motor>/revisar.mjs` | La revisión visual: hoja con tres cuadros por escena, escenas que se ven iguales, pantallas vacías y la lista de lo que hay que mirar |
| `<motor>/probar.mjs` | Prueba de punta a punta sin la app: partitura → render → auditorías |

## Formato

Lo elige el usuario en TRAMA y llega en el mensaje (`Formato: vertical` u `horizontal`). Una partitura es de un
formato: las posiciones van en fracciones del cuadro (0–1) y los tamaños en px de un lienzo cuyo lado corto mide 1080.

- **Vertical (1080×1920):** una columna. Lo importante entre y = 0,15 y y = 0,72; nada de texto en los 480 px de
  abajo ni en los 160 de la derecha (los tapa TikTok/Reels: `comprobar-partitura` lo avisa). Centra el texto en
  x ≈ 0,47, no en 0,5. Palabras grandes (90–140 px), números enormes (160–220 px).
- **Horizontal (1920×1080):** dos o tres columnas. La palabra a un lado y lo que la prueba al otro (el número a la
  derecha, la frase a la izquierda); el personaje en un tercio. Más aire, transiciones laterales (barrido, hilo,
  paneo horizontal). Es para YouTube: no es un vertical estirado. Su portada es una miniatura aparte.

## La voz

La pone el usuario: la graba él, o la genera TRAMA en AI Studio si el mensaje trae `Voz:`
([VOZ.md](../video-base/VOZ.md)). El guion legible va en `guiones/guion.md`; la locución de cada escena, en su
`locucion` de la partitura (las mismas palabras, en el mismo orden: es lo que se ancla). Ritmo de anuncio: 150–175
palabras por minuto, frases de 3–9 palabras, cifras escritas en letras.

## Pasos

### Fase 1 · Idea, recursos y partitura (tu turno)

1. **Entender el pedido.** Qué cuenta el video, para quién, cuánto dura (la duración que elige el usuario manda),
   con qué marca y qué trae el usuario (personaje, logo, colores, capturas, una idea de animación). Lee `marca.json`
   si existe. *Listo cuando* puedes decir en una frase qué se ve en el primer segundo.
2. **Investigar.** Los datos reales del tema (cifras con fuente primaria) en `fuentes/investigacion.md`. En motion
   graphics cada cifra se vuelve un contador o un gráfico: busca números que impresionen. *Listo cuando* cada cifra
   del guion tiene su fuente.
3. **La identidad y el concepto visual.** Antes del guion, inventa la **identidad propia** de este video (su
   referente, su tipografía, sus superficies, su carácter de movimiento y su acabado: [PARTITURA.md](PARTITURA.md#identidad-identidad))
   distinta de los videos anteriores que te lista el mensaje. Después decide en `fuentes/concepto.md` (corto): la paleta (fondo, texto, un
   acento, un secundario), la tipografía, si quieres un elemento que viaje por el video (lo que pida
   este tema, no uno de serie) y la cadena de transiciones (qué elemento de cada escena se vuelve la siguiente).
   Escribe también una línea por escena con su encuadre, su fondo y el sitio del personaje: ninguna escena es la
   anterior con otro texto ([CALIDAD.md](CALIDAD.md), variedad).
   Mira [CALIDAD.md](CALIDAD.md), los ejemplos y [RECETAS.md](RECETAS.md) (efectos con su coreografía para tomar
   ideas: ninguno es plantilla). *Listo cuando* puedes contar el video como una sola cadena: «el
   número se acerca hasta llenar la pantalla → de su color sale la frase → la palabra clave se vuelve botón → …».
4. **El guion.** `guiones/guion.md`: gancho en los primeros 2 s (el dato o la imagen que para el dedo), frases
   cortas, una idea por escena, cierre con la frase de la marca si la tiene. Escenas de 1,5–4 s (las referencias
   cambian de escena cada 1,5–3 s). *Listo cuando* se lee en voz alta en la duración pedida.
5. **Los recursos.** Todo lo que se ve y no es texto ni forma: íconos, logos, fotos, capturas, el personaje. Búscalos
   con `node <skill>/scripts/buscar-recursos.mjs` ([RECURSOS.md](RECURSOS.md)), **míralos** (abre cada imagen) y
   quédate con los que se entienden en medio segundo. Lo que traiga el usuario va a `recursos/usuario/`. *Listo
   cuando* cada elemento de la partitura que pide un archivo lo tiene en `recursos/` y su crédito en
   `recursos/creditos.json`.
6. **La partitura.** `guiones/flujo.json` según [PARTITURA.md](PARTITURA.md). Si una idea no cabe en los elementos
   de serie, escribe un componente propio en `flujo/componentes/<Nombre>.tsx`. *Listo cuando*
   `node <motor>/comprobar-partitura.mjs guiones/flujo.json --formato <formato>` sale sin ✘ y los ⚠ que quedan los
   decidiste a propósito.
7. **El ensayo y la revisión visual (siempre).** `node <motor>/probar.mjs guiones/flujo.json ensayo --formato
   <formato>` renderiza el video con una voz estimada (1–2 min por cada 20 s) y deja en `ensayo/render-*/revision/`
   la hoja por escena (`escenas.png`), cada escena en grande (`escena-NN.png`) y la lista `REVISAR.md`. **Mírala**:
   las auditorías miden la partitura y el movimiento, pero un texto tapado por el personaje, una etiqueta ilegible o
   dos escenas que se ven iguales solo se ven mirando. Anota en `fuentes/revision.md` lo que viste y lo que cambiaste.
   *Listo cuando* compila, no hay ✘ y las siete preguntas de `REVISAR.md` salen sí en todas las escenas.
8. **Entregar la fase.** Devuelve el JSON de TRAMA (idea, guion con las escenas, voz) y di en dos líneas el concepto y
   la cadena de transiciones. El usuario aprueba y graba o genera la voz.

### Fase 2 · Montaje (lo hace TRAMA al aprobar la voz)

TRAMA recorta los silencios largos de la voz, la transcribe, ancla la partitura a las palabras reales, copia los
recursos y tus componentes, renderiza, pone el sonido, masteriza a −16 LUFS, hace la portada y audita (técnica +
movimiento cuadro a cuadro). Si la auditoría de movimiento marca ✘ con la voz real (la voz real no tiene el ritmo de
la estimada), corrige la partitura (más acciones en ese tramo) y vuelve a producir.

## Reglas que no se negocian

- **Nada quieto sin motivo**, ninguna transición seca sin motivo, ningún texto que no se alcance a leer.
- **Un foco a la vez**: en cada momento se mueve y brilla lo que se está diciendo; lo demás se aparta (`aparta`).
- **Recursos reales y con licencia**: nada inventado que parezca real (ni logos falsos ni capturas trucadas), cada
  archivo con su crédito; las fotos con licencia que permite uso comercial.
- **Las imágenes de otros se usan, no se copian como estilo**: de las referencias se tomó cómo se mueven, no sus
  marcas, textos ni diseños.
- **Todo en español** lo que ve el usuario; el texto en pantalla, en el idioma del video.
- **No se usan emojis** en pantalla: íconos SVG.
- El proyecto va en la carpeta que diga la línea `Carpeta:` del mensaje, con ese nombre exacto.

## Sonido

El sonido lo hace el motor sonoro del estilo (`resources/motor/sonido/`, perfil `motion-flujo`). Tú decides QUÉ suena con
el MCP `sonido-trama`: `perfil_sonoro` → (con Epidemic Sound) `SearchRecordings` / `SearchSoundEffects` →
`traer_de_epidemic` → `escribir_plan_sonido` (`sonido/plan.json`: música sí/no con motivo, y el archivo de cada
categoría: whoosh, swish, golpe, pop, tick). El motor decide DÓNDE (cada transición, llegada, corte y contador de la
partitura, alineando el golpe del archivo con el cuadro), baja la música 19 dB bajo la voz y la sube en los silencios,
y al montar mide la mezcla real: efectos en su cuadro, el sonido que toca y la música sin tapar la voz.

