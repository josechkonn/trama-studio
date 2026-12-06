# Cine adaptive subtitles

The Cine audiovisual style (`estiloUsuario.id === "cine-director"`) has ten adaptive treatments for the spoken
subtitles. They are **alternatives, not a list you see all at once**: the montage picks one per phrase from the shot's
composition and geometry, keeps the common readable stack as the baseline, and reserves the loud treatments for short
phrases.

Nothing is stroked and nothing is boxed. A treatment never paints a thick glyph outline (the creator rejected «borde
grueso») and the Cine document declares no libass `Caja` — the opaque box style of the shared look — so a caption can
never cover another caption with a filled plate. The depth effects are thin vector geometry placed on the row they
belong to, and the depth word of the silhouette treatments is clipped away from every reading row.

## The ten treatments

| # | Treatment | What it does |
|---|-----------|--------------|
| 01 | Behind the subject | A decorative giant keyword clipped by the subject's **real silhouette** (`\iclip`) *and* by every reading row, plus the full phrase readable in the free box. On a short keyword that really crosses a row, the rectangle gives way to the **glyph knockout** (see below). |
| 02 | Sandwich | The same clipped keyword (a little more transparent) plus one thin accent bar beside the reading block. |
| 03 | Stack | The common baseline: crisp text on the shared soft shadow, no outline. |
| 04 | Selection | A true selection frame: a **thin lightly dashed rectangle** padded outside the keyword's real glyphs with **one luminous square at each corner** — no thick glyph outline, no filled plate. |
| 05 | Impact | The keyword in accent ink and capitals with a small settle — no zoom, no flash, no second drawing. |
| 06 | Rules | Two hairlines above and below the keyword row, placed inside the free gap the layout leaves there. |
| 07 | Perspective | The keyword leans back with a shear. |
| 08 | Window | Two thin vertical brackets around the keyword row. A shape only: no scrim, no transparency window, nothing filled. |
| 09 | Echo | Ghost copies *behind* the crisp word, each clipped to its own row band, fading in on its spoken frame. |
| 10 | Orbit | Short units arranged around the subject; if the units would touch each other or leave the frame, the quiet stack takes over. |

## One quiet reading layout

Every treatment is painted through the same layout (`maquetarFilas`), so the reading rules do not depend on which
effect was chosen:

- **Real glyph extents.** Row heights follow line-aware Poppins ink bounds (`extremosLinea`, preserving full headroom for accented capitals 0.42·`\fs`, accented lowercase 0.35·`\fs`, tall ascenders 0.32·`\fs` and descenders 0.31·`\fs`, without reserving empty vertical air when a line has none) and widths come from Poppins advances (`anchoVisual`), measured with the same libass the render uses. The shared `anchoInk` estimate stays as the conservative fitting metric.
- **A compact gap between every pair of rows**, proportional to the taller of the two (`HUECO`, and tighter `HUECO_EDITORIAL` for bold editorial stacks), so related lines read as one cohesive block with zero glyph-to-glyph overlap regardless of size tier.
- **The whole stack fits the safe area** of the shot (its free box trimmed by the frame margins). Rows shrink as one
  unit, never alone, and are centred in what is left; every row's ink stays inside the frame.
- **Effects reuse the row's own box** — its real ink plus a small padding — and are placed in the free gaps above,
  below and beside it. No effect is centred on the composition box any more, and none is filled over a glyph.
- **Behind is behind.** Depth layers (the clipped word, the ghosts) are painted on layers below every reading row, so
  they can never cover a word; the clipped word is additionally masked out of all reading rows.

## How a treatment is chosen

- **Longer speech always keeps the common stack (03)**, in every composition, not only in the lower band.
- **Lower band (`colocacion: franja`)** also stays on 03. It is the safe, readable band.
- **Open shots** (small or absent subject) alternate the selection frame (04) and the echo (09) for short phrases.
- **Depth** (01 behind, 02 sandwich) only on short phrases (≤ 3 words), only on **explicitly locked framings or true
  stills with no in-shot transform**, and only when `espacio-texto.py` returned a real silhouette. A moving take, an
  ambiguous «en mano quiet» shot or a push-in/snap falls back to the common stack — never a fake rectangle occlusion.
- **Around a centred subject**, short units may orbit (10) as long as they keep clear of each other.
- The rest of the time the lateral shots cycle the stack (03), the hairlines (06) and perspective (07), with the impact
  word (05) and the window brackets (08) as rare accents.
- **Selective soft-rise entrance (S13).** Selected fitting compositions (`lateral`, `abierto`, `libre` on treatments 01, 05, 07 and alternating 03 stacks) ease softly upward into place using a Cine-local `\move(...)` as the first ASS position tag while fading/unblurring word-by-word. The rise distance is bounded by the available gap below each row so rising ink never grazes an adjacent line, and any knockout mask (`mascara`) and audit track (`lectura`) share the exact same `\move(...)`. Hard cuts (`entrada: corte`), the lower band (`colocacion: franja` / `abajo`), `lados` splits, and geometry/ghost/orbit treatments stay static.
- **Occasional bold editorial stack & behind-narrow-object (S14).** On occasional short phrases (2–3 words) over open/B-roll shots or real object footage (`rodaje-objeto` / non-person stills), `planEditorialCine` builds a compact, frame-filling bold stack (`Poppins ExtraBold` white rows + yellow `gigante` keyword). When the shot is explicitly stable, non-person, and has a narrow silhouette (`<= 25%` coverage and `<= 26%` width) with modest text overlap (`solapeObjetoEditorial`), the reading rows clip cleanly behind the foreground object via `\iclip(silueta)` (also carried into `subtitulos-lectura.ass`). Wide objects, moving shots, missing silhouettes, busy backgrounds, `franja`, and `ninguno` fall back cleanly to clear text without occlusion.

