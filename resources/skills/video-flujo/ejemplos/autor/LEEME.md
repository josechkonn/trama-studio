# Ejemplo: escenas de autor

Seis escenas de autor (`lienzo`) renderizadas con el motor de Flujo, en vertical. Mira `escenas.png` (tres cuadros por
escena) y lee los componentes de `flujo/componentes/`: enseñan **cómo se construye** un lienzo de calidad (luz,
tipografía, composición, anclaje a la voz, movimiento continuo), no un look a copiar.

| Escena | Componente | Técnica |
|---|---|---|
| 1 | `CieloPortatil` | 3D CGI (three.js) sobre una foto real: dispositivo que llega girando, abre la tapa en la palabra y escribe en su pantalla; chips del kit encima |
| 2 | `PortadaEditorial` (+ `Sello`) | Tipografía cinética editorial (serif de Google Fonts) con papel y grano, objeto dibujado en SVG (televisor CRT), sello con texto en arco |
| 3 | `ContadorPuntos` | Contador de matriz de puntos sobre manchas pastel que derivan con ruido (`@remotion/noise`) |
| 4 | `LupaCambia` | Cambio de palabra bajo una lupa, sello que cae y confeti del kit de autor |
| 5 | `Texto3DChispas` | Texto 3D extruido (`Texto3D` del kit, fuente `.ttf`) con explosión de chispas y grano de película |
| 6 | `CiudadIso` | Isometría (`BloqueIso`) que crece escalonada, cursor con clic y ola de luz |

Para probarlo: copia esta carpeta y ejecuta `node <motor>/probar.mjs guiones/flujo.json ensayo --formato vertical`
desde ella. El contador de la escena 3 marca «Parpadeo» al rodar los dígitos: es intencionado.
