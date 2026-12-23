---
name: video-tutorial-web
description: Hace un tutorial web grabado en pantalla (cómo usar o cómo funciona una página o aplicación web), horizontal 16:9 para YouTube o vertical 9:16, de 1 a 15 minutos, sin subtítulos. La IA maneja Chrome con el MCP navegador-trama (con Claude Code, Codex o Antigravity), explora la web, escribe la locución y los movimientos del cursor anclados a sus palabras y ensaya cada escena; después TRAMA recorta los silencios de la voz, graba cada escena cronometrada (cada clic cae en la palabra que lo nombra), une todo con clics sonoros, hace la portada, los capítulos de YouTube y la auditoría. Úsala cuando pidan un tutorial, un "cómo se usa", un "cómo funciona" de una web, una demo de producto o un recorrido por una app web.
---

# Tutorial web

Basada en la skill `web-explainer-video` de Antigravity (el original está en
[`referencia-antigravity/`](referencia-antigravity/SKILL.md)), rehecha para TRAMA: la grabación y el montaje no
los hace la IA con scripts sueltos, los hace el motor (`resources/motor/tutorial-web/`) a partir del guion que la IA
deja ensayado. La IA decide **qué se dice y qué hace el cursor**; el motor garantiza que ocurran juntos.

## La esencia

Alguien que sabe usar la web se la enseña a un amigo: dice lo que va a hacer, lo hace y explica lo que pasó. La voz y
el cursor cuentan juntos, por eso no hay subtítulos ni tarjetas que tapen la interfaz. Lo único escrito en pantalla es
el rótulo de cada escena (número y título) durante sus primeros tres segundos, arriba a la izquierda.

## Las leyes (heredadas de la skill de Antigravity)

1. **Sincronía estricta.** Nunca se hace clic antes de que la voz lo nombre. Cada paso lleva un `ancla`: las palabras
   exactas de la locución en las que ocurre. El cursor sale ~1 s antes, llega, espera y actúa en el ancla.
   Lo que se nombra se señala: nunca más de 6 s de voz sin un paso, y el objetivo es exactamente lo nombrado (la
   lista entera si se habla de la lista, no un botón dentro). En los huecos que queden, la grabación lleva el cursor
   sola a cada elemento visible cuyo texto dice la voz, en la palabra en que lo dice.
2. **Sin huecos de audio.** Antes de medir nada, las pausas de más de 0,42 s se acortan a 0,3 s y se quitan el
   silencio inicial y el final (ffmpeg `silencedetect`). Se informa cuánto se recortó.
3. **Voz única.** Toda la locución con la misma voz. Un guion largo se genera por partes de ~350 palabras con la misma
   voz, estilo y velocidad y se une en orden (`voz-aistudio.mjs`); ante un 429 se espera y se reintenta, nunca se
   cambia de voz. Si la voz repite un trozo (a veces AI Studio dice un párrafo dos veces), el montaje lo detecta con la
   transcripción contra el guion y lo corta antes de medir.
4. **Interfaz limpia.** Nada tapa la web: ni subtítulos ni lower-thirds. Solo el rótulo de la escena, el cursor, el anillo del clic, el foco de `resaltar` y el `acercar`.
5. **Broadcast.** Mezcla a -16 LUFS, true peak ≤ -1,5 dBTP; clics a ~-10 dB bajo la voz, 8 ms después del evento;
   música solo si el plan de sonido la pide (`sonido/plan.json`, con el MCP `sonido-trama`: `perfil_sonoro`, Epidemic
   Sound si está conectado, `escribir_plan_sonido`), 24 dB bajo la voz y 16 dB en silencios largos, con fundidos. El
   motor sonoro (`resources/motor/sonido/`) pone el clic elegido en su cuadro y comprueba la mezcla.
6. **Fidelidad.** Ventana de 1920×1080 a escala 1 → video 1920×1080 a 30 cps (vertical: 432×768 a escala 2,5 →
   1080×1920). La web se ve como en un monitor Full HD.
7. **Auditoría.** No se entrega sin hoja de revisión (16 cuadros) y sin pasar `comprobar.mjs` (h264 yuv420p, cuadros
   exactos, AAC 48 kHz, sonoridad, faststart, sin negros).

## Duración

De 1 a 15 minutos (el selector de la app llega a 15). Un tutorial se narra a ~140 palabras por minuto:

| Duración | Palabras | Escenas |
|---|---|---|
| 3 min | ~420 | 5–7 |
| 8 min | ~1.130 | 12–16 |
| 10 min | ~1.400 | 15–20 |
| 15 min | ~2.100 | 20–26 |

Si el recorrido no da para la duración pedida, se cubren flujos secundarios, configuración, atajos y errores comunes;
nunca se rellena con frases vacías.

## El MCP `navegador-trama`

Chrome visible con perfil propio (`~/Library/Application Support/TRAMA Studio/navegador-tutorial`): si el usuario
inicia sesión en una web en esa ventana, la sesión queda para la grabación. Herramientas:

| Herramienta | Para qué |
|---|---|
| `abrir_navegador(url, formato)` | Abre Chrome y devuelve captura + elementos interactivos con su selector sugerido. |
| `ver_pagina(captura)` | Mira la página actual. |
| `ir_a(url)` | Navega. |
| `hacer_paso(paso)` | Ejecuta un paso con el cursor visible, como en el video. |
| `ensayar_escena(url, pasos)` | Corre una escena entera y devuelve ✔/✘ por paso. **Obligatorio para cada escena.** |
| `grabar_prueba(id, url, pasos)` | Graba la escena a ritmo natural en `tutorial/pruebas/<id>.mp4` para mirarla. |
| `guardar_credenciales(usuario, clave, sitio)` | Guarda el acceso que dio el usuario, fuera del guion. |
| `cerrar_navegador()` | Libera el perfil para la grabación final. |

