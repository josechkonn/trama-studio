---
name: modelos-3d
description: Biblioteca de modelos 3D de TRAMA. Úsala antes de modelar un objeto de React Three Fiber, para aprovechar uno que ya exista, y al escribir uno nuevo, para que sirva en otros videos.
---

# Biblioteca de modelos 3D

Guarda los objetos de los videos anteriores del usuario y los que trae TRAMA. Se ve en la sección «Modelos 3D».

## Antes de modelar

1. Busca por lo que es, por sus sinónimos y por lo que representa:

   ```
   node <skill>/scripts/modelos.mjs buscar servidor centro datos nube
   ```

2. Abre la imagen de los que se parezcan. El nombre no basta para saber si sirve.
3. Tráelo desde la carpeta del proyecto. La orden copia también lo que necesita y muestra su `import`:

   ```
   node <skill>/scripts/modelos.mjs usar servidor
   ```

4. Lee sus props y adáptalo en `src/modelos/`. Es una copia: los videos anteriores no cambian.

Si ninguno se parece, crea uno.

## Escribir uno nuevo

Un archivo por objeto, `src/modelos/<id>.tsx`, con el id en minúsculas y con guiones.

- **Empieza con un comentario** que diga qué es, qué puede hacer y cuánto mide. La búsqueda lo lee.
- **Exporta el componente** y también `Muestra`, un componente sin props que lo enseña en su mejor pose. De ahí sale su imagen.
- **Recibe por props** los colores, los textos, las imágenes y los momentos en que se mueve, con valores por defecto que se vean bien. No importa nada propio de un video.
- **Puede importar** `react`, `three`, `@react-three/fiber`, `remotion`, otros modelos y `./comun`, que trae `V3`, `azar` (un azar que se repite igual en cada render) y `conGris` (para apagar lo que deja de ser el foco).
- **Mide entre 1 y 2 unidades** y se apoya en y = 0, centrado.
- **Se mueve según el fotograma**, con `useCurrentFrame`. Sin relojes, sin `Math.random` y sin `delayRender`.
- **No lleva suelo ni fondo:** los pone el motor. Sus piezas usan `castShadow`. Una pieza plana que sea parte del objeto lleva `userData={{ parteDelObjeto: true }}`.
- **Guarda sus archivos** en `public/modelos/<id>/` y los abre con `staticFile`.

El detalle, los materiales y la revisión están en la skill `modelado-threejs-detallado`.

## Guardar

No hay que hacer nada. Cuando el video queda montado, TRAMA guarda en la biblioteca lo que haya en `src/modelos/` y saca su imagen.
