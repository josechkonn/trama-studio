---
name: web-explainer-video
description: >-
  Producción integral de videos explicativos y documentales de software web (1080p 16:9).
  Duración: MÍNIMO 8 MINUTOS O MÁS (sin límite superior, escalable según la complejidad y alcance de la web).
  Incluye análisis de la aplicación web, redacción de guion técnico y narrativo (segments.json),
  pre-normalización fonética de cifras (cifras.py), síntesis de voz homogénea (Gemini 3.8 TTS),
  masterización broadcast con True Peak (-16 LUFS, <= -1.5 dBTP), transcripción palabra por palabra (Whisper),
  grabación en navegador con cursor virtual y clics sincronizados a la locución, tarjetas de capítulo,
  soporte opcional de presentador/avatar flotante sincronizado, inyección de portada sin recodificar (portada.py),
  revisión visual multimodal con hoja de contactos (hoja.py), auditoría técnica automática (comprobar.py)
  y exportación a DaVinci Resolve (FCPXML/EDL).
  ACTIVACIÓN: Invocar mediante los comandos de barra '/video-explicativo', '/explainer-video' o '/web-explainer'.
---

# Web Explainer Video Creator (`/video-explicativo` · `/explainer-video`)

Esta skill transforma a Antigravity en un **Director y Productor Audiovisual de Software Web**, capaz de generar videos explicativos institucionales, tutoriales o documentales de alta fidelidad técnica (1080p, 16:9, ritmo profesional y balance sonoro).

El estándar de esta skill se fundamenta en las lecciones críticas aprendidas en producción real y técnicas avanzadas de TRAMA: **duración mínima de 8 minutos o más (sin límite superior), pre-normalización fonética de cifras para evitar desincronización, masterización broadcast con True Peak a 192 kHz, estricta sincronía entre la locución y los clics en pantalla, interfaz limpia sin tarjetas invasivas, auditoría multimodal mediante hojas de contacto y exportación a DaVinci Resolve**.

---

## 🎯 Comandos de Activación (Slash Commands)
El usuario o el sistema pueden activar esta skill mediante:
- `/video-explicativo`
- `/explainer-video`
- `/web-explainer`

---

## 🛑 Las 7 Leyes Inviolables de Producción

```
                       ┌───────────────────────────────────────────────┐
                       │  LAS 7 LEYES INVIOLABLES DEL VIDEO EXPLICATIVO │
                       └───────────────────────┬───────────────────────┘
                                               │
  ┌───────────────────┬────────────────────────┴───────────────────────┬───────────────────┐
  ▼                   ▼                                                ▼                   ▼
[LEY 1: DURACIÓN]   [LEY 2: SINCRONÍA & CIFRAS]                      [LEY 3: VOZ ÚNICA]  [LEY 4: UI LIMPIA]
MÍNIMO 8 min O MÁS  Cero clics antes de que la voz los               Mismo modelo TTS    Prohibidas tarjetas
Sin límite superior mencione. Cifras fonéticas (cifras.py)           en TODAS las escenas inferiores que tapen
(explicación total).para evitar desfase de 1-2s en Whisper.          Cero cambios timbre. la interfaz web.
```

### 1. Ley de Duración: MÍNIMO 8 Minutos O MÁS (Sin Límite Superior):
- **PROHIBIDO generar videos cortos, superficiales o menores a 8 minutos (< 480 segundos).**
- La meta es una explicación exhaustiva, institucional y rigurosa del software.
- **Sin límite superior**: Dependiendo del tamaño y complejidad de la aplicación web, el video puede durar 10, 12, 15, 20 o más minutos. No hay tope máximo; mientras más completa sea la cobertura del sistema, mejor.
- **Fórmula de calibración de guion y palabras**:
  - A un ritmo de locución pausado y comprensible (~120–135 palabras por minuto tras recortes de silencios muertos con `ffmpeg`):
    - $\ge 8$ minutos: $\ge 1,150 - 1,250$ palabras (mínimo 10 a 14 escenas de 35–55s).
    - $\ge 10$ minutos: $\ge 1,450 - 1,600$ palabras (14 a 18 escenas de 40–55s).
    - $\ge 15$ minutos: $\ge 2,100 - 2,400$ palabras (20 a 26 escenas).
  - En la **Fase 1**, es obligatorio auditar el conteo de palabras y la suma de `duration_target_sec` en `segments.json`. Si el total da menos de 480 segundos, se debe expandir el guion cubriendo casos de uso adicionales, flujos secundarios, paneles administrativos, filtros, seguridad, auditoría o configuraciones avanzadas antes de proceder.

### 2. Ley de la Sincronía Estricta y Normalización de Cifras (Whisper + `cifras.py`):
- **PROHIBIDO hacer clic en un elemento antes de que la locución lo mencione.**
- El cursor debe moverse con anticipación suave (*hover* o descanso en la zona general) y ejecutar el clic **únicamente en el segundo exacto** en que las palabras del locutor describen la acción o el componente.
- **Normalización fonética obligatoria**: Toda cifra, moneda, porcentaje o año se procesa con `cifras.py` («$450» → «cuatrocientos cincuenta dólares», «99.2%» → «noventa y nueve punto dos por ciento») antes de enviar el guion a síntesis y transcripción. Esto erradica el clásico desajuste de 1–2 segundos en los timestamps de Whisper.

