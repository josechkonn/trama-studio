# Motor cinematográfico

Referencia analizada: snapgram.io_lm6v5znggx7q.mp4 (90 s). Alterna planos generales y detalles, despieces y cambios de estado, desplazamiento entre componentes y planos con profundidad. El movimiento explica la narración; no se reduce a una oscilación constante de escala.

El motor ofrece push-in, pull-out, truck, orbit y rise. Divide cada escena en movimientos de hasta cuatro segundos y suaviza las uniones. La IA de autoría visual puede proponer tipos en camera-plan.json, con una entrada por scene.id y un array moves. Un plan inválido se normaliza; no se permite invertir dos dollies consecutivos ni repetir un movimiento sin desplazamiento visible.

La cámara se encuadra respecto al modelo en frame 0 (una referencia invisible); esto elimina la dependencia entre distancia de cámara y variación del tamaño animado. La proyección se comprueba sobre el modelo visible en el cuadro actual. El movimiento no depende del orden de renderizado.

Verificación:
- camera-audit.json valida cantidad de movimientos, continuidad y amplitud del plan.
- movement.json mide el cambio de escala o desplazamiento del volumen focal proyectado en los cuadros de auditoría del render. Exige tres cuadros distintos y al menos 4% de variación de tamaño o 0,035 de desplazamiento en coordenadas normalizadas de pantalla. Un fallo detiene la publicación.
- `node scripts/comprobar-movimiento.mjs /ruta/manifest.json` permite revisar el plan sin renderizar.
- `node --test tests/cinematografia.test.mjs tests/tile-audit.test.mjs` ejecuta las regresiones.

Límites: las muestras no sustituyen una revisión temporal del video completo. La comprobación geométrica mide el volumen focal, no flujo óptico ni movimiento individual de cada pieza; la IA recibe instrucciones para animar piezas y disponer profundidad, pero esta parte aún requiere revisión visual. La referencia invisible duplica el árbol de objetos de la escena, con coste de memoria. Los cambios se aplican a composiciones nuevas o regeneradas y requieren actualizar la aplicación instalada.

Validación local: tres cuadros de la escena 3 del proyecto de satélites renderizados con Chrome/ANGLE y el motor nuevo. Cambio de escala del volumen proyectado: aproximadamente 27%; desplazamiento: 0,103 normalizado. Cinco pruebas automatizadas aprobadas. No se generó un episodio completo nuevo.
