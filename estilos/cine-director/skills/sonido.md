# Sonido — voz, música, SFX y mezcla

Se lee en las etapas **Voz** y **Música y SFX**. Datos medidos: `referencias/ritmo-medido.md`.

## Voz
- Narración en off con voz propia o TTS (las 3 referencias usan TTS de voz grave: 131–149 Hz). Quién la hace lo elige el creador al llegar a la etapa Voz: la grabo yo, Achird (Google AI Studio), VoiceStudio o ElevenLabs. La voz no hace falta para el plan de rodaje, las tomas, las referencias ni los fondos.
- Se graba después de aprobar el guion, con el texto exacto de la columna narración, al ritmo del modo (Pulso ~3,0, Tensión ~2,7, Contemplativo ~2,5 palabras por segundo).
- Presencia: voz en off casi continua en todos los modos: Pulso 90–100 % del tiempo, Tensión 85–100 %, Contemplativo 80–95 %. Pausas entre frases ≤ 0,5 / 0,8 / 1 s. La música y el ambiente van siempre debajo de la voz.
- La voz se coloca con j-cut y l-cut sobre los cortes: entra 4–8 fotogramas antes del plano que nombra.
- Limpieza: paso alto a 80 Hz, de-esser, compresión suave 3:1; la voz queda 6–9 dB por encima de la música.

## Sonido de escena (columna audio = escena)
- Los planos «escena» no pasan por la voz en off: su sonido sale del tramo elegido de su toma o clip. El motor lo corta con el mismo inicio y duración que la imagen, lo iguala en volumen con la voz en off y lo mete en el mismo bus de voz, así la música baja debajo igual que con la narración.
- Los subtítulos de esos planos salen de transcribir su propio tramo.
- Si la toma no tiene sonido útil (silencio o solo ruido), el plano vuelve a «off».

## Voz grabada por el creador (edición y alineado)
Este estilo edita siempre la voz que graba el creador (`voz.edicionGrabacion: editar-y-alinear` en interfaz.json). El archivo que sube es material en bruto, no la locución final.
1. **Limpiar**: paso alto 80 Hz, reducción de ruido suave, de-esser, compresión 3:1, −16 LUFS y pico ≤ −1,5 dBTP.
2. **Recortar**: se compara la transcripción con tiempos con la columna narración del guion. Se quitan tomas falsas, repeticiones (de una frase dicha varias veces queda la última completa y bien dicha), muletillas y silencios de más. Pausa máxima entre frases: la del modo (Pulso 0,5 s, Tensión 0,8 s, Contemplativo 1 s); dentro de una frase, 0,35 s. Cortes en silencio con fundidos de 10–20 ms, nunca a mitad de palabra.
3. **No acelerar**: la voz no se acelera ni se estira para cuadrar (como mucho 1,05×). Su ritmo natural manda.
4. **Alinear**: la voz editada es el reloj del video. Con los tiempos de palabra se reajusta el t y la dur de cada plano del guion para que entre donde suena su frase (j-cut de 4–8 fotogramas); si una frase cubre varios planos, se reparten ese tramo en proporción a su duración prevista. Se reescribe la tabla de guion.md con los tiempos nuevos: la duración del video es la de la voz más el cierre.
5. **Dejar constancia**: el original queda intacto en fuentes/audio; la voz editada va en audio/voz.wav y audio/voz-edicion.md lista lo quitado (tiempos del original), la duración antes y después y el cambio de tiempos por plano.
- Si la voz dura distinto de lo previsto, no se pregunta: se alinea y se informa la duración final. Solo si el creador pide otra cosa en el chat, gana lo que pide.

