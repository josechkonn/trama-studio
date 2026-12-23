# Verificación del flujo de producción

La producción usa el guion y la locución aprobados. La investigación nueva se guarda en `research-projects/<hash del ID>`; el resultado estructurado conserva `researchPath`. Las entradas se copian al proyecto de video con hashes SHA-256. No se debe resolver un episodio escogiendo el primer directorio o usando `activeProject` como sustituto.

`produccion.mjs` conserva los medios, poses, dirección visual y modelos de las escenas. Transcribe el audio sin acelerarlo ni sustituirlo. Si hay transcripción y no coincide suficientemente con el guion, detiene la preparación. Si el transcriptor no está disponible, registra explícitamente que los cortes son estimados.

Para las escenas 3D, `autor-visual.mjs` pide al motor Antigravity existente que construya `src/Escenarios.tsx` y `plan-visual.json` desde las entradas del episodio. La composición, la voz y el guion son entradas protegidas. Se comprueba la cobertura del plan y la compilación; un fallo deja la producción incompleta y no permite reutilizarla como lista.

`world.tsx` usa ThreeCanvas, React Three Fiber y Three.js. Ajusta la cámara desde Box3 y verifica las ocho esquinas proyectadas antes de dibujar cada fotograma. El servidor obtiene evidencia de WebGL y geometría en tres fotogramas por escena antes de exportar. El render usa Remotion, codifica los fotogramas, integra el audio, masteriza y ejecuta la auditoría técnica. Los errores técnicos impiden publicar el resultado. La métrica heurística de movimiento se conserva como diagnóstico, no como garantía de calidad editorial.

Cada exportación conserva el MP4, portada, hoja de contactos, `geometry.json`, manifest y fuentes de la composición.

## Comprobaciones locales

- `node --test tests/video-production.test.mjs`
- `TRAMA_NO_LISTEN=1 node --test tests/*.test.mjs`
- `npm run build`
- `node scratch/verify-real-render.mjs` crea un video sintético de tres segundos con dos racks reutilizados de la biblioteca modelos-3d. No llama a un servicio de IA.

El render sintético confirmó Chromium ANGLE Metal sobre Apple M3, 1920×1080, 30 fps, H.264 High, AAC estéreo y −16 LUFS. Es una prueba del motor, no una validación de la autoría de un episodio completo. La prueba con los datos guardados del usuario y Antigravity quedó pendiente de autorización por la revisión automática de envío de datos.

## Actualización de la app

Instalar el runtime con `npm run video:setup` e iniciar el backend actualizado. Las composiciones anteriores necesitan «Actualizar desde guion y voz»: una composición vieja no contiene la nueva autoría ni la evidencia de geometría. Los videos ya exportados se conservan.

## Edición y control de planos digitales

En un montaje entregado, el editor recibe los momentos de cada escena digital estructurada en `material/edicion-pedido.json`. Puede devolver, por ejemplo, `{"digitales":[{"numero":7,"sinMarcas":true,"contraste":true,"sostener":[2]}]}`. Los ajustes se conservan por plano en `material/montaje.json`, sin reescribir la escena base. También se conservan, junto con el final pedido (`fin`), cuando el director vuelve a elegir los tramos, falla o se cancela. Si la escena ya no admite edición, el ajuste se quita y el montaje lo avisa. El `t` de cada momento es su segundo dentro del plano entregado: en el video se ve en `inicio` + `t`. La composición libre en HTML no admite estos controles.

- `sinMarcas` oculta los trazos y las guías. El contraste refuerza el contorno de la letra sin apagar el video que hay detrás. Un clip con `gris` o `duotono` conserva su tratamiento; uno con `oscuro` se ve claro y en color, porque ese tratamiento solo servía para que se leyera el texto.
- `sostener` enumera los momentos desde 1. Muestra el texto completo desde el inicio de cada momento hasta el siguiente, sin mover el corte ni la voz.
- `{"numero":7,"original":true}` recupera el diseño y ritmo de la escena base de ese plano, no una versión histórica del archivo.

Antes de copiar el resultado a `out/video.mp4`, se cuentan los fotogramas de cada tramo codificado y se decodifica el video final. Una desviación de más de un fotograma por plano, acumulada o final, impide la entrega. Los cambios bruscos de imagen a más de dos fotogramas de los límites del plano generan avisos con el segundo y número de plano. Son indicios, no una prueba de corte: también pueden deberse a una animación o un destello.
