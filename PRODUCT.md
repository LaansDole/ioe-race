# Product

<!-- impeccable:product-schema 1 -->

> Provenance: written unattended from the approved design spec (2026-12-08) and the design-run brief. No live interview took place. Lines marked **[assumed]** are inferences from those two documents, not user-confirmed facts; correct them before treating them as binding.

## Platform

web

## Stack

Locked by the brief (not delegated): pnpm workspace with packages `shared`, `server`, `client`; Node 22 + TypeScript strict; Fastify + Socket.IO; SQLite via better-sqlite3; React + Vite; Vitest; Playwright for E2E. One Node process serves the API and the built client on the school LAN. No cloud, no runtime CDNs: fonts and all assets are self-hosted.

## Product Name

**Về Đích** (ASCII slug `ve-dich`; English gloss "Finish Line"). Decision made in this run; the spec left it open.

- Why: it names the one thing every player is trying to do, it is two syllables a teacher can shout across a classroom, and it is the phrase a Vietnamese teenager already uses for crossing a finish line.
- "IOE" stays out of the product name and UI. IOE is the national English olympiad's own name; this product borrows one game mechanic from its 2015 edition and is not affiliated. **[assumed]** that no affiliation exists or is wanted.
- The repository and package scope keep the working name `ioe-race`. Renaming them is not part of v1.
- Known risk: "Về đích" is also the name of the final round of the TV quiz *Đường lên đỉnh Olympia*. The association is friendly (school, competition, finishing) but the phrase is generic and cannot be owned.

## Users

- **Teacher (host).** A Vietnamese high-school English teacher with a laptop and a classroom projector, usually in the 5 minutes before or the first minutes of a 45-minute period. Builds a quiz (often from a spreadsheet), hosts one live race, watches who is stuck, exports results. One local teacher account per install; not a technical user. **[assumed]** English is the main subject; nothing in the engine is English-specific.
- **Student (player).** Grades 10-12, ages 15-18, on their own phone browser (360-430 px wide), on school Wi-Fi, seated in a class of up to about 40. No account. Joins with a PIN and a nickname, answers under time pressure, glances up at the projector between barriers.
- **The room (projector audience).** The whole class reading one shared screen at 1920x1080 or 1280x720 from as far as the back row, often with daylight on the projection. Nobody operates this screen during the race.

## Product Purpose

A live, self-paced classroom race. Every question is a barrier on a road; a correct answer lets that student's car drive on; a wrong answer or a timeout swaps in a backup question for the same barrier and adds a time penalty. Each student moves at their own pace while the projector shows every car on one track.

Success for v1 is the spec's section 11: a teacher builds a 10-question quiz with timers and backups in under 10 minutes; 40 students race in one session with a smooth projector track and under 300 ms progress latency; correct answers never appear in any server-to-client payload; a student who refreshes mid-race resumes at the same barrier; the results CSV matches the attempt log; the whole thing runs with `pnpm start` on macOS and Windows laptops.

## Positioning

Kahoot's hosting loop (PIN, phones, projector) with the barrier mechanic of IOE 2015's "Lái xe an toàn" (Drive Safely) in place of lockstep question rounds. Three things a neighbouring product could not truthfully copy together:

- Nobody waits. The race is self-paced, so a fast student is never held back and a slow one is never exposed by a class-wide reveal.
- A wrong answer costs time and changes the question; it never shows the right answer and never knocks a player out.
- It runs entirely on the teacher's laptop over the school LAN, with no account, no internet dependency and no student data leaving the room.

## Surfaces

Three route groups in one SPA. The mode names what success looks like for the person on that surface.

| Surface | Route group | Device | Mode | Screens |
| --- | --- | --- | --- | --- |
| Teacher console | `/teacher` | Laptop | Operate | Login, quiz list, quiz editor, bulk import, host lobby, live control (pause, end, kick, progress grid), results + CSV |
| Student play | `/play` | Phone, portrait | Experience | Join (PIN, nickname), waiting, question + own mini-track + barrier counter + question timer, finished (rank, time), final result |
| Projector | `/screen` | Projector, 16:9 | Experience | Lobby (PIN, QR, joined cars), countdown, race track (all cars, top-5, race clock), podium |

The projector shows the race only. Questions appear on phones only.

## Operating Context

- A classroom on school LAN at `http://<laptop-ip>:3000`. Internet may be absent or filtered; nothing may depend on it at runtime.
- Phones are mid-range Android and older iPhones, held in one hand, sometimes with a cracked screen and low brightness. Phones sleep and tabs get refreshed mid-race.
- The projector is often dim and washed out by daylight; the teacher's laptop is mirrored or extended to it.
- A session lasts 1-60 minutes (default 10) inside a 45-minute period; a quiz has 5-30 barriers.
- Teachers draft questions in Excel or Google Sheets and paste them in.
- The UI ships in Vietnamese (default) and English. Vietnamese text carries stacked diacritics (ễ, ộ, ử, Ặ) and must never be clipped, faked or substituted.

## Capabilities and Constraints

Confirmed for v1:

