<a id="top"></a>

<div align="center">

<img width="100%" alt="TRAMA Studio. Cuenta una idea, recibe un video." src="docs/assets/trama-banner.webp" />

<h1>TRAMA Studio</h1>

<p>
<a href="https://github.com/josechkonn/trama-studio/releases/latest"><img src="https://img.shields.io/github/v/release/josechkonn/trama-studio?style=for-the-badge&labelColor=111114&color=DC2E38" alt="Última versión"></a>
<a href="https://github.com/josechkonn/trama-studio/stargazers"><img src="https://img.shields.io/github/stars/josechkonn/trama-studio?style=for-the-badge&labelColor=111114&color=DC2E38" alt="Estrellas"></a>
<img src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-17171B?style=for-the-badge&labelColor=111114&color=FF4D56" alt="Plataformas">
<img src="https://img.shields.io/badge/Electron%2045%20%C2%B7%20React%2019%20%C2%B7%20Remotion%203D-17171B?style=for-the-badge&labelColor=111114&color=3B3B46" alt="Stack">
</p>

<p>
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-mac-arm64.dmg"><img src="docs/assets/download-macos.svg" height="54" alt="Descargar para macOS"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-win-x64.exe"><img src="docs/assets/download-windows.svg" height="54" alt="Descargar para Windows"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-linux-x86_64.AppImage"><img src="docs/assets/download-linux.svg" height="54" alt="Descargar para Linux"></a>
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
Una app de escritorio que convierte una conversación en un video terminado.<br/>
Investiga el tema, escribe el guion, pone la voz, anima las escenas y te entrega el MP4 con su portada.
</p>

</div>

---

## Míralo en acción

<p align="center">
  <img width="100%" src="docs/assets/trama-demo.webp" alt="Escribir una idea, elegir dos estilos, ver el video terminado y abrir la Memoria 3D" />
</p>

---

## Qué hace

- **Empieza con un chat.** Cuenta tu idea y listo. No hace falta elegir un estilo ni llenar un formulario.
- **Combina estilos en un mismo video.** Una escena puede ser cartoon y la siguiente, tipografía en movimiento.
- **Guarda lo que te gusta como estilo.** Un resultado del chat se convierte en un estilo que puedes reutilizar, exportar e importar.
- **Usa la IA que ya tienes.** Funciona con tu sesión de Antigravity, Claude Code o Codex. También con OpenRouter, DeepSeek, Kimi, GLM, Ollama o LM Studio.
- **Publica sin repetir pasos.** Programa en YouTube, y deja TikTok listo en tu navegador para que solo revises y publiques. [Cómo funciona](docs/publicar-y-mas-ia.md).
- **Cuida la voz.** Usa voces locales de VoiceStudio, Gemini TTS, ElevenLabs o tu propia grabación, que TRAMA limpia y nivela.
- **Revisa antes de entregar.** Comprueba movimiento, encuadre y fondos, y deja una hoja de contactos para que lo verifiques.

---

## Estilos de video

<p align="center">
  <img src="docs/assets/screenshots/estilos.webp" width="100%" alt="Selector de estilos con la vista previa de un video hecho en Cartoon 3D" />
</p>

Los estilos son opcionales. Puedes trabajar de tres formas:

| Estilos elegidos | Qué ocurre |
|---|---|
| **Ninguno** | La IA decide: usa uno, mezcla varios por escena o inventa un aspecto nuevo para tu idea. |
| **Uno** | Todo el video sigue ese estilo. |
| **Varios** | Cada escena usa el que mejor le va. El principal marca la voz, los subtítulos, el color y la música. |

También puedes decirlo en el chat. Escribe `@` para nombrar un estilo: «la apertura en @Cartoon 3D y las cifras en @Flujo».

### Estilos incluidos

| Estilo | Para qué sirve |
|---|---|
| **3D Explicativo** | Explicar un tema en un mundo 3D que la cámara recorre sin cortes. |
| **Flujo** | Cifras, listas, conceptos y frases en *motion graphics*, donde cada escena se transforma en la siguiente. |
| **Cartoon 3D** | Historias con personajes 2D dentro de escenarios 3D pintados. |
| **Realista** | Escenas de película, mudas o con voz según la historia: clips de Google Flow que se continúan, con color, efectos y música sincronizada. |
| **Tutorial Web** | Grabar un tutorial guiado de tu web o app, con cursor y voz sincronizados. |
| **Video Propio** | Grabarte a cámara con una guía plano a plano y recibir el montaje. |

Todos admiten `16:9` y `9:16`.

### Crea los tuyos

**Guardar como estilo** empaqueta lo que hizo funcionar un video: reglas creativas, *skills*, scripts y herramientas MCP. El estilo queda como borrador y pasa a verificado cuando produce bien una muestra con otro tema. Si usa programas externos, TRAMA te pide permiso antes de ejecutarlos, y tus claves nunca viajan dentro del paquete.

---

## Módulos de la suite

### Studio Director

El chat y la producción en un solo lugar. Sigue cada etapa (`Idea → Guion → Voz → Video → Entrega`) y pide cambios cuando quieras. El **Modo Creador** añade las tendencias de tu nicho y admite varias cuentas de TikTok, cada una con su propia memoria.

