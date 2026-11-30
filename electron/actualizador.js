// Actualizaciones de TRAMA Studio: avisa de versiones nuevas y las instala descargando solo lo que cambió
// (electron-updater compara por bloques con el .blockmap de cada release), con respaldo directo a GitHub Releases
// para que funcione en Windows, macOS y Linux aunque falte latest*.yml o el build no esté firmado.
export const URL_RELEASES = 'https://github.com/josechkonn/trama-studio/releases/latest';
export const API_ULTIMO_RELEASE = 'https://api.github.com/repos/josechkonn/trama-studio/releases/latest';

// macOS (app sin firma de Apple) y Linux fuera de AppImage no pueden reemplazarse a sí mismos: ahí el botón abre la descarga.
export function requiereDescargaManual(plataforma, appImage) {
  return plataforma === 'darwin' || (plataforma === 'linux' && !appImage);
}

export function etiquetaPlataforma(plataforma, arch = process.arch, appImage = false) {
  if (plataforma === 'darwin') return arch === 'arm64' ? 'macOS (Apple Silicon)' : 'macOS (Intel)';
  if (plataforma === 'win32') return 'Windows';
  if (plataforma === 'linux') return appImage ? 'Linux (AppImage)' : 'Linux (.deb)';
  return 'tu equipo';
}

export function esVersionMayor(remota, actual) {
  const a = String(remota || '').replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0);
  const b = String(actual || '').replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

/** Elige el enlace directo del instalador exacto para este sistema y arquitectura. */
export function elegirEnlaceDescarga(assets = [], { plataforma, arch = process.arch, appImage = false, htmlUrl = URL_RELEASES } = {}) {
  const lista = Array.isArray(assets) ? assets : [];
  const buscar = (re) => lista.find(a => re.test(String(a?.name || '')) && a?.browser_download_url)?.browser_download_url;

  if (plataforma === 'darwin') {
    if (arch === 'arm64') return buscar(/mac-arm64\.dmg$/i) || buscar(/\.dmg$/i) || htmlUrl || URL_RELEASES;
    return buscar(/mac-x64\.dmg$/i) || buscar(/\.dmg$/i) || htmlUrl || URL_RELEASES;
  }
  if (plataforma === 'win32') {
    if (arch === 'arm64') return buscar(/win-arm64\.exe$/i) || buscar(/win-x64\.exe$/i) || buscar(/\.exe$/i) || htmlUrl || URL_RELEASES;
    return buscar(/win-x64\.exe$/i) || buscar(/\.exe$/i) || htmlUrl || URL_RELEASES;
  }
  if (plataforma === 'linux') {
    if (appImage) return buscar(/\.AppImage$/i) || buscar(/\.deb$/i) || htmlUrl || URL_RELEASES;
    return buscar(/\.deb$/i) || buscar(/\.AppImage$/i) || htmlUrl || URL_RELEASES;
  }
  return htmlUrl || URL_RELEASES;
}

function textoNotas(notas) {
  if (!notas) return '';
  if (typeof notas === 'string') return notas;
  return notas.map(n => n?.note || '').filter(Boolean).join('\n');
}

