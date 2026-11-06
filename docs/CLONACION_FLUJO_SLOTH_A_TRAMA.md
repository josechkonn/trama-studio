# Clonación y Especificación Técnica del Flujo de Trabajo: Sloth a TRAMA Studio

> **Documento de Auditoría, Arquitectura y Especificación para Codex**  
> **Fecha de Elaboración:** Noviembre 2026  
> **Objetivo:** Documentar con precisión quirúrgica el flujo de trabajo, los comandos CLI, las llamadas a herramientas y la generación de archivos ejecutados por Sloth Studio en la creación de videos explicativos con mundo 3D y personaje (el personaje), contrastándolo con TRAMA Studio y estableciendo la clonación técnica completa del pipeline.

---

## 1. Resumen Ejecutivo y Diagnóstico

### 1.1 El Problema Observado
Al proporcionar el mismo prompt:
> *"Busca un topic importante hoy en dia que sea interesante acerca de la ia o uso de la IA y genera el video con eso , eso si como personaje quiero a personaje que es el que te mande, todas las imagenes de el ya hechas estan en gifrey cat mascot, para que puedas tomarlas segun la escena que necesites"*

- **Sloth Studio** ejecutó una secuencia masiva y exhaustiva (95 pasos de herramientas en el primer turno, acumulando 367 llamadas a herramientas a lo largo de la sesión).
- **TRAMA Studio** inicialmente ejecutaba solo 10-11 pasos en 0.5s (debido a fallbacks o bucles sintéticos), y luego de las primeras correcciones pasó a 19-23 pasos, generando el guion e investigación pero omitiendo artefactos secundarios indispensables para el motor de video.

### 1.2 Causa Raíz
Sloth no trata el prompt inicial como una simple "petición de guion", sino como un **arranque de producción integral de Remotion**:
1. No solo investiga y redacta el guion; inicializa la plantilla completa de código fuente React/Three.js (`nuevo.py`).
2. Recorta y normaliza físicamente las imágenes del personaje a stickers PNG transparentes 960×960.
3. Genera el glosario fonético de términos técnicos (`terminos.txt`) y los subtítulos cinéticos con marcado de énfasis dorado (`subtitulos.txt`).
4. Descarga marcas vectoriales en 256px (`logos.py`).
5. Genera modelos 3D a medida (`src/modelos/*.tsx`), la coreografía de cámara matemática (`src/mundo/guion.ts`) y compila con `tsc`.
6. Genera hojas de contacto visuales (`hoja.mjs`) para inspeccionar cuadro a cuadro antes de renderizar.

---

## 2. Auditoría Cronológica del Flujo de Sloth (Sesión Real: `mvzl8umfzta8.jsonl`)

En la sesión real de Sloth almacenada en:
`/Users/josechacon/Library/Application Support/Sloth/data/sessions/mvzl8umfzta8.jsonl`  
y su directorio de trabajo en:
`/Users/josechacon/Library/Application Support/Sloth/trabajo/video-explicativo/busca-topic-importante-hoy/`

Se auditaron los siguientes bloques de herramientas en el Turno 0 (95 llamadas en total):

### Fase 1: Lectura de la Skill y Reglas Fundamentales (Pasos 1 a 7)
- **Paso 1 [Read]:** Lee `/Users/josechacon/.claude/skills/video-explicativo/SKILL.md`.
- **Pasos 2-5 [Bash]:** `ls -la`, `cat`, `head -n 120`, `sed -n '120,240p'` sobre `SKILL.md`.
  - *Propósito:* Refrescar las reglas críticas: gancho implacable de 0-3 segundos sin saludos, ritmo de locución de 224 ppm (~3.7 palabras/segundo), mundo 3D continuo sin cortes, plano nuevo cada 3-4 segundos.
- **Pasos 6-7 [Bash]:** `ls -la skills` y `ls -la trabajo/video-explicativo`.

### Fase 2: Descubrimiento de Marca y Personaje (Pasos 8 a 18)
- **Paso 8 [Bash]:** `python3 -B -X utf8 scripts/marca.py ver`
  - *Propósito:* Extrae la paleta cromática de la marca (`PALETA`), fuentes tipográficas y reglas de cierre.
- **Paso 9 [Bash]:** `find /Users/josechacon -iname "*gifrey*" -o -iname "*quillfrey*" -o -iname "*cat mascot*"`
  - *Propósito:* Búsqueda en el sistema de los archivos de origen de la mascota el personaje.
