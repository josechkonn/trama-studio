# Codex / ChatGPT en TRAMA Studio

La integración usa `codex app-server` por stdio, con el protocolo oficial de OpenAI:
https://learn.chatgpt.com/docs/app-server

## Uso

1. Inicia la versión actualizada de TRAMA (reinicia el backend si estaba abierto).
2. Abre **Opciones → Codex / ChatGPT** y actualiza la cuenta. TRAMA detecta la sesión local existente de Codex.
3. Si falta la sesión, pulsa **Iniciar sesión con ChatGPT** y abre el enlace de acceso. Cambiar de cuenta modifica también la sesión local de Codex.
4. Selecciona uno de los modelos del catálogo. También aparecen en el selector del estudio, con los niveles de razonamiento informados por cada modelo.
5. Genera el guion o prepara la composición visual. Ambos envían el modelo seleccionado al proveedor correspondiente.

Se necesita el ejecutable oficial de Codex en PATH o dentro de Codex.app/ChatGPT.app. En Windows también se encuentra el que instala npm (`npm install -g @openai/codex`), aunque en PATH solo quede `codex.cmd`. Si no se detecta, establece `TRAMA_CODEX_BIN` con su ruta antes de iniciar TRAMA. El ejecutable no se distribuye dentro de TRAMA.

## Cuenta y consumo

- `account/read` informa el plan actual; no se permite escoger un plan ficticio desde TRAMA.
- `model/list` devuelve el catálogo y niveles de razonamiento. OpenAI puede restringir el acceso al ejecutar una solicitud: figurar en el catálogo no garantiza capacidad inmediata.
- `account/rateLimits/read` informa porcentajes usados, ventanas y fechas de reinicio. Si falla, el consumo se muestra como desconocido, nunca como cero o ilimitado.
- Los tokens de cada sesión vienen de `thread/tokenUsage/updated`. No se convierten en un precio estimado ni en porcentajes de cuota.
- Las sesiones con API key no se usan en esta integración del plan de ChatGPT. No se leen ni copian tokens desde archivos de credenciales; la autenticación la gestiona Codex.
- Un error de Codex no cambia silenciosamente la generación a Gemini.

El adaptador transmite texto, resúmenes de razonamiento, operaciones, contexto y tokens al formato de eventos de TRAMA. Admite correcciones (`turn/steer`) y cancelación (`turn/interrupt`). Ejecuta herramientas con sandbox `workspace-write`, sin conceder automáticamente permisos adicionales. No hay un diálogo de aprobaciones integrado; una tarea que requiera permisos fuera del sandbox debe ajustarse o ejecutarse desde Codex directamente.

## Validación

- `node --test tests/codex-engine.test.mjs`: catálogo paginado, cuenta, razonamiento, streaming, aislamiento, consumo, errores, cancelación, correcciones y transporte stdio.
- `npm run build`: TypeScript y compilación de producción.
- Verificación local: sesión ChatGPT Plus, ocho modelos y límites obtenidos del servidor oficial; sin ejecutar inferencia.
- Verificación de interfaz con datos simulados: cuenta desconectada/conectada, plan, medidor, selección y persistencia del modelo.

Para actualizar la aplicación empaquetada de macOS, ejecuta `npm run package:mac`; compilar el frontend no reemplaza una copia de TRAMA ya instalada.
