<a id="top"></a>

<div align="center">

<img width="100%" alt="TRAMA Studio — Director audiovisual autónomo" src="docs/assets/trama-banner.gif" />

<h1>TRAMA Studio</h1>

<p><strong>Le das una idea. Te devuelve un video.</strong></p>

<p>
<a href="https://github.com/josechkonn/trama-studio/releases/latest"><img src="https://img.shields.io/github/v/release/josechkonn/trama-studio?style=for-the-badge&labelColor=111114&color=DC2E38" alt="Última versión"></a>
<a href="https://github.com/josechkonn/trama-studio/stargazers"><img src="https://img.shields.io/github/stars/josechkonn/trama-studio?style=for-the-badge&labelColor=111114&color=DC2E38" alt="Estrellas"></a>
<img src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-17171B?style=for-the-badge&labelColor=111114&color=FF4D56" alt="Plataformas">
<img src="https://img.shields.io/badge/Electron%2045%20%C2%B7%20React%2019%20%C2%B7%20Remotion%203D-17171B?style=for-the-badge&labelColor=111114&color=3B3B46" alt="Stack">
</p>

<p>
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-mac-arm64.dmg"><img src="docs/assets/download-macos.svg" height="54" alt="Descargar para macOS"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-win-x64.exe"><img src="docs/assets/download-windows.svg" height="54" alt="Descargar para Windows"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-linux-x86_64.AppImage"><img src="docs/assets/download-linux.svg" height="54" alt="Descargar para Linux"></a>
</p>

<p>
<a href="#descargar-e-instalar"><strong>Descargar</strong></a> &bull;
<a href="#míralo-en-acción"><strong>En acción</strong></a> &bull;
<a href="#estilos-de-video"><strong>Estilos</strong></a> &bull;
<a href="#módulos-de-la-suite"><strong>Módulos</strong></a> &bull;
<a href="#cómo-usarlo"><strong>Cómo usarlo</strong></a> &bull;
<a href="#arquitectura-y-pipeline"><strong>Pipeline</strong></a> &bull;
<a href="#desarrollo-local"><strong>Desarrollo</strong></a>
</p>

<br/>

<p>
Crear un video con ritmo, guion investigado, voz de estudio, escenas 3D, subtítulos sincronizados y portada suele tomar días entre cinco herramientas distintas.
<strong>TRAMA Studio reúne un equipo autónomo de agentes de IA en una sola suite de escritorio que investiga, produce, renderiza, masteriza y audita cada cuadro antes de entregártelo.</strong>
</p>

</div>

---

## Míralo en acción

<div align="center">

<p>
De la idea al MP4 listo para publicar: selector de estilos, chat con el Director, galería de entregas, modelos 3D, Laboratorio con métricas reales y bóveda de Memoria 3D en un mismo espacio.
</p>

<img width="100%" src="docs/assets/trama-demo.gif" alt="Recorrido por TRAMA Studio en modo oscuro Cinema Grading Bay" />

<sub><i>Si TRAMA Studio te ahorra horas de edición y producción, una ⭐ en GitHub ayuda a que más creadores lo encuentren.</i></sub>

</div>

---

## Por qué TRAMA Studio

- **🎬 Producción completa de extremo a extremo:** investiga fuentes reales, normaliza cifras fonéticamente, genera locución masterizada a estándar broadcast (`-16 LUFS` / `-1.5 dBTP`), alinea palabra por palabra con Whisper, renderiza en 3D con Remotion + Three.js e inyecta la portada sin recodificar.
- **🤖 Trae tu propio motor de IA:** conecta **Antigravity (ACP)**, **Claude Code**, **Codex** o **Cursor** usando tus sesiones oficiales, con rotación automática entre cuentas cuando un proveedor limita cuota.
- **🎙️ Voz local o en la nube:** compatible con **VoiceStudio** (síntesis local en macOS, Windows y Linux) y **Gemini TTS** vía Google AI Studio, con perfiles ajustables de tono, ritmo y estilo.
- **🧠 Memoria 3D compartida:** cada video, decisión del Laboratorio y métrica de tu canal se indexa como notas `.md` conectadas en un grafo 3D para ahorrar hasta ~99% de tokens y nunca repetir temas.
- **🔍 Auditoría visual automática:** antes de entregar, comprueba movimiento, encuadre y fondos, y genera una **hoja de contactos** con fotogramas clave para que verifiques todo de un vistazo.