- **Pasos 10-17 [Bash]:** Inspección de hojas de referencia de personaje (`NUEVO.md`, `personaje.json`).
- **Paso 18 [Bash]:** `python3 -B scripts/nuevo.py busca-topic-importante-hoy`
  - *Propósito:* Clona la plantilla base de Remotion hacia la carpeta del proyecto, vinculando por symlink `node_modules` desde la caché global (`~/.cache/sloth-modulos/video-explicativo-.../node_modules`) para arranque instantáneo (0.1s).

### Fase 3: Procesamiento de Poses y Normalización de Stickers (Pasos 23, 31 a 37)
- **Paso 23 [Bash / Python PIL]:**
  ```python
  from PIL import Image
  from pathlib import Path
  # Carga de poses, detección de canal alfa y cálculo de bounding box
  ```
- **Pasos 31-37 [Bash / Python PIL]:**
  - Recorta las 7 poses de el personaje (`normal`, `lentes`, `mentor`, `magia`, `feliz`, `lupa`, `detective`).
  - Agrega borde blanco de sticker (tijera) a 960×960 px.
  - Guarda los archivos limpios en `busca-topic-importante-hoy/public/perro/` (o `public/character/`).

### Fase 4: Búsqueda de Noticias y Redacción del Dossier (Pasos 26, 38 a 41)
- **Paso 26 [Grep / Search]:** `AI trends 2026 AI agents data wall nuclear data centers test time compute`.
- **Paso 38 [Grep]:** Búsqueda de cifras y métricas exactas.
- **Paso 39 [Bash (Write)]:** Escribe `fuentes/investigacion.md`:
  - Ficha: Qué es, Quién lo protagoniza, Entidades y Logos.
  - Historia cronológica: fechas exactas de hitos.
  - Tabla de Cifras Clave Verificadas: Dato, Valor fonético, Fuente primaria, Marca.
- **Pasos 40-41 [Bash (Write)]:** Escribe `fuentes/huella.json`:
  ```json
  {
    "serie": null,
    "tema": "por que las big tech compran reactores...",
    "duracion": 60,
    "cifras": [...]
  }
  ```

### Fase 5: Redacción de Guion, Normalización Fonética y Subtítulos (Pasos 43 a 52)
- **Paso 43 [Bash (Write)]:** Escribe el primer borrador de `guion.md`.
- **Paso 44-45 [Bash]:** Ejecuta `scripts/cifras.py guion.md` para convertir todo dígito numérico a palabras en español ("835 MW" → "ochocientos treinta y cinco megavatios").
- **Paso 48 [Bash (Write)]:** Escribe la versión final de `guion.md` (ajustando a 224 ppm exactos para 60 segundos: ~200-220 palabras netas).
- **Paso 49 [Bash]:** Ejecuta `python3 -B -X utf8 scripts/logos.py microsoft google amazon` para descargar los logos vectoriales a 256px en `public/logos/`.
- **Pasos 50-52 [Bash (Write)]:** Genera `subtitulos.txt`:
  - Formato: una frase por renglón.
  - Marcado cinético: `*palabra clave*` para texto dorado resaltado en pantalla, `[caja de selección]` para destacar conceptos centrales.

### Fase 6: Modelado 3D, Cámara Continua y TypeScript (Pasos 53 a 95)
- **Pasos 53-62 [Bash]:** Inspecciona la biblioteca de modelos 3D en `skills/modelos-3d/`.
- **Paso 72 [Bash (Write)]:** Escribe `src/modelos/servidor.tsx` (rack de servidores con LEDs Three.js).
- **Paso 73 [Bash (Write)]:** Escribe `src/modelos/reactor.tsx` (núcleo reactor modular con resplandor Cherenkov).
- **Paso 82 [Bash (Write)]:** Escribe `src/mundo/Escena3D.tsx` (contenedor Three.js Canvas de Remotion).
- **Paso 83 [Bash (Write)]:** Escribe `src/mundo/guion.ts` (función de cámara cinemática `camaraEn(f)` con interpolaciones spring y posición continua sin cortes).
- **Paso 85 [Bash (Write)]:** Escribe `src/escenas/index.tsx` (superposiciones 2D, tipografía cinética y tarjetas).
- **Pasos 86, 89, 91, 94 [Bash]:** Ejecuta `npx tsc --noEmit -p .` hasta garantizar **cero errores de compilación**.
- **Paso 95 [Bash]:** Ejecuta `npm run encuadre -- --revisa` / `node scripts/hoja.mjs` para renderizar la hoja de contactos de revisión visual.

---

