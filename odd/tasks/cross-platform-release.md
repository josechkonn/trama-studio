# Cross-platform release — TRAMA Studio

Objective: client-ready installers for macOS, Windows and Linux, a release pipeline on `main`, and automatic hardware-aware performance tuning.
Branch: `feat/cross-platform-release` (from `dev`) · Delivery: `ask-on-risk` · Test runner: `node --test tests/*.test.mjs`, `npm run build`.

## Specs

- **S1 — Portable runtime paths.** "adapt this code to work on any PC". No hardcoded macOS paths (`/opt/homebrew/...`, `/Applications/...`, `.app/Contents/...`) in `server.mjs`, `electron/`, `resources/motor/`, `scripts/`. One platform module resolves ffmpeg, ffprobe, Python, Chrome/Chromium and app resource paths on darwin, win32 and linux.
- **S2 — Bundled media binaries.** ffmpeg/ffprobe ship with (or are fetched for) the app so the client does not install them.
- **S3 — Hardware detection.** "detects automaticly the components of the pc and use it to know how hard use the things that it need". Detect CPU cores, RAM, and a working hardware video encoder (VideoToolbox / NVENC / QSV / AMF / software fallback) and derive a performance tier that sets ffmpeg threads, encoder, and render concurrency (Remotion and parallel jobs).
- **S4 — First-run download, lighter.** User decision: "i would like to download all the necessary at first yeah, but make it lighter if you can please". Installer excludes heavy dependencies; on first launch the app downloads/installs what is missing (video runtime deps, headless Chrome, Python packages) with visible progress and a resumable/retryable flow. Never ship caches.
- **S5 — Installers per OS.** "package a app to macOS, windows and linux". macOS dmg (arm64 + x64), Windows NSIS installer, Linux AppImage + deb.
- **S6 — CI/CD on `main`.** "make it a CI/CD for the branch main, for make a release to each operating system". GitHub Actions matrix builds S5 artifacts on push to `main` and publishes a GitHub Release.
- **S8 — VoiceStudio on every OS.** User: "i wanna make sure, it use voice studio also?". Keep VoiceStudio as an optional external local voice provider (not bundled) and detect it on macOS, Windows and Linux: app install paths, CLI, `backend.json` user-data dir, and launch command per OS (no mac-only `open -g -a`). Default backend `http://127.0.0.1:3900`.
- **S7 — Client-friendly.** "i want that all the things in the app is client friendly". Missing dependency or unsupported hardware produces a clear in-app message, not a crash or terminal error. (Assumption: scope limited to setup/runtime errors introduced by S1–S4.)

## Tasks

| ID | Specs | Route | Status | Commit |
|----|-------|-------|--------|--------|
| T1 | S1 | inline (explorer maps call sites first) | pending | — |
| T2 | S2 | inline | pending | — |
| T3 | S3 | inline | pending | — |
| T4 | S4 | inline | pending | — |
| T5 | S7 | inline | pending | — |
| T6 | S5 | inline | pending | — |
| T7 | S6 | inline | pending | — |
| T8 | S8 | inline | pending | — |

Risk: T6/T7 touch item 5 (delivery/release/CI); T4 touches item 5 (dependency install). Signing decided: unsigned builds (L4).

## Log

- **L1 (2026-11-27, user):** "ok look, i need to start with something big, i want that all the things in the app is client friendly, i mean, i need to package a app to macOS, windows and linux,  and make it a CI/CD for the branch main, for make a release to each operating system, i need to adapt this code to work on any PC, FAST, and that detects automaticly the components of the pc and use it to know how hard use the things that it need, i need use the ODD strategy so  where do we start?"
- **L2 (2026-11-27, user):** "hmmm i would like to download all the necessary at first yeah, but make it lighter if you can please"
- **L3 (2026-11-27, evidence):** `resources/video-runtime` = 14 GB, of which `node_modules/.cache/webpack` = 13 GB (build cache, never needed at runtime), `node_modules/.remotion/chrome-headless-shell` = 459 MB (per-OS, downloadable), real deps ≈ 0.5 GB. `release/` = 1.5 GB local output. Hardcoded paths found in ~30 files; external binaries used: ffmpeg, ffprobe, python3, sqlite3, git, open/xdg-open, taskkill, pgrep. Only `package:mac` (dir target) exists; no `.github/workflows`.
- **L4 (2026-11-27, user):** "i dont have them, but i wanna make sure, it use voice studio also?" → no Apple Developer account / Windows certificate: ship unsigned builds (CSC_IDENTITY_AUTO_DISCOVERY=false), document the Gatekeeper/SmartScreen first-open steps for clients; signing can be added later via CI secrets.
- **L5 (2026-11-27, evidence):** VoiceStudio is used by `resources/motor/voz-voicestudio.mjs` (server.mjs:88, 294) as a direct provider and as the ElevenLabs fallback. Its detection is macOS-only (`.app` paths, `~/Library/Application Support/VoiceStudio/backend.json`, `open -g -a`). Upstream (github.com/debpalash/VoiceStudio README) ships macOS (Apple Silicon full; Intel UI only), Windows 10/11 x64 (CUDA/ROCm/CPU) and Linux x64 (CUDA/CPU/Vulkan); local API on 127.0.0.1:3900. Our `/generate` and `/profiles` endpoints were not re-verified upstream (docs page returned 503).
- **L6 (2026-11-27, evidence):** T1 map: PATH augmentation duplicated in server.mjs:102-117, electron/main.js:9-23, resources/motor/dinamismo.mjs:68 (all split on ':'); app data hardcoded to `~/Library/Application Support/TRAMA Studio` (server.mjs:123, electron/main.js:30-33); workspace `~/Movies/TRAMA Studio`; python candidates assume `bin/python3`; ~27 files guess `/opt/homebrew/bin/ff*`; dev-machine paths `/Volumes/Externo/...` in server.mjs resolveExternalPath/resolveVideoRuntime; `open`/`lsof`/`pgrep` mac-only calls. Reuse: scripts/chrome.mjs buscarChrome (already 3-OS), creador/config.mjs buscar(), ffmpeg.mjs FFMPEG_BIN, env overrides TRAMA_PYTHON_BIN/TRAMA_CHROME/TRAMA_DEEP_FILTER_BIN/TRAMA_ACP_BIN. Mac data location must stay unchanged to keep existing user data.
- **Next:** T1 — map every hardcoded path / binary call site, then add `resources/motor/plataforma.mjs` with RED tests first.