---

## Estilos de video

Cada estilo es una tarjeta con su propio ritmo narrativo, lenguaje visual y diseño sonoro:

<p align="center">
  <img src="docs/assets/screenshots/director-estilos.webp" width="100%" alt="Selector de estilos audiovisuales y Modo Creador en TRAMA Studio" />
</p>

| Estilo | Formato | Qué produce |
|---|---|---|
| **3D Explicativo** | `16:9` · `9:16` | Explica un tema en un mundo 3D continuo que la cámara recorre sin cortes, con modelos orbitales y mascota/narrador. |
| **Tutorial Web** | `16:9` · `9:16` | La IA controla Chrome, recorre tu app o sitio web y graba un tutorial guiado de 1 a 15 minutos con cursor y voz sincronizada. |
| **Flujo · Motion graphics** | `16:9` · `9:16` | *Motion graphics* de autor donde nada se queda quieto y cada escena se transforma en la siguiente sin cortes bruscos. |
| **Cartoon 3D · Historias** | `16:9` · `9:16` | Historias con personajes 2D entintados integrados dentro de escenarios 3D pintados en Three.js. |
| **Video Propio · Cámara** | `9:16` · `16:9` | Genera croquis B/N y guía plano a plano para grabarte a cámara y arma el montaje final con ritmo probado. |
| **Libre · IA Autónoma** | `16:9` · `9:16` | Sin plantilla fija: el agente diseña la estructura, el ritmo y la dirección visual desde cero según tu prompt. |
| **+ Crea tu propio estilo** | Personalizado | Le cuentas o le muestras referencias del formato que buscas y TRAMA construye una skill reutilizable con tus reglas. |

> [!TIP]
> También incluye los estilos clásicos **El Diff** (noticiero vertical con tu sello y despedida), **Documental** (montaje rápido de archivo sobre toma a cámara) y **Reel de comedia** (sketch paso a paso con poses recortadas).

---

## Módulos de la suite

### Studio Director & Entrega

Chat directo con el agente productor, barra de progreso por etapas (`Idea → Guion → Voz → Video → Entrega`), **Modo Creador** con radar de tendencias y varias cuentas de TikTok independientes (cada una con su nicho, sus referencias y su memoria), reproductor integrado y **hoja de contactos** para auditar cada plano.

<p align="center">
  <img src="docs/assets/screenshots/entrega-director.webp" width="100%" alt="Studio Director mostrando un video exportado, chat con el director y controles de entrega" />
</p>

### Galería de Recursos

Almacén automático de todos tus videos renderizados e imágenes generadas, filtrable por formato (`16:9 YouTube` / `9:16 Shorts`) y estilo, con acceso instantáneo de vuelta al Director.

<p align="center">
  <img src="docs/assets/screenshots/galeria.webp" width="100%" alt="Galería de Recursos con videos renderizados en formato vertical y horizontal" />
</p>

### Vitrina de Modelos 3D

Biblioteca reutilizable de objetos procedurales en **React Three Fiber / Three.js**, shaders y mallas `.glb` generadas con Tripo AI para insertar en cualquier nueva producción con un clic.

<p align="center">
  <img src="docs/assets/screenshots/modelos-3d.webp" width="100%" alt="Galería de Modelos 3D reutilizables en React Three Fiber" />
</p>

### Laboratorio (Evalúa, mejora & decide)

Sincroniza tu canal de **TikTok Studio** y **YouTube**, analiza retención y alcance con un *Council* multi-perspectiva, genera **demos A/B de voz** en segundos y guarda conclusiones que el Director respeta automáticamente en tus próximos videos.

<p align="center">
  <img src="docs/assets/screenshots/laboratorio.webp" width="100%" alt="Laboratorio de autoevaluación con Council, demos de voz A/B y conclusiones para el grafo" />
</p>

### Memoria 3D · Agujero Negro & Bóveda `.md`

Toda la memoria de tu estudio vive en archivos Markdown locales conectados entre sí. Explóralos como una galaxia 3D interactiva o en vista de grafo 2D estilo Obsidian: los agentes consultan solo el subgrafo relevante y reducen el consumo de tokens hasta en un ~99%.

