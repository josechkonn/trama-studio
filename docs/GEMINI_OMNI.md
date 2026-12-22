# Gemini Omni in TRAMA Studio

AI video for the two cases a camera cannot solve: shots that cannot be filmed, and filmed takes that need something changed around the person. Code: `resources/motor/omni/`.

## Two sources, one pool

| | Google Flow | Official API |
|---|---|---|
| Access | the user's Google accounts, on Flow's own page (no public API exists) | `POST /v1beta/interactions`, `gemini-omni-1.2-flash` |
| Balance | credits, read from Flow | the USD amount the user writes for each key (Google does not expose it) |
| Cost at 720p | 3 credits/s, 6 from second 11 | about 0.07 USD/s |
| Limits | 360p or 720p; over 10 s needs a Google AI plan | up to 4k, 3–15 s |

Prices are in `costos.mjs`. They were read on 2026-12-21; update them there when Google changes them.

## Who pays each clip

`cuentas.mjs` picks the account that can pay, prefers the source the user chose, and spends first the credits that expire first. When a clip fails, `trabajos.mjs` acts on the reason:

| Reason | What happens |
|---|---|
| `saldo`, `sesion` | the account rests or asks to sign in again, and the same clip goes to the next account |
| `limite`, `interfaz` | no other Flow account is tried; the API may do it |
| `inusual` | **all Flow accounts pause for 6 hours** and the user is told; the API may do it |
| `rechazo`, `pedido` | nobody else is asked: the request has to change |
| `incierto` | it may have been charged, so it counts as spent and is never repeated by itself |

The per-video limit (120 credits and 3 USD by default) also counts the clips on their way, and it is checked again when a clip moves to another source. What the clips being made will cost is set aside from the balance of their account, so two at once cannot overspend it.

Google [does not bill 4xx and 5xx answers](https://aistudio.google.com/docs/billing), so those are not counted. An answer that arrives cut, a closed Flow window or closing TRAMA after sending are `incierto`. A clip that was still waiting when TRAMA closed cost nothing and says so.

## Rules of the Flow browser

- A normal, visible Chrome window with one profile per account. No headless mode, no user-agent changes, no attempt to hide automation, no CAPTCHA solving.
- The user signs in. TRAMA never sees the password and never accepts a notice for them.
- The price shown by Flow is read before sending. If it is higher than expected, nothing is sent.
- Every selector is in the `UI` object of `flow.mjs`. If Google changes the page, clips fail with `interfaz` before spending, and that object is what to fix.

## Where clips go

- `generar_escena_omni` with `plano`: `material/G<shot>.mp4` and its row in `material/indice.md`. With `nombre`: `recursos/omni/<name>.mp4`, for the engines that compose scenes.
- `retocar_toma_omni`: `material/<take>_omni.mp4` with the real voice of the take. The original stays, and the montage uses the retouched one.
- Earlier versions of a clip are kept in `omni/` (or `versiones/`) beside it: they were paid for.
- A filmed take is never replaced: asking for a clip with its name is refused before spending. The same goes for a `material/` folder that is a link to another place.

## Which styles use it

`uso.mjs`: a style gets the `omni` tools when its `herramientas.json` includes `ia-video`, or when it has no toolbox and edits filmed material. The Laboratorio decides it for new styles (rule 20 of the architect prompt). A style can add the `omni` selector (`no`, `imposibles`, `imposibles-y-retoque`), as `cine-director` does.
