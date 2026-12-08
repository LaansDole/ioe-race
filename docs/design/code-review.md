# Code review — whole repo, `git diff 65b3f79..HEAD` (2026-12-08)

Method: five parallel read-only passes (server security, race engine correctness, import/CSV/DB, client privacy/a11y, coordinator) over `packages/`, `e2e/`, `scripts/`, followed by coordinator triage of every P0/P1 against the code, and TDD fixes for accepted findings. Every accepted fix was reproduced by a failing test before the fix (red → green). Findings that did not survive triage are listed with the reason.

## Fixed (accepted, verified, one commit each unless noted)

### [P1] One wrong answer on a no-backup question bricks the student's answer card
`packages/client/src/play/QuestionScreen.tsx:62` — `QuestionCard` was keyed by `msg.question.id` alone, and `submit()` keeps `pending=true` on an ack-ok, relying on the next `question` event to remount the card. But `backupFor` (`packages/shared/src/engine.ts:99-110`) deliberately re-issues the **same id** with a fresh deadline when the question pool is empty — which is the default quiz shape (one primary per barrier, backups optional; `validateQuizForHosting` only warns on `no_backups`). No remount → submit and all inputs stay `disabled` → the student collects one timeout penalty per cycle until the race ends. Confirmed independently by two reviewers. The `TimerBar` key had the same defect (stale `remainingAtMount`).
**Fix:** key the card and the timer by `id:deadlineMs` — a deliberate re-issue always carries a new deadline; a reconnect re-send keeps the deadline so an in-progress draft survives it. Red test: `QuestionScreen.test.tsx` "a same-id re-issue after a wrong answer remounts the card".
Commit: `fix(play): remount the answer card when the same question is re-issued`.

### [P1] A single socket can flood the lobby with ghost players
`packages/server/src/race/sockets.ts:74` — the `join` handler never checked whether the socket was already bound; `bind()` only leaves the old rooms. One client replaying `join` with distinct nicknames mints players until `MAX_PLAYERS`, each persisted to the `player` table; classmates then get `session_full`. No auth needed beyond the PIN on the projector. Verified by red test.
**Fix:** one player per socket; re-joining is allowed once the old session ended or the player was kicked (the `reset` → join-again flow on the ended/kicked screens still works, covered by the test).
Commit: `fix(server): one player per socket, so join cannot flood a lobby with ghosts`.

### [P1] No brute-force protection on teacher login
`packages/server/src/auth/routes.ts` — unlimited password guesses against the one teacher account; students are on the same LAN the server binds to (`0.0.0.0`), and a success yields every answer key via `GET /api/quizzes/:id`. Each attempt also runs scrypt on the threadpool, so a flood stalls the class. The `ponytail:` comment's "classroom LAN" justification names the adversary, not a boundary.
**Fix:** 5 failures → 30 s lockout (429 `locked`), failure count cleared on success; i18n key added in en/vi. **Follow-up hardening:** the lock is keyed per source address (`loginLocks`), so a student spamming bad passwords cannot keep the *teacher* locked out — the counter only ever locks the attacker's own address; the teacher at this machine always signs in.
Commit: `fix(server): lock teacher login after five failed passwords`.

### [P1] First-run setup is unauthenticated and first-come
`packages/server/src/auth/routes.ts` — until the teacher completes setup, any LAN device can `POST /api/auth/setup` and own the only teacher account; there is no reset path. Verified: the guard is the only check on that route.
**Fix:** setup requires a local remote address — loopback, or one of this machine's own interface addresses (`isLocalAddress`): the teacher may open the printed LAN URL (`http://192.168.x.x:3000/teacher`) on the same laptop that runs the server, and that connection's source is the machine's own address, which no remote device can source over TCP. The documented first-run flow (README: "Open http://localhost:3000/teacher on the teacher's laptop", server and browser on the same laptop) is unaffected, as are the e2e suites (Playwright connects from loopback). i18n key `forbidden_remote` added. Known ceiling: a teacher who runs the server on machine A and browses from machine B on first run must do first run on machine A.
Commit: `fix(server): allow first-run setup only from the machine running the server`.

### [P2] Nicknames accept bidi/zero-width control characters
`packages/shared/src/nickname.ts:15` — only `[\u0000-\u001f\u007f]` were stripped. `An\u202Ebol` renders reversed/spoofed on the projector; `An\u200B` is a visually identical duplicate of a taken name.
**Fix:** one regex: also strip U+200B–U+200F, U+202A–U+202E, U+2060–U+2069, U+FEFF. Red test first.
Commit: `fix(shared): strip bidi and zero-width characters from nicknames`.

