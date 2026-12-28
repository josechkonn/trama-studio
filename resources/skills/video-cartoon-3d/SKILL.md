---
name: video-cartoon-3d
description: Hace un corto animado de historia, vertical (TikTok, Reels, Shorts) u horizontal (YouTube), con la duración que elija el usuario, en el estilo «personajes 2D en un mundo 3D de colores» de la skill claude-animated-shorts (personajes planos de cabeza de frijol con tinta, mundo 3D pintado con contorno negro, cielo saturado, fondos desenfocados, cámaras que se deslizan, voz narrada, efectos sintetizados y una marcha original), renderizado con three.js dentro de Remotion. Úsala cuando pidan un corto animado de una historia real o de ciencia «como el del puente», «en ese estilo cartoon 3D», con personajes cartoon en 3D, o la skill de cortos animados.
---

# Corto cartoon 3D de historia (three.js + Remotion)

Es la skill **claude-animated-shorts** (de Mr omi, licencia MIT, `LICENCIA-claude-animated-shorts.txt`) llevada a
TRAMA, con su código, sus valores de look, sus trampas y sus scripts de comprobación. El original en inglés está en
`referencias/SKILL-original.md`; si algo de aquí no lo cubre, manda el original. Lo que cambia en TRAMA:

- **Duración: la elige el usuario** (el original medía 55–70 s). La fórmula se acorta o se estira (paso 2).
- **Los dos formatos**: 1080×1920 vertical o 1920×1080 horizontal (sección «Formato»).
- **Todo se ancla a palabras** con `pal("palabra")` (`palabras.ts`): al cambiar la voz el corto se vuelve a cuadrar solo.
- **Español**, voz del usuario o de AI Studio (ver [VOZ.md](../video-base/VOZ.md)); la mezcla y el render los hace el motor.
- **Cualquier escenario y cualquier personaje**, con el mismo look: la plantilla separa el motor del look
  (`escenario.ts`: cielo, sol, luz de dos tonos, niebla, cámara, cartas) del sitio y la gente (`escena.ts`, que
  escribes tú). Ver [HISTORIA.md](HISTORIA.md), «Cualquier sitio y cualquier personaje».
- Ejemplos probados en los dos formatos: `ejemplos/puente/` (13 s, en el mundo del puente) y `ejemplos/pisa/`
  (15 s, un mundo nuevo: la plaza de Pisa, la torre que crece y se dobla, obreros y turistas).

Motor del estilo: `resources/motor/cartoon/` (lo llamamos `<motor>`). La plantilla es el corto del puente original
(`<motor>/plantilla/`, «The Bridge That Fell for a Song», 67 s): el look vive en sus valores; la historia vive en
`story.ts`, en el trazado de `build.ts`/`world.ts` y en los papeles de `cast.ts`.

## Reglas de la referencia (siempre)

