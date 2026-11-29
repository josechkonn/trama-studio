---
name: TRAMA Studio
description: Autonomous audiovisual production suite for macOS — Cinema Grading Bay dark mode and Film-Lab Light Table light mode anchored by Tally Red.
colors:
  tally-red: "#DC2E38"
  signal-red: "#FF4D56"
  tally-red-light: "#C9242E"
  signal-red-light: "#B41D26"
  dark-canvas: "#0B0B0D"
  dark-chrome: "#111114"
  dark-panel: "#17171B"
  dark-elevated: "#202026"
  dark-ink: "#F4F1EC"
  dark-ink-secondary: "#A1A1AA"
  dark-ink-muted: "#63636E"
  light-canvas: "#EFECE7"
  light-chrome: "#F6F4F0"
  light-panel: "#FFFFFF"
  light-elevated: "#EAE6DF"
  light-ink: "#141417"
  light-ink-secondary: "#575760"
  light-ink-muted: "#8A8A94"
  status-success: "#22C55E"
  status-warning: "#EAB308"
  status-info: "#60A5FA"
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
  mono:
    fontFamily: "'JetBrains Mono', 'SF Mono', Menlo, Monaco, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
    fontFeature: "'tnum' 1"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.tally-red}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.signal-red}"
    textColor: "{colors.dark-ink}"
  button-secondary:
    backgroundColor: "{colors.dark-elevated}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "34px"
  input-field:
    backgroundColor: "{colors.dark-canvas}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "7px 10px"
    height: "34px"
  panel-card:
    backgroundColor: "{colors.dark-panel}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.md}"
    padding: "16px"
  badge-tally:
    backgroundColor: "{colors.tally-red}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "2px 6px"
---

# Design System: TRAMA Studio

## Overview

**Creative North Star: "The Cinema Grading Bay"**

TRAMA Studio is a desktop-class audiovisual production workstation for macOS. Its visual identity takes cues from professional color-grading bays and film labs: strictly neutral surfaces that never bias the user's eye when judging video frames, machined 1px hairline boundaries, and a single authoritative red accent inspired by camera REC tally lights and the play triangle in `public/trama-icon.svg`.

The system operates as a dual-mode studio. Dark mode (*Grading Bay*) is the primary production environment built from true achromatic obsidian layers (`#0B0B0D` through `#202026`). Light mode (*Film-Lab Light Table*) translates that same discipline into warm-neutral paper layers (`#EFECE7` through `#FFFFFF`) while keeping every video preview stage dark so footage contrast and black levels remain accurate.

**Key Characteristics:**
- Color-neutral dark chrome so video previews and color grades are never skewed by blue-tinted slate surfaces.
- Single-accent discipline: Tally Red carries primary actions, active selection, playheads, and live recording/render states.
- Compact, high-craft macOS desktop typography with tabular numerals for timecodes, frame counts, and telemetry.
- Machined 1px hairline borders and tight radii (`4px`–`12px`) instead of bubbly SaaS cards or decorative drop shadows.

## Colors

An achromatic dark-room foundation paired with a warm-paper daylight twin, punctuated exclusively by Tally Red.

### Primary
- **Tally Red** (`#DC2E38` dark / `#C9242E` light): Primary filled action buttons, active recording or render triggers, and primary brand emphasis. Calibrated to pass WCAG AA contrast (`> 4.5:1`) with white/paper foreground text.
- **Signal Red** (`#FF4D56` dark / `#B41D26` light): Hover state on primary actions, active playheads, focus rings, active tab indicators, and text/icon accents on neutral surfaces.
- **Crimson Tint** (`rgba(220, 46, 56, 0.14)` dark / `rgba(201, 36, 46, 0.10)` light): Selected list rows, active timeline ranges, and subtle active-state fills.

### Neutral
- **Dark Canvas / Preview Well** (`#0B0B0D`): Viewport backdrop and video preview stage (also preserved in Light Mode for video wells).
- **Dark Chrome** (`#111114`): Sidebar navigation rail, top window bar, and primary shell background.
- **Dark Panel** (`#17171B`): Docked inspectors, production stage cards, and timeline tracks.
- **Dark Elevated** (`#202026`): Interactive controls, secondary buttons, hover fills, and popovers.
- **Dark Ink — Primary / Secondary / Muted** (`#F4F1EC` / `#A1A1AA` / `#63636E`): Warm film-paper primary text, neutral secondary metadata, and quiet disabled/timestamp copy.
- **Light Canvas / Chrome / Panel / Elevated** (`#EFECE7` / `#F6F4F0` / `#FFFFFF` / `#EAE6DF`): Warm architectural paper layers for daytime studio work.
- **Light Ink — Primary / Secondary / Muted** (`#141417` / `#575760` / `#8A8A94`): Deep carbon ink hierarchy for high legibility on light surfaces.
- **Semantic Status** (`#22C55E` success, `#EAB308` warning, `#60A5FA` info): Strictly scoped to status badges, toast feedback, and telemetry indicators; never used for brand chrome.

