---
name: Về Đích
description: A live classroom race drawn as a vinyl race-livery sheet - yellow field, ink numerals, red-and-white boom gates.
colors:
  livery-yellow: "oklch(0.857 0.175 88)"
  livery-yellow-deep: "oklch(0.763 0.157 84)"
  livery-yellow-tint: "oklch(0.956 0.074 96)"
  ink: "oklch(0.209 0.010 268)"
  ink-2: "oklch(0.367 0.020 266)"
  ink-3: "oklch(0.493 0.025 268)"
  paper: "oklch(0.987 0.004 106)"
  concrete: "oklch(0.930 0.007 97)"
  concrete-2: "oklch(0.872 0.010 100)"
  line: "oklch(0.781 0.011 101)"
  gate-red: "oklch(0.558 0.207 29)"
  go-green: "oklch(0.512 0.117 158)"
  go-green-tint: "oklch(0.945 0.028 162)"
  penalty-red: "oklch(0.501 0.178 29)"
  penalty-red-tint: "oklch(0.937 0.026 27)"
  car-vermilion: "oklch(0.621 0.170 48)"
  car-amber: "oklch(0.753 0.158 77)"
  car-lime: "oklch(0.875 0.167 112)"
  car-green: "oklch(0.620 0.130 165)"
  car-sky: "oklch(0.735 0.117 236)"
  car-blue: "oklch(0.532 0.131 244)"
  car-pink: "oklch(0.679 0.118 346)"
  car-graphite: "oklch(0.302 0.015 269)"
typography:
  display:
    fontFamily: "'Archivo Variable', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 9vw, 4rem)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "'Archivo Variable', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "0em"
    fontVariation: "'wdth' 112"
  title:
    fontFamily: "'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "'Archivo Variable', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.06em"
    fontVariation: "'wdth' 112"
  numeral:
    fontFamily: "'Archivo Variable', 'Be Vietnam Pro', system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0em"
    fontVariation: "'wdth' 125"
rounded:
  plate: "6px"
  control: "10px"
  card: "14px"
  full: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
  "12": "48px"
  "16": "64px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.headline}"
    rounded: "{rounded.control}"
    padding: "16px 24px"
    height: "56px"
  button-primary-on-ink:
    backgroundColor: "{colors.livery-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.penalty-red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    height: "44px"
  plate:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.numeral}"
    rounded: "{rounded.plate}"
    padding: "4px 10px"
  answer-option:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "14px 16px"
  answer-option-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "12px 14px"
    height: "48px"
  hud-bar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.numeral}"
    height: "56px"
  question-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "20px 16px"
---

<!-- PRE-IMPLEMENTATION: committed before any code exists, by an unattended design run. Token values are decisions, not extractions. Re-run /impeccable document after the first build to reconcile this file with the shipped CSS and to generate .impeccable/design.json. -->

# Design System: Về Đích

## Overview

**Creative North Star: "Tờ Tem Đua" (The Livery Sheet)**

Vietnamese teenagers know racing graphics from the street, not from a circuit: the vinyl *tem* that turn a Winner or an Exciter into a race bike, the white number plate bolted under the tail light, the red-and-white boom gate at the school entrance and the railway crossing. Về Đích is drawn as one sheet of that vinyl. A flat yellow field. Near-black ink. White plates carrying big slanted numerals. Stripes cut at one fixed angle. A striped gate that stays down until you answer.

Nothing in this world is rendered: no gradients, no gloss, no glow, no drop shadows pretending to be depth. Shapes are flat cut vinyl with an ink keyline, the way a decal is. That choice is practical before it is aesthetic. The scene is thirty-eight students in a daylit classroom at ten in the morning, phones at half brightness in one hand, looking up at a projector image washed pale by open windows. Flat colour, an ink outline and a large numeral survive that light; a shaded illustration does not.

The system rejects the 2015 clip-art car and its bevelled HUD, Kahoot's purple stage and shape-colour answer tiles, primary-school mascots and pastel rainbows, neon-on-black arcade racers, and grey ministry-portal tables.

**Key Characteristics:**

