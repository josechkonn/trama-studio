# Directed sound for material montages

The style's director chooses the music and effects through TRAMA's connected sound catalogue. A track's duration or search rank is not evidence of its musical fit. Record the selection rationale and attribution in `sonido/plan.json` using `escribir_plan_sonido`.

## The recorded palette

The Cine style carries its own small palette of recorded effects (provenance and licences in `resources/skills/cine-director/sfx/SOURCES.md`). Every category has two takes of the same idea, and the engine rotates between them in the order the cues actually play, so a long edit never repeats the same sample back to back:

| Category | What it stands for | Takes |
|---|---|---|
| `whoosh` | air passing by: a change of place or scene | `air-flyby.wav`, `air-deep.wav` |
| `swish` | the whip of a whip pan or a fast camera turn | `bamboo-thin.wav`, `bamboo-heavy.wav` |
| `golpe` | impact of a flash, a smash cut or a hit inside the frame | `cinema-punch.wav`, `cinema-impact.wav` |
| `ding` | a short tactile click when a word or label really lands (never a bell) | `click-latch.wav`, `click-pencil.wav` |

Each take is measured when the mix is prepared: its own onset (or its own peak, for the air and whip categories) sets where the file must start so the hit lands on the cue's frame, and its own gain keeps the two takes at the same perceived level. The director does not need to know any of that, and must not write per-cue file paths.

Choosing an effect of the plan per category (`escribir_plan_sonido`) still overrides the palette: that single file then plays for every cue of its category, with no rotation. Use it only when a real, properly licensed recording genuinely matches that category better than the palette in **all** of its uses.

## The cue sheet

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

This list **replaces every automatic accent**. An empty list means intentional silence. Without `sonido/eventos.json` the engine falls back to its own heuristic, described in the next section; a malformed file fails the render rather than silently inventing cues. Cues after a shortened ending are excluded. The kit's master SFX switch still wins.

Use sparse, motivated accents — a handful across the whole video, not one per cut. Do not automatically attach a whoosh to every cut or a click to every keyword. A physical action needs a matching sound, not a generic impact; reuse a category only where its selected asset actually fits. Keep speech intelligible, preserve silence, and finish the music before the final frame.

## Without a cue sheet

If `sonido/eventos.json` is absent the engine stays in charge, but only deliberate visual changes earn an accent:

- a `flash` cut gets one hit (`golpe`);
- a `barrido` (whip pan) gets one whip (`swish`);
- a `desenfoque` gets one air pass (`whoosh`) **only** when the shot really changes scene;
- words never make a sound by themselves.

Automatic accents are spaced by the kit's `sfx.separacionDing` (seconds between two automatic accents, 1.2 by default; it does not apply to a cue sheet). A fast montage therefore never machine-guns: an accent that would land closer than that is dropped.

## Sonido de escena

A shot whose `audio` column says `escena` keeps the audio recorded inside its own clip instead of voice-over.

- **Timing:** the shot lasts its clip segment (the director's `desde`/`hasta` in `material/montaje.json`, else its planned `dur`, never longer than the clip). It is not anchored to any voice-over word and the readable-pace pass never trims it. Voice-over shots keep their anchoring; the voice-over timeline is pushed later by each inserted segment (`audio.cortes` in the manifest), so nothing overlaps.
- **Speech bus:** the video layer is cut with `-an` as always. The audio of each scene shot is cut with the same source, `desde` and length, matched to the voice-over level (mean level, clamped to ±18 dB) and laid, with the voice-over pieces cut sample-exact, into one bus (`voz/voz-compuesta.wav`, 15 ms fades at every join). That bus is the single `voz` input of the sound mix, so ducking, the music check and mastering are unchanged. With no voice-over at all the bus is only scene audio.
- **Fallback:** a scene clip without an audio stream, a still image, or with a mean level under -60 dB becomes a silent shot (`audio: off`) and a warning is added to the manifest `avisos`. Its cut stays in `audio.cortes` (the slot still pushes the voice-over later) marked `sinAudio: true`.
- **Subtitles:** the words of a scene shot come from transcribing its own cut segment; if that fails or hears nothing, the `«…»` dialogue of the script is spread evenly over the segment. They are shifted onto the montage timeline and merged with the voice-over words (also shifted). A failed or timed-out transcription (limit: the larger of 30 s and 4× the segment) adds the aviso «plano N: no se pudo transcribir el sonido de escena; los subtítulos usan el texto del guion»; a cancel stops the render. Render progress reports each shot as «Sonido de escena N/M». The words are kept in `voz/palabras-escena.json`.
- **Voice generation:** a guion whose every shot is `escena` has no voice-over: `/api/voice/synthesize-stream` answers 400 «Este guion no tiene voz en off: todos los planos usan el sonido de su escena.»
- **Quick edit:** on a project with scene shots the editor works on the montage timeline (`audio.cortes` shift, scene words merged, montage length as the end limit).
- A guion without scene shots renders exactly as before: no bus, no extra manifest keys.

## Levels

The palette plays low enough to sit under the voice and the music bed. The Cine preset (`kit/presets/sfx/cine.json`) and the tool defaults are the same relative balance — `whoosh` 0.42, `swish` 0.5, `golpe` 0.55, `ding` 0.4 — and per-take gains only even out the takes of one category. Turn an effect off (`activo: false`) or lower it per style in `kit.json`; a quieter video should not need a different palette.

## Packaged verification

External FFmpeg and Python processes cannot read inside Electron's ASAR archive. Material montage assets and segmentation scripts use `app.asar.unpacked`. Verify the packaged application's real sound report and output, not only source tests: nonzero intended cues, correct anchors, no asset/segmentation errors, and measured final duration and loudness. The report (`sonido-informe.json`, `efectos`) lists every take that actually played with its own offset, gain and use count — check that a long edit used both takes of a category.

### Scene music rides in material montages

The mixer keeps the selected song on its original clock. It reads the shot's narration, screen text and audio source to choose a relative gain: full bed for openings and reveals, 89% under narration, 65% for tension, 60% for questions, 70% during direct sound and 92% for a closing shot with direct sound. It fades down before the cut and back in afterwards. Levels ramp within the available shot duration. These are Spanish text cues, not an analysis of the song's beats.

Voice ducking and end fades still apply. The bed starts at most at −12.25 dB relative to the voice reference during speech and −3 dB during sustained pauses. Entry and exit fades are capped at 80 and 650 ms to preserve the opening beat and closing phrase. The masking check measures the actual mix; ducking comparisons account for deliberate level changes. When a song is active, the render directory includes the per-shot decisions and measured levels in `sonido-informe.json`. A disabled music plan remains silent.
