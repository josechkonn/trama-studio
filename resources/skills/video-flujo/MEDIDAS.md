# Las referencias, medidas con números

El método de la skill claude-animated-shorts aplicado a Flujo: **medir la referencia antes de crear**, con números y
no con adjetivos, medir lo nuestro con la misma vara y convertir la diferencia en reglas y comprobaciones. Lo que se
mide es **cómo se mueve, se ve y suena** un motion graphics de oficio; **qué** se cuenta, con qué idea, personaje o
forma, sigue siendo libre.

- Medidor: `python3 <motor>/flujo/medir-estilo.py video.mp4 carpeta` (flujo óptico, cortes, Vision OCR,
  color en CIELAB, composición, golpes del audio). Los números de cada referencia: `referencias/medidas/*.json`.
- Comprobación: `python3 <motor>/flujo/comprobar-estilo.py video.mp4` mide el render con la misma vara y dice qué se
  sale y cómo arreglarlo. Va dentro de cada render (`auditoria.json` → `estilo`) y de `probar.mjs`.
- Medidas hechas sobre los **originales** (R1 agencia, 24,2 s; R4 spot de música, 8,9 s). Los videos filmados de una
  pantalla (R2 idiomas, R3 demo de producto y los nuevos) se miden aislando la pantalla cuadro a cuadro; pendientes de
  añadir con el mismo medidor.

## Las medidas (mediana [p10–p90]; longitudes en % del lado corto del cuadro)

| | R1 agencia | R4 spot de música | Flujo antes | Regla |
|---|---|---|---|---|
| **Movimiento** | | | | |
| Cuadros sin ningún cambio visible | 19 % | 13 % | 22 % | ≤ 25 % |
| Tramo quieto más largo (sin el final) | 0,68 s | 0,90 s | 0,47 s | ≤ 1,0 s |
| Velocidad de lo que más se mueve, por cuadro | 1,26 % [0–8,3] | 1,48 % [0–6,5] | 0,56 % (ejemplo nuevo: 0,62–0,64) | ≥ 0,9 % |
| Duración de un movimiento | 0,72 s [0,2–1,95] | 0,73 s [0,5–2,4] | 0,78 s | 0,3–1,5 s |
| Dónde cae el pico de velocidad | 29 % del movimiento | 15 % | 36 % | < 40 %: sale rápido y frena |
| Movimientos con resorte (rebote al llegar) | 33 % | 0 % | 13 % | en lo que «aterriza» |
| **Escena** | | | | |
| Cambios de escena cada 10 s | 9,1 | 9,0 | 5,6 | 7–12 |
| Una escena dura | 0,84 s [0,6–2,1] | 0,77 s [0,6–1,5] | 1,0 s [0,6–3,6] | p90 ≤ 2,2 s |
| Una transición dura | 0,11 s | 0,09 s | 0,10 s | 3–4 cuadros de cambio fuerte |
| **Tipografía** (Vision OCR) | | | | |
| Alto de letra | 4,95 % [2,8–8,3] | 5,26 % [3,9–12,2] | 5,56 % | 4–6 % el texto principal; 8–12 % el golpe |
| Palabras en pantalla a la vez | 2 [1–7] | 3 [1–21] | 3 | 1–3 (una frase corta) |
| Grosor del trazo / alto de la línea | 0,16 | 0,13 | 0,18 | 0,12–0,17 (semibold–bold, no black) |
| Vida de un texto en pantalla | 0,4 s [0,2–1,8] | 0,4 s [0,2–0,8] | 2,2 s | ≤ 1,0 s: cinética, palabra a palabra |
| Texto centrado | 54 % | 52 % | 33 % | ≥ 40 % |
| En mayúsculas | 17 % | 7 % | 1 % | minúsculas; mayúsculas solo de golpe |
| **Color** | | | | |
| Colores que pesan (> 5 % del video) | 3 | 2 | 5 | 2–3: fondo neutro + UN acento |
| Superficie del acento (mediana) | 0,13 % | 0,02 % | 1,8 % | ≤ 2 %: palabra clave, línea, logo |
| Fondo oscuro | 45 % | 100 % | 80 % | libre (claro u oscuro, pero uno por escena) |
| Brillo alrededor del acento | 22 | 0–22 | 3,8 | glow en el acento claro sobre oscuro |
| Viñeta (esquinas / bordes) | 1,0 | ≥ 0,8 | 0,73 | ≥ 0,85: casi sin viñeta |
| Grano fino | 1,0 | 1,3 | 1,3 | ~1 (sutil) |
| **Composición** | | | | |
| Ocupación del cuadro | 1,6 % | 3,1 % | 5,9 % | ≤ 4,5 %: un protagonista y mucho aire |
| Elementos a la vez | 2 | 2 | 4 | ≤ 3 |
| Pantallas casi vacías (solo fondo + 1 cosa pequeña) | 45 % | 26 % | 14 % | el vacío es parte del ritmo |
| **Ritmo y sonido** | | | | |
| Tempo de la música | 126 bpm | 105 bpm | — (sin música) | 100–125 bpm con pulso claro |
| Golpes de audio por segundo | 3,5 | 3,4 | 1,1 | ≥ 2,5 |
| Golpes visuales a ≤ 2 cuadros de un golpe sonoro | 61 % | 56 % | 13,5 % | ≥ 40 % (objetivo 55 %) |
| Sonoridad | −14,2 LUFS | −14,1 LUFS | −17,9 | (TRAMA masteriza a −16 con voz) |

