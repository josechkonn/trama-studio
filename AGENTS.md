# AGENTS.md — TRAMA Studio

Development guidelines for coding agents working on **TRAMA Studio**.

## Architecture Boundary

- **Development workflow vs. App runtime:** Gentle AI tooling (CodeGraph, Engram, ODD, `.atl/skill-registry.md`) is used **for developing** this repository.
- **Keep TRAMA Studio's runtime independent:** `resources/motor/`, `resources/skills/`, `server.mjs`, and `src/` implement TRAMA Studio's own AI orchestration, engine adapters (Claude Agent SDK, Codex, Antigravity ACP, Cursor), and Laboratorio patterns. Do **not** couple the application's runtime logic to Gentle AI, Engram, or ODD.

## Project Structure

- `src/` — React 19 + TypeScript + Tailwind UI (`tsconfig.json` has `strict: true`)
- `electron/` — Electron 45 main process (`electron/main.js`) and preload
- `server.mjs` — Express 5 local gateway (`http://localhost:4949`)
- `resources/motor/` — Production engine, AI adapters, sound, rendering, and Laboratorio
- `resources/skills/` — Video-style instructions consumed by TRAMA Studio's own runtime
- `resources/video-runtime/` — Remotion + Three.js render runtime
- `scripts/` — Python 3 and Node.js utilities (phonetic normalization, Whisper alignment, logos, cover injection, visual verification)
- `tests/` — `node:test` test suite (`*.test.mjs`)
- `docs/` — Architecture, identity, and verification docs (`PIPELINE.md` for the 11-step production pipeline)

## Commands

- **Typecheck & frontend build:** `npm run build` (`tsc && vite build`)
- **Run full test suite:** `node --test tests/*.test.mjs`
- **Run focused test:** `node --test tests/<name>.test.mjs`
- **Local gateway:** `npm run server`
- **Frontend dev server:** `npm run dev`
- **Package macOS app:** `npm run package:mac`

## Development Practices

- **Code exploration:** Use CodeGraph (`codegraph_explore` MCP or `codegraph` CLI) before broad filesystem searches. Run `codegraph sync -q .` after edits if using CLI queries.
- **Test-first:** For behavior changes in `server.mjs`, `resources/motor/`, or `scripts/`, write/run a failing `node:test` case first (RED), implement the fix (GREEN), then refactor.
- **Type safety:** Run `npm run build` after changes under `src/` to verify strict TypeScript compilation and Vite bundling.
- **Dependencies & runtime:** Node.js 22+, ESM (`"type": "module"` in `package.json`), FFmpeg/FFprobe on `PATH`, Python 3 for `scripts/`.
- **Git & commits:** Use Conventional Commits without `Co-Authored-By` or AI attribution. Preserve unrelated uncommitted changes in the working tree.
