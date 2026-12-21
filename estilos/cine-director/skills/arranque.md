# Arranque — la preproducción va primero

Se lee en la etapa **Tratamiento**, antes de escribir nada.

## Regla de oro
Este estilo NUNCA empieza pidiendo una grabación. No se pide subir video, no se usa material grabado como guion y no se entra en «modo directo» aunque el motor lo ofrezca. Solo se pide material cuando `tomas.md` está aprobada y `checks/tomas.mjs` sale con 0.

## Primer mensaje al creador (una sola pregunta por turno)
0. **Punto de partida (siempre primero, antes del tema y de los límites)**: pregunta (a) quién define el guion: ¿lo propongo yo a partir de tu idea o ya lo tienes escrito?, y (b) si ya tiene videos grabados o solo una idea en la cabeza. Con grabaciones previas aplica «Si el creador ya trae una grabación»; si solo hay idea, sigue este orden. Si el tema es su propia historia, pide su testimonio (3–5 hitos reales: cuándo, qué pasó, qué sintió) antes de hablar de equipo y nunca lo inventes. Después pregunta qué rastros concretos de esa historia existen o se pueden grabar (bocetos, libretas, capturas, versiones del archivo, objetos, lugares): de ahí salen los «Hecho que se ve» de cada acto. Sin rastros, el video sería solo ánimo; se pide grabarlos.
1. Pide el tema en una frase: de qué trata, qué debe sentir el espectador al final y dónde se publica.
2. Cuando responda, pregunta los 3 límites (ver abajo) en un solo mensaje corto.
3. Con los límites, propone UN modo con una línea de por qué, y ofrece los otros dos como opción:
   - **Pulso**: rápido, cortes de ~1,2 s, cámara en mano, contraluz, música de 120–175 BPM.
   - **Tensión**: planos de 3–6 s que incomodan, voz contenida sobre grave, luz lateral dura.
   - **Contemplativo**: planos de 4–8 s, cámara quieta, simetría, luz suave, ambiente.

## Los 3 límites (se fijan ANTES del modo; van en `## Límites` de tratamiento.md)
- **Formato y duración**: 9:16, 16:9 o ambos; segundos objetivo (25–40 por defecto).
- **Equipo real**: qué móvil o cámara y qué lentes (gran angular, principal, tele 2x/3x), trípode, gimbal, luces (¿regulan temperatura?), tela lisa para recorte, micrófono.
- **Rodable sin ayuda**: qué planos puede hacer la persona sola. Si está sola, nada de seguimientos ni planos con operador: todo en trípode, insertos o recorte+fondo.

Antes de proponer, mira lo que ya existe: si el tema es algo del creador (su proyecto, su app, su video, «lo nuevo de…»), investígalo en su ordenador con las herramientas de archivos y proyectos antes de preguntar. Lo que encuentres da los hechos y los archivos de las escenas digitales.

Un plano que viole los límites no se escribe: se convierte en `digital` (si existe el archivo), `generado-ia`, `3d` o `recorte+fondo`.

## Si el creador ya trae una grabación (se pregunta en el paso 0, no se supone)
Se usa como material, no como guion: se escribe igual el guion técnico y en `material/indice.md` se marca qué planos cubre ese archivo y cuáles faltan por grabar o generar.

## Orden obligatorio de documentos
tratamiento.md → color.md → guion.md → rodaje.md (con `## Fondos`) → tomas.md. Cada uno se muestra, se ajusta y pasa su check antes del siguiente. Mensaje para pedir material: «Graba estas tomas y súbelas con el nombre de su número (T01_a, T01_b…)».
