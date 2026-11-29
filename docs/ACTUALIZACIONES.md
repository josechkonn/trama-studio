# Actualizaciones de TRAMA Studio

La app consulta GitHub Releases (`josechkonn/trama-studio`) al abrir y cada 6 h. Si hay versión nueva muestra un aviso con
botón; el usuario decide cuándo descargar.

- **Windows (NSIS) y Linux AppImage:** descarga diferencial (solo los bloques cambiados, vía `.blockmap`) y "Reiniciar y actualizar".
- **macOS (sin firma de Apple) y Linux `.deb`:** no pueden reemplazarse solos; el botón abre la página de descarga.
  Con certificado Developer ID + notarización, macOS pasaría a actualizarse en sitio.

## Publicar una versión

1. Sube `version` en `package.json` (semver) y haz commit.
2. `GH_TOKEN=<token con permiso repo> npx electron-builder --win nsis --publish always` (y `--mac`, `--linux` en su máquina).
   Esto crea el Release y sube instalador, `.blockmap` y `latest*.yml`; sin esos archivos no hay actualización.
3. Los datos del usuario (proyectos, piezas, modelos) viven fuera de la app y no se tocan al actualizar.

## Verificado (Windows 11 ARM64, VM `TRAMA-Prueba`)

1.1.0 → 1.1.1: aviso automático, descarga de 10 rangos (1.5 MB + 0.75 MB de blockmaps, frente a 372 MB),
instalación silenciosa y reapertura sola. La base del diferencial es `%LOCALAPPDATA%\trama-studio-updater\installer.exe`,
que deja el instalador NSIS; si falta, baja la versión completa (comportamiento correcto). El servidor de releases debe
responder `multipart/byteranges` (GitHub lo hace).
