# Flujo de creación sin AI slop

El problema más serio del flujo actual no es estético: varias etiquetas dicen «verificado» sin haber comprobado nada. Después vienen el texto que explica lo evidente y la jerga interna. Este documento fija qué se quita, qué se queda y dónde está cada caso.

Estado: aplicado en el flujo de creación (2026-12-28), salvo Q6 y Q14, que dependen del modal de estilos (hito H6), y parte de Q11.

## La prueba para decidir

Un elemento se queda si cumple al menos una:

1. **Informa de un estado real** que puede cambiar (en curso, falló, falta algo).
2. **Permite una acción** o ayuda a decidirla.
3. **Evita un error** o explica cómo salir de él.
4. **Es contenido del usuario**: su guion, su video, sus fuentes.

Si no cumple ninguna, se quita. Si cumple, pero otro elemento ya lo dice, queda uno solo.

No existe una norma oficial de «AI slop» en interfaces. Las reglas de abajo son el consenso de guías profesionales, contrastado con las heurísticas de usabilidad de Nielsen y con [DESIGN.md](../DESIGN.md).

## Qué se quita

| # | Regla | En TRAMA hoy | Cambio |
|---|---|---|---|
| Q1 | Estados falsos | `PanelIdea.tsx`: «CUADRA» en todas las cifras (881-915), «PRIMARIA» en todas las fuentes (719), «Prueba Verificada» cuando falta el tamaño (668) y «Comunicado Oficial Primario» si no hay fuente (904) | Mostrar el resultado real de la comprobación. Sin resultado, «Sin comprobar»; sin fuente, «Sin fuente» |
| Q2 | Métricas fijas que parecen medidas | «~224 PPM (3.7 p/s)» (`PanelGuion.tsx` 300), «Sincronizado» (`PanelVoz.tsx` 1179), «24 kHz mono · −16.0 LUFS» (1060, 1543-1549) | Quitarlas o calcularlas del archivo |
| Q3 | Notas del desarrollador a la vista | «extraídos con leer.mjs y cruzados por TF-IDF con citas.py», «Auditado con verificar.py», «Normalizado con cifras.py», «Chromium headless con metadatos DOM/OCR» | Quitar. El usuario ve el resultado, no el script |
| Q4 | Panel técnico decorativo | «Detalles Técnicos del Pipeline» (`StudioDirector.tsx` 3021-3046), con textos fijos como «Remotion WebCodecs GPU Metal» | Sustituir por la trazabilidad real por escena (R10) |
| Q5 | Explicar lo evidente | «Selecciona el Estilo Audiovisual» + «Haz clic en el formato…», «Haz clic para seleccionar o escuchar» | Quitar |
| Q6 | Descripción y etiqueta en cada tarjeta | Rejilla de estilos: icono, nombre, etiqueta y descripción (`StudioDirector.tsx` 2680-2880) | Sustituir por el modal: nombre y video real |
| Q7 | Mayúsculas y grandilocuencia | «MÁXIMA ATENCIÓN», «Hook de Retención Inicial · Foco Único», «Auditoría Empírica», «Fuentes Oficiales & Citas Textuales Literales» | «Gancho», «Cifras», «Fuentes» |
| Q8 | Emojis y símbolos como iconos | 🔥 ⚡ 🌐 en sugerencias, 📎 🎙 🎬 🎲 🔄, ✎ ★ ✓ en texto | Icono de la librería solo si aporta; si no, nada |
| Q9 | Chispas para decir «IA» | 12 usos de `Sparkles` en los paneles de creación | Quitar. Toda la app usa IA |
| Q10 | Colores que compiten | 88 clases verdes (`emerald`) en `PanelVoz.tsx` | Rojo para la acción principal; verde solo para un estado real |
| Q11 | Tarjetas dentro de tarjetas y radios grandes | 77 `rounded-xl` o mayores en `PanelVoz.tsx`, 27 en `StudioDirector.tsx`, 22 en `PanelIdea.tsx` y en `PanelGuion.tsx` | Separar con espacio; contenedor solo si agrupa una interacción |
| Q12 | Adornos | Degradados, desenfoques, sombras en paneles fijos, pulsos sin actividad | Quitar. El pulso queda solo mientras algo trabaja |
| Q13 | Controles repetidos | «Ir al Chat del Director», «Abrir Chat del Director», «Chat Director» con el chat ya en pantalla | Una sola vía, y solo si el chat está oculto |
| Q14 | Tres entradas para crear un estilo | «Nuevo estilo en Laboratorio», «Crea tu propio estilo visual», «Importar .trama-style» junto a los estilos | «Guardar como estilo» nace del chat; administrar e importar viven en el Laboratorio |