### Named Rules
**The White-Balance Rule.** Never tint dark UI chrome with blue or purple slate (such as `#1E293B`). Neutral darks keep video previews perceptually accurate.

**The Tally Light Rule.** Red occupies ≤10% of any viewport. It signals action, selection, playhead position, or live activity — never passive decoration.

**The Dark Well Rule.** Video players, render previews, and frame contact sheets always sit inside a `#0B0B0D` well, even when the surrounding workspace is in Light Mode.

## Typography

**UI Sans Font:** `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif`
**Technical Mono Font:** `'JetBrains Mono', 'SF Mono', Menlo, Monaco, monospace`

**Character:** Precision desktop legibility without display-font theatrics. One clean sans voice governs all chrome, panels, and prose; monospace is reserved strictly for measurable technical data.

### Hierarchy
- **Headline** (`600`, `18px` / `1.125rem`, `1.25` line-height, `-0.02em`): Primary view titles and modal headers.
- **Title** (`600`, `14px` / `0.875rem`, `1.35` line-height, `-0.01em`): Inspector panel headers and card titles.
- **Body** (`400`–`500`, `13px` / `0.8125rem`, `1.5` line-height): Controls, form labels, script copy, and chat messages (prose capped at `65ch–75ch`).
- **Label** (`500`, `12px` / `0.75rem`, `1.3` line-height, sentence case, muted ink): Section dividers and inspector group headers. Never uppercase with letter-spacing.
- **Caption** (`400`, `11px` / `0.6875rem`): Secondary metadata (dates, counts). The smallest size in the app.
- **Mono / Telemetry** (`500`, `12px` / `0.75rem`, `1.4` line-height, `font-variant-numeric: tabular-nums`): Timecodes (`00:04:12:18`), FPS, resolutions, render logs, file paths, and shortcut hints.

### Named Rules
**The Five Sizes Rule.** Text uses only `11px`, `12px`, `13px`, `14px`, and `18px`. No half-pixel sizes (`10.5px`, `12.5px`) and nothing below `11px`.

**The Tabular Numerals Rule.** Every timecode, duration, frame counter, progress percentage, and token count uses `tabular-nums` so live updates never jitter horizontally.

## Layout

TRAMA Studio uses a fixed-viewport macOS desktop shell (`h-screen overflow-hidden`) organized into docked functional zones: a slim left navigation rail (`Chrome`), a central workspace/preview stage (`Canvas`), and contextual right-hand inspectors or drawers (`Panel`).

- **Spacing Rhythm:** Base `4px` unit (`4px`, `8px`, `12px`, `16px`, `24px`). Tight grouping inside controls (`6px–8px`), clear breathing room between panel sections (`16px–24px`).
- **Density:** Operate-mode desktop density — compact controls (`32px–34px` height) that maximize room for scripts, timelines, and video previews without crowding hit targets.
- **One Shell:** Every section shares the same frame: title bar, the main rail (expanded 232px or collapsed to a 56px icon rail, with the same toggle in the same place), then the section's own sidebar and canvas. Laboratorio and Memoria open with the rail collapsed. No section replaces the whole window or invents its own "back" button.
- **Responsive Collapse:** Narrower window widths collapse secondary inspectors into toggleable drawers rather than shrinking typography fluidly.

## Elevation & Depth

Surfaces communicate hierarchy through **tonal luminance steps and 1px hairline borders**, not heavy ambient shadows. Docked panels remain completely flat at rest; shadows appear only on floating layers that interrupt the workspace.

### Shadow Vocabulary
- **Floating Popover / Menu (Dark)** (`box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)`): Dropdowns, context menus, and command palettes.
- **Modal Dialog (Dark)** (`box-shadow: 0 24px 56px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.08)`): Focused dialogs such as Settings or export confirmations.
- **Floating Surface (Light)** (`box-shadow: 0 12px 32px rgba(20, 20, 23, 0.12), 0 0 0 1px rgba(20, 20, 23, 0.08)`): Popovers and modals in Light Mode.

### Named Rules
**The Flat-Dock Rule.** Docked panels, cards, and sidebar rails never carry drop shadows. Separate them strictly with luminance steps and 1px hairline borders.

## Shapes

Machined, tight corner geometry with crisp 1px borders (`rgba(255, 255, 255, 0.06 / 0.10 / 0.18)` in dark mode; `rgba(20, 20, 23, 0.07 / 0.12 / 0.22)` in light mode).

