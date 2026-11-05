# Verificación del flujo de producción

La producción usa el guion y la locución aprobados. La investigación nueva se guarda en `research-projects/<hash del ID>`; el resultado estructurado conserva `researchPath`. Las entradas se copian al proyecto de video con hashes SHA-256. No se debe resolver un episodio escogiendo el primer directorio o usando `activeProject` como sustituto.

`produccion.mjs` conserva los medios, poses, dirección visual y modelos de las escenas. Transcribe el audio sin acelerarlo ni sustituirlo. Si hay transcripción y no coincide suficientemente con el guion, detiene la preparación. Si el transcriptor no está disponible, registra explícitamente que los cortes son estimados.

Para las escenas 3D, `autor-visual.mjs` pide al motor Antigravity existente que construya `src/Escenarios.tsx` y `plan-visual.json` desde las entradas del episodio. La composición, la voz y el guion son entradas protegidas. Se comprueba la cobertura del plan y la compilación; un fallo deja la producción incompleta y no permite reutilizarla como lista.

`world.tsx` usa ThreeCanvas, React Three Fiber y Three.js. Ajusta la cámara desde Box3 y verifica las ocho esquinas proyectadas antes de dibujar cada fotograma. El servidor obtiene evidencia de WebGL y geometría en tres fotogramas por escena antes de exportar. El render usa Remotion, codifica los fotogramas, integra el audio, masteriza y ejecuta la auditoría técnica. Los errores técnicos impiden publicar el resultado. La métrica heurística de movimiento se conserva como diagnóstico, no como garantía de calidad editorial.

Cada exportación conserva el MP4, portada, hoja de contactos, `geometry.json`, manifest y fuentes de la composición.

## Comprobaciones locales

- `node --test tests/video-production.test.mjs`
- `FOCAL_NO_LISTEN=1 node --test tests/*.test.mjs`
- `npm run build`
- `node scratch/verify-real-render.mjs` crea un video sintético de tres segundos con dos racks reutilizados de la biblioteca modelos-3d. No llama a un servicio de IA.

El render sintético confirmó Chromium ANGLE Metal sobre Apple M3, 1920×1080, 30 fps, H.264 High, AAC estéreo y −16 LUFS. Es una prueba del motor, no una validación de la autoría de un episodio completo. La prueba con los datos guardados del usuario y Antigravity quedó pendiente de autorización por la revisión automática de envío de datos.

## Actualización de la app

Instalar el runtime con `npm run video:setup` e iniciar el backend actualizado. Las composiciones anteriores necesitan «Actualizar desde guion y voz»: una composición vieja no contiene la nueva autoría ni la evidencia de geometría. Los videos ya exportados se conservan.