### 3. Ley de la Voz Única y Coherencia Acústica:
- **PROHIBIDO mezclar motores o versiones de voz distintas entre escenas** (por ejemplo, cambiar de Gemini 3.8 a Gemini 2.5 a mitad del video por límites de tasa).
- Todas las escenas deben sintetizarse con el **mismo modelo de voz** (por ejemplo, `gemini-3.8-flash-lite-tts` con la voz `Orus`).
- Si se presenta un error 429 (*Rate Limit*), el script debe pausar 15–20 segundos y reintentar, **nunca degradar a un modelo secundario con timbre acústico diferente**.

### 4. Ley de la Interfaz Limpia (Cero Tarjetas Inferiores Invasivas):
- **NO colocar tarjetas descriptivas inferiores (*lower-thirds*) que cubran los menús, modales o datos de la página web.**
- La explicación de las funciones ya reside en la locución y en la interacción visual del cursor.
- Solo se permite la **Tarjeta de Entrada de Capítulo** durante los primeros 2.4 segundos de cada escena (con *fade-in* de 0.3s y *fade-out* de 0.5s en la esquina superior).

### 5. Ley del Balance Sonoro Broadcast y True Peak (`masterizar.py`):
- **Masterización de doble pasada**: Volumen integrado calibrado exactamente a **$-16.0$ LUFS** con True Peak **$\le -1.5$ dBTP**.
- **Filtro pasa-altos a 30 Hz**: Elimina frecuencias subgraves inaudibles que saturan altavoces portátiles y de smartphones.
- **Sobremuestreo a 192 kHz en limitador**: Previene distorsión inter-muestra durante la recompresión de plataformas de video.
- **Cama musical continua**: Volumen a `0.16` (-16 dB) con *fade-in* inicial de 2.0s y *fade-out* final de 4.0s para garantizar inteligibilidad total de la voz.
- **Efectos de sonido (SFX)**: Clics calibrados entre 2 y 7 dB por debajo de la voz, colocados exactamente entre 4 y 14 ms después del evento visual.

### 6. Ley de Resolución y Fidelidad de Grabación (1920x1080):
- Las grabaciones se realizan en viewport emulado a **1920x1080** (`16:9`) usando `chrome-devtools` (`screencast_start` / `screencast_stop`).
- Se inyecta un cursor SVG corporativo con animación visual de onda (*ripple*) expansiva al hacer clic.

### 7. Ley de la Auditoría Multimodal y Control de Calidad (`hoja.py` & `comprobar.py`):
- **PROHIBIDO dar por terminado un video sin generar y revisar su Hoja de Contactos (`hoja.py`).**
- Los fotogramas se capturan al 85%–95% de cada escena para auditar que ningún menú, modal o formulario quede truncado o tapado.
- El archivo MP4 final debe pasar la auditoría automatizada de `comprobar.py`: validación de `faststart` (moov antes de mdat), espacio de color `yuv420p`, cero frames negros no intencionados y duración total $\ge 480$ segundos.

---

## 📋 Flujo de Trabajo en 7 Fases

### Fase 0: Mapeo y Exploración de la Web Objetivo
1. Identificar si la web corre en local (e.g. `localhost/...`) o en producción.
2. Explorar las secciones clave: portal público, formularios, catálogos, autenticación, roles de usuario, modales, consolas de chat/atención y paneles de configuración/auditoría.
3. Listar URLs y selectores CSS interactivos representativos.

### Fase 1: Guion Audiovisual y `segments.json` (Validación $\ge 8$ Minutos)
Crear en la carpeta `video_production/` del proyecto:
- **`GUION_TECNICO.md`**: Guion estructurado por escenas detalladas.
- **`segments.json`**: Arreglo JSON con los objetos de escena.
- **Regla de Duración**:
  - La suma de `duration_target_sec` debe ser **MÍNIMO 480 segundos ($\ge 8$ minutos), sin límite hacia arriba**.
  - Si el cálculo inicial suma menos de 480s, el agente debe profundizar en más módulos, flujos de usuario, seguridad, configuraciones o casos de uso hasta superar holgadamente los 8 minutos.
  - El conteo de palabras del guion debe ser $\ge 1,150$ palabras (8 min), $\ge 1,500$ palabras (10 min) o más.
  ```json
  [
    {
      "id": "scene_01",
      "scene_number": 1,
      "title": "Portal Público y Autenticación",
      "subtitle": "Acceso Institucional Seguro",
      "url": "http://localhost/app/index.php",
      "duration_target_sec": 45,
      "narration": "Texto completo de la locución en español formal (mínimo 105-125 palabras por escena)..."
    }
  ]
  ```

