# Ritmo medido en las 3 referencias (rea-video)

Solo forma, nunca contenido. Los análisis completos se guardan en `referencias/<carpeta>/` (VIDEO.md, video/rhythm.md, video/sound.md, video/packaging.md, video/look.md). Las tres son 4:3 a 768x576: se toma su ritmo y su composición, no la relación de aspecto. Estos números alimentan el modo **Pulso** (`recursos/modos.json`). Tensión y Contemplativo no salen de las referencias: los fijó el council.

| dato | Ref 1 `export-1796152798103` | Ref 2 `v24044gl0000dbmec6nog65r586bj70g` | Ref 3 `v26044gc0000d9kddnnog65q54fi3urg` | regla que sale |
|---|---|---|---|---|
| duración | 27,97 s | 27,32 s | 35,24 s | base de 25–40 s |
| fps | 30 | 25 | 25 | 25 o 30 (24 si todo es rodaje) |
| planos | 22 | 22 | 41 | — |
| plano medio | 1,27 s | 1,24 s | 0,86 s | Pulso: media 0,8–1,8 s sin el cierre |
| cortes por minuto | 47 | 48 | 68,1 (look.md) | — |
| gancho | plano #1 de 0,8 s | plano #1 de 2,4 s | ráfaga #2–#8: 7 planos de 0,16 s (4 fotogramas) entre 0,48 y 1,60 s | ráfaga de ≥ 6 planos de 0,12–0,20 s o un plano fuerte de 0,5–2,4 s |
| plano de cierre | #22: 23,93–27,97 = 4,0 s con 11 cambios internos | #22: 23,32–27,32 = 4,0 s con 11 cambios | #41: 31,24–35,24 = 4,0 s con 12 cambios | cierre de 3,5–4,2 s con un cambio interno cada ~0,5 s |
| planos largos del desarrollo | #14–#16: 2,1 / 3,1 / 2,4 s con cambios cada 0,5 s | #1–#2: 2,4 / 2,0 s con cambios cada 0,48 s | #18: 2,76 s, #27: 2,76 s con cambios cada 0,48 s | en Pulso, plano > 2,5 s ⇒ «cambios: N» con N ≥ dur/0,5 − 1 |
| BPM | 148 (F mayor) | 124 (F mayor) | 172 (La menor) | Pulso: 120–175 BPM |
| cambio de sección musical | 23,0 s (82 %) | 22,5 s (82 %) | 14,5 / 21,5 / 30,5 s (último al 87 %) | revelación o giro entre el 75 y el 87 % |
| cortes en el beat | 19 % | 24 % | 18 % | solo el 15–25 % de los cortes en el beat, reservados a golpes |
| voz en off | 43 % (TTS, ~131 Hz) | 40 % (TTS, ~137 Hz) | 55 % (TTS, ~149 Hz) | Pulso: voz 40–55 % del tiempo |
| música | 75 % del tiempo, termina con el video | 93 %, termina con el video (fuera de voz −18,3 dBFS, bajo voz −22,3 dBFS → ducking ~4 dB) | 38 %, termina con el video | la música se recorta para acabar en el último fotograma; ducking suave bajo voz (~4–6 dB) |
| SFX | 1 (corte, 18,6 s) | 2 «ding» (10,4 y 19,3 s) | 1 «ding» (24,4 s) | 1–3 acentos por video |
| stickers / GIF | 1 de 1,3 s (x30 % y53 %, 10x13 %) | 6, de 1,0 a 2,8 s | 2, de 1,1 y 1,4 s | 1–6 por video, 1–3 s, ≤ 15 % del ancho; nunca en Tensión ni Contemplativo |
| transiciones | flash blanco 0,5 / 0,1 / 0,2 s; desenfoque 0,3 s; jump cut | flash blanco; barrido 0,2 s | 8 transiciones (corte dominante) | flash de 1–2 fotogramas en golpes (máx. 0,5 s una vez); barrido o desenfoque de 5–8 fotogramas |
| sonoridad | −27,7 dBFS, pico −5,7 | −18,3 dBFS, pico 0,0 | −19,5 dBFS, pico 0,0 | NO copiar: se masteriza a −14 LUFS y −1 dBTP |
| fuentes de imagen | código 58 %, IA 33 %, 3D 9 % | IA 64 %, 3D 22 %, código 15 % | 3D 48 %, código 24 %, IA 23 %, rodaje 6 % | la persona en pocos planos clave; el resto son insertos (94 % en Ref 3) |

## Look del rodaje (Ref 3, `video/look.md`)
- Escala: primer plano 63 %, plano medio 37 %. Cámara: en mano 63 %, estabilizada 37 %; movimiento más común: pull-out.
- Luz: contraluz o fondo más brillante que el sujeto; principal a la izquierda y algo por delante, desde abajo (pantalla o mesa); relación 1,6:1 (0,7 pasos); dura; ~5000 K.
- Etalonaje: natural, saturación, contraste y negros normales.
- Planos de rodaje: 0,65 s de media; 3 locaciones; 0 saltos de eje.

## Lo que NO se toma de las referencias
- La relación 4:3 y la resolución de 768x576.
- Los picos a 0,0 dBFS (Refs 2 y 3) y la mezcla baja de la Ref 1.
- Cualquier tema, personaje, texto o música concretos.
