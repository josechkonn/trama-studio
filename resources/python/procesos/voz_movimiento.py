"""Mide nivel RMS de la voz en dBFS por ventana y devuelve muestras suavizadas en JSON."""
import array, json, math, os, shutil, subprocess, sys

def resolver_ffmpeg():
    rutas_comunes = ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin', '/usr/bin']
    path_env = os.environ.get('PATH', '')
    for r in rutas_comunes:
        if os.path.isdir(r) and r not in path_env:
            path_env = f"{r}:{path_env}"
    os.environ['PATH'] = path_env

    hallado = shutil.which('ffmpeg')
    if hallado:
        return hallado

    for candidato in [
        '/opt/homebrew/bin/ffmpeg',
        '/usr/local/bin/ffmpeg',
        '/opt/local/bin/ffmpeg',
        '/usr/bin/ffmpeg'
    ]:
        if os.path.isfile(candidato) and os.access(candidato, os.X_OK):
            return candidato

    runtime = os.environ.get('TRAMA_VIDEO_RUNTIME', '')
    posibles_remotion = [
        *([os.path.join(runtime, 'node_modules', '@remotion', f'compositor-{c}', 'ffmpeg') for c in ('darwin-arm64', 'darwin-x64', 'linux-x64-gnu', 'linux-arm64-gnu')] if runtime else []),
        os.path.expanduser('~/Library/Application Support/TRAMA Studio/video-runtime/node_modules/@remotion/compositor-darwin-arm64/ffmpeg'),
        os.path.expanduser('~/Library/Application Support/TRAMA Studio/video-runtime/node_modules/@remotion/compositor-darwin-x64/ffmpeg'),
    ]
    for candidato in posibles_remotion:
        if os.path.isfile(candidato) and os.access(candidato, os.X_OK):
            return candidato

    return 'ffmpeg'

def medir(path: str, fps: int = 30, ventana: float = 0.04):
    sr = 16000
    ffmpeg_bin = resolver_ffmpeg()
    pcm = subprocess.check_output([ffmpeg_bin,'-v','error','-i',path,'-ac','1','-ar',str(sr),'-f','f32le','pipe:1'])
    
    # Decodificar muestras PCM float32 sin dependencias externas (sin requerir numpy)
    mono = array.array('f')
    mono.frombytes(pcm)
    
    n = max(1, round(sr * ventana))
    paso = max(1, round(sr / fps))
    out = []
    mono_len = len(mono)
    for start in range(0, mono_len, paso):
        chunk = mono[start:start+n]
        if chunk:
            s = sum(x * x for x in chunk)
            rms = math.sqrt(s / len(chunk))
        else:
            rms = 0.0
        db = 20 * math.log10(max(rms, 1e-6))
        # Puerta de silencio a -48 dBFS; compresión suave para evitar que gritos causen saltos.
        nivel = max(0.0, min(1.0, (db + 48) / 36))
        out.append({'dbfs': round(db, 2), 'level': round(nivel, 4)})
    return out

if __name__ == '__main__':
    print(json.dumps(medir(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 30), separators=(',', ':')))
