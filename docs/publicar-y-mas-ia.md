# Publicar, usar otras IA y ver el consumo

## Publicar en TikTok

En **Entrega → Publicar en TikTok**:

1. Escribe el texto, o pulsa **Escribir con IA**.
2. Pulsa **Preparar**. TRAMA abre TikTok en Chrome con tu sesión, carga el video y pone el texto.
3. Revisa la publicación en esa ventana y publícala tú. TRAMA nunca pulsa ese botón.

La primera vez, inicia sesión en la ventana que se abre y vuelve a pulsar **Preparar**. Cada cuenta del Modo Creador tiene su propio navegador, así que sus sesiones no se mezclan.

**Agendar** guarda la fecha y la hora. Al llegar, TRAMA te avisa y lo deja preparado con un clic; si la app estaba cerrada, te avisa al abrirla. YouTube sí programa y publica por su cuenta, porque su servicio oficial lo permite.

Si TikTok cambia su página y TRAMA no reconoce un paso, se detiene y te dice cómo terminar.

Instagram está apagado: falta comprobarlo con una cuenta real, porque su inicio de sesión repite la comprobación «No soy un robot». Para probarlo en desarrollo, compila con `VITE_FF_INSTAGRAM=1`.

## Más IA

En **Opciones → Más IA** puedes conectar OpenRouter, DeepSeek, Kimi y GLM con tu clave, u Ollama y LM Studio si tienen un modelo en tu computadora. Los modelos que marques salen en el selector junto a los demás.

- La clave se guarda en `data/proveedores-ia.json`, solo legible por tu usuario, y no vuelve a mostrarse.
- Tu sesión de Claude no se usa ni se modifica.
- El modelo debe saber usar herramientas y admitir al menos 64 000 tokens de contexto.

Todos se conectan por su dirección compatible con Claude, con el mismo motor (`resources/motor/proveedores-ia.mjs`).

## Consumo

Entrega muestra el tiempo, los tokens y el costo de la IA en cada video. El costo es a precio de API: con una suscripción no se cobra aparte. Si una IA no informa una cifra, aparece «Sin datos» o «Al menos».
