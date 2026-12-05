# Cine adaptive subtitles

The Cine audiovisual style (`estiloUsuario.id === "cine-director"`) has ten adaptive treatments for the spoken
subtitles. They are **alternatives, not a list you see all at once**: the montage picks one per phrase from the shot's
composition and geometry, keeps the common readable stack as the baseline, and reserves the loud treatments for short
phrases.

## The ten treatments

| # | Treatment | What it does |
|---|-----------|--------------|
| 01 | Behind the subject | A giant keyword is clipped by the subject's **real silhouette** (`\iclip`) as a visual treatment, and the full phrase is always readable in the free box, unobscured. |
| 02 | Sandwich | The clipped keyword behind the subject, an accent plate, and the phrase read in front of both. |
| 03 | Thick stack | The common baseline: stacked words with a thick dark outline. |
| 04 | Giant outline | Outline-only words (transparent fill, thick outline), always shrunk to stay inside the frame. |
| 05 | Impact word | The keyword slams in with a selection flash. |
| 06 | Nested cards | The label sits on layered filled cards. |
| 07 | Perspective | The keyword leans back with a shear. |
| 08 | Negative window | A dark scrim with a **real transparency window** (drawn with vector winding, so the video shows through) and a solid word with a thin dark outline. The window is a shape, not a glyph-contoured knockout: ASS cannot cut a hole in the shape of the letters, so this is not claimed. |
| 09 | Echo | Ghost copies behind the crisp word; each ghost word fades in on its own spoken frame, never before it is said. |
| 10 | Orbit | Short units arranged around the subject, clamped inside the frame. |

## How a treatment is chosen

- **Longer speech always keeps the common stack (03)**, in every composition, not only in the lower band.
- **Lower band (`colocacion: franja`)** also stays on 03. It is the safe, readable band.
- **Open shots** (small or absent subject) alternate the giant outline (04) and the echo (09) for short phrases.
- **Depth** (01 behind, 02 sandwich) only on short phrases (≤ 3 words), only on **explicitly locked framings or true
  stills with no in-shot transform**, and only when `espacio-texto.py` returned a real silhouette. A moving take, an
  ambiguous «en mano quiet» shot or a push-in/snap falls back to the common stack — never a fake rectangle occlusion.
- **Around a centred subject**, short units may orbit (10).
- The rest of the time the lateral shots cycle the stack (03), nested cards (06) and perspective (07), with the impact
  word (05) and the negative window (08) as rare accents.

Readability is the invariant: the reading line paints every spoken word exactly once, on its spoken frame; the clipped
and echoed words are visual treatments on top of that reading line, and `colocacion: ninguno` still emits nothing.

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
