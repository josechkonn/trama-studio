# Recursos visuales de internet

Un motion graphics vive de material concreto: el logo real, el ícono justo, la foto que se entiende en medio
segundo, la pantalla real del producto. Se buscan en internet, se miran y se guardan con su crédito.

```bash
cd <investigación>
node <skill>/scripts/buscar-recursos.mjs icono "rocket" --n 6          # recursos/iconos/*.svg (Phosphor, Lucide, Tabler, Solar, MDI)
node <skill>/scripts/buscar-recursos.mjs logo spotify                  # recursos/logos/spotify.svg (Simple Icons, si no Wikimedia)
node <skill>/scripts/buscar-recursos.mjs foto "coffee shop" --n 4 --vertical   # recursos/fotos/*.jpg (Openverse, Wikimedia Commons)
node <skill>/scripts/buscar-recursos.mjs captura https://ejemplo.com --movil    # recursos/capturas/*.png (Chrome)
node <skill>/scripts/buscar-recursos.mjs creditos                      # lo bajado, con su licencia
```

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
