import type { ResultRow } from '@ioe-race/shared';

const HEADER = 'rank,number,nickname,barrier,penalties,points,finish_ms,total_time_ms';

function field(value: string | number | null): string {
  if (value === null) return '';
  let s = String(value);
  // A nickname like "=HYPERLINK(...)" must not run as a formula when the teacher opens the file.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function resultsCsv(rows: readonly ResultRow[]): string {
  const lines = rows.map((r) =>
    [r.rank, r.number, r.nickname, r.barrier, r.penalties, r.points, r.finishMs, r.totalTimeMs].map(field).join(','),
  );
  return `\uFEFF${[HEADER, ...lines].map((line) => `${line}\r\n`).join('')}`;
}