## Qué se queda

| Elemento | Por qué |
|---|---|
| Progreso real: pasos, «Trabajando», subida, exportación | Una producción tarda; sin estado parece colgada |
| Errores con causa y salida: «Reintentar», «Tokens insuficientes» | Dicen qué pasó y qué hacer |
| Costos y límites antes de gastar: cuota, tokens necesarios, «Gratis» | Cambian la decisión |
| Avisos con consecuencia: «La composición tiene cambios posteriores a esta exportación» | Evitan entregar un archivo viejo |
| Requisitos al subir: formatos, duración de la muestra de voz | Evitan un intento fallido |
| Conservar y restaurar: «Tu grabación original se conserva», «Restaurar guion original» | Dan seguridad para probar |
| Fuentes, citas y enlaces | Son contenido y permiten comprobar |
| Medidas reales de la exportación (`PanelEntrega.tsx` 114-118) | Se miden, y muestran «Sin medir» cuando falta el dato. Es el modelo para Q1 y Q2 |
| Estilo por escena, motivo y herramientas | Requisitos R8 y R10; el detalle se abre a demanda |
| Nombres visibles en acciones poco comunes | Reconocer es más fácil que recordar |
| Nombres accesibles y foco visible | Accesibilidad; no se recorta |
| Tema oscuro, tipografía del sistema, rojo TRAMA | Son decisiones de marca, no valores por defecto: se juzga el color del video |
| Iconos de una sola librería, en controles conocidos | El problema es repetirlos sin función |

## Cómo no pasarse

- Quitar texto no puede dejar un control sin nombre ni un error sin salida.
- No cambiar un cliché por otro, como fondos crema con letra serif.
- Una lista de prohibiciones no diseña: la referencia positiva es `DESIGN.md` y el prototipo aprobado.

## Fuentes

| Fuente | Qué aporta |
|---|---|
| [Merriam-Webster, palabra del año 2025](https://www.merriam-webster.com/words-of-the-year/see-all) | Definición de *slop*: contenido digital de baja calidad producido en cantidad con IA |
| [Supercharge, 60 señales en UI](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design) | Q5, Q6, Q8, Q9, Q11, Q12; las tarjetas e iconos valen si tienen función |
| [yage.ai, defectos de interfaces de LLM](https://yage.ai/share/llm-ui-smells-two-step-audit-en-20261212.html) (leída en parte) | Q1, Q2, Q3; no cambiar un cliché por otro |
| [Refero, guía anti-slop](https://raw.githubusercontent.com/referodesign/refero_skill/f78b4eccf112d7a179b92afeafdd7e8684560ac2/references/anti-ai-slop.md) | Q8, Q10, Q11; borrar texto mientras mejore |
| [Fountain Institute, 7 señales](https://www.thefountaininstitute.com/blog/signs-vibe-coded-ui) | Q8, Q10, Q11, Q12; los puntos de estado valen si reflejan un estado real |
| [Wikipedia, señales de escritura con IA](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) (leída en parte) | Q7; una señal suelta no prueba nada, cuenta la acumulación |
| [Nielsen Norman Group, 10 heurísticas](https://www.nngroup.com/articles/ten-usability-heuristics/) | Base de «Qué se queda» |
