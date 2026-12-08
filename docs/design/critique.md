# Design critique — Về Đích polish run (2026-12-08)

Method: dual-agent (A: CritiqueA design review · B: AuditB detector + technical audit). Assessment B ran the bundled detector (24 findings, exit 2) and a computed contrast/perf/responsive audit; Assessment A reviewed the source and measured the 43 Chromium screenshots in `docs/screenshots/before/` directly in pixels (the vision reader stayed rate-limited all session, 0 images read — its per-shot findings are code-evidence plus pixel measurement, not image-model descriptions). The browser overlay was not injected: the run is unattended and no `[Human]` tab would be watched; the Chromium captures plus detector stand in as browser evidence. Prior C5 browser pass was WebKit-only; this run's captures and `pnpm e2e` are Chromium, plus the race spec re-run under WebKit (`playwright.webkit.config.ts`).

Surfaces: student `/play` (360×740, 390×844), projector `/screen` (1280×720, 1920×1080), teacher `/teacher` (1280×800, 1440×900). Screenshots are named `<surface>-<state>-<width>x<height>.png`.

## Confirmed coordinator findings (fixed this run)

### [P0] Projector drops car numbers at 25–40 cars

At 40 cars and 10 barriers the lane is `trackHeight / 40` ≈ 12.9 px at 1280×720; the car glyph is capped at 80 % of that and the SVG roof roundel renders at ~3–6 px — six times under the 1.5u floor the Density Step Rule commits to. Player identity (PRODUCT.md: "Identity is a number plate") was unreadable exactly in the biggest class the product is sold on.