- One yellow, one ink, one white. Every other colour has a job: a gate, a go, a penalty, or a car.
- Identity is a number plate. Every player is `07 · MINH` everywhere they appear.
- State is a mark, not a hue: struck ticks, hollow outlines, stamped tags.
- One slant. Italic display type and stripe cuts share a single 12 degree lean.
- Yellow owns the moments between questions; white paper owns the reading.
- Three surfaces, one sheet: the projector shouts, the phone concentrates, the teacher console stays quiet.

## Colors

A committed palette: livery yellow floods whole regions, ink carries all type and structure, and four functional colours appear only where their job is.

### Primary

- **Livery Yellow** (`livery-yellow`): the field. The entire projector ground outside the track, the phone's join, waiting, countdown and finished screens, and the primary button when it sits on ink. It is the yellow of the 2015 game's sports car, flattened. Ink on it measures 11.4:1.
- **Deep Yellow** (`livery-yellow-deep`): stripe cuts and pinstripes laid on the yellow field, and the pressed state of yellow buttons. Never carries text.
- **Yellow Tint** (`livery-yellow-tint`): the "this is you" row highlight in rankings and the selected-quiz row in the teacher console.

### Secondary

- **Gate Red** (`gate-red`): the red bands of a boom gate, alternating with paper white. It means "a barrier stands here" and nothing else. Never a button, never an error.

### Tertiary

- **Go Green** (`go-green`) with **Go Tint** (`go-green-tint`): a passed barrier, a correct answer, a connected player, a saved quiz. White on it measures 5.2:1.
- **Penalty Red** (`penalty-red`) with **Penalty Tint** (`penalty-red-tint`): time penalties, validation errors, destructive actions (kick, delete, end race). A teacher's marking pen, darker and less orange than Gate Red so the two never read as one colour. White on it measures 6.3:1.

### Neutral

- **Ink** (`ink`): all text, all keylines, the HUD bars, primary buttons on light grounds. 17.1:1 on Paper.
- **Ink 2** (`ink-2`): secondary text and icons. 10.2:1 on Paper.
- **Ink 3** (`ink-3`): placeholder-free hint text, disabled labels, table metadata. 6.0:1 on Paper; never used on yellow (4.0:1) for text below 24 px.
- **Paper** (`paper`): question cards, plates, inputs, the teacher console ground.
- **Concrete** (`concrete`): the track surface, the schoolyard the lanes are painted on. Also the teacher console's page ground behind paper panels.
- **Concrete 2** (`concrete-2`): alternating lane bands and table zebra rows.
- **Line** (`line`): hairline dividers and input borders at rest.

### Car body colours

Eight bodies, derived from the Okabe-Ito colour-blind-safe set, used for nothing except cars and their plate chips: `car-vermilion`, `car-amber`, `car-lime`, `car-green`, `car-sky`, `car-blue`, `car-pink`, `car-graphite`. Every car is drawn with a 2 px ink keyline, so even the light bodies (lime, amber, sky) hold their edge on concrete.

### Named Rules

**The Field Rule.** Yellow is laid in whole regions or not at all. No yellow borders, no yellow text, no yellow icons on a light ground.

**The Mark, Not Hue Rule.** No state is carried by colour alone. Passed barrier: a struck tick and a green fill. Penalty: a stamped `+5s` tag and red. Disconnected player: a hollow, dashed car outline. Selected answer: inverted to ink with a filled key. If the screen were printed in greyscale, every state must still be readable.

**The Two Reds Rule.** Gate Red is furniture; Penalty Red is consequence. A screen may show both, but Gate Red never appears as text and Penalty Red never appears as a stripe.

**The Car Colour Quarantine.** The eight car colours are not UI colours. They never tint a button, a chart, a heading or a background.

## Typography

**Display Font:** Archivo Variable, width axis 112-125, weight 800, italic for numerals and race moments (fallback: Be Vietnam Pro, system-ui)
**Body Font:** Be Vietnam Pro, weights 400, 500, 600, 700 (fallback: system-ui, "Segoe UI", Roboto, sans-serif)

**Character:** Archivo stretched wide and leaned over is the number on the side of the bike: blunt, fast, slightly loud. Be Vietnam Pro is the calm voice that actually asks the question; it was drawn for Vietnamese, so stacked marks on ễ, ộ and Ặ sit clear of the line above.

