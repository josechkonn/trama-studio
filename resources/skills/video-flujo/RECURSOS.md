# Recursos visuales de internet

Un motion graphics vive de material concreto: el logo real, el ícono justo, la foto que se entiende en medio
segundo, la pantalla real del producto. Se buscan en internet, se miran y se guardan con su crédito.

```bash
cd <investigación>
node <skill>/scripts/buscar-recursos.mjs icono "rocket" --n 6          # recursos/iconos/*.svg (Phosphor, Lucide, Tabler, Solar, MDI)
node <skill>/scripts/buscar-recursos.mjs logo spotify                  # recursos/logos/spotify.svg (Simple Icons, si no Wikimedia)
node <skill>/scripts/buscar-recursos.mjs foto "coffee shop" --n 4 --vertical   # recursos/fotos/*.jpg (Openverse, Wikimedia Commons)
node <skill>/scripts/buscar-recursos.mjs foto "cooling tower" --n 3 --recortar # + recursos/recortes/*.png (el sujeto sin fondo)
node <skill>/scripts/buscar-recursos.mjs textura concrete --n 3              # recursos/texturas/*.jpg (papel, hormigón, metal, tela…)
node <skill>/scripts/buscar-recursos.mjs recorte recursos/fotos/x.jpg         # recorta una foto ya bajada (Vision de macOS)
node <skill>/scripts/buscar-recursos.mjs captura https://ejemplo.com --movil    # recursos/capturas/*.png (Chrome)
node <skill>/scripts/buscar-recursos.mjs creditos                      # lo bajado, con su licencia
node <skill>/scripts/buscar-recursos.mjs apis                          # qué APIs de Configuración están conectadas
# Con APIs conectadas (Configuración → APIs de recursos); si falta la clave, el script lo dice y sigues sin ella:
node <skill>/scripts/buscar-recursos.mjs clip "city traffic night" --vertical --n 3   # recursos/videos/*.mp4 (Pexels, Pixabay) + fotograma .jpg
node <skill>/scripts/buscar-recursos.mjs lottie "checkmark" --n 4      # recursos/lottie/*.json (LottieFiles, sin clave) + vista .png
node <skill>/scripts/buscar-recursos.mjs sfx "whoosh" --n 3            # sonido/efectos/*.mp3 (Freesound, CC0 primero); --musica → sonido/musica/
node <skill>/scripts/buscar-recursos.mjs sfx --generar "deep cinematic boom" --segundos 2   # ElevenLabs (gasta créditos)
node <skill>/scripts/buscar-recursos.mjs web "global coffee consumption 2025" --n 4         # fuentes/web/*.md (Firecrawl)
node <skill>/scripts/buscar-recursos.mjs leer https://ejemplo.com/informe                   # fuentes/web/<página>.md (Firecrawl)
```

`foto` usa primero **Pexels, Unsplash y Pixabay** cuando están conectadas (fotografía profesional, uso comercial
libre) y completa con Openverse y Wikimedia; `--fuente openverse` las salta. Unsplash pide crédito al fotógrafo: va
solo en `creditos.json`.

- **Lo primero son las fotos, no los íconos.** Un video hecho solo de íconos y texto sobre fondos de luz se ve
  simple y genérico. Por cada cosa que nombra la voz, busca su foto real: el lugar (la central, la ciudad, la
  fábrica), el objeto (el reactor, el chip, el teléfono), la gente o la empresa (su sede, su producto). En inglés
  y concreto: «Three Mile Island», «cooling tower», «Tokyo night», «data center aisle». La auditoría pide una
  imagen real en al menos una de cada cuatro escenas.
- **Recortes**: `--recortar` (o `recorte` después) separa el sujeto con Vision de macOS: un objeto o una persona
  recortados, con `contorno` (borde de tijera) y su sombra, se ven como collage editorial y no como una foto
  pegada. Funciona con un sujeto claro sobre un fondo que se distingue; **mira el recorte**: si sale sucio (muchas
  cosas, bordes mordidos), usa la foto entera.
- **Texturas**: fondos que no son luces: papel, hormigón, metal cepillado, tela, cartón, pizarra, «grunge». Van de
  `fondo` con `"tipo": "textura"` y casi siempre con `trato` (`byn`, `duotono` con dos colores de la paleta) y
  `aclarar`/`oscurecer` para que el texto se lea encima.
- **Tratamiento**: una foto sin tratar choca con la paleta. `trato`: `duotono` (sus sombras y luces pasan a dos
  colores, `tonos: [oscuro, claro]`; por defecto el fondo y el acento), `byn` (blanco y negro duro), `tinte` (un
  color, `tonos: [color]`), `contraste`, `desenfoque` (detrás de un texto), `claro`, `oscuro`. Se pueden combinar.
- **Íconos**: busca en inglés («chart up», «shield check»). El script prefiere la variante rellena o en negrita (se
  lee mejor en video). Úsalos como `icono` (se tiñen con la paleta) y de un mismo set en todo el video.
- **Logos**: Simple Icons da el SVG de una tinta de casi cualquier marca (tíñelo con `icono` o úsalo como `logo`).
  Si la marca no está, Wikimedia; si tampoco, el ícono del sitio (pobre: busca la página de prensa de la marca y
  bájalo de ahí). Un logo es para nombrar la marca, nunca para fingir que el video es suyo.
- **Fotos**: solo con licencia que permite uso comercial (Openverse filtra CC0, CC BY, CC BY-SA y PDM). Las BY y
  BY-SA piden crédito: van en `recursos/creditos.json` y TRAMA las deja en `creditos.txt` junto al video para la
  descripción. Prefiere fotos sin texto, con un sujeto claro; recórtalas con `ajuste`, `redondeo` y una máscara.
- **Capturas**: para enseñar un producto o una web real (como la demo de las referencias): captura de escritorio o
  `--movil`, y ponla en un `ui` con `marco: "telefono"` o `"ventana"`. Si hay que rehacer la interfaz (más limpia,
  animable), rehazla con `tarjeta`, `lista`, `chip`, `buscador` e `hijos`, con los datos reales.
- **Lo que trae el usuario** (su logo, sus fotos, su personaje, sus capturas): a `recursos/usuario/`, tal cual.
- **Lo que no se encuentra**: dibújalo (un `componente` SVG, `forma`, `linea`) antes que poner algo que no se
  entiende. Nunca una imagen con marca de agua, ni una que parezca real y no lo sea.

**Mira cada recurso** antes de ponerlo en la partitura (ábrelo): que se vea a 360 px de ancho, que el fondo no
choque con la paleta y que cuente lo que dice la voz en ese momento.