Readability is the invariant: the reading rows paint every spoken word exactly once, on its spoken frame; the clipped
and echoed words are visual treatments on layers below them, and `colocacion: ninguno` still emits nothing.

## El recorte por la forma del texto (S9)

La referencia a veces pone un texto sobre otro: no los separa con una caja ni con un borde, sino con un **recorte que
sigue la forma del texto que va por encima** («un borde invisible»). Eso es el knockout del tratamiento 01.

- **Qué se ve.** La palabra decorativa gigante sigue detrás y conserva su color, pero un **halo fino — 1–3 px a 1080,
  escalado con el cuadro** — la corta exactamente con la silueta de las letras habladas. Por ese halo se ve el video,
  no un trazo ni un recorte cuadrado: no se pinta nada encima y no se borra ningún píxel del plano.
- **Cuándo.** Es raro y acotado a propósito: solo el tratamiento 01, solo frases de tres palabras o menos, solo una
  palabra clave suelta de 12 letras como mucho, solo en un plano bloqueado con silueta real, y solo si la palabra
  decorativa **de verdad cruza** una fila de lectura. Como los rectángulos de texto y de fila son geometría conservadora
  (métricas de caja tipográfica, no píxeles exactos renderizados), se exige un mínimo de cruce escalado con el cuadro
  (1800 px² a 1080p, mínimo 20 px²) y al menos un 8 % del área de las filas para ignorar roces despreciables donde los
  glifos no llegarían a tocarse. En cualquier otro caso se mantiene la línea base: la palabra se recorta por rectángulo,
  fuera de todas las filas.
- **Cómo se compone.** El plan de subtítulos emite cuatro documentos desde el **mismo pintado**: el principal (filas,
  geometría, ecos), el trasero (la tinta decorativa sola), la máscara (el halo de las letras, en blanco sobre negro) y
  la pista de lectura. El render separa el video limpio: una rama quema la tinta trasera, otra genera la máscara, y la
  tinta trasera se compone con esa máscara como alfa (`alphamerge` + `overlay`, con la máscara umbralizada a blanco o
  negro puro) antes de que el documento principal pinte las palabras. `maskedmerge` promediaría los planos de croma y
  teñiría la tinta, por eso no se usa. Sin ningún evento elegible el grafo es el de siempre: una sola rama limpia.
- **Nada antes de tiempo.** La máscara entra y sale con su palabra (misma animación de alfa), así que la tinta trasera
  está entera donde todavía no se ha dicho nada.
- **Pista de lectura.** Cada render de Cine deja `subtitulos-lectura.ass` junto al `video.mp4` de la entrega: solo los
  glifos hablados, sin geometría, sin ecos y sin tinta trasera, para poder auditar la visibilidad (T6) sin adivinar qué
  eventos son palabras. Es un archivo hermano: no añade campos al contrato del manifiesto.

## Labels and script titles

The shared look turns a closing keyword into a label with a filled box (`Caja`). Cine translates that to the accent
ink instead: the keyword keeps the accent colour and the extra weight, and no rectangle is painted — so nothing dark
appears before or while the words reveal. Script titles use the same quiet layout (stack, accent ink) and are never
emitted at the same instant as another title or as a spoken phrase.

## Where the silhouette comes from

`resources/python/procesos/espacio-texto.py` segments the subject with rembg and returns, per sampled frame, `cobertura`,
`caja`, `centro`, `cabeza`, `rejilla`, `fondo` (a 6×6 grid of `[mean_luma, p90_luma, edge_share]` in `[0, 1]`) and
`silueta`: a bounded set of run rectangles of the mask (at most 48 cells), in fractions of the frame.
`composicionDePlano` carries `silueta`/`estable`/`sujeto` through only when the shot is stable (explicitly locked or a
still, and no in-shot transform), so a single sampled mask is never assumed to track a moving subject for the whole
shot. In Cine renders, `montaje.mjs` forwards `fondo`, `cobertura`, `fuente`, `tipo`, and still-image (`imagen`) metadata to `subtitulos-cine.mjs` so that if the chosen composition box sits over a bright, visually busy area (high luminance and edge density) and a clean lower band exists, the stack moves and scales cleanly into that lower region without adding black strokes or opaque plates, and eligible narrow stable objects can occlude bold editorial stacks while wide/moving shots fall back to clear text.

## Opt-in and gating

`subtitulos.estiloCine` exists in the kit catalog (`false` by default) and the built-in `cinetico-espacio` preset sets it
to `true`. The runtime gate is stricter than the flag:

```js
estiloUsuario?.id === 'cine-director' && kit.subtitulos?.estiloCine !== false
```

- The creator's existing Cine project has a kit resolved **before** the flag existed (no `estiloCine` key): it still gets
  the adaptive treatments, so its next rerender shows them without a new prepare.
- Another style that happens to use the cinematic preset keeps the old word-by-word behaviour.
- The Cine style can opt out explicitly with `"estiloCine": false`.
- Render paths without the Cine style (`minimo`, `franja-limpia`, compositor, flujo, cartoon, tutorial) are untouched.