## Lo que cambió en el motor por estas medidas

- **Pulso** (`flujo/pulso.py`): sin música elegida, Flujo compone su propia cama electrónica (bombo, palmas, hi-hats,
  bajo, acordes, arpegio) eligiendo **tempo y fase** para que las transiciones y entradas, ya ancladas a la voz,
  caigan sobre las corcheas; con una música elegida sin punto de inicio, busca el inicio que alinea sus golpes con la
  imagen. Golpes de audio 1,1 → 3,4 por segundo; sincronía 13,5 % → 38,5 % sin tocar la partitura.
- **Viñeta** (`Fondo.tsx`): de 0,28 de negro desde el 55 % a 0,06 desde el 70 %.
- **Tipografía cinética que vuela** (`Texto.tsx`, `animar.ts`): en las referencias la cámara no se mueve (flujo global
  0) y lo que va rápido es un elemento pequeño (~5 % del cuadro) que llega, el 59–65 % del tiempo. Flujo lo hacía el
  36 %: cada palabra recorría ~20 px en 0,2 s. Ahora `palabra` y `letra` duran según el texto (~0,25 s por palabra,
  ~0,045 s por letra, no un tiempo fijo), cada pieza vuela ~1 tamaño de letra con ease-out cúbica, `sube` recorre 150
  px y `desenfoque` también desplaza. En el ejemplo: velocidad 0,40 → 0,62–0,64, cuadros quietos 29 % → 14–16 %.
- **La revisión visual** ya no avisa de «pantalla casi vacía» ni «muy oscura» por una palabra sobre un fondo limpio
  o negro (las referencias lo hacen el 17–26 % del tiempo); solo de una pantalla vacía de verdad (> 97 % lisa).
- **Comprobación de estilo** en cada render.

## Lo que decide la partitura (y mira la comprobación)

1. **Escenas cortas**: una cada ~0,8 s, ninguna de más de ~2 s. Una frase larga se parte en dos encuadres.
2. **Tipografía cinética**: 1–3 palabras a la vez, que viven ≤ 1 s y se reemplazan al ritmo de la voz; el titular,
   centrado, al 4–6 % del lado corto; el golpe al 8–12 %; semibold–bold, nunca black.
3. **Un acento**: fondo neutro (negro, blanco roto o un gradiente oscuro) y un color de acento que ocupa poco (la
   palabra clave, una línea, un logo), con brillo cuando es claro sobre oscuro.
4. **Aire**: un protagonista por pantalla, 2–3 elementos como mucho; pantallas casi vacías entre golpes.
5. **Movimientos rápidos que frenan**: entrada de 0,3–0,7 s con el pico de velocidad al principio (ease-out), resorte
   solo en lo que aterriza; nada de deriva lenta como movimiento principal.
6. **En el golpe**: las entradas y transiciones fuertes en palabras que caen sobre el pulso; el motor alinea la
   música, pero una partitura con eventos cada 0,25–0,5 s le da dónde alinear.