Both are OFL-licensed and self-hosted from the client bundle through `@fontsource-variable/archivo` (roman and italic, `wdth` and `wght` axes) and `@fontsource/be-vietnam-pro`. Each ships a `vietnamese` subset alongside `latin` and `latin-ext`; all three are loaded. No font is ever requested from a CDN.

### Hierarchy

Phone and laptop (rem-based):

- **Display** (Archivo 800 italic, width 125, `clamp(2.5rem, 9vw, 4rem)`, line-height 1.05): the PIN, the countdown digit, the finish rank, "VỀ ĐÍCH".
- **Headline** (Archivo 800, width 112, 1.75 rem, line-height 1.2): screen titles, the primary button label.
- **Title** (Be Vietnam Pro 600, 1.25 rem, line-height 1.4): the question prompt, answer option text, quiz titles.
- **Body** (Be Vietnam Pro 400, 1.0625 rem / 17 px, line-height 1.55): everything read in sentences. Line length capped at 65ch in the teacher console.
- **Label** (Archivo 700, width 112, 0.8125 rem, tracking 0.06em, uppercase): HUD captions (`RÀO`, `GIỜ ĐUA`), table headers, field labels.
- **Numeral** (Archivo 800 italic, width 125, line-height 1): plate numbers, clocks, counters, points.

Projector (unit-based): the projector route sets `--u: calc(100vh / 108)`, so 1u is 10 px at 1080p and 6.67 px at 720p, and every size on that surface is a multiple of `--u`.

- **PIN:** 20u. **Countdown digit:** 48u. **Race clock:** 9u. **Podium name:** 7u.
- **Sidebar plate (top 5):** numeral 5u, nickname 3.6u.
- **Smallest text allowed on the projector:** 2.8u (28 px at 1080p, 18.7 px at 720p). Anything that would need to be smaller is removed from the projector, not shrunk.

### Named Rules

**The Fixed Digit Rule.** Clocks and counters never jitter. Every changing number is rendered one character per fixed-width cell (`display: inline-block; width: 0.68em; text-align: center`, colons 0.34em) with `font-variant-numeric: tabular-nums` as a second line of defence. Do not rely on the font's `tnum` feature alone.

**The Tall Line Rule.** Any line that can contain Vietnamese capitals with stacked marks (Ặ, Ễ, Ộ) gets a line-height of at least 1.2 and is never clipped with `overflow: hidden` on its own box. Uppercase labels are set through CSS `text-transform` with the `lang="vi"` attribute on `<html>`, never by uppercasing strings in code.

**The One Slant Rule.** Lean comes only from Archivo italic and from stripe cuts at 12 degrees (`--slant: -12deg`). No other skew, rotation or oblique is introduced.

**The Nickname Rule.** Nicknames are student-typed, up to 16 characters, any diacritics. They are always set in Be Vietnam Pro 600, truncated with an ellipsis by width, never scaled down, and never uppercased.

## Layout

**Spacing** runs on a 4 px base: 4, 8, 12, 16, 24, 32, 48, 64. Inside a component use 8-16; between components 16-24; between regions 32-64. More space above a heading than below it.

**Student phone (360-430 px wide, portrait, one thumb).** A single column with 16 px side gutters and no horizontal scroll at 360 px. The question screen is a fixed stack that fits a 640 px tall viewport without scrolling for a typical question:

1. HUD bar, ink, 56 px: own plate left, `RÀO 3/10` centre, race clock right.
2. Mini-track strip, concrete, 44 px: own car on a rail of barrier ticks.
3. Question timer: a 6 px bar that drains by `scaleX`, with the seconds numeral beside it.
4. The boom gate: a 20 px red-and-white striped bar hinged at its left end, sitting on the top edge of the question card.
5. Question card, paper: prompt, then the answer area.
6. Primary action `Trả lời`, 56 px tall, pinned to the bottom safe area. It is the only submit control for all four question types.

Tap targets are at least 48 by 48 px with 8 px between them. Long prompts scroll inside the card; the HUD and the primary action never scroll away. Respect `env(safe-area-inset-bottom)` and use `100dvh`.