La referencia es un canal estudiado en privado (`referencias/`: STYLE_BIBLE.md, informes/*.md; los cuadros se bajan
con `node <motor>/traer-referencias.mjs` y no viajan con la app).
- Esos videos son material de estudio. Nunca se suben, publican ni mandan.
- Nunca se copian sus guiones, personajes ni planos. Historia, personajes y voz son SIEMPRE propios.
- Nunca se dice el nombre del canal en la voz ni en la descripción.

Reglas del corto: sin rótulos dentro de la escena; subtítulos solo si el usuario los pide (los pone el motor con
`cartoon/subtitulos.json`, ver HISTORIA.md); la voz en un solo tono; los chistes son datos reales
investigados; mezcla equilibrada con prioridad en la voz (música a −13,5/−16 LU con ducking de −6 dB bajo la voz,
efectos −6 dB, voz sin tocar, verificada por `comprobar-sonido.py`); guarda después de cada paso.

## Pasos

El proyecto de cada video va en la carpeta de la línea `Carpeta: <nombre>` del mensaje (la pone TRAMA). Ahí:
`fuentes/`, `guiones/guion.md`, `cartoon/` (el corto), `voz/`.

1. **Tema y datos.** Una historia real y sorprendente con causa y efecto físicos (que se vea), y una analogía
   cotidiana que la explique. Los datos con su fuente arriba de `fuentes/investigacion.md`.
   Listo cuando cada dato del guion tiene fuente.
2. **Guion** (~3 palabras/s en español; la referencia: 3,7 en inglés), en `guiones/guion.md`, una frase por línea.
   Fórmula del puente:
   - **Gancho:** el hecho absurdo en una línea («Setenta y cuatro soldados tiraron un puente de hierro solo caminando.»).
   - **Escenario:** año, lugar, orgullo.
   - **Acción:** escalada en tres o cuatro golpes, cada uno un poco más grande.
   - **Chasquido:** el momento en que se rompe.
   - **Doble línea seca:** «Por suerte… / Por desgracia…».
   - **Explicación:** una idea física con una analogía cotidiana (el niño en el columpio); «Verás,» como bisagra.
   - **Consecuencia:** la regla que dejó.
   - **Remate:** vuelve al principio. El video acaba en la última palabra.
   - Nunca describas lo que el espectador ya ve.
   **Duración variable:** menos de 35 s → gancho, escenario, dos golpes, chasquido, analogía corta, remate; 35–50 s →
   tres golpes y «Verás»; 50 s o más → la fórmula entera. Palabras ≈ 3 × segundos.
   Listo cuando el guion cabe en la duración pedida y cada frase empuja la historia.
3. **Voz.** El usuario la graba o se genera en AI Studio después de aprobar el guion ([VOZ.md](../video-base/VOZ.md)).
   El motor la transcribe palabra por palabra, **pone el guion encima** (las palabras mal oídas o escritas con cifras
   heredan su tiempo) y lo deja en `voz/palabras.json`. Todo se cronometra con eso. Antes de la voz, las comprobaciones
   usan una voz estimada (`--voz-estimada`). Listo cuando hay voz aprobada (lo hace TRAMA).
4. **Plan de tomas** en `cartoon/story.ts`: copia la plantilla (`cp -R <motor>/plantilla cartoon`) y escribe la
   historia (cómo, en [HISTORIA.md](HISTORIA.md)).
   - `SHOTS`: id (1, 2, 3… en orden), a/b en cuadros con `pal()`, luz day/golden, modo de multitud, `tau` tiempo de
     historia, `rol` (qué comportamiento del mundo del puente toma prestado, si se usa ese mundo).
   - `XFADE`: fundidos de 6–8 cuadros en los cambios de lugar o de tiempo.
   - `FLASH_AT`: un flash blanco de 4 cuadros justo después del gancho.
   - `CAMS`: por toma, llaves `{f, dur?, cut?, s: f => {pos, look, fov, roll}}`.
   - `KICKS`: sacudidas de impacto (en segundos, con `seg()`).
   - `DOF`/`dofAt`: desenfoque por golpe. `FOREGROUND`: objetos cerca de la lente.
   - Cada reacción visual cae 0–3 cuadros antes de su palabra (`pal()` ya adelanta 2).
   Listo cuando `comprobar-historia.mjs` no marca ✘.
5. **Mundo.** Si la historia pasa en el pueblo del puente, reutilízalo con `rol`. Si pasa en cualquier otro sitio,
   escribe `escena.ts` y cambia `world.ts` por el escenario genérico (HISTORIA.md): la escena construye el sitio con las
   mismas piezas del look. Las piezas de la plantilla: `lights.ts` (LIGHTS y la paleta LOOK de cielo/río/nubes por luz),
   `shade.ts` (sombreado a dos tonos y `untone()`), `build.ts` (pueblo, casas y props Kenney CC0 recoloreados, con el
   recorte de lo que tapa una cámara), `paint.ts` (texturas pintadas en Canvas2D con las juntas pintadas como tintes
   oscuros), `world.ts` (cielo, niebla = color del horizonte, río, poses por cuadro, sol congelado por toma y relativo
   a la cámara).
6. **Personajes.** Cualquiera: trajes nuevos con `Outfit` y sus ganchos `sombrero`/`encima`, o un dibujo propio con
   `Pen` para lo que no es una persona (HISTORIA.md). `toon.ts`: la API `Pen` de Canvas2D, lienzo de 600×1000, suelas en y = 975, cabezas de frijol,
   extremidades de palo, contorno ciruela de ancho variable, biblioteca de caras. `cast.ts`: carteles que miran a la
   cámara, multitudes, cartas de efectos, parpadeos, ciclos de caminar; todos en la capa `NOINK`. `cardshade.ts`:
   cartas iluminadas por la luz de la escena, sin emisivo.
7. **Post** (`Bridge.tsx` + `ink.ts` + `lensblur.ts` + `grade.ts`): orden tinta → lente pre → lente principal → bloom →
   tono NEUTRAL → grade (MSAA 4). Todo parámetro en píxeles escala con el lado corto / 1080. No se toca.
8. **Sonido** en `cartoon/sonido.json` (formato en HISTORIA.md): música por secciones (tutti, marcha, tensión, suave,
   vals, paseo, silencio), efectos y ambientes anclados a palabras. El motor añade el flash y los golpes de `KICKS`,
   sintetiza los efectos, compone la banda (tema original de la skill, Si♭ mayor, 120 bpm) bajo la voz con ducking de
   −6 dB, mezcla a −15 LUFS / −1 dBTP y pasa `comprobar-sonido.py --corregir` para asegurar ≥ 16 LU de margen voz/música.
   **Cierra la imagen antes del sonido:** si cambian los tiempos, el sonido se rehace solo en el render. Listo cuando
   la hoja de sonido (`sonido.md` del render) no tiene «✘ tipo desconocido».
9. **Comprobar el look.**
   - `node <motor>/comprobar-historia.mjs . --formato vertical|horizontal [--voz-estimada]`: palabras, tomas, cámara
     cuadro a cuadro (ningún hold quieto ≥ 4 cuadros, glides 18–40, pico ≤ 25 px/cuadro a 720p, rolls), DOF ~1/3,
     flash, fundidos, primer plano.
   - `node <motor>/fotos.mjs . out/fotos/x_ 100,400 0.5 --formato … [--voz-estimada]`: fotos sueltas para mirar.
   - `node <motor>/traer-referencias.mjs` y `python3 <motor>/hoja-comparada.py hoja.jpg --nuestros … --ref …`: hoja
     comparada contra cuadros de referencia para un revisor (1–3 imágenes, veredicto de ≤ 200 palabras).
   - `python3 <motor>/comprobar-look.py out/fotos/x_*.jpg` (o el video con `tomas.json`): luma, negros, saturación,
     croma, líneas de tinta, limón y lavanda contra los rangos de la referencia, con un consejo para cada ⚠. Es la
     parte medible de «la misma calidad», sobre todo en mundos nuevos.
   Listo cuando no hay ✘, los ⚠ de look están arreglados o decididos, y las fotos pasan las trampas de lectura.
10. **Render final** (lo hace TRAMA al producir; sin la app: `node <motor>/probar.mjs . salida --formato … --voz voz.wav`).
    Remotion h264 crf 16, mux con `-map 0:v:0 -map 1:a:0` (Remotion escribe una pista de audio muda), portada, hoja de
    16 cuadros, `comprobar.mjs` de video-base (−15 LUFS, −1 dBTP) y **QA cuadro a cuadro** (`comprobar-video.py`:
    cuadros negros, blancos fuera del flash, congelados ≥ 12 cuadros, saltos sin planear, sonoridad y hojas de 2 s
    en `qa/`). Arregla lo que encuentre y vuelve a producir.
11. **Entregar.** El video, la portada y la hoja de sonido; en la respuesta, la historia en dos líneas y los ⚠ que quedaron.

## Formato

TRAMA manda `Formato: vertical` o `Formato: horizontal`. La composición `CartoonShort` sale de `datos/formato.json`
(1080×1920 o 1920×1080) y la tinta, la lente, el bloom y el rim de las cartas escalan con el lado corto, así que el
look es el mismo en los dos.
- **Vertical** (la referencia): un sujeto por plano, lente baja, primeros planos de caras y botas.
- **Horizontal** (YouTube): no es un vertical estirado. En `story.ts` usa `HORIZONTAL` (de `palabras.ts`): el ejemplo
  cierra el fov un 18 % para que el sujeto no se pierda, pon al sujeto a un tercio y deja ver el mundo a los lados
  (la calle, el río, la multitud); en los planos medios cabe un segundo personaje que reacciona.

## Valores finales del look (el puente tras 4 rondas de revisión; todo en la plantilla)

Empieza cada corto desde la plantilla: el look vive en estos valores; la historia en story.ts / el trazado de
build.ts / los papeles de cast.ts. Puntuaciones del revisor al final: color día 7, dorado 5–6, luz 5–6, tinta 6,
texturas 5–6, personajes 7, profundidad 6–7, composición 6–7.
- **Luces** (`lights.ts`, sol relativo a la cámara y congelado por toma):
  - day: az 75 / el 48, lit [1.58,1.5,1.33], shade [.30,.29,.36], lift [.05,.06,.11] (tinte frío SOLO en sombra),
    cielo #3e7fd2 → horizonte #b8d0ec, niebla = horizonte, 25→300 m, uSat 1.08, ~15 % de bruma azul pasados 60 m.
  - golden: az 6 / el 7 (sol bajo a contraluz), clave hacia #FFB36B ×1.5, sombra violeta-azul (fachada ≈ #444380),
    cielo #ffc47c → #8a6f8a, niebla melocotón solo pasados 50 m, disco solar #ffcf9e + bloom, sombras de contacto.
- **Albedos**: casas de ladrillo / crema / ocre / terracota apagados con zócalo, cornisa, alféizares, chimenea;
  alturas 7 / 8,4 / 9,8 m; piedra gris/beis cálida (−35 % de saturación); madera ocre C* ~51–58 con juntas casi
  negras; hierro oscuro y desaturado. Nunca limón, nunca caras lavanda iluminadas.
- **Tinta** (`ink.ts`): #030303, 5,1 px cerca (6 m) → 3,3 px lejos (90 m) a 1080×1920, pliegues ×0,8 desde 35°,
  saltos de profundidad desde 1 %, tinte de niebla 0,3 solo lejos; los personajes en la capa `NOINK` (llevan su tinta).
- **Lente** (`lensblur.ts` + `dofAt`): cInf en px a 1080: gancho/río CU 15–16, primeros planos 12–14, planos medios
  10–12, parque 7, vaivén dorado 5, generales/aéreos 0. Foco en los ojos de la primera fila.
- **Post** (`Bridge.tsx`): tinta → lente pre → lente → bloom (umbral 1,0, int. 0,5, 6 niveles, radio 0,6) → tono
  NEUTRAL → grade; MSAA 4. El grano existe pero va APAGADO (la referencia no tiene; cuadruplica el archivo).
- **Personajes**: cabezas de frijol h/w 0,94, tinta ciruela #241726, ojos a 0,26 W, sin rubor, 14 expresiones;
  adultos de 3,5 cabezas; rebote al caminar 5 %, inclinación 1–7°, zancada de 0,8 m con el pie plantado; parpadeos
  cada 0,5–2,3 s; sombra de contacto ~0,5 bajo los pies + cola en la dirección del sol de día; rim dorado solo por
  dentro (nunca una copia desplazada por fuera).
- **Cámara** (`story.ts`): cortes en los saltos grandes, glides smootherstep de 18–40 cuadros, todo hold avanza
  (ningún hold quieto ≥ 4 cuadros), sacudidas que cambian de signo y se apagan en 7 cuadros, rolls de 4–4,6°, objetos
  en primer plano (`FOREGROUND`) en ~1/3 de las tomas.

## Objetivos del look (medidos en la referencia; ver referencias/informes/)

- **Tinta:** líneas del mundo ~3 px a 1080 de ancho, casi negro #0b0a0c, casi constantes con la distancia. Solo
  siluetas, saltos de profundidad y pliegues. Sin línea en uniones pared/suelo ni en el horizonte. A los personajes no
  los perfila la tinta del mundo; la suya es ciruela #201628–#2f1d28, más gruesa en el lado de sombra.
- **Color:** luma media de día ~0,57; p5 sin tinta ~0,23 (sin negros aplastados); C* p90 iluminado ~55; cielo de día
  arriba ~#5e93d9, horizonte 1,28× más claro. Dorado: horizonte melocotón #ffd08a, sombras violeta-azul (nunca
  marrón), sol a contraluz.
- **Profundidad:** DOF en ~1/3 del tiempo (CU, MS, insertos), cInf 10–16 px a 1080, foco en los ojos; los planos de
  situación y generales nítidos. Niebla = color del horizonte, 25→420 m de día, 20→360 m dorado. Bloom solo en
  emisivos HDR (umbral 1,0).
- **Cámara:** cortes secos en los saltos grandes; lo demás, glide smootherstep de 18–40 cuadros, pico ≤ 25 px/cuadro
  a 720p. Todo hold empuja 0,15–0,35 %/cuadro, 0,6 %/cuadro en las palabras de golpe. Rolls de 4–5°. Sin cámara en
  mano. Las sacudidas cambian de signo cada cuadro y se apagan en 7.
- **Personajes:** ~3,5 cabezas de alto, piernas de 1,4; extremidades de ~0,055 del ancho de la cabeza, manos de
  punto de tinta; cabeza de frijol (h/w ~0,93, barbilla más estrecha, coronilla más puntiaguda); sin rubor ni brillos
  en los ojos; caras a brillo ~0,93; rebote al caminar 3–7 %, inclinación 1–7°, pies plantados; parpadeos cada
  0,5–2,3 s, de 4 cuadros.

## Bucle de igualar el look (cómo se llegó al puente; para cualquier «que se vea como X»)

1. **Mide la referencia primero**: un análisis por tema (movimiento, profundidad, texturas, personajes, luz, contorno,
   grade), cada uno con números, no adjetivos, en `referencias/informes/<tema>.md` (ya están los del puente).
2. **Cajas de arena, un dueño por archivo**: copias del corto por dueño — cámara (story.ts), mundo (world, lights,
   shade, grade), materiales (paint, build), personajes (toon, cast, cardshade), post (ink, Bridge, lensblur). Cada uno
   edita solo los suyos y mira fotos con `fotos.mjs`.
3. **Junta** los archivos de cada dueño en el corto, compila (`comprobar-historia.mjs` lo hace) y vuelve a copiar el
   corto a cada caja antes de la siguiente ronda.
4. **Verifica** con un revisor nuevo: hojas comparadas (`hoja-comparada.py`), nota de 1 a 10 por área (color día /
   dorado, luz, tinta, texturas, personajes, profundidad, composición) y una lista numerada de arreglos con cuadros.
5. Los contratos entre dueños son constantes exportadas (`NOINK` de ink.ts, `dofAt`/`FOREGROUND` de story.ts,
   `LIGHTS`/`LOOK` de lights.ts): cambiar uno es avisar a todos los que lo leen.

## Trampas (de la skill)

- Los materiales del kit de naturaleza de Kenney son turquesa: se recolorean por nombre de material en build.ts.
- Las cámaras acaban dentro de las casas: el recorte de líneas de visión de build.ts/world.ts quita lo que tapa
  cualquier rayo de cámara.
- La tinta en la misma pasada que el DOF se pierde: la tinta es su propia pasada, antes del desenfoque.
- Los parámetros en píxeles escalan con la resolución (las fotos a 0,5 y el final a 1).
- Remotion escribe una pista de audio muda: el mux va con `-map 0:v:0 -map 1:a:0` (lo hace el motor).
- Los `.ts` sueltos dentro de `out/` rompen la compilación: llámalos `.txt`.
- El grano de película a 2,5 % multiplica el archivo y se vuelve papilla en YouTube: apagado.
- El transcriptor escribe cifras con dígitos y a veces oye otra palabra: el motor pone el guion encima, pero ancla
  `pal()` a palabras, no a cifras, y si una palabra no está, `comprobar-historia` lo marca.

## Trampas de lectura que cazó el revisor (revisa cada prop y cada toma nueva)

- Un columpio dibujado con una sola cuerda que desaparece detrás del niño se lee como un AHORCADO. Siempre dos
  cuerdas a una tabla ancha con el niño entre ellas (`swingKid`), y un marco cuyas patas libren el arco.
- Props a menos de ~2 m de la lente se vuelven manchas gigantes cortadas en el borde. Si una cámara se mueve, vuelve
  a mirar los props cerca de su nueva posición.
- Un arbusto en primer plano cortado por el borde se lee como una «bola verde»: un primer plano se reconoce o no va.
- Banderas: rojo + estrella amarilla se lee como la de Vietnam. Usa la bandera de la época (la cruz de San Jorge
  para Inglaterra en 1831).
- Los letreros pintados iluminados por un sol lateral se vuelven gris-azul ilegibles: la cara del letrero sin luz.
- El rim dorado como copia desplazada por fuera convierte cada sombrero en un marco: solo por dentro, cabeza y torso.
- Barandillas a la altura del pecho atraviesan a los personajes: lente a ~2,5 m para que crucen piernas, no torsos.
- Un hold plano se lee como congelado en el QA (tramo ≥ 12 cuadros): todo hold necesita su empuje.
