---
name: video-propio
description: Produce y edita videos grabados por el propio usuario en cámara (vertical 9:16 u horizontal 16:9). Trabaja en 5 fases: investigación condicional con Modo Creador (ON = clona con toque creativo un viral de TikTok; OFF = edita directo desde el video del usuario sin inventar otro guion), disección con hasta 16 capturas y transcripción, croquis monocromáticos (blanco/gris/negro) y guía de rodaje, edición profesional con limpieza de voz nivel micrófono de estudio (DeepFilterNet3 + Noisereduce + Spotify Pedalboard + Pyloudnorm), descarga de recursos/motion graphics, grabación de pantalla cuando haga falta, auditoría de movimiento/audio y entrega final verificada.
---

# Video Propio · Grabación Real

Este estilo convierte una grabación real del usuario (cámara + micrófono o celular) en un video de ritmo viral y acabado de estudio.

## Flujo de 5 Fases

### Fase 1 · Investigación (Modo Creador ON vs OFF)
- **Modo Creador ON**: Investiga tendencias del nicho, el historial de la cuenta propia de TikTok y el Grafo de Memoria anti-repetición. Selecciona un outlier viral fresco para **replicar fielmente su estructura, ritmo de cortes, encuadres y beats hablados (añadiendo un toque creativo propio del usuario)**.
- **Modo Creador OFF**: **NO inventes un guion ni una idea distinta**.
  - Si el usuario ya subió su grabación, pasa directo a la **Fase 4** tomando el tema, estructura, recursos y B-roll directamente de lo que el usuario dice y muestra en su propio video.
  - Si pegó un enlace viral de TikTok/Reels/Shorts, disecciona ese enlace en Fase 2 y genera sus croquis en Fase 3.

### Fase 2 · Disección del video viral
Usa `descargar_y_diseccionar_video` del MCP `creador-trama` (con `forzar: true`):
1. Descarga el MP4 sin marca de agua dentro de `fuentes/referencias/`.
2. Extrae hasta 16 fotogramas clave (incluyendo los primeros 3 s y los puntos medios de cada plano cortado) más `hoja-referencia.jpg`.
3. Transcribe el audio palabra/frase con tiempos en `fuentes/referencias/transcripcion.txt` y `radiografia-ritmo.json`.
4. **Inspecciona visualmente** `hoja-referencia.jpg` antes de diseñar el rodaje.

### Fase 3 · Croquis monocromáticos (blancos, grises y negros) + Guía de rodaje
1. Escribe `guiones/croquis.json` con la estructura por escenas:
   - `plano`: `primer-plano | plano-medio | plano-americano | plano-general | cenital | sobre-hombro | pantalla-dividida | solo-pantalla | broll-lleno`
   - `movimientoCamara`: `fija | push-in | zoom-rapido | paneo-izq | paneo-der | handheld`
   - `sujeto`: `{ "posicion": "centro|izquierda|derecha|abajo|ninguno", "gesto": "senalar-arriba|senalar-frente|manos-abiertas|sostener-objeto|escribir-pc|sorpresa|neutro" }`
   - `overlays`: `[{ "tipo": "imagen|pantalla|texto|flecha", "posicion": "arriba|centro|abajo|esquina-der|esquina-izq", "etiqueta": "..." }]`
   - `emocion`, `queDecir`, `queHacer`, `enEdicion`
2. Genera las láminas en estricto blanco, negro y grises:
   ```bash
   node resources/motor/video-propio/croquis.mjs guiones/croquis.json croquis --formato vertical
   ```
   Produce `croquis/escena-NN.png` y `croquis/storyboard.png`. **Míralo** para verificar encuadres y zonas seguras.
3. **Detente aquí** (no sintetices voz TTS a mano ni renderices MP4; si el usuario activó «Ejemplo de voz por escena», TRAMA Studio genera y parte automáticamente la voz guía por cada escena usando `queDecir` y `emocion`) y pide al usuario que grabe y suba su video (y opcionalmente un audio aparte si grabó con micrófono externo).

### Fase 4 · Edición profesional, sincronización multi-clip/audio PC, limpieza de voz, recursos y auditoría
Cuando el usuario sube su grabación real (`fuentes/grabaciones/` — 1 o varios clips de móvil, con o sin 1 o varios audios separados de PC):
1. **Sincronización multi-clip y audio separado de PC (si hay varios clips y/o audios de PC)**:
   ```bash
   node resources/motor/video-propio/sincronizar.mjs "<proyecto>" --formato vertical --json
   ```
   - Si se subieron **audios separados de PC** (1 audio largo continuo o M audios sueltos) + N clips de móvil: detecta automáticamente qué audio corresponde a cada clip por correlación acústica sub-milisegundo (`sincronizar_audio.py`: GCC-PHAT + deriva de reloj multi-ventana), **silencia al 100% el audio del móvil** (`-an`), compensa deriva de reloj PC ↔ móvil, limpia la voz a Estudio Pro y genera `edicion/master-camara-30fps.mp4` + `edicion/master-voz-estudio.wav` + `edicion/sincronizacion.json`.
   - Si se subieron **solo varios clips de video** (sin audios externos): toma el audio integrado de cada clip, lo limpia a Estudio Pro y los une a 30 fps CFR sin desfase.
   - Si se subió **1 solo video con su propio audio**: usa directamente `limpiar-voz.mjs`:
   ```bash
   node resources/motor/video-propio/limpiar-voz.mjs "<grabacion>" "audio/voz-estudio.wav" --modo estudio --lufs -16 --pico -1.5 --json
   ```
   Aplica supresión neuronal/espectral (`DeepFilterNet3` / `noisereduce`), cadena vocal broadcast (`Spotify Pedalboard`: highpass 80 Hz, noise gate, EQ calidez + limpieza de cuarto + presencia + aire, compresor, limitador), de-esser y normalización EBU R128 (`pyloudnorm` a `-16 LUFS` / `<= -1.5 dBTP`).
