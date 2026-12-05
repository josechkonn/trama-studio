# Directed sound for material montages

The style's director chooses the music and effects through TRAMA's connected sound catalogue. A track's duration or search rank is not evidence of its musical fit. Record the selection rationale and attribution in `sonido/plan.json` using `escribir_plan_sonido`.

For deliberate cue placement, write `sonido/eventos.json` in the research project:

```json
[
  {"ancla": 12.4, "tipo": "clave", "vol": 0.15, "motivo": "Result label visibly lands on this frame"}
]
```

- `ancla`: nonnegative seconds on the final voice/video clock, not source-take time.
- `tipo`: `transicion`, `barrido`, `golpe`, or `clave`, mapped through the existing sound profile.
- `motivo`: observed action or editorial reason, required. Reference detectors are clues, not proof of what caused a sound.
- `vol`: optional linear amplitude from 0 to 1. Omit to use the style's level.

This list **replaces** automatic transition/keyword cues. An empty list means intentional silence. Missing files retain legacy behavior; malformed files fail the render rather than silently inventing cues. Cues after a shortened ending are excluded. The kit's master SFX switch still wins.

Use sparse, motivated accents. Do not automatically attach a whoosh to every cut or a ding to every keyword. A physical action needs a matching sound, not a generic impact; reuse a category only where its selected asset actually fits. Keep speech intelligible, preserve silence, and finish the music before the final frame.

## Packaged verification

External FFmpeg and Python processes cannot read inside Electron's ASAR archive. Material montage assets and segmentation scripts use `app.asar.unpacked`. Verify the packaged application's real sound report and output, not only source tests: nonzero intended cues, correct anchors, no asset/segmentation errors, and measured final duration and loudness.
