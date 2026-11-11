# Dirección de motion graphics (skill motion-video-director dentro de Flujo)

Flujo lleva dentro el criterio de la skill **motion-video-director** (`<skills>/motion-video-director/SKILL.md`): la
forma de pensar de un director, productor, motion designer, editor y diseñador de sonido a la vez. Aquí está
**traducida al motor de Flujo**: lo que la skill hace con su propio renderizador (Canvas, Three.js, GSAP en Chrome),
en TRAMA lo haces con la partitura, los elementos del kit y los componentes propios. El motor ya ancla todo a la voz,
mide el movimiento, mezcla el sonido y masteriza: tú pones la dirección.

**La herramienta principal son las escenas de autor** (`"lienzo"`, [PARTITURA.md](PARTITURA.md#escenas-de-autor-lienzo)):
cada escena importante la diseñas entera como un componente tuyo, con la técnica que pida la idea
([TECNICAS.md](TECNICAS.md)) y el kit de autor (`../kit/autor`: texto 3D, partículas, cursor, stickers, isometría,
filtros líquido y de dibujo a mano, stop motion). Así se llega al nivel de los ejemplos de la skill (un portátil 3D
sobre un cielo real, una portada editorial con un televisor, un personaje pixel-art): con piezas de serie no se llega.

**Lee de la skill original** (es corta y densa): §3 Director, §4 Intensidad, §5 Catálogo, §7 Principios de
animación, §8 Color y composición, §9 Sonido, §11 3D, §12 Tipografía, §14 Recetas A–D y §15 Control de calidad.
**No apliques** lo que TRAMA ya hace a su manera: el mensaje de bienvenida (§0a), conectar MCPs y `.env` (§0b–0c: las
claves están en Configuración → APIs de recursos y el buscador las usa solo), la estructura de carpetas y
`PROGRESS.md` (§1), esperar el MP3 de ElevenLabs (§2, §10: la voz la pone TRAMA después de este turno), su
`render.js` y `preview.mjs` (§2, §2b: aquí son `probar.mjs` y `revisar.mjs`) y el navegador Playwright (§16: aquí
`buscar-recursos.mjs`).

## 1. Primero, la intensidad (§4)

Antes del guion, clasifica el pedido y escribe en `fuentes/concepto.md` una línea: `Intensidad: N — tipo — por qué`.

| Intensidad | Tipo | Escenas | Transiciones | Efectos de sonido |
|---|---|---|---|---|
| 5 · hiper | reel, gancho, marca personal, showcase | 0,6–1,5 s | `zoom`, `barrido`, `color` (con motivo), `giro`; golpes de cámara | casi en cada golpe, variados |
| 4 · alta | anuncio social, UGC | 1–2 s | `zoom`, `morph`, `barrido`, `forma` | en cada cambio de mundo y llegada clave |
| 3 · media | educativo, tutorial | 2–3 s | `morph`, `paneo`, `forma` | en los cambios de sección y revelaciones |
| 2 · claridad | SaaS, producto, explicativo | 2–4 s | `morph`, `foco`, `paneo`, `zoom` suave | sutiles: clics, swish, un impacto en el logo |
| 1 · sobria | corporativo, finanzas, salud | 3–5 s | `foco`, `fundido`, `paneo` lento | casi ninguno; música y silencio |

Regla de la skill: **cuanta más confianza y claridad pide el mensaje, menos movimiento decorativo**. Cada efecto sirve
a la atención, al énfasis o a la transición; si no, sobra. Las leyes de Flujo (nada quieto más de 1 s) se cumplen en
todas las intensidades: a intensidad 1 el movimiento es un empuje lento de cámara y una entrada suave, no un destello.

## 2. La historia (§3)

- Estructura: **Gancho (0–3 s) → Problema → Solución → Prueba → Llamada a la acción**. Las funciones se cuentan como
  resultados («ahorra cinco horas a la semana», no «tiene automatización»).
- Gancho: afirmación audaz, interrupción del patrón, pregunta, resultado primero o sorpresa visual en el primer
  cuadro. **Nunca** un logo de entrada.
- Prueba: interfaz real (`captura` → `ui`), números (`contador`, `grafico`), antes y después. Simplifica la interfaz
  real (zoom, máscara, resalte) en vez de inventarla.
- Una idea por escena; texto en pantalla ≤ 6–8 palabras; tiempo de lectura ≈ 0,3 s por palabra + 0,5 s (`lectura`).
- Ritmo variado: rápido–rápido–pausa. La llamada final se dice y se ve, en pantalla ≥ 2 s (`cola` ≥ 1,5).

## 3. Animación (§7) → entradas y acciones

| Principio de la skill | En la partitura |
|---|---|
| Entradas 200–500 ms con easeOut, salidas más rápidas | `entra.dura` 0,25–0,5; `sale.dura` ≤ 0,8 × la entrada |
| Escalonar lo relacionado 40–80 ms | elementos hermanos con `"en"` en la misma palabra y `"mas"`: 0, 0.06, 0.12… |
| Anticipación, rebote (overshoot 5–10 %) y asentamiento | `entra.como`: `escala` o `rebote`; `acciones`: `pulso` al aterrizar |
| Aplastar y estirar, arcos | `salta` (personaje), `mueve` con un punto intermedio en arco (dos `mueve` seguidos) |
| Un punto focal por momento; el siguiente cerca del anterior | `aparta` lo que ya se dijo; coloca lo siguiente a menos de un tercio de pantalla |
| Primero el movimiento, después el texto | la forma o la imagen entra con `"mas": -0.3`, el texto en la palabra |
| Continuidad de dirección (adelante = izquierda→derecha) | `barrido`/`desliza` siempre en el mismo sentido en todo el video |
| Una sola familia de curvas por proyecto | `identidad.movimiento` decide; no mezcles `elastico` y `mecanico` |

## 4. Color y composición (§8)

- **60-30-10**: fondo dominante (60), secundario/superficies (30), acento solo en lo que importa (10). Un color, un
  significado en todo el video.
- Contraste del texto ≥ 4,5:1 (≥ 3:1 en titulares grandes). Sobre foto: `trato` + `oscurecer`/`aclarar`.
- Esquemas: complementario para que salte, análogo para calma, monocromo + un acento para lo premium. Con marca, sus
  colores mandan: deriva tonos, no inventes matices.
- Regla de tercios, aire para el texto, espacio en la dirección en que mira el sujeto. Zonas seguras en vertical:
  nada importante en los ~220 px de arriba, los ~420 de abajo ni los ~140 de la derecha.
- Como mucho 2 tipografías (+1 manuscrita de acento).

## 5. Tipografía cinética (§12)

**Sistemas de pareja que funcionan** (elige uno según la identidad):
(a) grotesca finísima para el relleno + negra/heavy para la palabra clave; (b) grotesca gruesa + rotulador a mano;
(c) una sola display geométrica, contraste solo por escala; (d) serif para titulares + sans pequeña para la interfaz.
**Jerarquía por escala, peso y color**: la palabra clave 2–4× el tamaño del relleno, una por grupo, en el acento.

| Recurso de la skill | Cómo se hace en Flujo |
|---|---|
| Desenfoque por palabra (12→0 px, y +20→0, 180–250 ms) | `entra.como: "desenfoque"` o `"palabra"`, `dura` 0.25 |
| Letra a letra escalonada 20–40 ms | `entra.como: "letra"` |
| Máquina de escribir / buscador | `entra.como: "escribe"`, acción `escribe` |
| Contador que rueda (38→48→50, frena) | `contador` + acción `cuenta` |
| Cambio de palabra en el mismo sitio («Zero Alignment → Zero Momentum») | transición `morph` de un `texto` al de la siguiente, o dos `texto` en el mismo x/y con `sale`/`entra` |
| Subrayado / resalte de la clave | `subraya`, `resalta`, `destacar` |
| Scramble/decodificar, estela de eco en el acento, colapso del tracking, texto en arco, disolución letra a letra, texto 3D extruido | **componente propio** (recetas abajo) |
| Acabado: degradado de 2 paradas, bisel leve, glow (copia borrosa del acento detrás), 3–6 % de grano | `brillo` en el texto, `identidad.acabado: "grano"`; el degradado, en un componente |

## 6. Sonido (§9) → plan de sonido

El motor pone cada efecto en su cuadro; tú eliges los archivos con el MCP `sonido-trama` (`escribir_plan_sonido`).
- El trío: **riser** (antes de una revelación) → **impacto** (el golpe) → **whoosh** (movimiento y transición). Capas:
  grave + medio con pegada + agudo de aire.
- Más grande o pesado = más grave y lento; pequeño y rápido = agudo y corto. El transitorio cae en el cuadro del
  pico visual (±1 cuadro: el motor lo alinea).
- Mapa: clics/pops/ticks → interfaz; swish/whoosh → movimiento y textos que vuelan; riser → antes de revelar; sub
  drop/boom → el gran golpe o el logo; glitch → glitch; obturador → destello/congelado; papel → collage; ambiente →
  realismo.
- A intensidad 1–2 no se sonoriza todo; a 5, casi cada golpe, con muestras variadas (sin repetir el mismo whoosh).
- Silencio alrededor del golpe del logo: lo vende.
- **Fuentes**: con Freesound conectado, `buscar-recursos.mjs sfx "<sonido>"` baja efectos CC0 a `sonido/efectos/`;
  con ElevenLabs, `sfx --generar "deep cinematic boom with long tail" --segundos 2` crea uno a medida (gasta
  créditos: uno o dos por video, para el golpe principal). Ponlos en el plan en su categoría.

## 7. 3D cuando importa (§11)

2D nítido por defecto; **3D para los momentos héroe** (revelación, producto, dato, logo, transición): como mucho un
gran momento 3D cada 5–10 s a intensidad ≤ 3.
- **Pop 2D→3D** sin componente: una `tarjeta`/`ui`/`imagen` con `entra.como: "gira3d"` y `rot`, sombra `dura` y
  después vuelve a plano; transición `giro` para pasar de escena como una tarjeta.
- **3D de verdad** (producto que orbita, logo extruido, túnel de luz, tarjetas flotando en perspectiva): componente
  propio con `@remotion/three` (`ThreeCanvas`) y `three`. La cámara: empuje lento 0,5–2 %/s en las pausas, órbita
  20–40° para productos; FOV 30–45 = premium, 60–75 = energía.

## 8. Lottie, librerías y componentes propios (y el kit de autor)

El **kit de autor** (`import { … } from '../kit/autor'`) trae hechas las piezas difíciles: `Texto3D` (texto extruido en
three.js desde una `.ttf`), `Particulas` (polvo, confeti, explosión), `Cursor` (con arco y clics), `Sticker`, `iso` y
`BloqueIso` (isometría), `DefsLiquido` (gooey), `DefsHervor` (línea que tiembla), `Grano`, `aPasos` (stop motion y
cel «a dos»), `azar` (aleatorio con semilla) y las curvas (`tramo`, `outExpo`, `outBack`, `outElastic`, `inOutCubic`).

Además del kit tienes estas librerías (ya instaladas en el runtime de video); úsalas en `flujo/componentes/*.tsx`.
Todo depende de `t` (sin relojes ni aleatorio sin semilla): el ensayo y el render final deben dar el mismo cuadro.

| Librería | Para qué |
|---|---|
| **Elemento `lottie`** (sin código) | Íconos y personajes animados de LottieFiles: `{"tipo": "lottie", "src": "recursos/lottie/x.json", "ancho": 0.3, "bucle": true, "velocidad": 1}`. Arranca en su `entra` |
| `@remotion/lottie` | Lottie dentro de un componente (con `Freeze` para fijar el cuadro) |
| `gsap` | Líneas de tiempo con sus curvas (`expo.out`, `back.out(1.7)`…): créala en pausa y llévala a `t` con `.seek(t - el.entra.t)` |
| `@remotion/noise` | Ruido determinista (`noise2D('semilla', x, y)`) para temblores, deriva orgánica, partículas |
| `@remotion/shapes`, `@remotion/paths` | Estrellas, polígonos, flechas; trazos que se dibujan (`evolvePath`) |
| `@remotion/motion-blur` | Desenfoque de movimiento real (`<Trail>`/`<CameraMotionBlur>`) para barridos y ecos |
| `@remotion/layout-utils` | `fitText`/`measureText`: que un titular llene el ancho exacto sin cortarse |
| `three`, `@remotion/three` | Los momentos 3D |
| `p5`, `p5.brush` | Solo como generador de formas/ruido en código (sin su bucle de dibujo): Flujo no usa WebGL fuera de `ThreeCanvas` |

**Recetas de componentes** (puntos de partida):

```tsx
// Scramble/decodificar: glifos al azar (con semilla) que se resuelven letra a letra hacia el texto final.
import React from 'react'
import { random } from 'remotion'
export default function Decodifica({ t, el, paleta, fuente, texto = 'ORDEN', tam = 120 }: any) {
  const p = Math.max(0, t - el.entra.t)
  const glifos = '!<>-_\\/[]{}=+*^?#ABCDEFXYZ0123456789'
  const s = texto.split('').map((c: string, i: number) => (p > 0.05 * i + 0.35 || c === ' ' ? c : glifos[Math.floor(random(`${i}-${Math.floor(p * 24)}`) * glifos.length)])).join('')
  return <div style={{ fontFamily: 'Menlo, monospace', fontSize: tam, fontWeight: 800, color: paleta.texto, letterSpacing: '0.04em' }}>{s}</div>
}
```

```tsx
// Estela de eco en el acento (receta D): 4 copias desplazadas que se apagan = desenfoque de movimiento con color.
export default function Eco({ t, el, paleta, fuente, texto = 'Your', tam = 260 }: any) {
  const p = Math.min(1, Math.max(0, (t - el.entra.t) / 0.5))
  return <div style={{ position: 'relative', fontFamily: fuente, fontSize: tam, fontWeight: 900 }}>
    {[4, 3, 2, 1].map((k) => <div key={k} style={{ position: 'absolute', left: k * 14 * (1 - p * 0.6), top: k * 10 * (1 - p * 0.6), color: paleta.acento, opacity: 0.18 * (5 - k) * (1 - p * 0.5) }}>{texto}</div>)}
    <div style={{ position: 'relative', color: paleta.texto }}>{texto}</div>
  </div>
}
```

```tsx
// GSAP: una línea de tiempo en pausa que se lleva al segundo exacto (determinista).
import React, { useMemo, useRef, useLayoutEffect } from 'react'
import gsap from 'gsap'
export default function Insignia({ t, el, paleta }: any) {
  const ref = useRef<HTMLDivElement>(null)
  const tl = useMemo(() => gsap.timeline({ paused: true }), [])
  useLayoutEffect(() => {
    tl.clear().fromTo(ref.current, { scale: 0, rotate: -40 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(1.8)' })
      .to(ref.current, { borderRadius: '50%', duration: 0.35, ease: 'expo.inOut' }, '+=0.2')
  }, [tl])
  tl.seek(Math.max(0, t - el.entra.t), false)
  return <div ref={ref} style={{ width: 260, height: 260, background: paleta.acento, borderRadius: 24 }} />
}
```

Otras que la skill usa y se hacen así: **colapso de tracking** del logo (letterSpacing de 0,6 em a 0 con
`kit.salida`), **texto en arco** (`<textPath>` de SVG), **túnel de estelas** (líneas radiales con `@remotion/noise`),
**pila de tarjetas que se baraja en cada golpe y explota en rejilla** (receta D), **ventana de papel rasgado**
(máscara SVG con borde de `noise`), **marco 3D bajo un foco** (receta B).

## 9. Recetas de la skill (§14) en Flujo

Léelas en la skill: cuatro videos de referencia desarmados cuadro a cuadro. **Son de dónde sacar ideas y medidas, no
plantillas** (la identidad propia de este video manda):
- **A · Reel premium con subtítulos** (intensidad 3–4): relleno fino + clave enorme con degradado; contador con
  tarjetas de fotos en arco que entran escalonadas 80 ms (`escala`, `mas` 0,08); píldoras que nacen de un punto
  (`entra.como: "punto"`).
- **B · Documental de origen** (intensidad 5): cada frase, un mundo nuevo (`fondo` distinto en cada escena, `textura`
  de papel con grano, `negro` para el golpe); caja de selección que gira y se vuelve insignia (componente); collage
  con recortes (`--recortar`) y palabras a mano en el acento.
- **C · Lanzamiento SaaS** (intensidad 2–3): foto calmada desaturada de fondo (`trato`); orbes del acento que se
  condensan en íconos (`morph`); ventanas reales que salen en abanico 3D (`gira3d`); monitor que se aplana en línea y
  la cámara lo atraviesa (`zoom`); logo con rebote y colapso de tracking.
- **D · Promo cinética de agencia** (intensidad 4, al pulso): fondos blanco↔negro alternos con un solo acento; la
  palabra con estela de eco; pila de tarjetas que se baraja en cada golpe y explota en rejilla; botón que se aplasta
  en círculo.

Gusto común de las cuatro: un solo acento lleva todo el énfasis; las claves llevan tratamiento y el relleno calla;
cada frase es una idea visual nueva; mundo 2D con 3D solo en los picos; la prueba real entra como tarjeta; el sonido
marca los **cambios**, no cada palabra.

## 10. Material: buscar con calidad

Con las APIs conectadas el buscador sube de nivel solo (`node <skill>/scripts/buscar-recursos.mjs apis` dice cuáles):
- `foto` usa primero **Pexels, Unsplash y Pixabay** (fotografía profesional), después Openverse/Wikimedia.
- `clip "<consulta>" --vertical` baja **clips de video reales** (Pexels/Pixabay), recortados, sin audio y con su
  fotograma `.jpg` para mirarlos: fondos `{"tipo": "video"}` o elementos `video`. Una o dos escenas con imagen en
  movimiento real cambian el nivel del video.
- `lottie "<consulta>"` baja animaciones de **LottieFiles** (sin clave) con su vista `.png`.
- `web "<consulta>"` / `leer <url>` (Firecrawl) traen páginas enteras en Markdown a `fuentes/web/` para investigar con
  fuentes primarias.
- `sfx` (Freesound / ElevenLabs), arriba.
Mira cada recurso antes de usarlo (que se entienda en medio segundo, sin marcas de agua) y deja su crédito.

## 11. Control de calidad de director (§15), en `fuentes/revision.md`

Además de las preguntas de `REVISAR.md`, responde con sí/no:
- [ ] El gancho llega en ≤ 3 s y no es un logo; la llamada final se ve ≥ 2 s.
- [ ] La intensidad elegida se nota (duración de escenas, transiciones y sonido acordes a la tabla del punto 1).
- [ ] Un foco por momento; el siguiente aparece cerca del anterior.
- [ ] Texto en zonas seguras, contraste ≥ 4,5:1, ≤ 8 palabras en pantalla a la vez.
- [ ] 60-30-10: el acento solo en lo importante.
- [ ] Como mucho 2 tipografías; jerarquía por escala, peso y color.
- [ ] Un momento héroe (3D, Lottie, clip real o receta de componente) cada 5–10 s, no más.
- [ ] Los efectos de sonido marcan los cambios, variados, sin repetir el mismo archivo seguido.
- [ ] Cada recurso con su crédito en `recursos/creditos.json`; ninguno con marca de agua.