**Projector (16:9, 1920x1080 and 1280x720, unit-based).** No scrolling, no pointer targets during the race except the corner controls. The race screen is three regions on the yellow field: an ink HUD band across the top (race clock, `ĐÃ VỀ ĐÍCH 12/38`, PIN small), the track filling the left 76%, and the top-5 sidebar filling the right 24%.

**Teacher console (laptop, 1280 px and up, usable down to 1024).** Paper panels on a concrete ground, max content width 1120 px, a plain top bar with the product name, language switch and logout. Lists are tables; the editor is one long form with collapsible backups; the live control screen is a dense grid of plates. Familiar patterns are correct here.

### Named Rules

**The Whole Lane Rule.** The track is divided into whole units and nothing sits between them. Lane height is `trackHeight / max(playerCount, 8)`, barrier pitch is `trackWidth / (barrierCount + 1)`, and every car, gate and tick is positioned at an integer multiple of those two numbers. Layout changes with player count by changing the unit, never by letting items overlap or sit at fractional lanes.

**The Density Step Rule.** The projector track has three densities chosen by player count: up to 12 (car plus nickname in the lane), 13-24 (car with its number plate, no nickname), 25-40 (compact car, number on the roof at no less than 1.5u). Names always remain readable in the top-5 sidebar.

**The Thumb Zone Rule.** On the phone, everything a student must tap during a race lives in the bottom 60% of the screen; everything they only read lives in the top 40%.

## Elevation & Depth

Flat. There are no shadows, blurs or gradients anywhere in the system. Depth is stated the way vinyl states it: by overlap and by keyline. A layer that sits above another gets a 2 px ink outline (cars, plates, the question card on a yellow field, modal sheets) or a full ink fill (HUD bars). Modal sheets in the teacher console dim the page behind them with a flat `ink` overlay at 55% opacity.

### Named Rules

**The No Fake Depth Rule.** `box-shadow`, `filter: drop-shadow`, `backdrop-filter` and gradient fills are not part of this system. Focus is shown with a 3 px ink outline offset by 2 px (yellow outline on ink grounds), never with a glow.

## Shapes

Cut vinyl: flat fills, a 2 px ink keyline, and modest corners. Plates are 6 px. Controls and inputs are 10 px. Cards and panels are 14 px. Full rounding (999 px) is used only for the timer bar and plate colour chips. Nothing is a pill by default.

Recurring forms:

- **The stripe cut:** a band of `livery-yellow-deep` crossing a yellow field at 12 degrees, used large and sparingly (once per screen) to break the field. Paired pinstripes (4 px, 4 px gap) may follow its edge.
- **The boom gate:** a bar of alternating `gate-red` and `paper` bands, each band as wide as the bar is tall, cut at 45 degrees, ink keyline, round ink pivot at one end.
- **The plate:** see Components.
- **The chequer:** a two-row ink-and-paper checkerboard marking the finish line.

### Named Rules

**The One Chequer Rule.** The chequer appears at most once per view and only where a finish is: the track's finish line, the finished screen's top edge, the podium's base. It is never a background texture, a divider or a loading pattern.

## Components

### Plate (signature)

Every player's identity, everywhere. A paper rectangle with a 2 px ink keyline and 6 px corners containing, left to right: a round chip in the car's body colour carrying its livery pattern, the two-digit number in Numeral, a thin ink divider, and the nickname in Be Vietnam Pro 600. Sizes: `sm` 28 px tall (tables, grids), `md` 40 px (phone HUD, lobby), `lg` 5u numeral (projector sidebar and podium). States: connected (as described), disconnected (chip hollow with a dashed keyline, nickname in `ink-3`), finished (a small chequer flag glyph after the name), you (yellow-tint row behind it on the phone only).

### Buttons