2. **Transcripción y anclaje**: transcribe `audio/voz-estudio.wav` palabra por palabra (`transcribir.py` o `faster_whisper`) para anclar jump-cuts, zooms, overlays y subtítulos al milisegundo exacto.
3. **Recursos visuales de internet**: usa `resources/skills/video-flujo/scripts/buscar-recursos.mjs` (`foto`, `icono`, `logo`, `recorte`, `clip`, `textura`) e inspecciona cada imagen descargada antes de montarla.
4. **Grabación de pantalla (si aplica)**: si el usuario habla de una web, aplicación o repositorio, utiliza el MCP `navegador-trama` (`abrir_navegador`, `hacer_paso`, `grabar_prueba`) o Playwright para grabar pantalla nítida e integrarla en pantalla completa o dividida.
5. **Montaje dinámico** (reglas medidas en 6 TikToks tech de 130k–620k vistas; el detalle completo está en el prompt de la Fase 4):
   - Normaliza la grabación de celular VFR a **30 fps CFR** antes de cortar; audio y video siempre en la misma línea de tiempo.
   - **Tiempo muerto:** corta toda pausa > 0.35 s respetando siempre palabras completas (colchón 90 ms antes / 160 ms después y 300 ms al cierre final), muletillas, respiraciones largas y tomas falsas; fundido de 15 ms solo en cortes reales de silencio.
   - **Gancho:** el primer cuadro lleva título grande o el visual prometido (nunca solo la cara); primer cambio antes de 2.2 s.
   - **Jump-cuts y zooms con criterio:** alterna encuadre limpio 1.0 ↔ 1.16–1.20 fijo en cortes de cámara; en `CAM+TARJETA` y `STICKER` la cámara queda fija en 1.0; reserva `movimientoCamara: "zoom-in" | "zoom-out"` solo para 2–3 énfasis clave por minuto.
   - **Cadencia legible:** un cambio visual cada 2.2–4.0 s (máx. 5 s sin cambio). Jamás elementos visuales de 1 s: `CAM+TARJETA` y `PANTALLA` mínimo 2.4–4.5 s, `STICKER` y `BROLL` mínimo 1.8–3.5 s.
   - **Composiciones y transiciones:** `CAM` (corte seco en jump-cuts), `CAM+TARJETA` (cara arriba fija 42% / panel inferior 58% deslizante con spring; se mantiene abierto si dos tarjetas se encadenan), `BROLL` (entrada/salida con zoom+blur o deslizar), `PANTALLA` (ventana flotante deslizante sobre cámara desenfocada), `STICKER` (pop elástico de entrada y salida suave). Cada tramo acepta `"transicion": "auto" | "corte" | "deslizar" | "zoom" | "fundido"`.
   - **Tarjetas propias** con los colores de la marca (código, checklist, contador, sello, etiqueta de sección), no solo stock.
   - **Subtítulos:** 2–4 palabras, palabra activa resaltada, fuente de la marca, centro al 62–68% de la altura en vertical (78–84% en horizontal), nunca sobre ojos o boca.
   - **Golpes opcionales (solo con intención real):** `bn` dura todo el tramo para dramatizar un error/contraste (nunca flash de 0.5 s), `tachado` sobre un `STICKER` (nunca sobre la cara), `palabra`, `polaroid`, `sacudida`.
   - **Sonido:** `sonido-trama` perfil `video-propio`, máx. un efecto por segundo, música a `-21 dB` bajo la voz con ducking; mezcla final a **-14 LUFS** (aceptado -17 a -12), pico <= -1 dBTP.
   - **Motor de montaje (obligatorio):** escribe `edicion/plan-montaje.json` (esquema en la cabecera de `resources/motor/video-propio/montaje.mjs`) y ejecuta:
     ```bash
     node resources/motor/video-propio/montaje.mjs <proyecto> --validar   # gancho, cadencia, recursos: corrige cada ✘
     node resources/motor/video-propio/montaje.mjs <proyecto> [--runtime <video-runtime>]
     ```
     El motor corta las pausas con `edicion/palabras.json`, alterna los encuadres, pinta composiciones, subtítulos, tarjetas y golpes con Remotion, mezcla voz + efectos + música a -14 LUFS y audita. Nunca edites a mano con ffmpeg.
6. **Auditoría obligatoria antes de entregar**:
   ```bash
   node resources/motor/video-propio/comprobar-video-propio.mjs propio-salida/video.mp4 --formato vertical --hoja propio-salida/hoja-revision.png --json
   ```
   Inspecciona `propio-salida/hoja-revision.png` visualmente para confirmar que no hay cara tapada, textos cortados, congelamientos ni errores. Los `✘` se corrigen; los avisos de «posible parpadeo» son informativos (gestos, cortes y subtítulos resaltados los provocan): nunca bajes el ritmo para quitarlos.

### Fase 5 · Entrega final
Guarda `propio-salida/video.mp4`, `propio-salida/portada.png` (opcional, recomendada) y `propio-salida/resultado.json`, y reporta los resultados de limpieza de voz, edición y auditoría.
