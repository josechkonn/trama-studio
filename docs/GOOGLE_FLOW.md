# Google Flow in TRAMA Studio

TRAMA uses the user's Google Flow accounts with any video model they have there: Veo, Omni or the ones Google adds. It is for the two cases a camera cannot solve: shots that cannot be filmed, and filmed takes that need something changed around the person. Code: `resources/motor/omni/`.

## Models

| Model | Lengths | Sizes | Cost | Retouches takes |
|---|---|---|---|---|
| Veo 3.1 - Lite | 8 s | 720p | 10 credits per clip, 5 with Ultra | no |
| Omni 1.2 Flash | 3 to 15 s; over 10 s needs a plan | 360p, 720p | 1 or 3 credits per second | yes |

These two are the ones Google documents, in `MODELOS` of `costos.mjs` ([models](https://support.google.com/flow/answer/16352836), [credits](https://support.google.com/flow/answer/16526234)). What each account really has is read on its Flow page, with the price, lengths and sizes shown there: when it connects, when the balance is refreshed by hand, and once a day. A model that is not in the table can be chosen too, with what Flow showed for it.

Who chooses, in this order: `modelo` in the call (the user asked for one, or the style needs it), the one in Opciones → Google Flow, or «Automático»: the documented model that spends less and can do that shot. The length goes up to the next one the model has. If no account could do the clip with the chosen model (Veo does not retouch), another one does it and the clip says so. Lack of credits never changes a chosen model.

Google documents 4, 6 and 8 s for Veo 3.1 - Lite, but the real page of a Pro account (2026-12-21) offers no choice, so TRAMA counts on 8 s. A model that does show its lengths is used with them.

## Adding an account

Opciones → Google Flow → «Agregar cuenta». A Chrome window opens, the user signs in with Google, and TRAMA reads the rest in Flow's own account menu: email, plan, credits, when they renew, and the models. Nothing is typed. For another account, the same button again.

- An account the user never finished signing in to stays as «Cuenta nueva», pays for nothing, and is the one the button opens next.
- Signing in with an account that is already there adds nothing: TRAMA says which one it is and deletes the repeated session.
- If the credits are read but the models are not, the account works and a notice says why.

## Two sources, one pool

Flow is the main one. The API is optional, paid, and only has Omni.

| | Google Flow | Official API |
|---|---|---|
| Access | the user's Google accounts, on Flow's own page (no public API exists) | `POST /v1beta/interactions`, `gemini-omni-1.2-flash` |
| Balance | credits, read from Flow | the USD amount the user writes for each key (Google does not expose it) |
| Cost at 720p | the table above; Omni, 6 credits/s from second 11 | about 0.07 USD/s |
| Limits | those of each model | up to 4k, 3–15 s |

Prices are in `costos.mjs`. They were read on 2026-12-21; update them there when Google changes them.

## Who pays each clip

`cuentas.mjs` picks the account that can pay, prefers the source the user chose, and spends first the credits that expire first. A balance too low for the clip and read more than a day ago counts as unknown, because Flow gives credits every day: the job reads it before preparing anything. When a clip fails, `trabajos.mjs` acts on the reason:

| Reason | What happens |
|---|---|
| `saldo`, `sesion` | the account rests or asks to sign in again, and the same clip goes to the next account |
| `limite`, `interfaz` | no other Flow account is tried; the API may do it |
| `inusual` | **all Flow accounts pause for 6 hours** and the user is told; the API may do it |
| `rechazo`, `pedido` | nobody else is asked: the request has to change |
| `incierto` | it may have been charged, so it counts as spent and is never repeated by itself |

The per-video limit (120 credits and 3 USD by default) also counts the clips on their way, and it is checked again when a clip moves to another source. What the clips being made will cost is set aside from the balance of their account, so two at once cannot overspend it.

Google [does not bill 4xx and 5xx answers](https://aistudio.google.com/docs/billing), so those are not counted. An answer that arrives cut, a closed Flow window or closing TRAMA after sending are `incierto`. A clip that was still waiting when TRAMA closed cost nothing and says so.

FFmpeg is checked before a clip is asked for: without it the clip would be paid and could not be saved.

## Rules of the Flow browser

- A normal, visible window of Chrome (Edge on a Windows without Chrome) with one profile per account. No headless mode, no user-agent changes, no attempt to hide automation, no CAPTCHA solving.
- The user signs in. TRAMA never sees the password and never accepts a notice for them.
- The price shown by Flow is read before sending, always for one result (Flow remembers x2 to x4 and multiplies the price). If it is higher than expected, nothing is sent. The price that decides is the last one, with files and text in place and unchanged for 3 seconds: a retouch is priced by the length of the take, which Flow measures after showing it.
- Files and text left in the box by an earlier request are taken out first. If a control TRAMA needs is missing (the length of Omni, for example), nothing is sent.
- Uploading a video makes Flow ask about the rights over it. Accepting that belongs to the user: TRAMA brings the window forward and waits up to 3 minutes for their answer. After that the clip fails without spending, the window stays open on the notice, and no other job touches that account until it is answered. «Acepto. No volver a mostrar» is what keeps it from asking every time.
- Files are uploaded with a name of their own, because Flow keeps the old ones and an earlier version of a take could be picked.
- The new clip is recognised by its place: Flow puts the newest first and pushes the others down. It is finished when its card has the picture, the play icon and the download button. An earlier clip of the project is never delivered in its place.
- «Descargar» opens a menu with a GIF, the original and an enlarged copy. TRAMA saves the original.
- One connection at a time: a second one, even just to look, takes the downloads of the clip in progress. «Abrir Flow» and the rights notice bring the window forward through Chrome's local address, without connecting.
- A card that stops without a known reason counts as `incierto`, not as a refusal: it may have been charged.
- Some accounts open a project with Flow's agent on, whose box has no video settings. TRAMA closes its panel and turns its switch off first; neither spends anything.
- Every selector is in the `UI` object of `flow.mjs`, checked against the real page on 2026-12-22 with a real clip (Omni, 360p, 3 s, 3 credits). Reading the models changes the options of the prompt box but never sends anything. If Google changes the page, clips fail with `interfaz` before spending, and that object is what to fix.

## Where clips go

- `generar_escena_omni` with `plano`: `material/G<shot>.mp4` and its row in `material/indice.md`. With `nombre`: `recursos/omni/<name>.mp4`, for the engines that compose scenes.
- `retocar_toma_omni`: `material/<take>_omni.mp4` with the real voice of the take. The original stays, and the montage uses the retouched one.
- A retouch can also carry up to 3 `referencias` (images of the project). They are attached after the take, in order, and the prompt says what each one is for.
- Earlier versions of a clip are kept in `omni/` (or `versiones/`) beside it: they were paid for.
- A filmed take is never replaced: asking for a clip with its name is refused before spending. The same goes for a `material/` folder that is a link to another place.

## Which styles use it

`uso.mjs`: a style gets the `omni` tools when its `herramientas.json` includes `ia-video`, or when it has no toolbox and edits filmed material. In the Laboratorio, the "Google Flow" selector decides it: yes, no, or let the AI decide (rule 20 of the architect prompt). A yes or no is saved as `googleFlow` in the style's `manifest.json`, wins over the toolbox, and is written again after each AI turn (`aplicarGoogleFlow`).

Libre has no style package: it gets the tools only while the "Google Flow" switch under its chat is on (`libreUsaOmni`). The switch is off by default and is saved per project (`googleFlow`). The agent must use the `omni` tools: its console sandbox cannot reach the local server.

A style can add the `omni` selector (`no`, `imposibles`, `imposibles-y-retoque`), as `cine-director` does.

## Realista

El estilo `cine-secuencia` (`resources/motor/cine/`) encadena los clips: cada uno empieza en el último cuadro real del anterior y solo una toma nueva empieza con su propia imagen clave.

- El plan vive en `cine/secuencia.json`; las guías 3D, en `cine/guias/`; las imágenes clave, en `cine/claves/`; los clips, en `recursos/omni/`.
- TRAMA calcula el precio y pide permiso con la cifra. El montaje nunca gasta más de lo aprobado (`cine/presupuesto.json`) y solo rehace los clips que cambiaron y los que continúan de ellos.
- Color, grano, halos, cámara, música y efectos se cambian sin gastar créditos.