## Música: emoción, ritmo y tramo exacto
- Elige por emoción, energía, velocidad de montaje y lo que busca reflejar el video (no por primera coincidencia ni solo por duración). Compara al menos dos candidatas en YouTube sin copyright con `buscar_musica`. No reutilices una pista rechazada.
- **Pulso rápido / storytelling de creador**: busca ritmos con **beat marcado y buenos bajos** — **jazz hip hop beat / boom bap jazz**, **fast upbeat jazz**, **electro-swing** o **energetic electronic** según la emoción de la historia (sin voces que compitan).
- **Tensión / Contemplativo**: adapta el género a la emoción (textura sostenida en Tensión; piano/acústico contenido en Contemplativo).
- **Elige qué parte de la canción usar (`inicio`)**: NUNCA dejes `inicio: 0` si la canción empieza con una intro lenta o silencio. `buscar_musica` consulta YouTube sin copyright por defecto (`fuente: "youtube"`), y al descargar o medir con `sonido-trama` devuelve el **tramo más energético** (`inicioSugerido`): úsalo en `escribir_plan_sonido` para entrar directo en el ritmo/groove principal.
- Guarda la decisión en `sonido/plan.json` con `escribir_plan_sonido` (incluyendo `"inicio": <segundo>`). Justifica la emoción buscada, las candidatas y el tramo elegido en `sonido/direccion.md`.
- Música integrada bajo la voz con ducking dinámico suave y realce de bajos/beat (**−7 dB bajo la voz**, subiendo a **−1 dB en cada pausa ≥ 0,18 s**, +5 dB en 80 Hz para beat/bajos y −2 dB en 2.8 kHz para dejar limpia la voz; ataque 30 ms, liberación 180 ms, retención 60 ms, entrada 0,4 s y fundido final de 1,5 s). En la referencia medida con `rea-video`, la música solo cede ~4 dB cuando entra la voz (`−18,3` a `−22,3 dBFS`), manteniéndose presente sin enterrarse ni competir en frecuencias medias.
- **Relación música ↔ cortes**: los cortes visuales no se atan al beat (`15–25 %` en el beat, reservados a golpes o giros); el cambio de sección musical cae en la revelación (`75–87 %`) y la música cierra con el último fotograma.

## SFX: presencia audible y acentos motivados
- **No entregues Cine audiovisual sin efectos audibles, variados y sincronizados.** En Pulso de 30–45 s coloca **6–12 acentos**. Usa `vol` entre **0,60 y 0,80** como punto de partida y ajusta en la mezcla con la voz y la música. Para Tensión y Contemplativo usa menos acentos, acordes con el modo, sin omitirlos.
- Inspecciona el montaje final (`manifest.json` y tiras). Usa por defecto la paleta local, que rota tomas por categoría. Elige distintas familias según lo que ocurra en pantalla, sin forzar las cuatro ni repetir el mismo efecto en cortes consecutivos:
  - `transicion` (`whoosh`, vol `0.65`): cambios de escena o desenfoques importantes.
  - `barrido` (`swish`, vol `0.78`): desplazamientos rápidos, whip-pans o entradas de pantalla/UI.
  - `golpe` (`golpe`, vol `0.75`): impactos visuales, flashes, apariciones fuertes o momentos de giro narrativo.
  - `clave` (`ding` / pop limpio, vol `0.62`): textos clave en pantalla, stickers, datos o revelaciones. **PROHIBIDO** usar campanas metálicas agudas tipo «Ding 1» (>1500 Hz, pitido estridente `PIIIMMM`); usa siempre un `pop` cálido de UI, `marimba` suave o `wood click` corto.
- Escribe `sonido/eventos.json` como arreglo `[{"ancla":12.4,"tipo":"clave","vol":0.62,"motivo":"Entra el texto clave en pantalla"}]`. `ancla` es el instante del corte, movimiento, contacto o aparición en el montaje final; cada `motivo` cita la acción concreta. Alinea el ataque con ese instante. Deja respiraciones: no acentúes cada corte ni cada palabra.

## Comprobación de la entrega
- Comprueba los efectos colocados que devuelve TRAMA y, si está disponible, `sonido-informe.json`. Revisa variedad, anclas y descartes. Un archivo existente o un contador positivo no prueba que el efecto se distinga.
- Revisa los acentos en el MP4 final, con la voz y la música juntas. Si falta un efecto, está desfasado, lo tapa la música o pisa una palabra, corrige el ancla o la mezcla y vuelve a exportar. Si no puedes escuchar, compara el audio de la mezcla con una referencia sin SFX en las ventanas de las anclas cuando sea posible, e indica qué se midió y qué queda sin comprobar.
- Objetivo de master: −14 LUFS integrados (±1,5), pico real ≤ −1 dBTP; voz inteligible, sin distorsión, final después de la última palabra completa y antes de la frase descartada.
