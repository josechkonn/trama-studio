---
name: autoria-eficiente
description: Reglas para que la IA que construye y revisa los escenarios 3D (etapa 4) gaste menos tokens y menos tiempo sin bajar la calidad. El motor inyecta la sección general y la de la IA en uso en cada prompt de autoría visual.
---

# Autoría eficiente

Ninguna regla de aquí rebaja una exigencia de calidad: todas las demás skills siguen valiendo igual. Lo que cambia es cómo trabajas: sin leer dos veces lo mismo, sin reescribir lo que ya está bien y sin repetir mediciones que el motor ya hace.

## Todas las IAs

- **Lee cada archivo una sola vez por sesión.** La construcción y las 3 rondas de revisión van en la MISMA conversación: lo que ya leíste (skills, Escenarios.tsx, modelos, escenas-ia.json) sigue en tu contexto. Vuelve a leer un archivo solo si cambió fuera de ti o si de verdad lo perdiste.
- **Para las escenas lee `escenas-ia.json`, no `manifest.json`.** Tiene todo lo que necesitas, más las palabras de cada escena con su segundo (`palabras`). El manifest pesa mucho por la envolvente de la voz, que no te sirve.
- **De `inputs/` lee solo la carpeta que te indica el prompt.** Las demás son intentos anteriores.
- **Edita por partes, no reescribas archivos enteros.** Para cambiar una escena, un material o un golpe de coreografía modifica solo ese bloque. Reescribir Escenarios.tsx entero cuesta miles de tokens de salida y es lo que más alarga un turno.
- **Para la API de los archivos grandes (`fondos-kit.tsx`, `coreografia.tsx`), busca primero sus `export`** y lee después solo los componentes que vayas a usar.
- **Ejecuta los comprobadores (`comprobar-dinamismo.mjs`, `comprobar-fondos.mjs`) solo después de cambiar código.** Medir dos veces el mismo código da el mismo resultado. El motor vuelve a medir al terminar tu turno y reutiliza tu última medición si no cambiaste nada después.
- **No vuelvas a abrir las imágenes que ya vienen adjuntas** en la ronda (fotogramas y tiras), ni las rondas viejas de `visual-audit/`.
- **No listes ni leas `node_modules/`, `.visual-audit-bundle/` ni `history/`.**
- **Respuesta final corta:** la lista de archivos tocados y, en las rondas, la línea `VISUAL_QA`. El detalle va en los archivos (`plan-visual.json`, `evaluacion-ronda-N.json`), no en el chat.

## Gemini (Antigravity)

- Tienes contexto muy amplio: lee las skills obligatorias completas una vez al principio y no las vuelvas a pedir en las rondas.
- Limita el razonamiento interno a decidir; no redactes en el pensamiento el código que luego vas a escribir.
- Agrupa las ediciones de un mismo archivo en una sola llamada cuando puedas.

## Claude (Antigravity)

- Usa ediciones por reemplazo exacto (bloques pequeños con contexto único), nunca reescrituras completas del archivo.
- Lanza en paralelo las lecturas independientes del principio (skills y escenas-ia.json).
- Para los archivos de referencia grandes (modelo de referencia, fondos-kit) busca primero la parte que necesitas y lee solo ese rango.

## GPT / Codex

- Usa `rg -n` para localizar y `sed -n 'A,Bp'` para leer rangos; no hagas `cat` de archivos grandes.
- Cambia el código con parches (`apply_patch`) por bloques; no regeneres el archivo.
- No repitas en el mensaje final el contenido de los archivos que escribiste.