### [P2] A question or finished landing before the join/resume ack is dropped
`packages/client/src/race/playerStore.ts` — the ack resolves in a microtask; on **polling transport** (socket.io's initial transport, and permanent where a school proxy blocks websocket upgrade — precisely the reload-mid-race window) the server's first `question`/`finished` for the freshly bound player is dispatched synchronously first and was discarded (`!state.player` guard), leaving the student on the waiting screen until the next timeout, or forever if they had finished. Transport-ordering is code-trace inference `[INFERENCE]`; the reducer fix is proven by unit test regardless.
**Fix:** `earlyCarried()` preserves question/deadline/finished that arrive before the ack.
Commit: `fix(play): keep early-arriving and re-sent questions in the player store` (bundled with the next finding — same file, same mechanism family; noted deviation from one-commit-per-finding).

### [P2] A re-send of the same question id reshuffles options/chips under an in-progress draft
`packages/server/src/race/manager.ts:437` reshuffles per send; the client's order-question `rail` indexes the new `chips` array, so after a reconnect re-send the sentence shown/submitted diverges visually from what was tapped (the submitted words themselves stay valid).
**Fix:** the reducer keeps the arrangement already on screen when the id is unchanged (content is immutable per id; only the shuffle differs). Bundled commit above.

### [P3] A straggler answer just after a timeout is graded against the re-issued twin
`packages/shared/src/engine.ts` — timeouts did not set `lastAnswerAtMs`, so an answer sent just before the deadline and processed just after the tick passes the `stale_question` check on the same-id fallback and costs a second penalty with `msTaken ≈ 0`.
**Fix:** the timeout path sets the 500 ms rate-limit anchor. Red test first.
Commit: `fix(shared): rate-limit straggler answers against a re-issued question twin`.

## Rejected after triage (with evidence)

- **"Student can connect as `screen` and see the full leaderboard"** (server security pass, P2): true as described — the watch room needs only the session id, which `JoinAck.session.id` hands to every player — but triaged as accepted design, not a vulnerability: watch payloads (`PlayerProgress`, `ResultRow`, `SessionInfo`) contain no answer key, no credential and nothing the projector does not already show the whole class publicly (spec §8: server→screen/teacher gets progress and results; the projector is a shared display). Host commands stay teacher-cookie-gated. The top-3-plus-self filter on player `raceEnd` is a UX choice, not a security boundary; removing the id from `SessionInfo` would be a protocol change for zero secret gain.
- **"Return `bad_pin` for ended sessions too"** (PIN oracle): the `ended` vs `bad_pin` distinction leaks only that a PIN belonged to a finished race — the projector showed that PIN to the same audience for the whole class. Kept for UX.
- **Teacher session never expires** (P2): documented, deliberate deviation (`sessions.ts` ponytail comment); a restart logs the teacher out. Noted here rather than fixed.

## Documented, not fixed (below the brief's fix bar)

- **[P2] Race clock uses `Date.now`** (`config.ts:35`, `clock.ts`): a laptop sleep mid-race without pausing ends the race as `timeLimit` on wake. Spec mandates server-side timers; an auto-pause-on-tick-gap is a behaviour change beyond this review's scope. Recommended follow-up.
- **[P3] `finished.rank` is provisional** but displayed as final until `raceEnd` — a later finisher with fewer penalties can overtake.
- **[P3] Kicking the last player during countdown** still begins a running, empty race.
- **[P3] `too_large` mislabels per-cell overflow** in CSV import (`parse.ts:133`; a fill row with 21 accepted variants says "split the file"). Import issue list unbounded (capped in practice by the 1 MiB body limit).
- **[P3] Offline students keep accruing timeouts**; students offline at race end never see results (client forgets token on `ended`). Spec-literal; product decision.
- **[P3] `aria-label` on the timer `div`** (`RaceHud.tsx:92`) is ignored by AT (no role). One-attribute follow-up: `role="timer"`.
- **Nits:** `Math.random` for PINs (`crypto.randomInt` same cost, not practically predictable across requests); socket handler has no try/catch (no student-reachable throw found); `PORT=0` accepted; quiz-export `filename*` leaves `'()*` unescaped (cosmetic); HEAD on SPA routes returns JSON 404; dev Vite `host: true`; `mediaPath` schema accepts any ≤300-char string (never rendered anywhere — constrain when it becomes an `<img src>`).

## Verified clean (spot-check evidence)

- **Answer-leak contract**: `toPublicQuestion` (`publicQuestion.ts`, field-by-field build, no spread) is the single funnel to student devices; `ResultMsg` carries correct/points only; MC option ids are random; the leak tests parse every outgoing question against `publicQuestionSchema`.
- **Auth/cookies**: scrypt (N=16384, 16-byte salt, `timingSafeEqual`); 256-bit sid in an HttpOnly/SameSite=Lax cookie, kept server-side only, never in a response body; every `/api/quizzes*` and `/api/sessions*` route guarded (`preHandler` scope / route option); socket teacher role requires the sid cookie.
- **Static serving**: `@fastify/static` with a fixed root, `SERVER_PATH` keeps `/api` and `/socket.io` out of the index.html fallback; no hand-rolled path handling, no redirects.
- **CSV export**: formula-injection prefixing for `= + - @ \t \r` (`csv.ts:9`), nickname is the only student-controlled column, PIN-only filename.
- **SQLite**: `foreign_keys=ON`, WAL, every statement parameterized, multi-statement writes transactional.
- **Privacy/local-first**: no outbound fetch/CDN/fonts/analytics anywhere in client or server; import bound by Fastify's 1 MiB body limit; zod schemas strict with caps.

## Not reviewed

Dependency versions and CVEs (fastify, @fastify/static, socket.io, papaparse — including papaparse CPU/ReDoS cost on a 1 MiB CSV); the better-sqlite3 native binding; e2e helper internals beyond the join/answer paths used here; the bots script beyond its socket usage; visual/pixel a11y of the projector (covered by the prior critique run, `critique.md`); nothing was reviewed at runtime on a real LAN or under packet loss.

## Gates

Run after all fixes, output pasted in the run report: `pnpm test`, `pnpm typecheck`, `pnpm build` (no >500 kB warning), `pnpm e2e` (Chromium), `pnpm exec playwright test -c playwright.webkit.config.ts`.
