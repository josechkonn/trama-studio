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
| 01 | Behind the subject | A decorative giant keyword clipped by the subject's **real silhouette** (`\iclip`) *and* by every reading row, plus the full phrase readable in the free box. |
| 02 | Sandwich | The same clipped keyword (a little more transparent) plus one thin accent bar beside the reading block. |
| 03 | Stack | The common baseline: crisp text on the shared soft shadow, no outline. |
| 04 | Selection | A true selection frame: **one square at each corner** of the keyword's real glyphs — no edge dashes, no filled plate. |
| 05 | Impact | The keyword in accent ink and capitals with a small settle — no zoom, no flash, no second drawing. |
| 06 | Rules | Two hairlines above and below the keyword row, placed inside the free gap the layout leaves there. |
| 07 | Perspective | The keyword leans back with a shear. |
| 08 | Window | Two thin vertical brackets around the keyword row. A shape only: no scrim, no transparency window, nothing filled. |
| 09 | Echo | Ghost copies *behind* the crisp word, each clipped to its own row band, fading in on its spoken frame. |
| 10 | Orbit | Short units arranged around the subject; if the units would touch each other or leave the frame, the quiet stack takes over. |

## One quiet reading layout

Every treatment is painted through the same layout (`maquetarFilas`), so the reading rules do not depend on which
effect was chosen:

- **Real glyph extents.** Row heights come from the measured Poppins ink (0.42·`\fs` above the anchor, 0.32·`\fs`
  below, so accents and descenders always fit) and widths from the Poppins advances (`anchoVisual`), measured with the
  same libass the render uses. The shared `anchoInk` estimate stays as the conservative fitting metric.
- **A gap between every pair of rows**, proportional to the taller of the two (`HUECO`), so a giant keyword never
  touches the line above it whatever the tier mix is. No row is partly covered by the next one.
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

Readability is the invariant: the reading rows paint every spoken word exactly once, on its spoken frame; the clipped
and echoed words are visual treatments on layers below them, and `colocacion: ninguno` still emits nothing.

## Labels and script titles

The shared look turns a closing keyword into a label with a filled box (`Caja`). Cine translates that to the accent
ink instead: the keyword keeps the accent colour and the extra weight, and no rectangle is painted — so nothing dark
appears before or while the words reveal. Script titles use the same quiet layout (stack, accent ink) and are never
emitted at the same instant as another title or as a spoken phrase.

## Where the silhouette comes from

`resources/python/procesos/espacio-texto.py` segments the subject with rembg and returns, per sampled frame, `cobertura`,
`caja`, `centro`, `cabeza`, `rejilla` and `silueta`: a bounded set of run rectangles of the mask (at most 48 cells), in
fractions of the frame. `composicionDePlano` carries `silueta`/`estable`/`sujeto` through only when the shot is stable
(explicitly locked or a still, and no in-shot transform), so a single sampled mask is never assumed to track a moving
subject for the whole shot.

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
