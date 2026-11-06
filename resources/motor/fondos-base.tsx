// Fondos de las escenas de ESTE video. Los programa la IA en la autoría visual; el motor los dibuja DETRÁS del
// objeto 3D, los textos y el personaje. Una entrada por id de escena (los ids están en manifest.json):
//
//   export const fondos = {
//     'id-de-la-escena': ({frame, fps, width, height, fondo, escena}) => <AbsoluteFill>…</AbsoluteFill>,
//   };
//
// · `fondo` trae lo que se decidió en el guion: descripcion, paleta, movimiento (0..1), foco {x,y}, claro, sombra.
// · Puedes usar las piezas de './fondos-kit' (Estrellas, Nebulosa, Particulas, RayosDeLuz, Nubes, Rejilla, Puntos,
//   Siluetas, Bokeh, Red, Pistas, Curvatura, Celulas, Chispas, Cotizacion, Hexagonos, Barrido, Trazos, Grano, Halo,
//   Vineta, Degradado, Radial, PapelArrugado, semilla, conAlfa) o dibujar lo que quieras con SVG/CSS.
// · Todo depende de `frame` (nunca Math.random ni la hora). Deja el centro (foco) despejado y con contraste para el
//   objeto 3D; nada de suelos ni horizontes duros justo debajo del objeto.
// · Si una escena no está aquí, el motor dibuja el respaldo del catálogo más parecido a su descripción.
import React from 'react';

export const fondos: Record<string, React.ComponentType<any>> = {};
