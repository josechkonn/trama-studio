#!/usr/bin/env node
// CI: make sure this runner has a complete ffmpeg (the system one or TRAMA's pinned download) and export it
// as TRAMA_FFMPEG_BIN / TRAMA_FFPROBE_BIN for the following steps, so the test suite uses the same binaries
// the app would use. Also exercises the first-run installer on every OS.
import { appendFileSync } from 'node:fs';
import { asegurarFfmpeg } from '../resources/motor/piezas.mjs';
import { resolverBinario } from '../resources/motor/plataforma.mjs';

const r = await asegurarFfmpeg({});
const ffmpeg = r.ffmpeg;
const ffprobe = r.ffprobe || resolverBinario('ffprobe');
console.log(`ffmpeg (${r.origen}): ${ffmpeg}\nffprobe: ${ffprobe}`);
if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `TRAMA_FFMPEG_BIN=${ffmpeg}\nTRAMA_FFPROBE_BIN=${ffprobe}\n`);