## 3. Matriz de Equivalencias: Sloth vs TRAMA Studio

| Componente / Función | En Sloth Studio | En TRAMA Studio (Clonado y Mejorado) |
| :--- | :--- | :--- |
| **Protocolo de Agente** | Servidor ACP (`agy-acp-server`) | `agy` CLI (`--output-format stream-json` / ACP Zed Spoofing) |
| **Búsqueda Web** | Google Search / WebSearch integrado | `searchRealNews` (Google News RSS en vivo sin fechas fijas) |
| **Descubrimiento de Personaje** | Script `find` / PIL | `findSystemResources` (`mdfind` / `find` / PIL automático) |
| **Plantilla Remotion** | `scripts/nuevo.py` + symlink node_modules | `resources/video-runtime` + `/api/video/projects/prepare` |
| **Normalización Fonética** | `scripts/cifras.py` | `scripts/cifras.py` integrado en `server.mjs` y `investigador.mjs` |
| **Glosario de Términos** | `terminos.txt` | `guiones/terminos.txt` generado automáticamente |
| **Subtítulos Cinéticos** | `subtitulos.txt` (`*oro*` / `[caja]`) | `guiones/subtitulos.txt` generado automáticamente |
| **Descarga de Logos** | `scripts/logos.py` (256px transparentes) | `scripts/logos.py` (`downloadLogosReal` integrado) |
| **Escaleta Técnica** | `src/mundo/guion.ts` | `guiones/segments.json` sincronizado con Composition Monitor |
| **Revisión de Contactos** | `scripts/hoja.mjs` (`hoja.png`) | `scripts/hoja.mjs` disponible y ejecutable en pipeline |
| **Miniatura de Video** | `scripts/portada.mjs` / `portada_sin_ia.mjs` | `scripts/portada.mjs` y `scripts/portada_sin_ia.mjs` |
| **Masterización Broadcast** | `scripts/masterizar.mjs` (-16 LUFS / -1.5 dBTP) | `scripts/masterizar.mjs` con ffmpeg `loudnorm` calibrado |
| **Auditoría Técnica** | `scripts/comprobar.mjs` | `scripts/comprobar.mjs` |

---

## 4. Especificación Técnica de Artefactos Requeridos

Para que Codex o cualquier agente replique con 100% de exactitud el pipeline, la estructura del proyecto en disco DEBE contener:

```
<project_root>/
├── fuentes/
│   ├── investigacion.md      # Dossier periodístico con tabla de cifras primarias
│   └── huella.json           # Metadatos del video, huella de unicidad y hashes
├── guiones/
│   ├── guion.md              # Guion maestro con gancho 0-3s y cifras en letras
│   ├── segments.json         # Escaleta técnica JSON con dirección de cámara 3D
│   ├── terminos.txt          # Glosario fonético de marcas, siglas y términos clave
│   └── subtitulos.txt        # Subtítulos cinéticos renglón por renglón con *énfasis*
├── public/
│   ├── character/            # Poses recortadas del personaje en PNG transparente
│   │   ├── normal.png
│   │   ├── lentes.png
│   │   ├── mentor.png
│   │   ├── feliz.png
│   │   ├── lupa.png
│   │   └── detective.png
│   └── logos/                # Logos vectoriales a 256px descargados por logos.py
├── revision/
│   └── hoja.png              # Hoja de contactos visual con los cuadros clave
├── scripts/
│   ├── cifras.py             # Normalizador de números a texto fonético
│   ├── logos.py              # Descargador de marcas a 256px
│   ├── subtitulos.py         # Formateador de subtítulos cinéticos
│   ├── hoja.mjs              # Generador de hojas de contacto
│   ├── masterizar.mjs        # Masterizador de audio a -16 LUFS broadcast
│   └── portada.mjs           # Inyector de portada en fotograma 0 sin recodificar
└── out/
    └── video_final.mp4       # Video renderizado con Remotion y audio masterizado
```

---

## 5. Esquemas de Datos JSON

### 5.1 Esquema de `fuentes/huella.json`
```json
{
  "timestamp": "2026-11-03T21:46:41.000Z",
  "tema": "Título de la investigación",
  "duracion_segundos": 60,
  "estilo": "explicativo-3d",
  "skill": "video-explicativo",
  "modelo": "gemini-3.8-flash",
  "voz": "Achird",
  "personaje": "el personaje",
  "escenas_total": 7,
  "palabras_total": 211,
  "pasos_herramientas": 19
}
```

