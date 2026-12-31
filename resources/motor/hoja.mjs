// Contact sheet: frames of a video, or images of a folder, in one picture with the time written on each.
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse, resolve } from 'node:path';
import { ffmpeg, ffmpegAsync, herramienta, pista, probar } from './ffmpeg.mjs';

const AYUDA = `
Hoja de contactos de un video o de unas imágenes.

  node hoja.mjs <video> <hoja.png> [--n 16 | --cada <segundos> | --t 1,2.5,4] [--desde s] [--hasta s]
  node hoja.mjs <carpeta o imágenes...> <hoja.png>

  --columnas <n>         6 en vertical y 4 en horizontal si no se dice
  --ancho <px>           ancho de cada cuadro (360)
  --rotulos "a|b|c"      texto que acompaña al tiempo de cada cuadro
  --recorte x,y,an,al    solo esa parte de la imagen, en píxeles del original
  --zonas                marca lo que tapan los botones de TikTok y Shorts, o el margen del 5 % en horizontal
`;

const IMAGEN = /\.(png|jpe?g|webp)$/i;
const VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i;
const A_LA_VEZ = 4;
const HUECO = 4;

const LETRAS = [
  '/System/Library/Fonts/Supplemental/Arial.ttf', 'C:/Windows/Fonts/arial.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
];

/** Seconds to look at. By number they fall in the middle of equal stretches, so neither end is over-represented. */
export function momentos({ t, cada, n = 16, desde = 0, hasta = Infinity }, duracion) {
  if (t) return String(t).split(',').map(Number);
  const fin = Math.min(duracion, Number(hasta)), inicio = Number(desde);
  const paso = cada ? Number(cada) : (fin - inicio) / Number(n);
  if (!(paso > 0)) throw new Error('No hay tramo de video que mirar con esas opciones.');
  const cuantos = cada ? Math.ceil((fin - inicio) / paso - 1e-6) : Number(n);
  return Array.from({ length: cuantos }, (_, i) => inicio + (cada ? i : i + 0.5) * paso);
}

/** Filter that tints the parts of the picture covered by the apps where it will be watched. */
function filtroZonas(vertical) {
  if (!vertical) return ['drawbox=x=iw*0.05:y=ih*0.05:w=iw*0.9:h=ih*0.9:color=yellow@0.9:t=4'];
  // x, y, width and height as a share of a 1080x1920 screen: header, caption, side buttons and left margin.
  return [[0, 0, 1, 220 / 1920], [0, 1440 / 1920, 1, 480 / 1920], [920 / 1080, 0, 160 / 1080, 1], [0, 0, 80 / 1080, 1]]
    .map(([x, y, an, al]) => `drawbox=x=iw*${x.toFixed(4)}:y=ih*${y.toFixed(4)}:w=iw*${an.toFixed(4)}:h=ih*${al.toFixed(4)}:color=red@0.28:t=fill`);
}

/** Black strip with the label. An FFmpeg built without text support leaves only the strip. */
function filtroRotulo(texto, tamano, conTexto) {
  const franja = `drawbox=x=0:y=0:w=iw:h=${tamano + 10}:color=black@0.85:t=fill`;
  const letra = LETRAS.find((f) => existsSync(f));
  if (!conTexto || !letra) return [franja];
  const limpio = texto.replace(/['’]/g, '’').replace(/[\\:%,;[\]]/g, (c) => `\\${c === '\\' ? '\\\\\\' : c}`);
  return [franja, `drawtext=fontfile='${letra.replace(':', '\\:')}':text='${limpio}':expansion=none:x=6:y=5:fontsize=${tamano}:fontcolor=yellow`];
}

const sabeEscribir = () => {
  try { ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'color=s=16x16', '-frames:v', '1', '-vf', 'drawtext=text=a', '-f', 'null', '-']); return true; } catch { return false; }
};

function reunir(entradas, o) {
  const notas = o.rotulos ? o.rotulos.split('|') : [];
  const conNota = (texto, i) => [texto, notas[i]].filter(Boolean).join(' ');
  if (entradas.length === 1 && VIDEO.test(entradas[0]) && statSync(entradas[0]).isFile()) {
    const info = probar(entradas[0]);
    return { medida: pista(info, 'video'), cuadros: momentos(o, Number(info.format.duration)).map((t, i) => ({ archivo: entradas[0], t, texto: conNota(`${t.toFixed(2)} s`, i) })) };
  }
  const archivos = entradas.flatMap((e) => (statSync(e).isDirectory() ? readdirSync(e).filter((f) => IMAGEN.test(f)).sort().map((f) => join(e, f)) : [e]));
  if (!archivos.length) throw new Error('No hay imágenes que poner en la hoja.');
  return { medida: pista(probar(archivos[0]), 'video'), cuadros: archivos.map((archivo, i) => ({ archivo, texto: conNota(parse(archivo).name, i) })) };
}

await herramienta({ ayuda: AYUDA, minimo: 2, valores: ['n', 'cada', 't', 'desde', 'hasta', 'columnas', 'ancho', 'rotulos', 'recorte'], marcas: ['zonas'] }, async (rutas, o) => {
  const salida = resolve(rutas.at(-1));
  const { medida, cuadros } = reunir(rutas.slice(0, -1).map((r) => resolve(r)), o);
  let { width: anchoReal, height: altoReal } = medida;
  const filtros = o.zonas ? filtroZonas(altoReal > anchoReal) : [];
  if (o.recorte) {
    const [x, y, an, al] = o.recorte.split(',').map(Number);
    filtros.push(`crop=${an}:${al}:${x}:${y}`);
    [anchoReal, altoReal] = [an, al];
  }
  const ancho = Number(o.ancho ?? 360), alto = 2 * Math.round((ancho * altoReal) / anchoReal / 2);
  const columnas = Number(o.columnas ?? (altoReal > anchoReal ? 6 : 4)), filas = Math.ceil(cuadros.length / columnas);
  filtros.push(`scale=${ancho}:${alto}:force_original_aspect_ratio=decrease`, `pad=${ancho}:${alto}:-1:-1`, 'setsar=1');
  const tamano = Math.max(14, Math.round(ancho / 20)), conTexto = sabeEscribir();

  const temporal = mkdtempSync(join(tmpdir(), 'trama-hoja-'));
  try {
    const pendientes = [...cuadros.entries()];
    const trabajador = async () => {
      for (let turno = pendientes.shift(); turno; turno = pendientes.shift()) {
        const [i, c] = turno;
        await ffmpegAsync(['-v', 'error', ...(c.t === undefined ? [] : ['-ss', String(c.t)]), '-i', c.archivo, '-frames:v', '1', '-update', '1',
          '-vf', [...filtros, ...filtroRotulo(c.texto, tamano, conTexto)].join(','), join(temporal, `${i + 1}.png`)]);
      }
    };
    await Promise.all(Array.from({ length: A_LA_VEZ }, trabajador));
    ffmpeg(['-v', 'error', '-start_number', '1', '-i', join(temporal, '%d.png'), '-vf', `tile=${columnas}x${filas}:padding=${HUECO}`, '-frames:v', '1', '-update', '1', salida]);
  } finally { rmSync(temporal, { recursive: true, force: true }); }
  console.log(`${salida} · ${cuadros.length} cuadros en ${columnas}×${filas}`);
});
