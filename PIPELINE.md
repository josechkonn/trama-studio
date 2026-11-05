# Directiva Maestra de Producción de FOCAL Studio (Los 11 Pasos del Pipeline en 2 Fases)

Este documento formaliza el estándar de producción de video de FOCAL Studio (heredado y perfeccionado del estándar de Sloth, `GUION.md` y `MUNDO.md`), organizando los **11 pasos esenciales** en su momento exacto de ejecución dentro del ciclo de vida del proyecto para garantizar la máxima calidad técnica, periodística y visual con ejecución real de herramientas.

---

## Arquitectura de Ejecución en Dos Fases

```mermaid
flowchart TD
    subgraph Fase1 ["Fase 1: Concepción, Investigación y Guion Técnico (ACP Antigravity)"]
        P1["Paso 1: Lectura de Guías y Skill (read_file)\n(Reglas de 0-3s, ritmo a 224 ppm y mundo continuo)"]
        P3["Paso 3: Investigación Periodística (search_web)\n(Métricas primarias, fechas y acuerdos verídicos)"]
        P4["Paso 4: Redacción de Dossier (write_file)\n(fuentes/investigacion.md con premisa y cifras)"]
        P5["Paso 5: Redacción del Guion Maestro (write_file)\n(guiones/guion.md con números escritos en letras)"]
        P6["Paso 6: Normalización Fonética (run_command)\n(python3 -B scripts/cifras.py guiones/guion.md)"]
        P7["Paso 7: Escaleta Técnica JSON (write_file)\n(guiones/segments.json con escenas y poses 3D)"]
        P8["Paso 8: Glosario de Términos (write_file)\n(guiones/terminos.txt con vocabulario y marcas)"]
        P9["Paso 9: Subtítulos Cinéticos (write_file)\n(guiones/subtitulos.txt con marcado *oro*)"]
        P1 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8 --> P9
    end

    subgraph FaseVoz ["Etapa Intermedia: Generación / Aprobación de Locución"]
        PVoz["Google AI Studio Gemini 3.8 Flash TTS\n(Locución WAV a -16.0 LUFS estéreo EBU R128)"]
    end

    subgraph Fase2 ["Fase 2: Montaje, Recursos Visuales y Render 3D Remotion"]
        P2["Paso 2: Descubrimiento y Poses (sticker.py)\n(Recortes de personaje con borde irregular en public/character/)"]
        P10["Paso 10: Descarga de Marcas Vectoriales (logos.py)\n(python3 -B -X utf8 scripts/logos.py <marcas...>)"]
        P3D["Modelos 3D por Escena (Nano Banana + Tripo 3D)\n(Para cada elemento3D: Imagen 3 fotorrealista → Malla .glb PBR)"]
        PAlinea["Alineación Fonética con Whisper\n(scripts/alinear.py y acelerar.py en voz.json)"]
        PRender["Render Remotion 3D con Three.js\n(Chromium ANGLE GPU + multi-core CPU en 1080p)"]
        PMaster["Masterización EBU R128 (-16 LUFS / -1.5 dBTP)"]
        PCover["Inyección de Portada PNG sin Recodificar (portada.mjs)"]
        P11["Paso 11: Inspección y Verificación Visual (hoja.mjs)\n(Hoja de contactos visual con 8 fotogramas clave)"]
        P2 --> P10 --> P3D --> PAlinea --> PRender --> PMaster --> PCover --> P11
    end

    Fase1 --> FaseVoz --> Fase2
```

---

## Detalle de los 11 Pasos y su Reparto por Fases

### Fase 1: Guion, Investigación y Verificación Fonética (IA Directiva con Herramientas)

* **1. Lectura de Guías y Skill:**
  * **Herramienta:** `read_file` sobre `${skillPath}` o `GUION.md` / `MUNDO.md`.
  * **Propósito:** Refrescar las reglas maestras de retención de 0-3 segundos, ritmo de locución de 224 ppm y mundo físico tangible 3D sin torus knots genéricos.

* **3. Investigación Periodística y Cifras Duras:**
  * **Herramienta:** `search_web` o `run_command`.
  * **Propósito:** Contrastar métricas primarias, fechas reales e hitos verificados de corte actual en fuentes directas (reportes SEC, comunicados oficiales, IEA).

