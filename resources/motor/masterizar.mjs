// Final loudness of a voice or a mix: a 48 kHz, 24 bit stereo WAV at the requested LUFS and under the true peak.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ffmpeg, herramienta, sonoridad } from './ffmpeg.mjs';

const AYUDA = `
Deja un audio a la sonoridad pedida.

  node masterizar.mjs <entrada> <salida.wav> [--lufs -16] [--pico -1.5] [--tempo 1]

La entrada puede ser un audio o un video. La salida es WAV estéreo de 48 kHz y 24 bits.
`;

const VUELTAS = 7;
const cifras = ({ lufs, pico }) => `${lufs.toFixed(1)} LUFS, pico ${pico.toFixed(1)} dBTP`;
const amplitud = (db) => Math.min(1, Math.max(0.07, 10 ** (db / 20))).toFixed(5);

await herramienta({ ayuda: AYUDA, minimo: 2, valores: ['lufs', 'pico', 'tempo'] }, async ([de, a], o) => {
  const entrada = resolve(de), salida = resolve(a);
  const meta = Number(o.lufs ?? -16), techo = Number(o.pico ?? -1.5), tempo = Number(o.tempo ?? 1);
  const antes = sonoridad(entrada);
  if (antes.lufs === -Infinity) throw new Error('El audio está en silencio: no hay nada que ajustar.');

  const carpeta = mkdtempSync(join(tmpdir(), 'trama-master-'));
  try {
    const prueba = join(carpeta, 'master.wav');
    // Each round applies a gain and a ceiling to the original, measures the result and corrects both.
    // The limiter works at four times the rate, where the peaks between samples are visible.
    const ajuste = { subir: meta - antes.lufs, tope: techo - 0.3 };
    let queda;
    for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
      const cadena = ['highpass=f=30', ...(tempo === 1 ? [] : [`atempo=${tempo}`]), `volume=${ajuste.subir.toFixed(3)}dB`,
        'aresample=192000', `alimiter=level=disabled:attack=1:release=60:limit=${amplitud(ajuste.tope)}`, 'aresample=48000'];
      ffmpeg(['-v', 'error', '-i', entrada, '-map', '0:a:0', '-af', cadena.join(','), '-ac', '2', '-c:a', 'pcm_s24le', prueba]);
      queda = sonoridad(prueba);
      const exceso = queda.pico - techo;
      if (exceso <= 0 && Math.abs(queda.lufs - meta) <= 0.2) break;
      ajuste.subir += meta - queda.lufs;
      if (exceso > 0) ajuste.tope -= exceso + 0.1;
    }
    // Copied over and not renamed: Windows refuses to replace a file that the player has open.
    copyFileSync(prueba, salida);
    console.log(`${salida}\nantes ${cifras(antes)} → ahora ${cifras(queda)}`);
    if (Math.abs(queda.lufs - meta) > 0.5 || queda.pico > techo + 0.05) throw new Error(`No llegó a ${meta} LUFS con el pico bajo ${techo} dBTP: la mezcla tiene demasiada diferencia entre lo suave y lo fuerte.`);
  } finally { rmSync(carpeta, { recursive: true, force: true }); }
});
