# Về Đích

Đường đua giải đố cho lớp học, chạy trong mạng LAN. Giáo viên mở một máy tính và máy chiếu, học sinh trả lời trên điện thoại. Mỗi câu hỏi là một rào chắn trên đường đua: trả lời đúng thì xe chạy tiếp, trả lời sai hoặc hết giờ thì gặp câu dự phòng của cùng rào và bị cộng thời gian phạt. Mỗi em đua theo tốc độ của mình, máy chiếu hiển thị tất cả các xe trên một đường đua.

Mọi thứ chạy trên máy của giáo viên: không cần Internet, không cần tài khoản cho học sinh, đáp án đúng không bao giờ rời khỏi máy chủ.

[English below](#english)

## Yêu cầu

- Node.js 22.12 trở lên (`node -v`)
- pnpm 12.26.0 (`pnpm -v`). Nếu chưa có: `corepack enable` rồi `corepack prepare pnpm@12.26.0 --activate`
- macOS hoặc Windows (Linux cũng chạy được)

## Cài đặt và chạy

```
pnpm install
pnpm start
```

`pnpm start` build giao diện rồi khởi động máy chủ ở cổng 3000. Cửa sổ dòng lệnh in ra địa chỉ trong mạng LAN, ví dụ:

```
Về Đích: http://192.168.1.23:3000
```

Dừng máy chủ bằng Ctrl+C.

## Lần chạy đầu tiên

1. Mở `http://localhost:3000/teacher` trên máy giáo viên.
2. Nhập tên và mật khẩu (ít nhất 6 ký tự). Mỗi máy chỉ có một tài khoản giáo viên.
3. Tạo bộ câu hỏi (5 đến 30 rào, mỗi rào 1 câu chính và 1 đến 3 câu dự phòng) hoặc nhập từ Excel/Google Sheets.
4. Bấm "Tổ chức đua" để có mã PIN 6 chữ số, bấm "Mở màn chiếu" rồi đưa cửa sổ đó lên máy chiếu.

## Học sinh vào đua qua mạng LAN

- Điện thoại của học sinh phải bắt cùng mạng Wi-Fi với máy giáo viên.
- Học sinh quét mã QR trên máy chiếu, hoặc mở địa chỉ hiển thị trên máy chiếu (ví dụ `http://192.168.1.23:3000/play`), nhập PIN và biệt danh.
- Nếu điện thoại không mở được trang: một số mạng Wi-Fi trường học chặn các thiết bị nhìn thấy nhau ("client isolation"). Khi đó hãy bật điểm phát Wi-Fi từ điện thoại hoặc dùng router riêng của lớp.
- Học sinh tải lại trang hoặc điện thoại khoá màn hình giữa chừng vẫn quay lại đúng rào đang đua.

### Tường lửa

- **macOS:** lần đầu chạy, nếu hiện hộp thoại "Do you want the application node to accept incoming network connections?", chọn Allow. Nếu đã lỡ chọn Deny: System Settings > Network > Firewall > Options, tìm `node` và chọn "Allow incoming connections".
- **Windows:** lần đầu chạy, Windows Defender Firewall hỏi quyền cho Node.js. Đánh dấu "Private networks" rồi chọn Allow access. Nếu đã lỡ từ chối, mở PowerShell bằng quyền Administrator và chạy:

  ```
  netsh advfirewall firewall add rule name="Ve Dich" dir=in action=allow protocol=TCP localport=3000
  ```

  Mạng Wi-Fi của trường phải được Windows đánh dấu là "Private", không phải "Public".

## Nhập câu hỏi hàng loạt

Trong trang giáo viên chọn "Nhập từ bảng tính", dán nội dung CSV hoặc TSV (sao chép thẳng từ Excel/Google Sheets) hoặc JSON (file xuất từ Về Đích). Dòng đầu là tiêu đề cột:

| Cột | Ý nghĩa |
| --- | --- |
| `type` | `mc` (trắc nghiệm), `tf` (đúng/sai), `fill` (điền từ), `order` (sắp xếp từ) |
| `prompt` | nội dung câu hỏi |
| `options` | chỉ với `mc`: 2 đến 4 lựa chọn, ngăn cách bằng `\|` |
| `answer` | `mc`: số thứ tự lựa chọn (bắt đầu từ 1) hoặc nguyên văn lựa chọn. `tf`: `true`/`false`/`đúng`/`sai`/`t`/`f`. `fill`: các đáp án chấp nhận, ngăn cách bằng `\|`. `order`: các từ theo đúng thứ tự, ngăn cách bằng `\|` (hoặc dấu cách nếu không có `\|`); nhiều thứ tự đúng thì ngăn cách bằng `;;` |
| `timer` | số giây cho câu hỏi (5 đến 300); để trống là 30 |
| `backup` | (không bắt buộc) `1`, `true`, `x` hoặc `yes`: câu dự phòng cho câu chính gần nhất phía trên |

Các câu chính trở thành các rào theo thứ tự trong file. Ví dụ:

```csv
type,prompt,options,answer,timer,backup
mc,Thủ đô của Việt Nam là gì?,Huế|Hà Nội|Đà Nẵng|Cần Thơ,2,30,
mc,Thành phố lớn nhất Việt Nam là gì?,Hà Nội|Hải Phòng|TP. Hồ Chí Minh,3,30,x
tf,The sun rises in the east.,,đúng,20,
fill,She ___ to school every day. (go),,goes,30,
fill,They ___ football yesterday. (play),,played,30,x
order,Sắp xếp thành câu đúng,,I|love|my|school,45,
```

Nếu có dòng sai, trang nhập liệt kê số dòng (không tính dòng tiêu đề) và lỗi để sửa.

## Dữ liệu và sao lưu

- Toàn bộ dữ liệu (tài khoản giáo viên, bộ câu hỏi, các lượt đua, kết quả) nằm trong một file SQLite: `data/ioe-race.db` trong thư mục dự án.
- Sao lưu: dừng máy chủ (Ctrl+C) rồi sao chép file `data/ioe-race.db` (cùng `data/ioe-race.db-wal` và `data/ioe-race.db-shm` nếu có) sang nơi khác. Khôi phục bằng cách chép ngược lại khi máy chủ đang dừng.
- Từng bộ câu hỏi cũng xuất được thành file JSON trong danh sách bộ câu hỏi, và nhập lại trên máy khác.
- Kết quả mỗi lượt đua tải được dưới dạng CSV (mở được bằng Excel) ở trang kết quả.
- Đổi vị trí file dữ liệu bằng biến môi trường `DB_PATH`, đổi cổng bằng `PORT`:
  - macOS: `PORT=4000 DB_PATH=/Users/ten/ve-dich.db pnpm start`
  - Windows (PowerShell): `$env:PORT=4000; $env:DB_PATH="D:\ve-dich.db"; pnpm start`

## Dành cho người phát triển

| Lệnh | Việc làm |
| --- | --- |
| `pnpm dev` | máy chủ (cổng 3000, tự khởi động lại) và Vite (cổng 5173, tải lại nóng); mở `http://localhost:5173`. Vite chỉ nghe trên máy này; đặt `VEDICH_DEV_LAN=1` để điện thoại trong cùng mạng mở được bản dev (tài khoản giáo viên vẫn chỉ tạo được từ máy này) |
| `pnpm test` | toàn bộ unit test và component test (Vitest) |
| `pnpm typecheck` | kiểm tra kiểu TypeScript cho mọi package và cho E2E |
| `pnpm e2e` | test đầu-cuối bằng Playwright; lần đầu chạy `pnpm exec playwright install chromium`. Tự khởi động máy chủ ở cổng 3100 với cơ sở dữ liệu riêng `data/e2e.db`; bài đo độ mượt của máy chiếu mở một cửa sổ trình duyệt thật |
| `pnpm bots -- --url http://localhost:3000 --pin 123456 --count 40` | 40 xe ảo vào một lượt đua đang chờ; thêm `--quiz bo-cau-hoi.json` (file xuất) để bot trả lời theo đáp án, `--accuracy 0.8` để chỉnh tỉ lệ đúng |

Cấu trúc: `packages/shared` (luật đua thuần TypeScript), `packages/server` (Fastify, Socket.IO, SQLite), `packages/client` (React, Vite), `e2e` (Playwright).

## Xử lý sự cố

- **`pnpm start` báo thiếu thư viện:** chạy `pnpm install`.
- **Báo lỗi cổng 3000 đã được dùng (`EADDRINUSE`):** đóng cửa sổ Về Đích khác đang chạy, hoặc chạy bằng cổng khác (xem `PORT` ở trên).
- **`pnpm install` lỗi khi build `better-sqlite3`:** kiểm tra `node -v` là 22.12 trở lên rồi xoá thư mục `node_modules` và chạy lại `pnpm install`.
- **Điện thoại không vào được:** kiểm tra cùng Wi-Fi, mở đúng địa chỉ IP in ra lúc khởi động (không phải `localhost`), kiểm tra tường lửa ở trên.
- **Máy chủ bị tắt giữa lượt đua:** chạy lại `pnpm start`, đăng nhập lại; lượt đua được khôi phục ở trạng thái tạm dừng, bấm "Tiếp tục". Học sinh tải lại trang để vào lại.
- **Quên mật khẩu giáo viên:** dừng máy chủ, chạy lệnh dưới đây ở thư mục dự án (bộ câu hỏi và kết quả được giữ nguyên), rồi mở lại `/teacher` để tạo tài khoản mới. Lệnh dùng đúng cơ sở dữ liệu của `pnpm start`; nếu bạn chạy `pnpm start` với `DB_PATH` thì đặt cùng `DB_PATH` khi chạy lệnh này.

  ```
  pnpm reset-teacher
  ```

---

## English

Về Đích ("Finish Line") is a local-first classroom quiz race. The teacher runs it on a laptop with a projector; students answer on their phones over the school LAN. Every question is a barrier on a road: a correct answer drives the car on, a wrong answer or a timeout brings a backup question for the same barrier and adds a time penalty. Everyone races at their own pace and the projector shows every car on one track. Nothing leaves the teacher's machine: no Internet, no student accounts, and correct answers never leave the server.

### Requirements

- Node.js 22.12 or later
- pnpm 12.26.0 (`corepack enable` then `corepack prepare pnpm@12.26.0 --activate`)
- macOS or Windows (Linux works too)

### Install and run

```
pnpm install
pnpm start
```

`pnpm start` builds the client and starts the server on port 3000. It prints one LAN address per network interface, for example `Về Đích: http://192.168.1.23:3000`. Stop it with Ctrl+C.

### First run

1. Open `http://localhost:3000/teacher` on the teacher's laptop.
2. Choose a name and a password (6 characters or more). There is one teacher account per install.
3. Build a quiz (5 to 30 barriers, each with one main question and 1 to 3 backups) or import one from a spreadsheet.
4. Host it to get a 6-digit PIN, open the projector screen and move that window to the projector.

### How students join over the LAN

- Phones must be on the same Wi-Fi as the laptop.
- Students scan the QR code on the projector or open the address shown there (for example `http://192.168.1.23:3000/play`) and enter the PIN and a nickname.
- If phones cannot reach the page, the school Wi-Fi may isolate clients from each other. Use a phone hotspot or the class's own router instead.
- A student who reloads the page or whose phone sleeps comes back at the same barrier.

### Firewall

- **macOS:** when asked "Do you want the application node to accept incoming network connections?", choose Allow. If you chose Deny: System Settings > Network > Firewall > Options, find `node`, set "Allow incoming connections".
- **Windows:** when Windows Defender Firewall asks about Node.js, tick "Private networks" and choose Allow access. If you declined, run in an Administrator PowerShell:

  ```
  netsh advfirewall firewall add rule name="Ve Dich" dir=in action=allow protocol=TCP localport=3000
  ```

  The school network must be set to "Private", not "Public".

### Bulk import

Paste CSV or TSV (copied straight from Excel or Google Sheets) or Về Đích JSON on the import page. The first row is a header with the columns `type` (`mc`, `tf`, `fill`, `order`), `prompt`, `options` (mc only, 2-4 options separated by `|`), `answer` (mc: 1-based option number or exact option text; tf: `true`/`false`/`đúng`/`sai`/`t`/`f`; fill: accepted answers separated by `|`; order: the words in order separated by `|`, or by spaces when there is no `|`, alternative orders separated by `;;`), `timer` (seconds, 5-300, empty means 30) and optional `backup` (`1`, `true`, `x` or `yes` marks a backup for the nearest main question above). Main questions become barriers in file order. See the example CSV in the Vietnamese section. Rows with problems are listed by data row number (the header row is not counted).

### Data and backup

- Everything lives in one SQLite file, `data/ioe-race.db` in the project folder.
- Back up by stopping the server and copying `data/ioe-race.db` (plus `-wal` and `-shm` files if present). Restore by copying it back while the server is stopped.
- Each quiz can be exported to JSON from the quiz list and imported on another machine; race results download as CSV from the results page.
- `DB_PATH` moves the database file and `PORT` changes the port (macOS: `PORT=4000 pnpm start`; Windows PowerShell: `$env:PORT=4000; pnpm start`).

### Development

| Command | What it does |
| --- | --- |
| `pnpm dev` | server on port 3000 with restart on change, Vite on port 5173 with hot reload; open `http://localhost:5173`. Vite listens on this machine only; set `VEDICH_DEV_LAN=1` to let a phone on the same network open the dev build (the teacher account can still only be created from this machine) |
| `pnpm test` | all unit and component tests (Vitest) |
| `pnpm typecheck` | TypeScript checks for every package and the E2E suite |
| `pnpm e2e` | Playwright end-to-end tests; run `pnpm exec playwright install chromium` once first. Starts its own server on port 3100 with a separate `data/e2e.db`; the projector smoothness test opens one real browser window |
| `pnpm bots -- --url http://localhost:3000 --pin 123456 --count 40` | 40 simulated students join a lobby; add `--quiz exported.json` to answer from an exported key and `--accuracy 0.8` to set the hit rate |

Layout: `packages/shared` (pure race rules), `packages/server` (Fastify, Socket.IO, SQLite), `packages/client` (React, Vite), `e2e` (Playwright).

### Troubleshooting

- **`pnpm start` says dependencies are missing:** run `pnpm install`.
- **Port 3000 in use (`EADDRINUSE`):** close the other running copy or pick another `PORT`.
- **`better-sqlite3` fails to build during install:** check `node -v` is 22.12 or later, delete `node_modules` and run `pnpm install` again.
- **Phones cannot connect:** same Wi-Fi, the printed LAN address (not `localhost`), firewall as above.
- **The server stopped mid-race:** run `pnpm start` again and log in; the race comes back paused, press Resume. Students reload the page to rejoin.
- **Forgotten teacher password:** stop the server, run `pnpm reset-teacher` in the project folder (quizzes and results are kept), then open `/teacher` to create a new account. It uses the same database as `pnpm start`; if you start with `DB_PATH` set, set the same `DB_PATH` for this command.