- One mode: live self-paced race.
- Four question types, all graded on the server: multiple choice (2-4 options), true/false, fill the blank (case-insensitive, trimmed, accepted-answers list), word order (exact sequence, optionally several accepted orders).
- Rules, teacher-configurable per quiz: per-question timer 5-300 s (default 30); race limit 1-60 min (default 10); wrong-answer penalty 0-60 s (default 5); 1-3 backup questions per barrier; 100 points per barrier minus 10 per wrong attempt at that barrier, floor 10. No knock-out.
- Ranking, live and final: most barriers passed, then fewest wrong attempts, then earliest finish time or earliest arrival at the current barrier.
- Integrity: correct answers never leave the server; answering wrong always costs a penalty and swaps the question; answers are rate-limited per player; timers are authoritative on the server; players reconnect with a per-player token; nicknames are filtered and the teacher can kick.
- Authoring: one-screen quiz editor, CSV/TSV paste and JSON import/export, duplicate quiz, reorder barriers, validation before hosting.
- Results table for the teacher and CSV export that matches the attempt log.

Terminology (use these words, in both languages, everywhere):

| Concept | Tiếng Việt | English |
| --- | --- | --- |
| A question slot on the road | Rào chắn | Barrier |
| Substitute question after a wrong answer | Câu dự phòng | Backup question |
| Time added for a wrong answer | Phạt giờ | Time penalty |
| The session code | Mã PIN | PIN |
| The live session | Cuộc đua | Race |
| Crossing the end | Về đích | Finish |

Not in v1: listening questions, match pairs, image-first prompts, three-strikes knock-out, lockstep mode, homework mode, cloud hosting, student accounts, a packaged Windows executable.

## Brand Commitments

- Name: Về Đích. No logo or mark exists yet; none may be implied as existing.
- Voice: a PE teacher with a stopwatch, not a mascot. Short imperative Vietnamese, addressed to students as "bạn". Numbers and times over adjectives.
- Tone on a wrong answer: matter-of-fact and forward-moving. State the cost, show the next question. Never shame, never a red full-screen "SAI!", never a sad face.
- Tone on the projector: a race commentator's scoreboard. It reports; it does not cheer on its own.
- Teen register, not a children's product: no mascots, no cartoon animals, no baby-talk, no exclamation-mark copy, no confetti as a default reward. Students are 15-18 and will reject anything that reads as primary school.
- English strings are plain international English, not slang.
- Heritage that may be honoured, not copied: the 2015 game's yellow sports car, its race clock, and its "BARRIER 0/3" counter.

## Anti-references

- **The 2015 IOE look itself**: glossy clip-art car, ocean and cartoon backdrops, bevelled web-2.0 HUD. Keep the mechanic and the HUD's three facts; drop the rendering.
- **Kahoot's shape-and-colour answer blocks** (red triangle, blue diamond, yellow circle, green square) and its purple stage. The product must not read as a Kahoot skin.
- **Primary-school edutainment**: mascots, stars and coins, rounded bubble type, pastel rainbows, bouncing everything.
- **Arcade-racer cliché**: neon on black, chrome gradients, speed-line stock art, nitro flames, "esports" angular logos.
- **Ministry-portal e-learning**: grey tables, blue links, a form for everything, nothing that moves.
- **Leaderboards that humiliate**: a public last-place list, or a per-student "wrong" flash on the shared screen.

## Evidence on Hand

- Approved design spec: `docs/superpowers/specs/2026-12-08-ioe-race-design.md` (local-only, gitignored).
- Reference for the original mechanic: the 2015 go.vn deck "Các dạng game IOE", slides 15-19 (yellow sports car on a road; HUD with a 20:00 race clock, "BARRIER 0/3" and a speedometer; result screen "TOTAL SCORE 100 / COMPLETION TIME 00:35").
- Absent, and not to be fabricated: classroom trials, teacher or student testimonials, usage numbers, a logo, any endorsement by IOE or a school.

## Product Principles

1. **Nobody sits idle.** No knock-outs, no waiting for the class, no dead screen between barriers.
2. **The server is the referee.** Grading, timing and ranking happen in one place; a phone only displays.
3. **A wrong answer costs time, not dignity.** The penalty is visible to the player and countable in the results; the mistake itself is not broadcast.
4. **The room reads one screen.** Anything on the projector must be legible from the back row in daylight, and nothing on it needs a click during the race.
5. **Works when the internet does not.** One laptop, one command, one LAN.

## Accessibility & Inclusion

- No required standard was stated. **[assumed]** target: WCAG 2.2 AA contrast and target sizes on the teacher console and student play.
- Player identity must never rest on colour alone: every car carries a number and an initial as well as its colour, so colour-blind students and a washed-out projector both still work.
- Motion is part of the game, so a reduced-motion setting must keep every state change readable without movement.
- Sound is optional and off by default; no information may exist only as sound.
- Full Vietnamese diacritic coverage in every typeface used, including uppercase and tabular figures.
- Everything a student needs is reachable with one thumb at 360 px wide; word-order and multiple-choice answering work by tap alone, with no drag required.
