// Forgotten teacher password: removes the teacher account from the database `pnpm start` uses, so the
// next visit to /teacher asks for a new name and password. Quizzes, sessions and results are kept.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dbPath } from './lib.mjs';

const path = dbPath();
if (!existsSync(path)) {
  console.error(
    `Không tìm thấy cơ sở dữ liệu: ${path}\n` +
      'Hãy chạy lệnh ở thư mục dự án, với cùng DB_PATH như khi chạy "pnpm start".\n' +
      `(No database at ${path}. Run this in the project folder, with the same DB_PATH as "pnpm start".)`,
  );
  process.exit(1);
}

// better-sqlite3 is a dependency of the server package, not of the repository root.
const serverPackage = fileURLToPath(new URL('../packages/server/package.json', import.meta.url));
const Database = createRequire(serverPackage)('better-sqlite3');
const db = new Database(path, { fileMustExist: true });
const { changes } = db.prepare('DELETE FROM teacher').run();
db.close();

console.log(
  changes > 0
    ? `Đã xoá tài khoản giáo viên trong ${path}. Mở /teacher để tạo tài khoản mới; bộ câu hỏi và kết quả được giữ nguyên.\n` +
        `(Teacher account removed from ${path}. Open /teacher to create a new one; quizzes and results are kept.)`
    : `Không có tài khoản giáo viên nào trong ${path}. Mở /teacher để tạo tài khoản.\n` +
        `(No teacher account in ${path}. Open /teacher to create one.)`,
);