* **4. Redacción de Dossier de Investigación:**
  * **Herramienta:** `write_file` en `fuentes/investigacion.md`.
  * **Propósito:** Registrar formalmente la premisa, el enfoque narrativo y la tabla de cifras clave con sus fuentes.

* **5. Redacción del Guion Maestro:**
  * **Herramienta:** `write_file` en `guiones/guion.md`.
  * **Propósito:** Redacción del libreto sin etiquetas verbales vacías, con gancho implacable de 0 a 3 segundos y **números obligatoriamente escritos en letras** para dicción fonética óptima.

* **6. Normalización Fonética:**
  * **Herramienta:** `run_command` con `python3 -B scripts/cifras.py guiones/guion.md`.
  * **Propósito:** Auditar el guion con el script local para verificar que ningún número haya quedado en dígitos sueltos.

* **7. Escaleta Técnica JSON:**
  * **Herramienta:** `write_file` en `guiones/segments.json`.
  * **Propósito:** Desglose escena por escena con duraciones estimadas, poses del personaje (`detective`, `lupa`, `mentor`, etc.) y planos de cámara 3D.

* **8. Glosario de Términos:**
  * **Herramienta:** `write_file` en `guiones/terminos.txt`.
  * **Propósito:** Vocabulario técnico, acrónimos y entidades protagonistas del episodio.

* **9. Subtítulos Cinéticos:**
  * **Herramienta:** `write_file` en `guiones/subtitulos.txt`.
  * **Propósito:** Una frase por renglón con las palabras de mayor impacto dramático resaltadas entre asteriscos (`*oro*`).

---

### Fase 2: Montaje, Recursos Visuales y Render 3D Remotion (Con Audio Aprobado)

* **2. Descubrimiento y Preparación de Recursos del Personaje:**
  * **Ejecución:** Backend / Pipeline (`resolveCharacterAssets`).
  * **Herramienta:** `python3 -B scripts/sticker.py <pose.webp> <salida.png> --lado 840`.
  * **Ubicación:** `public/character/` y `public/character/poses.json`.
  * **Solución de Empaquetado:** Desempaquetado fuera del asar (`asarUnpack` en `app.asar.unpacked/scripts`) para evitar el error `[Errno 20] Not a directory`.

* **10. Descarga de Marcas Vectoriales:**
  * **Herramienta:** `python3 -B -X utf8 scripts/logos.py <marcas...>`.
  * **Ubicación:** `public/logos/`.
  * **Propósito:** Descarga paralela de logos oficiales a 256px de las entidades mencionadas en el guion.

* **Modelado Volumétrico 3D por Escena (Nano Banana + Tripo 3D):**
  * **Ejecución:** Etapa de Montaje / Preparación de Video (`resolverModelo3DEscena`).
  * **Flujo:** Para cada escena del guion con `elemento3D`, Nano Banana (Google Imagen 3) genera la referencia fotorrealista aislada sobre fondo de estudio `#808080`, y Tripo AI reconstruye la malla volumétrica `.glb` con materiales PBR.
  * **Ubicación:** `public/assets/tripo_<elemento>.glb` y `modelos-3d/`.
  * **Propósito:** Materializar en Three.js el objeto exacto que pide el libreto (ej: un cambur, un reactor, una GPU) sin mallas genéricas.

* **Alineación Fonética y Sincronización Temporal:**
  * **Herramienta:** `python3 -B scripts/alinear.py` y `acelerar.py` sobre `public/voz.wav`.
  * **Ubicación:** `src/datos/voz.json`.
  * **Propósito:** Alineación precisa palabra por palabra para ajustar la duración real de cada escena 3D al audio.

* **Renderizado Remotion 3D con Three.js en GPU:**
  * **Motor:** `@remotion/bundler` y `@remotion/renderer`.
  * **Aceleración:** Chromium headless con backend ANGLE WebGL/Three.js por hardware GPU y codificación multi-hilo en CPU.
  * **Sonoridad:** Masterización estéreo EBU R128 (-16.0 LUFS / -1.5 dBTP).
  * **Portada:** Inyección del fotograma de apertura en el contenedor MP4 sin recodificar (`portada.mjs`).

* **11. Inspección y Verificación Visual:**
  * **Herramienta:** `node scripts/hoja.mjs <video.mp4> <hoja.png> --n 8`.
  * **Propósito:** Generación de la hoja de contactos de 8 fotogramas clave y auditoría técnica (`comprobar.mjs` y `medir.py`).
