# La voz de la narración

El usuario elige quién narra: él mismo, con su grabación, o una de sus voces (VoiceStudio, ElevenLabs o Google AI Studio). Respeta esa elección siempre. No cambies de voz ni de proveedor por tu cuenta.

## Si la graba el usuario

Entrégale el guion y espera su audio. No generes una voz provisional.

## Si la genera TRAMA

En la aplicación, la etapa «Voz» la genera después de que el usuario aprueba el guion. Si trabajas con el MCP `voz-trama`, usa `generar_voz`:

- `proveedor`, `voz` y `voiceId`: los que asignó el usuario. Con `voces` ves los que tiene.
- `texto`: solo lo que se dice en voz alta, sin títulos, acotaciones ni nombres de escena. Las cifras van con letra.
- `salida`: la ruta absoluta del WAV.

Una voz larga de AI Studio puede tardar. Si te da un id, sigue con otra cosa y pregunta después con `estado_voz`.

Antes de montar, compara la transcripción con el guion. Si falta o se repite una frase, genera la voz otra vez. Si vuelve a pasar, cuéntaselo al usuario.

## Si falla

Dile al usuario qué pasó, con el mensaje de la herramienta, y qué puede hacer: conectar la cuenta en Opciones → Voz, esperar a que se renueve su cuota, elegir otra voz o mandar su grabación.