- **Shape:** 10 px corners, no shadow, label in Headline for primary and Be Vietnam Pro 600 for the rest.
- **Primary:** ink fill, paper label, 56 px tall, full width on phones. On an ink ground it inverts to a yellow fill with an ink label. One primary per screen.
- **Secondary:** paper fill, 2 px ink keyline, ink label, 44 px tall.
- **Danger:** penalty-red fill, paper label; used for kick, delete, end race, always behind a confirm step.
- **Pressed:** `transform: scale(0.97)` for 120 ms. **Focus-visible:** 3 px outline as in Elevation. **Disabled:** concrete-2 fill, ink-3 label, no keyline.

### Answer options (multiple choice, true/false)

Full-width paper rows, 2 px ink keyline, at least 56 px tall, 8 px apart. Each starts with a square key (A, B, C, D or Đ, S) in Numeral on a concrete-2 tile. Tapping selects; it does not submit. Selected: the row inverts to ink with paper text and the key tile turns yellow with an ink letter. Options never carry their own colour or shape code.

### Word chips (word order)

Two zones: an answer rail (a paper strip with a dashed ink baseline, minimum 56 px tall) and a chip tray below it. Chips are paper with a 2 px ink keyline, 10 px corners, 44 px tall, Title type. Tap a tray chip to append it to the rail; tap a rail chip to send it back. No dragging. A used tray slot stays as a concrete-2 ghost so the tray does not reflow under the thumb.

### Text answer (fill the blank)

One input, 56 px tall, 2 px ink keyline, Title type, `autocapitalize="off"`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="send"`. The prompt shows the blank as a 3ch ink underline.

### Inputs / Fields (teacher console)

Label above in Label type; input 48 px tall, paper, 1 px `line` border at rest, 2 px ink on focus plus the focus outline. Error: 2 px penalty-red border and a one-line message below starting with what to do. Helper text in `ink-3`.

### HUD bar

An ink band with paper text. Each fact is a Label caption above a Numeral value: `RÀO 3/10`, `GIỜ ĐUA 07:42`. It mirrors the three facts of the 2015 HUD (race clock, barrier count, speed) with speed replaced by the per-question timer, which is the thing a student can actually act on.

### Boom gate (signature interaction)

Down: the striped bar lies across the top edge of the question card. Correct answer: the bar rotates about its pivot from 0 to -78 degrees over 600 ms, the mini-track car drives one barrier pitch, `+100` appears beside the counter, and the next question card rises under the lifted gate, which then lowers. Wrong answer or timeout: the gate does not move; the current card slides left out of view and the backup card slides in from the right, while a `+5s` tag in penalty-red is stamped beside the race clock and stays for two seconds. The copy is one line: `Sai. +5 giây. Câu dự phòng.` There is no full-screen colour flash.

### Question card

Paper, 14 px corners, 2 px ink keyline when on yellow, padding 20 px by 16 px. Contains the prompt in Title and one answer component. An optional image sits above the prompt, max 40% of the card height, `object-fit: contain`.

### Navigation (teacher console)

A paper top bar with a 1 px `line` bottom border: product name in Headline at left, then `Bộ câu hỏi`; language switch (VI / EN) and logout at right. Current section: ink text with a 3 px ink underline. No sidebar.

### Tables and progress grid (teacher console)

Tables: Label headers, 48 px rows, zebra in concrete-2 at 40% opacity, numeric columns right-aligned in Numeral. The live progress grid is one row per player: plate, a row of barrier ticks (struck when passed), wrong-attempt count, state (driving, finished, offline), and a kick control.

## Do's and Don'ts

### Do:

- **Do** flood whole regions with `livery-yellow` on the projector and on the phone's between-question screens, and keep question reading on `paper`.
- **Do** give every car a 2 px ink keyline, a livery pattern and a number, and show that same number on its plate everywhere.
- **Do** pair every colour-coded state with a mark (tick, tag, hollow outline, inversion).
- **Do** size everything on the projector in `--u` and remove, rather than shrink, anything that would fall under 2.8u.
- **Do** render changing numbers in fixed-width cells.
- **Do** keep one primary action per screen and, on the phone, keep it in the same place for every question type.
- **Do** load the `vietnamese` subsets and test every screen with `Nguyễn Thị Ánh Tuyết`, `ĐẶNG HỮU PHƯỚC` and a 16-character nickname.

### Don't:

- **Don't** use gradients, shadows, glows, glass, bevels or gloss.
- **Don't** colour-code answer options or give them shapes; that is Kahoot's language.
- **Don't** put mascots, stars, coins, emoji or confetti in the product.
- **Don't** use neon or a black ground; this is a daylight sheet, not an arcade cabinet.
- **Don't** flash the screen red on a wrong answer or show any player's mistake on the projector.
- **Don't** show the bottom of the ranking on the projector; the sidebar is the top 5 only.
- **Don't** use a car colour for anything that is not a car.
- **Don't** fetch a font, icon or script from the network at runtime.

## Motion

Motion reports a state change and then stops. Nothing loops while a student is reading a question.

**Principles**

- **Transforms and opacity only.** Every animation is a `transform` (translate, scale, rotate) or `opacity` transition on an element that already has its own layer. Never animate `width`, `height`, `top`, `left`, `margin`, SVG geometry attributes (`x`, `cx`, `d`), `filter` or `box-shadow`.
- **One clock.** Cars are positioned by setting a CSS custom property on the car's wrapper (`--x`, in barrier-pitch units) and letting a CSS `transition: transform` interpolate. No per-frame JavaScript, no `requestAnimationFrame` loop, no animation library. Forty simultaneous cars are forty compositor-only transitions.
- **Server time, not client time.** A clock displays `deadline - now` recomputed on a 250 ms interval from server-supplied timestamps; it is never decremented locally. The draining timer bar is one `scaleX` transition from 1 to 0 over the remaining time, restarted when a question arrives.
- **No bounce, no elastic.** Things leave fast and arrive settled.

**Tokens** (CSS custom properties; they do not fit the frontmatter schema)

| Token | Value | Use |
| --- | --- | --- |
| `--dur-tap` | 120 ms | press feedback |
| `--dur-state` | 240 ms | selection, card swap, tag stamp |
| `--dur-gate` | 600 ms | boom gate lift |
| `--dur-drive` | 800 ms | car advancing one barrier |
| `--dur-count` | 900 ms | each countdown digit |
| `--ease-out` | `cubic-bezier(0.25, 1, 0.5, 1)` | arrivals, drives, gate |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.75, 0)` | exits |
| `--slant` | `-12deg` | stripe cuts |

