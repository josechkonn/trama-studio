---
name: video-explicativo
description: Video explicativo 3D de TRAMA, vertical u horizontal, sobre cualquier tema. La voz cuenta y cada frase se ve como un objeto 3D que entra, se abre, se conecta o se rompe en la palabra exacta. La IA escribe el guion y un plan de lo que se ve; el motor lo dibuja.
---

# Video explicativo 3D

Sirve para explicar algo que se entiende mejor viéndolo: un aparato, un proceso, una noticia técnica, una idea abstracta convertida en objetos.

## Cómo se hace

1. **Investigación y guion:** sigue [`GUION.md`](GUION.md).
2. **Voz:** la graba el creador o la genera la app. Sus palabras marcan el ritmo de todo lo demás.
3. **Plan de escenas:** cuando la voz está aprobada, la app pide `plan-explicativo.json`: qué piezas hay en cada escena y qué hace cada una, y en qué palabra. El pedido incluye el formato, el catálogo de piezas y las palabras con su segundo.
4. **Dibujo:** el motor (`resources/motor/explicativo/`) coloca las piezas, mueve la cámara, pone textos y personaje, y renderiza.

Nadie programa escenas en este estilo. Si un objeto no está en el catálogo, se describe con formas básicas dentro del plan.

## Qué escribir en cada escena del guion

- **`elemento3D`:** el objeto concreto que protagoniza la escena («escáner cerebral», «módulo de memoria»), no un símbolo.
- **`direccionVisual`:** qué le pasa a ese objeto y en qué palabra. Vale lo que el motor sabe hacer: encenderse, girar, abrirse en partes, crecer, encogerse, temblar, soltar chispas, mandar un flujo a otro objeto, romperse o irse.
- **`fondo`:** el ambiente, claro u oscuro. Cambia de una escena a otra si cambia la idea.
- De uno a tres objetos por escena. En un teléfono, más se vuelve ruido.