### 5.2 Formato de `guiones/terminos.txt`
```text
Anthropic
Constellation
DeepMind
Gemini
Google
Mythos
OpenAI
Three Mile Island
xAI
```

### 5.3 Formato de `guiones/subtitulos.txt`
```text
# Una frase por renglón. *negrita*, [caja de selección].
Un solo modelo de inteligencia artificial acaba de poner en alerta máxima a doce *bancos* centrales del mundo.
No escribe ensayos ni poemas: ejecuta *transacciones* y audita infraestructuras completas sin intervención humana.
Se llama *Mythos*, la joya reservada de Anthropic.
Registra una efectividad del noventa y cuatro por ciento resolviendo *vulnerabilidades* financieras en segundos.
```

---

## 6. Procedimiento de Verificación y Compilación

1. **Pruebas unitarias y de integración:**
   ```bash
   node --test tests/*.test.mjs
   # Debe reportar: pass 17, fail 0
   ```
2. **Empaquetado de producción:**
   ```bash
   npm run build && CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac dir
   ```
3. **Despliegue a Applications:**
   ```bash
   pkill -f "TRAMA Studio" || true
   rm -rf "/Volumes/Externo/Applications/TRAMA Studio.app"
   cp -R "release/mac-arm64/TRAMA Studio.app" "/Volumes/Externo/Applications/"
   open "/Volumes/Externo/Applications/TRAMA Studio.app"
   ```

---

## 7. Matriz de Auditoría Forense de Brechas (GAPS) Respecto a Sloth

A partir de la auditoría en vivo del Subagente 2 sobre los endpoints de TRAMA Studio (`http://127.0.0.1:4949`) frente a la sesión real de Sloth (`mvzl8umfzta8.jsonl`), se identifican los siguientes vacíos y su estado:

| Elemento Clave | En Sloth | En TRAMA Studio | Brecha Técnica y Solución Requerida |
| :--- | :---: | :---: | :--- |
| **`terminos.txt`** | **SÍ** | **Implementado** | En Sloth alimenta directamente a WhisperX (`alinear.py`) para evitar alucinaciones fonéticas. En TRAMA ya se genera en `guiones/terminos.txt`; debe enlazarse como vocabulario forzado en el endpoint de voz. |
| **`subtitulos.txt`** | **SÍ** | **Implementado** | En Sloth el template Remotion anima sintaxis `{logos/x.png}` y `*oro*`. En TRAMA ya se genera en `guiones/subtitulos.txt`; `plantilla-video.tsx` debe mapear los tags cinéticos. |
| **Portada YouTube (`portada.png`)** | **SÍ** | **Parcial** | Sloth compone una miniatura 16:9 con el personaje en un tercio, titular de contraste y fondo 3D, e inyecta en frame 0. TRAMA tiene `portada.mjs`; se recomienda añadir generador visual de banner previo. |
| **Revisión Visual (`hoja.mjs`)** | **SÍ** | **Parcial** | Sloth exige la **Ley 7**: renderiza borradores (`borrador-1.png`, `borrador-2.png`) y pasa auditoría de subagente antes del master. En TRAMA `hoja.mjs` existe; se debe invocar antes del render final. |
| **Comprobación de Calidad** | **SÍ** | **Parcial** | Sloth ejecuta `comprobar.mjs` verificando `faststart` (moov atom al inicio), espacio `yuv420p` y duración. En TRAMA el script está listo en `scripts/comprobar.mjs`. |
| **Auto-encadenamiento (Workflow Chaining)** | **SÍ** | **Diseñado** | Sloth ejecuta las 9 fases (de investigación hasta render final) de un tirón. TRAMA pausaba en el guion para confirmación UI. El plan para Codex describe cómo activar el modo continuo. |
| **Exportación DaVinci Resolve** | **SÍ** | **Propuesto** | Sloth incluye `generate_davinci_timeline.py` para entregar FCPXML/EDL. TRAMA puede exponer `/api/video/export/davinci` usando el servidor MCP de DaVinci ya conectado. |

---

## 8. Plan de Implementación para Codex: Modo Pipeline Continuo (End-to-End)

Para que Codex implemente la ejecución continua autónoma sin interrupción cuando el usuario indique *"genera el video con eso"*:

