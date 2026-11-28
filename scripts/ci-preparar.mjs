#!/usr/bin/env node
// CI: give the runner the same tools the app prepares on first run, and export them for later steps:
//   - a complete ffmpeg (system or TRAMA's pinned download): TRAMA_FFMPEG_BIN / TRAMA_FFPROBE_BIN, and its folder
//     on PATH (the app does the same with prepararPath, so code that calls plain `ffmpeg` finds it);
//   - TRAMA's Python with the groups the test suite uses that have wheels on this OS: TRAMA_PYTHON_BIN.
// This also exercises the first-run installers on every OS.
import { appendFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { asegurarFfmpeg } from '../resources/motor/piezas.mjs';
import { asegurarPython, grupoDisponible } from '../resources/motor/python-piezas.mjs';
import { resolverBinario } from '../resources/motor/plataforma.mjs';

const exportar = (lineas, archivo = process.env.GITHUB_ENV) => { if (archivo) appendFileSync(archivo, lineas.join('\n') + '\n'); };

const ff = await asegurarFfmpeg({});
const ffmpeg = ff.ffmpeg;
const ffprobe = ff.ffprobe || resolverBinario('ffprobe');
console.log(`ffmpeg (${ff.origen}): ${ffmpeg}\nffprobe: ${ffprobe}`);
// The app sets PYTHONUTF8 at startup (exportarBinarios); tests launch Python directly, so CI sets it too.
exportar([`TRAMA_FFMPEG_BIN=${ffmpeg}`, `TRAMA_FFPROBE_BIN=${ffprobe}`, 'PYTHONUTF8=1']);
exportar([dirname(ffmpeg)], process.env.GITHUB_PATH);

const grupos = ['nucleo', 'voz', 'estilo'].filter((g) => grupoDisponible(g));
const py = await asegurarPython({ grupos });
console.log(`python (${py.origen}, ${grupos.join(', ')}): ${py.python}`);
exportar([`TRAMA_PYTHON_BIN=${py.python}`]);