export function crearActualizador({
  autoUpdater,
  enviar,
  abrirExterno,
  plataforma,
  arch = process.arch,
  versionActual = '',
  empaquetado,
  appImage = false,
  fetchImpl = globalThis.fetch
}) {
  const manualBase = requiereDescargaManual(plataforma, appImage);
  const etiqueta = etiquetaPlataforma(plataforma, arch, appImage);
  let version = '';
  let manualActivo = manualBase;
  let urlDescarga = URL_RELEASES;
  let ultimaBusquedaManual = false;
  let eventoRecibido = false;
  let descargada = false;
  let instalacionLanzada = false;
  // On Windows electron-updater installs on quit with a silent NSIS run (/S): nothing on screen for minutes while
  // Defender scans every file. TRAMA launches the installer itself instead, with its progress bar (alCerrar).
  const instalarVisible = plataforma === 'win32';

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = !instalarVisible;

  autoUpdater.on('update-available', info => {
    eventoRecibido = true;
    version = info.version;
    manualActivo = manualBase;
    urlDescarga = URL_RELEASES;
    enviar({
      fase: 'disponible',
      version,
      notas: textoNotas(info.releaseNotes),
      manual: manualActivo,
      urlDescarga,
      etiquetaPlataforma: etiqueta
    });
  });
  autoUpdater.on('update-not-available', info => {
    eventoRecibido = true;
    if (ultimaBusquedaManual) enviar({ fase: 'al-dia', version: info?.version || versionActual });
  });
  autoUpdater.on('download-progress', p => enviar({ fase: 'descargando', version, porcentaje: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', info => {
    descargada = true;
    if (info?.version) version = info.version;
    enviar({ fase: 'lista', version: info?.version || version });
  });
  autoUpdater.on('error', err => {
    // El manejo de errores y respaldo con GitHub Releases vive en buscar()/descargar(). Si falla al abrir el
    // instalador, el aviso vuelve a «lista» con el motivo y cerrar la app puede intentarlo de nuevo.
    if (instalacionLanzada && descargada) {
      instalacionLanzada = false;
      enviar({ fase: 'lista', version, error: `No se pudo abrir el instalador: ${String(err?.message || err)}` });
    }
  });

  async function comprobarPorGithub(deUsuario) {
    if (typeof fetchImpl !== 'function' || !versionActual) return false;
    const res = await fetchImpl(API_ULTIMO_RELEASE, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'TRAMA-Studio'
      }
    });
    if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
    const rel = await res.json();
    const remota = String(rel?.tag_name || rel?.name || '').replace(/^v/i, '').trim();
    if (!remota) return false;

    if (esVersionMayor(remota, versionActual)) {
      version = remota;
      manualActivo = true;
      urlDescarga = elegirEnlaceDescarga(rel.assets, {
        plataforma,
        arch,
        appImage,
        htmlUrl: rel.html_url || URL_RELEASES
      });
      enviar({
        fase: 'disponible',
        version,
        notas: textoNotas(rel.body),
        manual: true,
        urlDescarga,
        etiquetaPlataforma: etiqueta
      });
      return true;
    }

    if (deUsuario) {
      enviar({ fase: 'al-dia', version: versionActual });
    }
    return true;
  }

  return {
    async buscar(deUsuario = false) {
      if (!empaquetado) return;
      ultimaBusquedaManual = deUsuario;
      eventoRecibido = false;

      // Si esta plataforma siempre requiere descarga manual, consultamos GitHub Releases directo
      // para obtener el enlace exacto del instalador de este equipo sin depender de latest*.yml.
      if (manualBase && versionActual && typeof fetchImpl === 'function') {
        try {
          await comprobarPorGithub(deUsuario);
          return;
        } catch (e) {
          if (deUsuario) enviar({ fase: 'error', mensaje: String(e?.message || e) });
          return;
        }
      }

      try {
        await autoUpdater.checkForUpdates();
        if (eventoRecibido) return;
      } catch (errAuto) {
        // Respaldo: si falta latest*.yml (o falla electron-updater), consultamos GitHub Releases directo.
        try {
          const ok = await comprobarPorGithub(deUsuario);
          if (ok) return;
        } catch {}
        if (deUsuario) enviar({ fase: 'error', mensaje: String(errAuto?.message || errAuto) });
      }
    },
    async descargar() {
      if (manualActivo) {
        abrirExterno(urlDescarga || URL_RELEASES);
        return;
      }
      ultimaBusquedaManual = true;
      try {
        await autoUpdater.downloadUpdate();
      } catch (e) {
        enviar({ fase: 'error', mensaje: String(e?.message || e) });
      }
    },
    abrirDescarga() {
      abrirExterno(urlDescarga || URL_RELEASES);
    },
    // Windows: the installer window shows its progress bar (update pages are skipped) and reopens the app at the
    // end (build/installer.nsh). Elsewhere the update is applied silently and the app reopens.
    instalar() {
      instalacionLanzada = true;
      enviar({ fase: 'instalando', version });
      autoUpdater.quitAndInstall(!instalarVisible, true);
    },
    // Closing the app with an update ready ("Al cerrar"): on Windows, a visible install that does not reopen the app.
    alCerrar() {
      if (!instalarVisible || !descargada || instalacionLanzada) return;
      instalacionLanzada = true;
      autoUpdater.install(false, false);
    }
  };
}