<p align="center">
  <img src="docs/assets/screenshots/memoria-3d.webp" width="100%" alt="Bóveda de Memoria 3D con visualización de Agujero Negro y notas Markdown conectadas" />
</p>

---

## Descargar e instalar

<div align="center">
<p>
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-mac-arm64.dmg"><img src="docs/assets/download-macos.svg" height="54" alt="Descargar para macOS"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-win-x64.exe"><img src="docs/assets/download-windows.svg" height="54" alt="Descargar para Windows"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-linux-x86_64.AppImage"><img src="docs/assets/download-linux.svg" height="54" alt="Descargar para Linux"></a>
</p>
</div>

| Plataforma | Instalador (`v1.9.0`) | Notas de primer arranque |
|---|---|---|
| **macOS** (Apple Silicon) | [TRAMA-Studio-1.9.0-mac-arm64.dmg](https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-mac-arm64.dmg) | Arrastra a *Aplicaciones*. Primera apertura (build sin firma): clic derecho → **Abrir → Abrir**. |
| **macOS** (Intel) | [TRAMA-Studio-1.9.0-mac-x64.dmg](https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-mac-x64.dmg) | Mismo paso de primera apertura: clic derecho → **Abrir → Abrir** (solo una vez). |
| **Windows** (x64) | [TRAMA-Studio-1.9.0-win-x64.exe](https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-win-x64.exe) | Si aparece Windows SmartScreen, haz clic en **Más información → Ejecutar de todas formas**. |
| **Linux** (AppImage) | [TRAMA-Studio-1.9.0-linux-x86_64.AppImage](https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-linux-x86_64.AppImage) | `chmod +x TRAMA-Studio-1.9.0-linux-x86_64.AppImage && ./TRAMA-Studio-1.9.0-linux-x86_64.AppImage` |
| **Linux** (Debian / Ubuntu) | [TRAMA-Studio-1.9.0-linux-amd64.deb](https://github.com/josechkonn/trama-studio/releases/download/v1.9.0/TRAMA-Studio-1.9.0-linux-amd64.deb) | `sudo dpkg -i TRAMA-Studio-1.9.0-linux-amd64.deb` |

> [!NOTE]
> **Asistente de configuración en el primer arranque:** la primera vez que abres TRAMA Studio, un asistente paso a paso te ayuda a descargar las dependencias (FFmpeg completo, entorno Python aislado de TRAMA y Chrome/Chromium para el render) u omitirlas, instalar VoiceStudio si quieres, y conectar tus cuentas de IA (Claude, Codex o Antigravity). Todo se puede cambiar después en Opciones.

Todas las versiones están disponibles en [GitHub Releases](https://github.com/josechkonn/trama-studio/releases).

---

## Cómo usarlo

### 1. Configura tu motor de IA y tu voz
Abre **Opciones & Motores** (esquina inferior izquierda o barra superior):
- **Motor de IA:** elige entre **Antigravity (ACP)**, **Claude Code**, **Codex** o **Cursor**. Cada uno usa tu sesión oficial local (TRAMA nunca guarda ni reenvía tus credenciales).
- **Voz:** conecta **VoiceStudio** (local) o una o varias cuentas de **Google AI Studio (Gemini TTS)** con rotación automática.
- **Carpeta de trabajo:** elige dónde guardar tus proyectos, guiones, audios y renders.

### 2. Elige un estilo y describe tu idea
Haz clic en **`+ Nuevo Proyecto`**, selecciona una tarjeta de estilo (por ejemplo *3D Explicativo*, *Flujo* o *Tutorial Web*), define el formato (`16:9` o `9:16`), la duración y la voz, y escribe tu tema o pega un enlace.

### 3. Sigue la producción en vivo
TRAMA ejecuta el pipeline en dos fases y te muestra cada paso en tiempo real:
1. **Fase 1 (Dirección):** investiga datos verificados, redacta el guion con normalización fonética, crea la escaleta JSON y genera la locución masterizada.
2. **Fase 2 (Montaje y Render):** prepara recortes de personaje, logos, modelos 3D, alinea palabra por palabra con Whisper, renderiza en Remotion + Three.js e inyecta la portada.

### 4. Audita, descarga y mejora
Revisa el video y la **hoja de contactos** directamente en la etapa **Entrega**, pide ajustes rápidos desde el **Chat Director**, o pásalo por el **Laboratorio** para cruzar métricas de TikTok/YouTube y guardar aprendizajes en tu **Memoria 3D**.

---

## Arquitectura y pipeline

La producción sigue **11 pasos en dos fases** (especificación completa en [PIPELINE.md](PIPELINE.md)):

```mermaid
flowchart LR
    A[💡 Idea] --> B[🔍 Investigación<br/>y dossier]
    B --> C[📝 Guion, escaleta<br/>y subtítulos]
    C --> D[🎙️ Voz TTS / Local<br/>-16 LUFS]
    D --> E[🧊 Personaje, logos<br/>y modelos 3D]
    E --> F[⏱️ Alineación<br/>Whisper]
    F --> G[🎬 Render Remotion<br/>+ Three.js]
    G --> H[🎚️ Masterización<br/>y portada]
    H --> I[✅ Hoja de contactos<br/>y entrega]
```

<details>
<summary><strong>Ver estructura del proyecto e identidad visual</strong></summary>

### Estructura del repositorio

```text
trama-studio/
├── src/                     # Interfaz React 19 + TypeScript + Tailwind (Director, Galería, 3D, Laboratorio, Memoria 3D)
├── electron/                # Proceso principal Electron 45, preload y ventanas auxiliares
├── server.mjs               # Pasarela local Express 5 (puerto 4949): proyectos, motores y pipeline
├── resources/
│   ├── motor/               # Motor de producción: dirección IA, cinematografía, sonido, auditoría y adaptadores
│   ├── skills/              # Instrucciones de cada estilo de video
│   ├── video-runtime/       # Runtime de render Remotion + Three.js
│   └── voz/                 # Servidor MCP de síntesis de voz
├── scripts/                 # Utilidades Python/Node: normalización fonética, Whisper, recortes, logos y portada
├── tests/                   # Suite de pruebas con node:test
├── docs/                    # Documentación de identidad, motor cinematográfico, verificación y assets
└── PIPELINE.md              # Directiva maestra de los 11 pasos de producción
```

### Identidad visual (*Cinema Grading Bay*)

| Token | Modo Oscuro | Modo Claro | Uso |
|---|---|---|---|
| **Void / Canvas** | `#0B0B0D` | `#EFECE7` | Lienzo principal y visor de video |
| **Carbon / Chrome** | `#111114` | `#F6F4F0` | Barra lateral y barra superior |
| **Graphite / Panel** | `#17171B` | `#FFFFFF` | Tarjetas y paneles |
| **Tally Red** | `#DC2E38` | `#C9242E` | Acento primario y grabación |
| **Signal Red** | `#FF4D56` | `#B41D26` | Foco, playhead y acciones activas |
| **Papel / Tinta** | `#F4F1EC` | `#141417` | Tipografía principal |

</details>

---

## Desarrollo local

### Requisitos para contribuir

- **Node.js 22+**
- **FFmpeg y FFprobe** en el `PATH`
- **Python 3** (para scripts de guion, Whisper y recortes)
- **Google Chrome / Chromium** (para render Remotion y tutoriales web)

### Arrancar en modo desarrollo

```bash
git clone https://github.com/josechkonn/trama-studio.git
cd trama-studio
npm install
npm run video:setup   # instala Remotion y Three.js en resources/video-runtime

npm run server        # pasarela local en http://localhost:4949
npm run dev           # interfaz Vite en http://localhost:5173 (otra terminal)
```

### Pruebas y empaquetado

```bash
# Suite completa de pruebas
node --test tests/*.test.mjs

# Verificación de tipos y build del frontend
npm run build

# Empaquetar instaladores por plataforma
npm run package:mac:dmg   # macOS (.dmg)
npm run package:win       # Windows (.exe NSIS)
npm run package:linux     # Linux (.AppImage y .deb)
```

---

<div align="center">

Hecho por **Jose Chacón** · [GitHub](https://github.com/josechkonn) · [Portafolio](https://chkon.vercel.app)

<a href="#top">↑ Volver arriba</a>

</div>
