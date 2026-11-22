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
   - `queDecir`, `queHacer`, `enEdicion`
2. Genera las láminas en estricto blanco, negro y grises:
   ```bash
   node resources/motor/video-propio/croquis.mjs guiones/croquis.json croquis --formato vertical
   ```
   Produce `croquis/escena-NN.png` y `croquis/storyboard.png`. **Míralo** para verificar encuadres y zonas seguras.
3. **Detente aquí** (no sintetices voz TTS ni renderices MP4) y pide al usuario que grabe y suba su video (y opcionalmente un audio aparte si grabó con micrófono externo).

### Fase 4 · Edición profesional, limpieza de voz, recursos y auditoría
Cuando el usuario sube su grabación real (`fuentes/grabaciones/`):
1. **Limpieza y mejora profesional de voz** (`audio/voz-estudio.wav`):
   ```bash
   node resources/motor/video-propio/limpiar-voz.mjs "<grabacion>" "audio/voz-estudio.wav" --modo estudio --lufs -16 --pico -1.5 --json
   ```
   Aplica supresión neuronal/espectral (`DeepFilterNet3` / `noisereduce`), cadena vocal broadcast (`Spotify Pedalboard`: highpass 80 Hz, noise gate, EQ calidez + limpieza de cuarto + presencia + aire, compresor, limitador), de-esser y normalización EBU R128 (`pyloudnorm` a `-16 LUFS` / `<= -1.5 dBTP`).
2. **Transcripción y anclaje**: transcribe `audio/voz-estudio.wav` palabra por palabra (`transcribir.py` o `faster_whisper`) para anclar jump-cuts, zooms, overlays y subtítulos al milisegundo exacto.
3. **Recursos visuales de internet**: usa `resources/skills/video-flujo/scripts/buscar-recursos.mjs` (`foto`, `icono`, `logo`, `recorte`, `clip`, `textura`) e inspecciona cada imagen descargada antes de montarla.
4. **Grabación de pantalla (si aplica)**: si el usuario habla de una web, aplicación o repositorio, utiliza el MCP `navegador-trama` (`abrir_navegador`, `hacer_paso`, `grabar_prueba`) o Playwright para grabar pantalla nítida e integrarla en pantalla completa o dividida.
5. **Montaje dinámico** (reglas medidas en 6 TikToks tech de 130k–620k vistas; el detalle completo está en el prompt de la Fase 4):
   - Normaliza la grabación de celular VFR a **30 fps CFR** antes de cortar; audio y video siempre en la misma línea de tiempo.
   - **Tiempo muerto:** corta toda pausa > 0.25 s (colchón 60–80 ms antes / 80–120 ms después), muletillas, respiraciones y tomas falsas; fundido de 10–20 ms en cada corte. En el final no queda ninguna pausa > 0.35 s.
   - **Gancho:** el primer cuadro lleva título grande o el visual prometido (nunca solo la cara); primer cambio antes de 1.5 s y 2–4 cambios en 0–3 s.
   - **Jump-cuts:** alterna encuadre 1.0 ↔ 1.20–1.30 en cada corte; punch-in seco en énfasis.
   - **Cadencia:** un cambio visual cada 1.5–2.5 s; nada más de 3 s sin cambio; lo que se nombra se ve en ≤ 0.3 s.
   - **Composiciones:** `CAM`, `CAM+TARJETA` (cara arriba / tarjeta abajo en vertical), `BROLL`, `PANTALLA` (con zoom y recuadro), `STICKER`.
   - **Tarjetas propias** con los colores de la marca (código, checklist, contador, sello, etiqueta de sección), no solo stock.
   - **Subtítulos:** 2–4 palabras, palabra activa resaltada, fuente de la marca, centro al 62–68% de la altura en vertical (78–84% en horizontal), nunca sobre ojos o boca.
   - **Golpes** cada 6–10 s: palabra sola a pantalla completa, flash B/N, polaroid, sacudida, ✗, flecha dibujada.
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
