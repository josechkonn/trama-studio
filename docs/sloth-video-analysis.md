# Sloth 0.3.39: generación y editor de video

Investigación local del 3 de noviembre de 2026. Objetivo: conectar guion y voz ya existentes de FOCAL con una composición y un editor que reflejen el resultado real.

## Evidencia y alcance

Artefacto: `/Volumes/Externo/Applications/Sloth.app/Contents/Resources/app.asar`, versión 0.3.39; SHA-256 `1e55a3c2e1d628e8da0fceb770f48623b8bdd2592be03304fc670b71e922545b`.

REA: `ev_adbb9a11142c3671c87f85eb0d1ee455c9a39f2fabe365c9d0ae673b42eea9c2`, análisis estático seleccionado de package.json y main.cjs. Cobertura parcial; los límites semánticos impiden afirmar una reconstrucción completa.

Recursos distribuidos: `Sloth.app/Contents/Resources/sloth/server/index.mjs` y `server/motor-pagina.jsx`. REA del Player: `ev_b1d2d19ef8916e6fba46b6da499b38714f741f0343ca296b517667d2a9566135`, selección package.json y server/motor-pagina.jsx. Inventario íntegro pero análisis deliberadamente limitado a esos archivos. La lectura directa del servidor complementa el análisis. No se ejecutó Sloth ni se capturó una producción real de Sloth.

## Comportamiento establecido por el código distribuido

- `server/index.mjs:220–353`: el motor busca src/index.ts(x)/js(x) y dependencias instaladas en la carpeta del video. Compila el Player con esbuild y las dependencias del proyecto; intercepta registerRoot y Composition para descubrir la composición sin abrir Remotion Studio.
- `server/motor-pagina.jsx`: obtiene props, duración, fps y dimensiones de Composition y calculateMetadata. El mismo componente se reproduce con @remotion/player.
- El monitor controla play, pausa, seek, velocidad, silencio y bucle con postMessage. Recibe posición real, secuencias, audios y elementos inspeccionados. El timeline procede de las secuencias montadas de Remotion.
- `server/index.mjs:577–589`: asocia motor y archivos renderizados con la carpeta de la sesión; la configuración de la card establece las entradas y el video final. Detecta renders desactualizados respecto a entradas.
- El observador de archivos recompila cambios de src y actualiza recursos public; tiene caché y límite de motores. La lectura estática no prueba que una función determinada se ejecutara durante una sesión del usuario.

Interpretación: Sloth organiza proyectos de video como código y assets locales; su editor reproduce la composición. La vista del guion no constituye el montaje ni determina por sí sola el timeline. Para igualar el flujo de extremo a extremo hace falta seguir la generación del proyecto, ejecución del agente y exportación del estilo elegido.

## Fallos confirmados en FOCAL antes del cambio

- LiveMonitor dibujaba escenas del guion, ondas y pistas supuestas antes de disponer del montaje.
- generar_video_master.py aceptaba scenes y title sin aplicarlos al video: solo fondo oscuro y showwaves con FFmpeg.
- El backend anunciaba Whisper, compilación 3D, Remotion y portada inyectada sin ejecutar esas operaciones; inventaba tiempos de palabras.
- /api/render devolvía éxito y una ruta fija tras una espera.
- App.tsx marcaba entrega completa, tamaño 4.5 MB y sonoridad fijos. Los errores SSE podían quedar silenciados.

## Cambios aplicados en código

1. LiveMonitor reproduce únicamente videoUrl o audioLocucionUrl, sincronizado con eventos del medio. Sin medios muestra pendiente; errores visibles.
2. CompositionMonitor abre una carpeta de composición explícita vinculada al proyecto; recibe duración, posición y secuencias reales del Player. No añade escenas de ejemplo al proyecto.
3. resources/motor/servidor.mjs compila la composición usando sus dependencias, sirve recursos public y mantiene hasta seis previews en memoria. No instala dependencias ni genera contenido visual por su cuenta. Reabrir/Recargar recompila; aún no tiene observación automática de cambios.
4. El backend elimina eventos inventados; el render FFmpeg se identifica como vista de audio y no completa entrega. El renderer valida audio y streams reales y extrae una portada del resultado.
5. /api/render responde 501 hasta disponer de exportación final. La UI ya no publica la vista de audio como maestro ni la agrega a galería. Errores de producción se propagan.

## Validación

- TypeScript + build Vite.
- Sintaxis Node y Python.
- FFmpeg sobre audio de prueba real y rechazo de entrada sin audio.
- Prueba HTTP del motor: carpeta inválida rechazada, TSX real compilado, HTML y bundle servidos.
- Prueba de navegador de composición de dos segundos, independiente de Sloth. No es una producción completa de un proyecto del usuario.

## Pendiente para el flujo completo

- Crear carpeta por ID del proyecto y un manifiesto de composición con guion y voz aprobados.
- Encargar al agente el montaje visual usando la plantilla del estilo, assets existentes y sincronización medida; nunca tiempos inventados.
- Devolver la carpeta creada al proyecto automáticamente. Actualmente se abre de forma explícita.
- Edición persistente de objetos, cortes, capas, propiedades y deshacer. La integración actual es un monitor de composición con navegación por secuencias, no un editor completo.
- Exportar la misma Composition del preview; verificar salida con ffprobe y publicar metadatos medidos, asociados al ID.
- Actualización automática del preview, seguimiento de renders desactualizados y validación de un recorrido guion → voz → composición → edición → exportación con un proyecto real.

No se considera completado el generador/editor de video de extremo a extremo.