**Choreography**

- **Countdown (all screens):** 3, 2, 1 each scale from 1.3 to 1 and fade in, then cut. `ĐUA!` holds 600 ms on a full yellow field and cuts to the race.
- **Correct:** gate lifts, car drives one pitch, tick is struck, next card rises 16 px with a fade.
- **Wrong or timeout:** card swaps horizontally, `+5s` tag scales from 1.4 to 1.
- **Projector progress:** the car drives to its new barrier and the gate tick for that lane is struck; the sidebar reorders by translating rows (FLIP: measure, invert with a transform, play).
- **Finish:** the car drives through the chequer and its sidebar plate gains the flag glyph. No particle effects.
- **Podium:** third, second, first rise in that order, 400 ms apart, by `translateY`.

**The Rest Frame Rule.** Every animation has a defined final frame that is complete and correct on its own, and that frame is what `prefers-reduced-motion: reduce` renders. Under reduced motion all durations become 0 ms except opacity fades of up to 150 ms and the question timer bar, which keeps draining because its length is the time left: cars jump to position, the gate is simply shown open and then closed, countdown digits replace each other, the podium appears assembled. The same applies when the page is hidden and then shown again.

## Car & Track Art Direction

**Rendering.** Inline SVG, flat fills, 2 px ink keyline (`vector-effect: non-scaling-stroke`), no gradients or filters. One `<symbol>` per car view and per livery pattern, instanced with `<use>`; each car instance is wrapped in an element that owns the transform.

**The car.** A low two-door coupe: long bonnet, short tail, cabin set back, visibly a sports car and visibly not a toy. It nods to the 2015 game's yellow car in silhouette only. Two views of the same car:

- **Top-down** (projector track, viewBox 96 by 44, nose pointing right): body, darker glass canopy in `ink-2`, two ink wheel arcs per side, and a roof zone where the livery pattern and number sit.
- **Side** (phone mini-track, lobby, finished screen, podium; viewBox 120 by 44): body, glass, two ink wheels with paper hubs, livery on the door, number in a white roundel on the door.

