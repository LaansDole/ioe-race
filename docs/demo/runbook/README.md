# Về Đích runbook demo: one live race, four screens

This runbook replays one complete classroom race in Về Đích: the teacher signs in, imports a quiz from a spreadsheet, hosts it on the projector, two students (An and Bình) and eight bot classmates join, and everyone races to the podium. Every screenshot and the video come from one real run recorded on 2026-12-08 at commit `3f2696e`, with a fresh browser profile. Nothing is mocked: the server, the database, the WebSocket traffic, the grading and the ranking are the real app. The two student phones were driven by a script that reads the question on screen and taps an answer, at a human pace; the eight classmates are the repository's own bot clients (`pnpm bots`).

- Live demo page (video plus clickable steps): https://laansdole.github.io/ioe-race/
- Local page: [demo.html](demo.html)
- Video edit rule: idle stretches longer than 2.5 s are shortened to 2.5 s; nothing else is cut.
- Time: about 5 minutes to install and start, about 2 minutes per race.

The video shows four real browser windows side by side in one Chrome tab: the teacher console (laptop), the projector, phone 1 (An) and phone 2 (Bình). Each phone runs on its own address (`127.0.0.1` and the laptop's LAN IP), so each has its own browser storage, just like two different phones.

## 1. Prerequisites (once)

- Node.js 22.12 or later and pnpm 12.26.0 (`corepack enable && corepack prepare pnpm@12.26.0 --activate`).
- No accounts, API keys or environment secrets. Optional variables: `PORT` (default 3000) and `DB_PATH` (default `data/ioe-race.db`).
- This recording used port 3800 and its own database file so it could not touch a copy already running on port 3000. Any free port works.

```bash
git clone https://github.com/LaansDole/ioe-race && cd ioe-race
pnpm install
```

## 2. Start the server

```bash
PORT=3800 DB_PATH=./data/demo.db pnpm start
```

`pnpm start` builds the client and starts one server. It prints one address per network interface, for example `Về Đích: http://192.168.18.151:3800`. Health check:

```bash
curl -s localhost:3800/api/auth/me
# {"setupRequired":true,"authenticated":false,"name":null}
```

## 3. Teacher: sign in and import a quiz

1. On the laptop, open `http://localhost:3800/teacher`. The first time, choose a name and a password (setup only works from the laptop that runs the server). In the recording the account already existed, so the step shows the login page (2.1) and then the empty quiz list (2.2).
2. Click the import link (Nhập từ bảng tính = import from a spreadsheet). Keep CSV / TSV selected, type a title and paste the rows (3.1, 3.2). The rows used here are below.
3. Click Nhập (Import). The quiz opens in the editor with 5 barriers, a 10 minute race limit and a 5 second penalty per wrong answer (3.3).

```csv
type,prompt,options,answer,timer,backup
mc,"Which word means ""very big""?",tiny|huge|narrow|quiet,2,15,
mc,"Which word means ""very small""?",tiny|huge|wide|loud,1,15,1
tf,"""Environment"" is a noun.",,true,10,
tf,"""Beautiful"" is a verb.",,false,10,1
fill,"The opposite of ""cheap"" is ___.",,expensive,20,
fill,"The opposite of ""early"" is ___.",,late,20,1
order,"Make a sentence: like / I / English / learning",,I|like|learning|English,25,
order,"Make a sentence: plays / football / he / every Sunday",,He|plays|football|every Sunday,25,1
mc,"A person who teaches at a school is a ___.",doctor|farmer|teacher|driver,3,15,
mc,"A person who flies a plane is a ___.",pilot|chef|nurse|singer,1,15,1
```

Each row with `backup` = 1 is the backup question for the barrier above it. A student who answers a barrier wrong gets its backup question instead of the same question again.

![Teacher login](img/01-setup-login.jpg)
![CSV pasted on the import page](img/02-setup-import-pasted.jpg)
![Quiz editor with the race rules](img/03-setup-editor.jpg)

## 4. Host the race and open the projector

1. In the editor, click Tổ chức đua (Host race). The session page shows the 6-digit PIN. In the recording it was `643157` (4.1).
2. Click Mở màn chiếu (Open projector screen) and drag that window to the projector. It shows the PIN, a QR code and the join link for phones (4.2).

## 5. Students join

1. On a phone on the same Wi-Fi, scan the QR code or open the link shown on the projector (`http://<laptop-ip>:3800/play?pin=<PIN>`).
2. Type a nickname and tap Vào đua (Join). Each student gets a numbered car: An got car 01 (5.1), Bình car 02 (5.2).
3. Optional, to fill the class: `pnpm bots -- --url http://localhost:3800 --pin <PIN> --count 8 --accuracy 0.7 --quiz <exported quiz.json>`. In the recording 8 bots joined, 10 cars in total (5.3). Export the quiz JSON from the quiz list so the bots can also answer fill-in-the-blank questions.

![Projector lobby with 10 cars, both phones waiting](img/04-lobby-projector.jpg)

## 6. Run the race

1. In the teacher console, press Bắt đầu (Start). Every screen counts down 3, 2, 1 (6.1).
2. Each student answers at their own pace. A correct answer opens the gate and the car drives to the next barrier. The projector moves every car in real time and lists the top 5.
3. A wrong answer, or a question timer running out, adds the quiz penalty and swaps in the barrier's backup question.

## Scenario: the run in this recording

What to look for, with the numbers from this run's results:

- Barrier 1 (multiple choice): both students pick "huge"; both gates open, +100 points each.
- Barrier 2 (true/false): Bình answers wrong. His phone shows "Sai. +5 giây. Câu dự phòng." (Wrong. +5 seconds. Backup question.) and the backup question "Beautiful is a verb." He answers it correctly and drives on.
- Barriers 3 to 5 cover fill the blank, word order (tap the chips in order) and multiple choice.
- An finishes 5/5 with 0 penalties in 16.2 s. Finished cars stay parked inside the track at the finish line.
- When the last car (Bình) crosses the line, the race ends by itself and the projector shows the podium: 1 Bot 08 (6.4 s), 2 An (16.2 s), 3 Bot 07.
- Each phone shows its own rank: An 2, Bình 7.

![Bình's wrong answer: penalty and backup question](img/05-race-binh-wrong-backup.jpg)
![An finished, Bình still racing](img/06-race-an-finished.jpg)
![Podium and each phone's rank](img/07-results-podium.jpg)

Results of this run (downloaded CSV, `total_time_ms` = finish time + 5 s per penalty):

| Rank | Car | Player | Barriers | Penalties | Points | Finish | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 10 | Bot 08 | 5 | 0 | 500 | 6.4 s | 6.4 s |
| 2 | 01 | An | 5 | 0 | 500 | 16.2 s | 16.2 s |
| 3 | 09 | Bot 07 | 5 | 1 | 490 | 5.6 s | 10.6 s |
| 4 | 05 | Bot 03 | 5 | 1 | 490 | 6.5 s | 11.5 s |
| 5 | 06 | Bot 04 | 5 | 1 | 490 | 6.6 s | 11.6 s |
| 6 | 04 | Bot 02 | 5 | 1 | 490 | 8.8 s | 13.8 s |
| 7 | 02 | Bình | 5 | 1 | 490 | 21.3 s | 26.3 s |
| 8 | 07 | Bot 05 | 5 | 2 | 480 | 8.2 s | 18.2 s |
| 9 | 08 | Bot 06 | 5 | 3 | 470 | 10.4 s | 25.4 s |
| 10 | 03 | Bot 01 | 5 | 3 | 470 | 10.4 s | 25.4 s |

Ranking is: most barriers passed, then fewest penalties, then fastest time. That is why An (0 penalties, 16.2 s) ranks above Bot 07 (1 penalty, 10.6 s total). The CSV stores milliseconds (Bình: 21350 + 5000 = 26350 ms); the UI and this table cut them to tenths of a second.

## 7. Results

The teacher console switches to the results table: rank, player, barriers, penalties, points, finish time and total time. Tải CSV downloads the same table as CSV (8 columns, UTF-8 with BOM so Excel shows Vietnamese names correctly).

![Teacher results table](img/08-results-teacher-table.jpg)

## Variance

The race engine is deterministic; what varies between runs is how fast and how accurately the bots answer (random delays of 0.4 to 2 s, 70 % accuracy). The two phones follow the same script every time: An answers every question correctly, Bình answers barrier 2 wrong once.

| Run | Purpose | An | Bình | Winner |
| --- | --- | --- | --- | --- |
| Pre-flight (fast pace) | debug the capture | 2nd, 0 penalties | 5th, 1 penalty | Bot 02 |
| Take 1 (recording) | discarded: capture glitch (30 s pause logged after An's last answer, viewport 1600 x 828) | 1st | 5th | An |
| Take 2 (this video) | published | 2nd, 0 penalties, 16.2 s | 7th, 1 penalty, 26.3 s | Bot 08 |

## Coverage

| Feature (spec) | Visible in the video | Where |
| --- | --- | --- |
| Teacher sign-in, quiz list | yes | 2.1, 2.2 |
| Bulk import from CSV | yes | 3.1 to 3.3 |
| Race rules (limit, penalty, timers) | yes, editor | 3.3 |
| Backup questions | yes, on Bình's phone | Barrier 2 |
| PIN + QR join, no student accounts | yes | 4.2, 5.1, 5.2 |
| Live self-paced race on the projector, top 5 | yes | 6.x |
| Penalty and ranking rules | yes, results | 7 |
| Results CSV | button shown; file content in the table above | 7 |
| Server-side grading, answers never sent to phones | no (not visible); covered by tests `leak.test.ts` and `e2e/race.spec.ts` | - |
| Resume after a phone reloads | no; covered by `e2e/resume.spec.ts` | - |
| Pause / resume / kick | no | - |

## 8. Stop

Press Ctrl+C in the server terminal, then check the port is free:

```bash
lsof -iTCP:3800 -sTCP:LISTEN   # no output = stopped
```

## 9. Troubleshooting (from this capture)

| Symptom | Fix |
| --- | --- |
| Phones cannot open the join link | Same Wi-Fi as the laptop; use the printed LAN address, not localhost; allow `node` through the firewall. School Wi-Fi that isolates clients needs a phone hotspot or a classroom router. |
| `EADDRINUSE` on start | Another copy uses the port. Pick another `PORT`. |
| Bots get stuck at a fill-in-the-blank barrier | Pass the exported quiz JSON with `--quiz`; without it bots guess. |
| A second browser tab "becomes" the first student | Two tabs on the same address share storage. Use a different device, a private window, or a different address (`127.0.0.1` vs the LAN IP). |

## 10. Findings (not fixed)

- On the projector, with 40 or more cars the lanes are too thin for plate numbers, so cars show without them (design limit recorded in `docs/design/critique.md`).
- The quiz editor shows backup questions only after expanding a barrier; in the recording they stay collapsed below the fold, so the video shows backups through Bình's phone instead.
