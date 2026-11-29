// Actualizaciones de TRAMA Studio: avisa de versiones nuevas y las instala descargando solo lo que cambió
// (electron-updater compara por bloques con el .blockmap de cada release). Inyectable para poder probarlo sin Electron.
export const URL_RELEASES = 'https://github.com/josechkonn/trama-studio/releases/latest';

// macOS (app sin firma de Apple) y Linux fuera de AppImage no pueden reemplazarse a sí mismos: ahí el botón abre la descarga.
export function requiereDescargaManual(plataforma, appImage) {
  return plataforma === 'darwin' || (plataforma === 'linux' && !appImage);
}

function textoNotas(notas) {
  if (!notas) return '';
  if (typeof notas === 'string') return notas;
  return notas.map(n => n?.note || '').filter(Boolean).join('\n');
}

export function crearActualizador({ autoUpdater, enviar, abrirExterno, plataforma, empaquetado, appImage = false }) {
  const manual = requiereDescargaManual(plataforma, appImage);
  let version = '';
  let ultimaBusquedaManual = false;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', info => {
    version = info.version;
    enviar({ fase: 'disponible', version, notas: textoNotas(info.releaseNotes), manual });
  });
  autoUpdater.on('update-not-available', info => {
    if (ultimaBusquedaManual) enviar({ fase: 'al-dia', version: info?.version || '' });
  });
  autoUpdater.on('download-progress', p => enviar({ fase: 'descargando', version, porcentaje: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', info => enviar({ fase: 'lista', version: info?.version || version }));
  autoUpdater.on('error', e => { if (ultimaBusquedaManual) enviar({ fase: 'error', mensaje: String(e?.message || e) }); });

  return {
    async buscar(deUsuario = false) {
      if (!empaquetado) return;
      ultimaBusquedaManual = deUsuario;
      try { await autoUpdater.checkForUpdates(); }
      catch (e) { if (deUsuario) enviar({ fase: 'error', mensaje: String(e?.message || e) }); }
    },
    async descargar() {
      if (manual) { abrirExterno(URL_RELEASES); return; }
      ultimaBusquedaManual = true;
      try { await autoUpdater.downloadUpdate(); }
      catch (e) { enviar({ fase: 'error', mensaje: String(e?.message || e) }); }
    },
    // Silencioso (sin el asistente) y reabre la app al terminar.
    instalar() { autoUpdater.quitAndInstall(true, true); }
  };
}