**Identity: colour times livery times number.** Forty players get forty distinct cars without relying on forty hues.

| Index | Body colour | | Index | Livery pattern |
| --- | --- | --- | --- | --- |
| 0 | `car-vermilion` | | 0 | Solid |
| 1 | `car-sky` | | 1 | Centre stripe (one wide paper band nose to tail) |
| 2 | `car-lime` | | 2 | Twin stripes (two narrow paper bands) |
| 3 | `car-blue` | | 3 | Half split (rear half paper) |
| 4 | `car-amber` | | 4 | Diagonal sash (one paper band at 12 degrees) |
| 5 | `car-green` | | | |
| 6 | `car-pink` | | | |
| 7 | `car-graphite` | | | |

For car index `i` from 0 to 39 in join order: body `i mod 8`, livery `floor(i / 8) mod 5`, number `i + 1` zero-padded to two digits. The body order alternates warm and cool, light and dark, so neighbouring lanes contrast. The number is the identifier of record: it is on the car, on the plate, in the results table and in the CSV. On the top-down car the number sits on the roof in ink on a paper roundel; on `car-graphite` nothing changes because the roundel is paper. Initials are not used on the car itself (two digits read further than two letters); the nickname's first letter appears only inside the plate chip at `lg` size.

**The track (projector).** A top-down straight, read left to right, on the yellow field.

- Surface: `concrete`, with alternating lanes in `concrete-2`, 2 px ink edge lines top and bottom, lane dividers as dashed `line` strokes.
- Start: a solid ink line at pitch 0 with `XUẤT PHÁT` in Label beneath the track.
- Barriers: at each pitch 1 to N, a vertical boom gate spanning all lanes (gate-red and paper bands) drawn at 35% opacity as furniture, with its number above the track in Numeral. A car that has passed barrier `k` sits just past gate `k`; a car held at barrier `k + 1` sits nose-to-gate before it. Cars waiting at the same gate do not overlap because each owns a lane.
- Finish: the chequer, two columns wide, at pitch N + 1, with `VỀ ĐÍCH` beneath.
- With more than 12 barriers, gate numbers are shown for every second gate; with more than 20, every fifth.

**The mini-track (phone).** A 44 px concrete strip: a 2 px ink rail, N ticks (struck through and green when passed, a small red-and-white post for the current barrier, plain ink for those ahead), the player's side-view car above the rail, and a two-square chequer at the right end. With more than 15 barriers the ticks become a continuous rail with only the current post drawn, and `RÀO 17/30` in the HUD carries the count.

**Lobby.** Joined cars park side-on in a grid on the yellow field, each above its plate, arriving with a 240 ms drive-in from the left. The PIN sits in Display on a paper plate beside the QR code; the QR is rendered ink on paper with a 4-module quiet zone and is never tinted.

## Sound

Optional, and absent by default. No information is ever carried by sound alone.

- **Phones are always silent.** Forty phones chirping is a classroom problem, not a feature. A phone may call `navigator.vibrate(30)` on a wrong answer where supported and never otherwise.
- **The projector is muted by default** and has one toggle (`screen-sound-toggle`) in its corner controls; the choice persists in `localStorage`. Browsers require a user gesture before audio, and the toggle is that gesture.
- **Cues are synthesised with the Web Audio API**, not shipped as audio files: a square or triangle oscillator through a short gain envelope. This keeps the bundle free of assets and licences.

| Cue | When | Sketch |
| --- | --- | --- |
| Count | each of 3, 2, 1 | 440 Hz, 120 ms |
| Go | `ĐUA!` | 880 Hz, 500 ms |
| First finish | the first car crosses | 660 then 990 Hz, 150 ms each |
| One minute left | race clock reaches 01:00 | 440 Hz twice, 100 ms each |
| Race end | podium appears | 523, 659, 784 Hz arpeggio, 180 ms each |

No cue fires for an individual player's correct or wrong answer on the projector; with forty players that would be continuous noise and would broadcast mistakes. Peak gain stays at or below 0.2.
