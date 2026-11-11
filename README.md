# TRAMA Studio

**Le das una idea. Te devuelve un video.**

TRAMA Studio es un director de video autónomo para macOS. Un equipo de agentes de IA investiga el tema, escribe el guion, genera la voz, los subtítulos, las escenas 3D y la portada, renderiza, masteriza el audio y revisa el resultado antes de entregarlo.

![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon-black?style=flat-square&logo=apple)
![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![Remotion](https://img.shields.io/badge/Remotion-Three.js-0B84F3?style=flat-square)

## Estilos de video

Cada estilo es una *card* con su propio guion, mundo visual y sonido:

| Estilo | Qué hace |
|---|---|
| **El Diff** | Noticiero para TikTok o YouTube, con tu nombre, tu sello y tu despedida |
| **Video explicativo** | Explica un tema en un solo mundo 3D que la cámara recorre sin cortes |
| **Reel de comedia** | Sketch donde un experto muy serio resuelve una situación con pasos absurdos |
| **Documental** | Convierte tu grabación a cámara en un montaje documental con material real |
| **Tutorial web** | La IA maneja Chrome, explora la página y graba un tutorial de 1 a 15 minutos |
| **Flujo** | *Motion graphics* donde las escenas se transforman unas en otras, sin cortes |
| **Cartoon 3D** | Historia con personajes 2D entintados en un mundo 3D pintado |
| **Nuevo estilo** | Le cuentas o le muestras el video que quieres y arma un estilo propio |

## Cómo trabaja

La producción sigue 11 pasos en dos fases. El detalle está en [PIPELINE.md](PIPELINE.md).

```mermaid
flowchart LR
    A[Idea] --> B[Investigación<br/>y dossier]
    B --> C[Guion, escaleta<br/>y subtítulos]
    C --> D[Voz TTS<br/>-16 LUFS]
    D --> E[Personaje, logos<br/>y modelos 3D]
    E --> F[Alineación<br/>con Whisper]
    F --> G[Render Remotion<br/>+ Three.js]
    G --> H[Masterización<br/>y portada]
    H --> I[Revisión visual<br/>hoja de contactos]
```

- **Motores de IA intercambiables.** Funciona con Claude Code (Agent SDK), Codex, Antigravity (ACP) o Cursor. Cada uno usa su propia sesión oficial: TRAMA no lee ni reenvía tokens.
- **Voz** con Gemini TTS desde Google AI Studio, con perfiles de voz ajustables en tono, ritmo y altura.
- **Audio masterizado a estándar de emisión:** EBU R128, -16 LUFS y -1.5 dBTP.
- **Revisión automática.** Antes de entregar, comprueba que haya movimiento, que el encuadre y los fondos estén bien, y arma una hoja de contactos con fotogramas clave.

## Módulos de la app

- **Director:** chat con el agente, con su razonamiento y las herramientas que va usando.
- **Monitor:** estado en vivo de cada etapa y de la composición de escena.
- **Galería:** proyectos terminados y en curso.
- **Modelos 3D:** biblioteca de modelos reutilizables entre videos.
- **Estudio de voz:** perfiles y pruebas de locución.
- **Radar de noticias:** temas en tendencia de GitHub, Hacker News, arXiv y X.
- **Ajustes:** motor de IA, cuentas, modelos y carpeta de trabajo.

## Requisitos

- macOS con Apple Silicon
- Node.js 22
- FFmpeg y FFprobe en el `PATH`
- Python 3, para los scripts de guion, subtítulos y recortes
- Google Chrome, para la voz y el tutorial web
- Al menos un motor de IA con sesión iniciada (Claude Code, Codex, Antigravity o Cursor)

## Desarrollo

```bash
git clone https://github.com/josechkonn/trama-studio.git
cd trama-studio
npm install
npm run video:setup   # instala Remotion y Three.js en resources/video-runtime

npm run server        # pasarela local en http://localhost:4949
npm run dev           # interfaz con Vite, en otra terminal
```

### Pruebas

```bash
node --test tests/
```

### App para macOS

```bash
npm run package:mac   # genera release/mac-arm64/TRAMA Studio.app
```

La app empaquetada arranca la pasarela por su cuenta y guarda sus datos en `~/Library/Application Support/TRAMA Studio`.

## Estructura

```
src/                 # Interfaz React: componentes, paneles y hooks de cada motor
electron/            # Proceso principal, preload y navegador para la voz
server.mjs           # Pasarela Express (puerto 4949): proyectos, motores y producción
resources/
├── motor/           # Motor de producción: dirección IA, cinematografía, escenas,
│                    # fondos, sonido, subtítulos, portada, auditorías y los motores de IA
├── skills/          # Instrucciones de cada estilo de video
├── video-runtime/   # Remotion + Three.js para el render
└── voz/             # Servidor MCP de voz
scripts/             # Utilidades de guion, voz, recortes, logos, render y verificación
tests/               # Pruebas con node:test
docs/                # Identidad, motor cinematográfico y verificación de render
PIPELINE.md          # Los 11 pasos de producción
```

## Identidad

| Color | Hex | Uso |
|---|---|---|
| Carbón | `#101012` | Fondo |
| Grafito | `#19191C` | Paneles |
| Coral | `#FF5C64` | Acciones y selección |
| Papel | `#F5F2EE` | Marca y contenido |

## Autor

Jose Chacón · [GitHub](https://github.com/josechkonn) · [Portafolio](https://chkon.vercel.app)