- **Micro / Clips / Badges (`4px`):** Timeline clips, status tags, keyboard shortcut caps.
- **Controls (`6px`):** Primary/secondary buttons, text inputs, selects, segmented tabs.
- **Containers (`8px`–`10px`):** Inspector cards, stage modules, media thumbnails.
- **Floating Overlays (`12px`):** Modals, popovers, command palettes.

## Components

### Buttons
Tactile, crisp desktop controls (`34px` height, `6px` radius, `150ms` transitions).
- **Primary:** Solid Tally Red (`#DC2E38` dark / `#C9242E` light) with warm paper/white text; shifts to Signal Red on hover (`#FF4D56` dark / `#B41D26` light).
- **Secondary:** Elevated surface fill with `1px` default border; border intensifies on hover.
- **Ghost:** Transparent at rest, subtle elevated hover fill, secondary ink shifting to primary ink on hover.
- **Focus:** `2px solid` Signal Red ring with `2px` offset on `:focus-visible`.

### Inputs / Fields
Recessed dark canvas (`#0B0B0D` dark) or crisp white (`#FFFFFF` light) fields with `6px` radius and `1px` hairline border.
- **Focus:** Border shifts to Signal Red with a subtle crimson ring (`0 0 0 3px rgba(220, 46, 56, 0.18)`).
- **Disabled:** `50%` opacity with muted ink and `not-allowed` cursor.

### Cards / Panels
Flat tonal containers (`8px–10px` radius, `16px` internal padding) bounded by `1px` subtle borders. Selected cards switch to the elevated neutral surface; red is not used for selection fills.

### Navigation
Slim vertical rail (`Chrome` surface) with `6px`-radius items. Active item uses the elevated neutral surface, primary ink, and a Signal Red icon. No borders, no red fills, no subtitles under item labels, no boxed icons.

### Tally Badge (Signature Component)
A `4px`-radius micro status pill combining a `6px` solid Signal Red dot (pulsing subtly during active render/recording) with uppercase `11px` mono/label text (`REC`, `RENDER`, `LIVE`).

## Do's and Don'ts

### Do:
- **Do** use true neutral darks (`#0B0B0D`–`#202026`) for dark surfaces and warm neutral paper (`#EFECE7`–`#FFFFFF`) for light surfaces.
- **Do** reserve Tally Red (`#DC2E38` / `#C9242E`) for primary actions, active selections, playheads, and live production status.
- **Do** keep every video preview stage inside a `#0B0B0D` well in both Dark and Light modes.
- **Do** apply `tabular-nums` and monospace to all timecodes, frame counters, durations, and render telemetry.
- **Do** theme browser defaults (scrollbars, `::selection`, `caret-color`, `:focus-visible`) from the TRAMA token set.

### Don't:
- **Don't** introduce blue-tinted slate surfaces (`#1E293B`), cobalt accents (`#3B82F6`), indigo (`#6366F1`), or cyan (`#06B6D4`) into brand chrome.
- **Don't** use gradient text, glowing neon halos, or decorative glassmorphism over opaque panels.
- **Don't** put display fonts on UI buttons, inspector labels, or data rows.
- **Don't** nest bordered cards inside bordered cards or add drop shadows to docked panels.
- **Don't** use decorative motion longer than `250ms` on everyday UI state transitions.

## Non-negotiables (no AI look)

Source: the `impeccable` skill (`reference/craft-floor.md`) applied to this product. These are bans, not defaults.

1. **No eyebrows.** No uppercase, letter-spaced label above a heading ("ETAPA 5 · ENTREGA", "CONCLUSIÓN PARA EL GRAFO"). The heading carries its own weight.
2. **No status chips as decoration.** No tinted background plus colored border plus colored text for values like `Medio`, `OFF`, `-99% tok`, or counts. Show the value as plain text in muted or primary ink; color only means state (live, error).
3. **Pills only for small toggles.** `rounded-full` is for dots, avatars, and segmented toggles in filters, not for buttons, cards, or menus.
4. **No nested bordered cards.** A bordered container never holds another bordered container. Use spacing, a divider, or a tonal step.
5. **One primary action per area.** One red button per view region. Other actions are secondary (bordered) or ghost; the third and later actions go into an overflow menu.
6. **No duplicated controls.** A control appears once per screen (no second "Chat Director" button, no sidebar cards that repeat the top tabs).
7. **No descriptions under navigation or option labels.** Users know what their tools do; `title` tooltips cover the rest.
8. **No decorative metrics.** Don't surface numbers (savings %, FPS, token totals) unless the user acts on them in that view.
9. **No gradient fills, glows, or colored halos** on icons, cards, or selection states.
10. **Red ≤10% of the viewport** (Tally Light Rule). Selection is neutral; red is the primary action and live status.