**Fix** (`screen.css`, `RaceView.tsx`), all within committed rules:
- The SVG roof roundel is removed, not shrunk (the system's own "remove rather than shrink" rule); an HTML plate carries the same two-digit number, centred on the roof, numeral at exactly the committed floor 1.5u (10 px at 720p, 15 px at 1080p), paper fill, 1 px ink keyline.
- At compact density the track gives furniture back to the lanes: the gate-number row shrinks 5u→3.5u and the region's bottom padding 8u→2u, so a 40-lane surface gains ~53 px and each number plate fits its lane without overlap (lane ≈ 2.07u, plate ≈ 2.1u).
- The Whole Lane Rule holds: cars, gates and plates stay on integer lanes/pitches; the top-5 sidebar still carries readable names at 5u.

### [P1] One 561 kB client bundle for all three surfaces

A student phone downloaded the whole teacher editor, the projector sound engine and the QR generator. **Fix:** route-level `React.lazy` chunks in `App.tsx` (8 routes), a `Suspense` fallback per surface ground colour (yellow for /play, /screen, login; paper for the console; the console top bar persists across console-page loads via an inner `Suspense` in `TeacherLayout`). No behaviour, protocol or test-id change; `pnpm e2e` and all 140 unit tests pass unchanged.

| Chunk | Before | After |
| --- | --- | --- |
| Entry `index-*.js` | 561.31 kB (gzip 173.24) | 337.12 kB (gzip 107.29) |
| `/play` surface chunk | — | 16.45 kB (gzip 5.00) + `socket` 45.16 kB (gzip 14.44) |
| `/screen` surface chunk | — | 33.50 kB (gzip 12.18) + socket |
| Teacher chunks (list/import/editor/session/login) | — | 16.60 + 6.71 + 4.18 + 3.02 + 2.38 kB |
| Entry CSS | 41.37 kB | 10.01 kB (+ per-surface CSS 0.3–8.5 kB) |

The build now emits **no >500 kB warning**. A student phone's initial JS ≈ 107 kB gzipped (entry + play + socket + shared vendor), down from 173 kB gzipped for everything.

### [P2] Browser coverage was WebKit-only

All 43 before/after states captured in Chromium (the engine students' Android phones actually run); the race spec now also runs under WebKit via `playwright.webkit.config.ts` (`pnpm exec playwright test -c playwright.webkit.config.ts`), and `pnpm e2e` stays Chromium. No engine difference surfaced: Chromium renders the WebKit-specific workaround (the absolutely-placed race regions) identically; the before-captures show no Chromium-only defect.

## Assessment A — design review

Verdict: authored for this product, not category-interchangeable (strong). The livery system is executed with unusual discipline — tokens committed verbatim from DESIGN.md, rules named in code comments and actually obeyed (zero shadows/gradients in CSS), the wrong-answer moment is the best-designed in the product, and the phone question stack is a real one-thumb design. The teacher console is deliberately familiar (Operate mode); the one place authored-ness collapsed was under load: at 25–40 cars the projector abandoned its own plate-identity system — both assessors and the coordinator independently flagged it (A quantified the roof digits at ~2.5 px cap height at 720p, ~40–60 % of the system's own 1.5u floor).

Nielsen heuristics: 30/36 renormalized (help/docs n/a; visibility 3, control 3, error-prevention 3, recognition 3, recovery 3, flexibility 3; match-world, consistency, minimalism 4).

### Findings adopted and fixed

- **[P1] Lobby plates at 25–40 players scaled nickname type to ~2.0u (13 px at 720p)** — under the projector's 2.8u floor and against the Nickname Rule ("never scaled down"). This is the join moment, when 40 students hunt their own name. Fixed: the column steps now end at 8 (50 cars = 7 rows) and the type formula is clamped at the 2.8u floor; long names truncate by width instead of shrinking.
- **[P1] A new question was never announced to screen readers.** The question card remounts per question, so nothing live-region-visible ever carried the prompt; only the verdict line was a live region. Fixed: a persistent visually-hidden `aria-live="polite"` region in `QuestionScreen` reads each new prompt (blank markers read as "ô trống"/"blank"), keeping every tappable control and test id unchanged.
- **[P2] The `+5s` penalty tag hung below the ink HUD bar into the mini-track strip**, where it could sit on the current-barrier post at the exact moment the student needs both facts. DESIGN.md's own choreography says "stamped beside the race clock". Fixed: the tag is now stamped inside the bar, vertically centred beside the clock, covering only the clock's tail for its 2 s life — the cost is the fact of that moment.
- **[P2] A rail chip was pixel-identical to a tray chip**, so word-order removal was location-only knowledge. Fixed: rail chips carry the system's dashed "hollow = take it back out" keyline, one glance affordance, no new elements.

### Findings verified and rejected

- "Reorder is drag-only" — false: `Đưa lên`/`Đưa xuống` buttons exist beside every barrier title; the 28 px grip is a redundant, `aria-hidden` mouse aid, and the buttons cover keyboard and touch.
- "The feedback line truncates" — measured: the longest copy in either language ("Wrong. +60 seconds. Backup question.") fits the 360 px card with margin; the ellipsis is unreachable in practice.

### Findings deferred, with reasons

- **[P3] `plate` density (13–24 cars) puts the number chip at exactly the 2.8u floor** rather than spending lane room. Lanes at 24 cars (~3.2u) cannot host a larger chip without overlapping neighbouring lanes (the current chip already grazes them); the floor is the rule. Revisit only with a two-row track, which the Whole Lane Rule currently forbids.
- **[P3] Gate furniture at 35 % opacity may wash out on a dim projector.** Committed DESIGN.md behaviour ("drawn at 35 % opacity as furniture"); gate numbers above the track are the load-bearing signal and are full-strength.
- **[P3] The countdown digit is visual-only for screen readers.** The digit span remounts per second, and remounted live regions announce inconsistently across engines; the surrounding race is room-visible and teacher-driven. The prompt announcement (fixed above) covers the information-critical path.
- **[P3] The waiting screen shows no live-connection heartbeat.** A heartbeat is engine/behaviour work, out of this run's UI-only scope; the offline banner already fires on socket loss.
- Persona note (Cô Lan, 36 px console buttons): WCAG 2.5.8 passes with spacing; the console is a pointer surface by DESIGN.md. Accepted.

## Assessment B — detector + technical audit

Detector: exit 2, 24 findings — 21 × `design-system-font-size` (advisory), 3 × `side-tab` (warning), 0 false positives.

Contrast, computed by the method that reproduces DESIGN.md's own documented ratios:

| Pair | Ratio | Verdict |
| --- | --- | --- |
| ink / paper | 17.12 | pass |
| ink / livery-yellow | 11.41 | pass |
| ink-3 / paper | 5.97 | pass |
| penalty-red / paper | 6.31 | pass |
| paper / go-green | 5.18 | pass (DESIGN.md said 5.4 — corrected) |
| paper / penalty-red | 6.31 | pass (DESIGN.md said 6.5 — corrected) |
| ink-3 / concrete-2 (disabled) | 4.21 | WCAG-exempt advisory |

Audit dimensions: A11y 3/4 (11 px phone HUD label, disabled pair), Performance 4/4, Theming 4/4, Responsive 4/4, Implementation Integrity 4/4 — **19/20**.

### Fixes applied from the audit

- **[P2] 11 px phone HUD label** (`play.css`): the `.hud-fact .t-label` override shrank `RÀO` / `GIỜ ĐUA` to 0.6875 rem on the one screen a student reads under time pressure at half brightness. Override deleted; labels now use the system's Label step (0.8125 rem).
- **[P3] Side-tab borders ×3**: `ImportPage.css` error panel now carries the full 2 px penalty-red keyline (the system's error convention) instead of a left tab; the editor issue lists now stamp a mark instead of a tab — solid square for errors, hollow square for warnings (Mark, Not Hue Rule), keeping the greyscale second signal without the pattern.
- **[P3] DESIGN.md contrast drift**: documented go-green/penalty-red ratios corrected to the computed 5.2:1 and 6.3:1.
- **Deferred, with reason:** the 21 off-ramp font sizes (0.875–1.375 rem family). They are coherent intermediate steps used consistently across seven files; converging them onto the five-step ramp would churn every surface for no legibility gain, and the projector's `--u` multiples and the two SVG-internal micro-sizes (11 px car number, 9 px plate initial) are documented livery decisions. Recorded here as an accepted deviation, not debt with a fix date.

## Before / after

Both sets live in `docs/screenshots/before/` and `docs/screenshots/after/` — 43 shots each, identical names (`<surface>-<state>-<width>x<height>.png`), reproduced with the harness in `docs/design/capture/` (`SHOT_DIR=... pnpm exec playwright test -c docs/design/capture/playwright.config.ts`). The engine is Chromium in both; bot spread is live and therefore never pixel-identical between runs.

| Shot group (both widths) | Before | After | Delta |
| --- | --- | --- | --- |
| `screen-race-40cars` | 0 legible number plates (roof roundel ≈ 4 px, digits ≈ 2.5 px) | 36–38 plates, 20×13 px at 720p / 19–20 px tall at 1080p, one per lane, no overlap (pixel-measured) | P0 fixed: identity restored at the 1.5u floor |
| `screen-lobby-40players` | nickname type scaled to ~2.0u (13 px at 720p) | clamped at the 2.8u floor (18.7 px at 720p); 8 columns, 5 rows | P1 fixed: Nickname Rule honoured |
| `play-question-*` (all four types) | HUD labels 11 px | HUD labels 13 px (system Label step) | P2 fixed |
| `play-wrong-feedback` | `+5s` tag hangs below the bar onto the mini-track | tag stamped inside the ink bar, vertically centred beside the race clock | P2 fixed (pixel-verified: tag bbox y 17–38 in the 56 px bar) |
| `play-question-order` | rail chips identical to tray chips | rail chips carry the dashed removable keyline | P2 fixed |
| `teacher-editor`, `teacher-import` | side-tab error borders | stamped-square issue marks / full error keyline (only visible when issues exist) | P3 fixed |
| everything else (join, waiting, finished, countdown, lobby-5, 12-car race, podium, setup/login, quiz list, session lobby/live/results) | — | — | no visual change intended; re-captured for the record |

Not captured: `teacher-login` at 1280×800 (setup covers that width; login was captured at 1440×900). The split's `Suspense` fallbacks and the screen-reader prompt announcement are not visible in pixels by design.
