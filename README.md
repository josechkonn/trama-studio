# 🎥 FOCAL Studio
> **Next-Gen Autonomous Audiovisual Directing Studio for macOS**  
> *Crafted under the Apple Design Awards & CleanMyMac 5 aesthetic standards.*

[![macOS](https://img.shields.io/badge/macOS-Apple%20Silicon-blue?logo=apple&style=flat-square)](https://github.com/josechkonn/focal-studio)
[![React 19](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&style=flat-square)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&style=flat-square)](https://www.typescriptlang.org)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwind-css&style=flat-square)](https://tailwindcss.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber?style=flat-square)](LICENSE)

---

## 🌟 What is FOCAL Studio?

**FOCAL Studio** is a professional desktop environment built for directors, creators, and AI engineers. Inspired by deep forensic reverse-engineering of modern autonomous video agents (including *Sloth* and *HyperFrames*), FOCAL provides an integrated workspace where an AI director orchestrates the entire audiovisual pipeline:

1. **Extended Thinking & Director Chat**: Real-time reasoning loop showing chain-of-thought, anti-cliché script validation, and multi-tool orchestration.
2. **Three-Core Engine Integration**:
   - **Antigravity ACP Bridge**: Seamless communication with local ACP instances spoofing `zed 0.0.0` client architecture.
   - **Google AI Studio CDP Bridge**: High-fidelity 24kHz mono voice synthesis via Gemini 3.8 Flash Speech directly through dedicated Chrome DevTools protocol pipelines.
   - **Remotion GPU Pipeline**: Accelerated WebCodecs canvas rendering, zero-reencode thumbnail injection, and EBU R128 (-16 LUFS / -1.5 dBTP) audio mastering.
3. **CleanMyMac 5 Glassmorphism UI**:
   - 240px Frosted Acrylic Rail Navigation (`bg-[#07090E]/80 backdrop-blur-2xl`).
   - Deep obsidian dark canvas with Electric Amber (`#F59E0B`) master highlights.
   - Dynamic Hero Visual Center with real-time waveform and playback status.
   - Floating Master Action Capsule Button.

---

## 🚀 Key Modules

- **🎬 Director Chat (`StudioDirector`)**: Conversational interface with extended thinking cards, reasoning trace, and real-time execution tool logs.
- **📡 Pipeline Monitor (`LiveMonitor`)**: Live status indicators for the 5 generation stages:
  - 📝 *Guion Técnico & Anti-Cliché*
  - 🎙️ *Síntesis Vocal & Masterización Broadcast*
  - ⏱️ *Alineación & Whisper Subtítulos*
  - 🖼️ *Render GPU Remotion / Three.js*
  - 🏷️ *Inyección de Portada Atómica*
- **🎙️ Voice Studio (`VoiceStudio`)**: Curated Gemini TTS voice profiles (Fola, Kore, Orus, Zephyr, Puck, Fenrir) with tone, pace, and pitch fine-tuning.
- **🛰️ News Radar (`NewsRadar`)**: Multi-source content intelligence tracker aggregating GitHub Trending, X AI News, Hacker News, and arXiv Papers with virality scoring.
- **⚙️ Core Engine Settings (`CoreSettings`)**: ACP port mapping, Google AI Studio CDP listener configuration, Remotion hardware acceleration toggles, and API keys.

---

## 🛠️ Architecture & Tech Stack

```mermaid
flowchart LR
    A[macOS Native Shell\nElectron + Frosted Acrylic] --> B[Vite 6 + React 19 Frontend\nTailwind Glassmorphism]
    B --> C[Local Express Gateway\nlocalhost:4949]
    C --> D[Antigravity ACP\nClient Spoof: zed 0.0.0]
    C --> E[Google AI Studio CDP\nPort 9336 Audio Synthesizer]
    C --> F[Remotion GPU Engine\nWebCodecs + ffmpeg EBU R128]
```

- **Runtime**: Electron 45 + Node.js 22
- **Frontend**: React 19, TypeScript 5.9, Tailwind CSS 3.4, Lucide Icons
- **Backend**: Express 5, CORS, Child Process Manager
- **Packaging**: `electron-builder` targeted for Apple Silicon (`arm64`)

---

## 💻 Installation & Development

### Clone Repository
```bash
git clone https://github.com/josechkonn/focal-studio.git
cd focal-studio
npm install
```

### Run in Development
```bash
# Start backend server + Vite frontend
npm run server &
npm run dev
```

### Build Desktop App for macOS
```bash
npm run package:mac
# The standalone FOCAL Studio.app will be generated in:
# release/mac-arm64/FOCAL Studio.app
```

---

## 📁 Repository Structure

```
focal-studio/
├── build/                 # macOS app icon (.icns and .png)
├── electron/              # Electron main & preload scripts
│   ├── main.js
│   └── preload.cjs
├── public/                # Static public assets
├── src/
│   ├── components/        # UI modules (CleanMyMac 5 aesthetic)
│   │   ├── CoreSettings.tsx
│   │   ├── LiveMonitor.tsx
│   │   ├── NavigationRail.tsx
│   │   ├── NewsRadar.tsx
│   │   ├── StudioDirector.tsx
│   │   ├── TitleBar.tsx
│   │   └── VoiceStudio.tsx
│   ├── App.tsx            # Main shell & tab orchestrator
│   ├── main.tsx           # React DOM root
│   └── index.css          # Tailwind & custom scrollbar directives
├── server.mjs             # Express Gateway (ports 4949 / ACP / AI Studio)
├── package.json
└── vite.config.ts
```

---

## 📄 License
MIT License © 2026 Jose Chacon.
