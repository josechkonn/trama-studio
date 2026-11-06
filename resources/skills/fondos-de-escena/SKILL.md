---
name: fondos-de-escena
description: Motor de fondos de TRAMA Studio. Cómo decidir (en el guion) y programar (en src/Fondos.tsx) el fondo de cada escena según lo que cuenta y el objeto 3D que aparece; cómo comprobarlo con scripts. Úsala siempre que escribas un guion o construyas los escenarios de un video.
---

# Fondos de escena

El fondo es la segunda mitad de la escena: dice **dónde** estamos y hace que el objeto 3D **destaque**. No hay un
catálogo cerrado. Tú decides qué fondo necesita cada escena y lo programas. El motor solo comprueba que funcione.

## 1. Decidir (al escribir el guion)

Para cada escena escribe un campo `fondo`:

```json
"fondo": {
  "descripcion": "Espacio profundo con la Tierra curvándose abajo a la izquierda y estrellas que pasan despacio",
  "luminancia": "oscuro",
  "paleta": ["#03040A", "#1D4ED8", "#7DD3FC"],
  "movimiento": 0.4,
  "sombra": false,
  "foco": {"x": 0.55, "y": 0.45},
  "motivo": "La escena habla del satélite en órbita"
}
```

- **descripcion** (obligatoria, libre): qué se ve y cómo se mueve. Sé concreto: lugar, luz, capas, qué se mueve.
- **luminancia**: `claro` u `oscuro`. **Decide el color de los textos**: textos oscuros sobre fondo claro y al revés. Tiene que ser verdad en el render.
- **paleta**: de 1 a 4 colores `#hex`. El primero es el color dominante.
- **movimiento** (0 a 1): 0 es casi quieto, 0.5 es vivo pero tranquilo, 1 es enérgico. El fondo nunca le roba el protagonismo al objeto.
- **sombra**: `false` si la escena no tiene suelo (espacio, agua, cielo, aire). Así el motor quita la sombra de contacto del objeto.
- **foco**: dónde estará el objeto, de 0 a 1. Esa zona del fondo debe quedar limpia y con contraste.

Cómo elegir:
- **El lugar donde pasa la idea**: un satélite va en el espacio u órbita; un cable submarino, bajo el mar; un chip, en un circuito o un laboratorio limpio; la inflación, en mercados; un virus, en un mundo microscópico; un dron, en el cielo.
- **Una textura** (papel, cuadrícula, plano técnico, pizarra, grano) cuando la escena explica un concepto abstracto o un proceso.
- **Un plano o degradado** cuando el objeto debe hablar solo: cifras, comparaciones, cierre.
- **Variedad con coherencia**: no repitas el mismo fondo en todo el video salvo que el tema lo pida. Tampoco saltes de mundo en mundo sin motivo.
- Piensa en **el color del objeto**. Un objeto oscuro (chip negro, metal oscuro) necesita un fondo claro, o uno oscuro con halo o contraluz detrás. Un objeto claro se lleva bien con fondos oscuros.

## 2. Programar (en la autoría visual)

Escribe `src/Fondos.tsx`:

```tsx
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Estrellas, Nebulosa, Curvatura, Halo, Vineta, conAlfa} from './fondos-kit';

export const fondos = {
  'id-escena-1': ({frame, fps, width, height, fondo}) => (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, #0B1030, ${fondo.paleta[0]})`}}>
      <Nebulosa frame={frame} colores={['#1D4ED8', '#7C3AED']} opacidad={.45}/>
      <Estrellas frame={frame} width={width} height={height} cantidad={240} profundidad={.15}/>
      <Estrellas frame={frame} width={width} height={height} cantidad={50} semilla={9} profundidad={1}/>
      <Curvatura frame={frame} width={width} height={height} altura={.86}/>
      <Halo frame={frame} x={fondo.foco.x} y={fondo.foco.y} radio={.4} color="#7DD3FC" intensidad={.18}/>
      <Vineta fuerza={.45}/>
    </AbsoluteFill>
  ),
};
```

- Hay **un componente por id de escena**. Los ids están en `manifest.json`. Cubre todas las escenas, no solo las 3D.
- **Props**: `frame`, `fps`, `width`, `height`, `fondo` (lo decidido: `descripcion`, `paleta`, `movimiento`, `foco`, `claro`, `sombra`) y `escena`.
- **Piezas del kit** (`./fondos-kit`), para combinarlas como quieras:
  - Estrellas, Nebulosa, Curvatura
  - Particulas, RayosDeLuz, Nubes, Bokeh
  - Rejilla, Puntos, Hexagonos, Trazos
  - Siluetas, Red, Pistas, Celulas, Chispas, Cotizacion
  - Barrido, Grano, Halo, Vineta, Degradado, Radial, PapelArrugado
  - Utilidades: `semilla()`, `conAlfa()`
- **Dibujo propio**: SVG, CSS, gradientes, máscaras o `<Img src={staticFile(...)}>` con imágenes de `inputs/`, copiadas a `public/assets/`.

Reglas:
1. Todo depende de `frame`. Nada de `Math.random()`, `Date` ni `requestAnimationFrame`. Para algo aleatorio usa `semilla(n)`.
2. **El objeto manda.** La zona del `foco` queda despejada y con contraste. Si el objeto y el fondo tienen tonos parecidos, pon un `Halo` o un contraluz, o cambia el tono del fondo.
3. **La franja de los subtítulos queda limpia**: en horizontal, abajo, entre ~85 px y 235 px del borde inferior; en vertical, arriba, entre y≈220 y 470 px. Nada de detalle fuerte ahí.
4. La luminancia del render coincide con `fondo.claro`.
5. Sin horizontes duros ni "suelos" justo debajo del objeto. Una curvatura planetaria o un skyline lejano están bien.
6. Los fondos viven en este archivo. En `Escenarios.tsx` nada de `<color attach="background">`, cúpulas ni paredes.
7. Si un componente falla, el motor dibuja el respaldo del catálogo. No dejes escenas fuera a propósito.

## 3. Comprobar

```
node <motor>/comprobar-fondos.mjs <carpeta-del-proyecto>
```

Renderiza cada escena en cinco variantes: solo el fondo, solo el fondo 1 s después, fondo con el objeto 3D, el 3D sobre blanco y el 3D sobre negro. Con las dos últimas saca la máscara exacta del objeto. Luego mide:

| Comprobación | Pasa si |
|---|---|
| Contraste del objeto | ΔE ≥ 14 con ΔL ≥ 5, o ΔL ≥ 10, entre el borde del objeto y el fondo que lo rodea; y menos del 45 % del contorno se funde (ΔE < 7). |
| Ruido detrás del objeto | Gradiente medio ≤ 22. Aviso si el fondo tiene más detalle que el objeto. |
| Franja de subtítulos | Gradiente medio ≤ 20 y desviación de luma ≤ 52. |
| Luminancia | Fondo claro con L* ≥ 55; fondo oscuro con L* ≤ 48. |
| Movimiento | Cambio en 1 s ≤ 9 (si no, compite con el objeto). Aviso si está quieto y se pidió movimiento. |

En la autoría visual estas medidas llegan en cada ronda. Un problema de fondo **bloquea el PASS**: se corrige en
`src/Fondos.tsx` y se vuelve a renderizar. Además, la IA puntúa **fondo** de 0 a 10: si cuenta el lugar o la idea, si el objeto se despega y si se mueve con sentido.