Lo usan los tres motores: Claude Code (como `mcpServers` del SDK, con sus herramientas permitidas), Codex
(`config.mcp_servers` del hilo, con 15 min por herramienta) y Antigravity (`mcpServers` de la sesión ACP).

## El guion: `guiones/tutorial.json`

```json
{
  "titulo": "Cómo crear tu primera base de datos en Notion",
  "sitio": "https://www.notion.so",
  "portada": { "titulo": "Notion en 10 minutos", "destacado": "Notion" },
  "escenas": [
    {
      "numero": 1,
      "nombre": "Gancho",
      "capitulo": "Qué vas a lograr",
      "url": "https://www.notion.so/...",
      "locucion": "Así se ve un tablero de proyectos terminado. En unos minutos tendrás el tuyo. Empieza en la barra lateral y pulsa Nueva página.",
      "pasos": [
        { "accion": "resaltar", "selector": "main", "segundos": 2, "ancla": "tablero de proyectos" },
        { "accion": "mover", "texto": "Nueva página", "ancla": "barra lateral" },
        { "accion": "clic", "texto": "Nueva página", "ancla": "Nueva página" }
      ]
    }
  ]
}
```

- `url`: se carga **antes** de grabar la escena (no se ve la carga). Sin `url`, la escena sigue donde terminó la
  anterior: se ensayan y se graban en orden.
- Acciones: `mover`, `clic` (`doble`), `escribir` (`valor` —o `{{usuario}}`/`{{clave}}`—, `enter`, `limpiar`, `retardo`, `secreto`), `tecla` (`tecla`),
  `desplazar` (`cantidad` o un objetivo), `resaltar` (`segundos`), `acercar` (`nivel` 1,3–2), `alejar`, `esperar`
  (`segundos`), `ir` (`url`).
- Objetivo: `selector` CSS (el que da `ver_pagina`; mejor `#id`, `[data-testid]`, `[name]`, `[aria-label]`),
  `texto` visible, `rol`+`nombre`, `etiqueta`, `placeholder` o `x`,`y`; `indice` si hay varios.
- `ancla`: de 1 a 4 palabras **copiadas** de la locución de su escena, en orden. Un ancla que no aparece en la voz se
  reparte entre sus vecinas y se avisa en el chat.
- Ritmo: una acción cada 3–8 s; entre acciones la voz explica lo que se ve. `acercar` siempre seguido de `alejar`.

## Cómo escribir la locución

- Segunda persona, presente, natural: "Entra en Configuración. Aquí ves tres pestañas…". Explica el porqué.
- El nombre de lo que se pulsa, dicho tal cual se ve en pantalla: es el ancla del clic.
- Gancho: el resultado final o el problema que resuelve, en los primeros segundos, con la web ya en pantalla.
- Cifras en letras. Sin "en este video vamos a ver", sin saludos vacíos, sin etiquetas ("Paso uno:").
- Cierre: resumen de lo aprendido y, si la marca la tiene, su despedida.

## Seguridad

- **Login con las credenciales del usuario.** Si el usuario da usuario y contraseña de su propio sitio, la IA entra sin
  pedir permiso: primero `guardar_credenciales` (quedan en un archivo privado de la app, fuera del proyecto, con
  permisos 600) y después escribe siempre con marcadores (`"valor": "{{usuario}}"`, `"valor": "{{clave}}"`). El login
  puede salir en el video: los campos con dato secreto (marcador o campo de contraseña) se tapan con un cuadro negro
  «Dato oculto» antes de escribir. La locución nunca dice las credenciales; si las dice, el montaje se detiene, y si
  aparecen escritas en el guion o en `fuentes/`, se cambian por el marcador o por `[oculto]`. Las rutas
  y selectores conservan el usuario, y una palabra corriente (`admin`) solo se oculta cuando se presenta como credencial.
- Con captcha o segundo factor no se intenta entrar: se guioniza lo público y se avisa.
- Nunca se escriben tarjetas ni datos personales reales; los formularios se llenan con datos de ejemplo evidentes. No
  se envían pagos, compras ni mensajes reales, ni se borra nada fuera de una cuenta de demostración que el usuario haya
  indicado: se muestra el formulario lleno y se explica el botón final sin pulsarlo.

## Lo que hace el motor después de aprobar la voz

1. `voz/voz-recortada.wav`: silencios acortados.
2. Transcripción Parakeet palabra por palabra, inicio de cada escena y segundo de cada ancla.
3. Chrome visible: cada escena se graba cronometrada (screencast JPEG con su hora).
4. Retiempo: entre dos acciones, lo grabado se lleva a lo pedido (se acelera hasta ×4 lo que la web tardó; se sostiene
   el cuadro donde faltó tiempo), así cada acción queda en su palabra aunque una página cargue lento.
5. Rótulo de capítulo, unión, voz + clics (+ música), masterización.
6. Portada: miniatura 1280×720 para YouTube (horizontal; no entra al video) o portada 1080×1920 como primer fotograma
   (vertical), con un cuadro de la propia web en una ventana de navegador y el título de `portada`.
7. `capitulos.txt` con los tiempos para la descripción de YouTube, hoja de revisión y auditoría.