<p align="center">
  <img src="docs/assets/screenshots/inicio.webp" width="100%" alt="Pantalla de inicio con estilos sugeridos y la caja de chat" />
</p>

<p align="center">
  <img src="docs/assets/screenshots/entrega-director.webp" width="100%" alt="Video terminado junto al chat con el Director" />
</p>

### Galería

Todos tus videos e imágenes, con filtros por formato.

<p align="center">
  <img src="docs/assets/screenshots/galeria.webp" width="100%" alt="Galería con videos verticales y horizontales" />
</p>

### Modelos 3D

Los objetos 3D de tus videos quedan guardados para usarlos en el siguiente.

<p align="center">
  <img src="docs/assets/screenshots/modelos-3d.webp" width="100%" alt="Biblioteca de modelos 3D reutilizables" />
</p>

### Laboratorio

Pregunta por qué un video funcionó o no. El Laboratorio lee tus métricas de TikTok, crea demos de voz para comparar y guarda las conclusiones, que el Director aplica en los próximos videos.

<p align="center">
  <img src="docs/assets/screenshots/laboratorio.webp" width="100%" alt="Laboratorio con preguntas sugeridas para mejorar un video" />
</p>

### Memoria 3D

Cada video, tema y decisión se guarda como una nota Markdown en tu equipo, conectada con las demás. La IA consulta solo las notas relacionadas con lo que estás haciendo.

<p align="center">
  <img src="docs/assets/screenshots/memoria-3d.webp" width="100%" alt="Notas conectadas alrededor de un agujero negro en la Memoria 3D" />
</p>

---

## Descargar e instalar

<div align="center">
<p>
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-mac-arm64.dmg"><img src="docs/assets/download-macos.svg" height="54" alt="Descargar para macOS"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-win-x64.exe"><img src="docs/assets/download-windows.svg" height="54" alt="Descargar para Windows"></a>
&nbsp;
<a href="https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-linux-x86_64.AppImage"><img src="docs/assets/download-linux.svg" height="54" alt="Descargar para Linux"></a>
</p>
</div>

| Plataforma | Instalador (`v1.10.0`) | Notas de primer arranque |
|---|---|---|
| **macOS** (Apple Silicon) | [TRAMA-Studio-1.10.0-mac-arm64.dmg](https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-mac-arm64.dmg) | Arrastra a *Aplicaciones*. Primera apertura (build sin firma): clic derecho → **Abrir → Abrir**. |
| **macOS** (Intel) | [TRAMA-Studio-1.10.0-mac-x64.dmg](https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-mac-x64.dmg) | Mismo paso de primera apertura: clic derecho → **Abrir → Abrir** (solo una vez). |
| **Windows** (x64) | [TRAMA-Studio-1.10.0-win-x64.exe](https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-win-x64.exe) | Si aparece Windows SmartScreen, haz clic en **Más información → Ejecutar de todas formas**. |
| **Linux** (AppImage) | [TRAMA-Studio-1.10.0-linux-x86_64.AppImage](https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-linux-x86_64.AppImage) | `chmod +x TRAMA-Studio-1.10.0-linux-x86_64.AppImage && ./TRAMA-Studio-1.10.0-linux-x86_64.AppImage` |
| **Linux** (Debian / Ubuntu) | [TRAMA-Studio-1.10.0-linux-amd64.deb](https://github.com/josechkonn/trama-studio/releases/download/v1.10.0/TRAMA-Studio-1.10.0-linux-amd64.deb) | `sudo dpkg -i TRAMA-Studio-1.10.0-linux-amd64.deb` |

> [!NOTE]
> **Asistente de configuración en el primer arranque:** la primera vez que abres TRAMA Studio, un asistente paso a paso te ayuda a descargar las dependencias (FFmpeg completo, entorno Python aislado de TRAMA y Chrome/Chromium para el render) u omitirlas, instalar VoiceStudio si quieres, y conectar tus cuentas de IA (Claude, Codex o Antigravity). Todo se puede cambiar después en Opciones.

Todas las versiones están disponibles en [GitHub Releases](https://github.com/josechkonn/trama-studio/releases).

---

## Cómo usarlo

1. **Conecta tu IA y tu voz.** En **Opciones**, elige el motor de IA, la voz y la carpeta donde se guardan tus proyectos.
2. **Cuenta tu idea.** Crea un proyecto y escribe el tema, pega un enlace o adjunta archivos. Si quieres, elige formato, voz, duración y estilos.
3. **Sigue la producción.** Verás la investigación, el guion y el reparto de estilos por escena antes de que empiece el montaje.
4. **Revisa y descarga.** En **Entrega**, mira el video y pide ajustes por el chat.

---

## Arquitectura y pipeline

La producción sigue **11 pasos en dos fases** (especificación completa en [PIPELINE.md](PIPELINE.md)):

```mermaid
flowchart LR
    A[Idea] --> B[Investigación<br/>y dossier]
    B --> C[Guion, escaleta<br/>y subtítulos]
    C --> D[Voz TTS / Local<br/>-16 LUFS]
    D --> E[Personaje, logos<br/>y modelos 3D]
    E --> F[Alineación<br/>Whisper]
    F --> G[Render Remotion<br/>+ Three.js]
    G --> H[Masterización<br/>y portada]
    H --> I[Hoja de contactos<br/>y entrega]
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