### Fase 2: Síntesis de Voz, Normalización Fonética y Masterización
Ejecutar el generador mejorado:
```bash
python ~/.gemini/config/skills/web-explainer-video/scripts/generate_voiceovers.py \
  video_production/segments.json \
  video_production/audio/voiceover \
  "$GEMINI_API_KEY" \
  Orus
```
- Pre-normaliza automáticamente cifras con `cifras.py` en español.
- Genera audios con Gemini 3.8 TTS, recorta silencios muertos y masteriza con `masterizar.py` (-16 LUFS, <= -1.5 dBTP).
- Actualiza `durations.json` con las duraciones exactas de cada escena.

### Fase 3: Transcripción Automática Palabra por Palabra
Ejecutar el transcriptor local sobre cada audio generado:
```bash
for file in video_production/audio/voiceover/scene_*.wav; do
  node /Users/josechacon/.agents/skills/media-use/scripts/transcribe.mjs --input "$file" --json
done
```
- Lee los archivos `.transcribe.json` para extraer los segundos exactos (`start` / `end`) de cada elemento que el locutor menciona.

### Fase 4: Coreografía y Grabación con Cursor Virtual en Chrome DevTools
Para cada escena:
1. Asegurar resolución `1920x1080x1` con `emulate`.
2. Navegar a la URL correspondiente.
3. Iniciar grabación: `call_mcp_tool -> chrome-devtools -> screencast_start`.
4. Ejecutar en `evaluate_script` el código JavaScript basado en `scripts/cursor_recorder_template.js`:
   - Inyectar `#demo-cursor` con SVG elegante y `#demo-cursor-ripple`.
   - Desplazar con `move(x, y)` suavemente a las zonas descritas.
   - **Hacer `click()` y disparar la acción del DOM estrictamente en el timestamp que la transcripción indica.**
   - Usar `await sleep(ms)` cronometrados para cubrir la duración de la escena.
5. Detener grabación: `screencast_stop`.
6. Guardar en `video_production/clips/scene_XX_raw.mp4`.

### Fase 5: Generación de Tarjetas de Capítulo
Ejecutar el generador de tarjetas de capítulo:
```bash
python ~/.gemini/config/skills/web-explainer-video/templates/chapter_card_generator.py \
  video_production/segments.json \
  video_production/overlays
```
- Genera `chapter_card_scene_XX.png` (1920x1080 con transparencia).

### Fase 6: Renderizado Modular, Portada, Hoja de QA y Auditoría
Ejecutar el pipeline maestro:
```bash
python ~/.gemini/config/skills/web-explainer-video/scripts/render_master_pipeline.py \
  video_production \
  [--portada video_production/portada.png] \
  [--avatar-base ruta/avatar_normal.png --avatar-boca ruta/avatar_habla.png]
```
- Renderiza en paralelo las escenas a 1080p 30fps.
- Aplica el avatar/presentador flotante opcional si se configuran sus imágenes.
- Incorpora la tarjeta de capítulo de 0 a 2.4s.
- Concatena las escenas y mezcla la cama musical continua de fondo (-16 dB con fundidos).
- Inyecta la miniatura oficial como fotograma 0 (`portada.py`) sin recodificar.
- Genera automáticamente `renders/hoja_revision_completa.png` (`hoja.py`).
- Ejecuta `comprobar.py` para validar FastStart, espacio de color y duración $\ge 8$ min.

### Fase 7: Línea de Tiempo y Entrega en DaVinci Resolve
Generar los archivos de intercambio para edición profesional:
```bash
python ~/.gemini/config/skills/web-explainer-video/scripts/generate_davinci_timeline.py \
  video_production/scenes_rendered \
  video_production/davinci
```
- Entrega `timeline_explainer.fcpxml` y `timeline_explainer.edl`.

---

## 🛠️ Herramientas y Scripts Incluidos en la Skill

| Script | Ubicación | Propósito |
| :--- | :--- | :--- |
| `cifras.py` | `scripts/` | Normalización fonética de números, monedas y porcentajes a palabras |
| `masterizar.py` | `scripts/` | Masterizador broadcast (-16 LUFS, True Peak <= -1.5 dBTP, filtro 30Hz) |
| `generate_voiceovers.py` | `scripts/` | Síntesis Gemini 3.8 TTS (`Orus`), recorte de silencios y masterización |
| `hoja.py` | `scripts/` | Generador de hojas de contacto (fotogramas al 85-95%) para auditoría visual |
| `comprobar.py` | `scripts/` | Auditor técnico de calidad (FastStart, códec, frames negros, duración) |
| `portada.py` | `scripts/` | Inyección de portada como fotograma 0 en MP4 sin recodificar |
| `narrador_overlay.py` | `scripts/` | Módulo opcional de avatar sticker con animación reactiva de boca |
| `cursor_recorder_template.js` | `scripts/` | Cursor SVG interactivo con efecto ripple y coreografía cronometrada |
| `render_master_pipeline.py` | `scripts/` | Pipeline paralelo con soporte de portada, avatar, hoja de QA y auditoría |
| `generate_davinci_timeline.py` | `scripts/` | Generador de FCPXML y EDL para DaVinci Resolve |
| `chapter_card_generator.py` | `templates/` | Generador Pillow de tarjetas de capítulo 1920x1080 PNG con canal alfa |