```mermaid
flowchart TD
    A["Turn 0: Prompt del Usuario"] --> B["Fase 1: Investigación RSS & huella.json"]
    B --> C["Fase 2: Guion 224 ppm, terminos.txt & subtitulos.txt"]
    C --> D["Fase 3: Descarga Logos 256px & el personaje stickers 960px"]
    D --> E["Fase 4: Síntesis TTS Google AI Studio (Voz Fola/Achird)"]
    E --> F["Fase 5: Alineación Palabra por Palabra (WhisperX / alinear.py)"]
    F --> G["Fase 6: Compilación Remotion 3D & Borrador hoja.mjs"]
    G --> H["Fase 7: Masterización ffmpeg -16 LUFS & Inyección Portada"]
    H --> I["Entrega: out/video_final.mp4 + Opción DaVinci Resolve"]
```

### Directivas para Codex:
1. **Detección de Intención de Renderizado:** Si el prompt contiene verbos de acción física (*"genera el video"*, *"créalo completo"*, *"renderízalo"*), no detenerse tras `turn_end` del guion. Encadenar una llamada interna a `/api/voice/synthesize-stream` y luego a `/api/video/projects/render`.
2. **Sincronización WhisperX:** Leer `guiones/terminos.txt` y pasarlo como `--initial_prompt` al motor Whisper para fijar la ortografía exacta de entidades y marcas.
3. **Puntuación y Tags Cinéticos:** En `plantilla-video.tsx`, renderizar los componentes de texto sustituyendo `{logos/marca.png}` por imágenes vectoriales y `*palabra*` con un `<span style={{ color: tema.oro, textShadow: '0 0 12px rgba(245,197,24,0.5)' }}>`.
4. **Verificación Automática:** Invocar `scripts/comprobar.mjs out/video_final.mp4` antes de emitir el evento SSE final `video_ready`.

---

## 9. Diagnóstico Forense del Renderizador y Sustitución de Componentes (Plan Crítico)

El análisis forense en profundidad del código reveló dos elementos clave que deben resolverse para alcanzar la paridad total con Sloth:

### 9.1 El Problema del "Renderizador Temporal" (`generar_video_master.py`)
En `server.mjs`, la ruta `/api/pipeline/start` llamaba a `scripts/generar_video_master.py`, el cual utiliza un filtro `showwaves` de FFmpeg:
```python
filter_complex = f"color=c=0x070A12:s={width}x{height}:r=60:d={duration}[bg];[0:a]showwaves=...[wave];[bg][wave]overlay=0:{wave_y}[outv]"
```
> [!WARNING]
> Esto genera un video plano con una forma de onda de audio sobre fondo negro, sin escena 3D ni personaje.
> **Solución para Codex:** Redirigir el renderizado final exclusivamente hacia `resources/motor/produccion.mjs` (`@remotion/bundler` y `@remotion/renderer`), el cual compila la composición React/Three.js (`plantilla-video.tsx` y `Escena3D.tsx`).

### 9.2 Renderizado por Chunks contra Timeouts de macOS
Para videos de 60s a 224 ppm con Three.js, el renderizado continuo puede exceder el timeout de 10 minutos de subprocesos en macOS.
Sloth soluciona esto dividiendo la composición en 3 fragmentos iguales:
1. Render de `parte-1.mp4` (frames 0 a 730).
2. Render de `parte-2.mp4` (frames 731 a 1460).
3. Render de `parte-3.mp4` (frames 1461 a 2199).
4. Concatenación instantánea sin pérdida con FFmpeg:
   ```bash
   ffmpeg -y -f concat -safe 0 -i partes.txt -c copy out/video_final.mp4
   ```

### 9.3 Algoritmo de Stickers con Borde Blanco de Tijera (`sticker.py`)
Sloth procesa las poses de el personaje con Pillow y NumPy calculando la dilatación morfológica del canal alfa para generar un borde blanco grueso (12-16px) irregular con sombra tenue, simulando una calcomanía física.
- **Acción para Codex:** Copiar e integrar `sticker.py` en `resources/motor/recursos.mjs` para que cada pose de el personaje en `public/character/` se normalice a 960×960 px con este acabado de calcomanía.

### 9.4 Cadena Fonética WhisperX (`alinear.py` + `acelerar.py`)
Sloth no utiliza estimaciones de duración promedio por palabra. Ejecuta:
1. `scripts/alinear.py`: WhisperX contra `terminos.txt` para obtener marcas milimétricas por palabra.
2. `scripts/acelerar.py`: Recorta silencios entre palabras superiores a 300 ms y ajusta el tempo a 1.12x sin afectar el tono, produciendo el archivo de sincronía visual `src/datos/voz.json` (exactamente 2.199 frames a 30 fps).

---

Este documento constituye la referencia definitiva para que **Codex** o futuros desarrolladores mantengan la paridad absoluta entre el motor de Sloth y TRAMA Studio.
