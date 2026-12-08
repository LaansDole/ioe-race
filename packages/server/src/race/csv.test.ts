import { expect, it } from 'vitest';
import type { ResultRow } from '@ioe-race/shared';
import { resultsCsv } from './csv';

const row = (over: Partial<ResultRow> = {}): ResultRow => ({
  rank: 1,
  playerId: 'p1',
  nickname: 'An',
  carIndex: 0,
  number: '01',
  barrier: 5,
  penalties: 1,
  points: 490,
  finishMs: 61_000,
  totalTimeMs: 66_000,
  ...over,
});

it('starts with a UTF-8 BOM and the exact header, and ends every line with CRLF', () => {
  expect(resultsCsv([row()])).toBe(
    '\uFEFFrank,number,nickname,barrier,penalties,points,finish_ms,total_time_ms\r\n1,01,An,5,1,490,61000,66000\r\n',
  );
  expect(resultsCsv([])).toBe('\uFEFFrank,number,nickname,barrier,penalties,points,finish_ms,total_time_ms\r\n');
});

it('quotes commas and quotes, and leaves null times empty', () => {
  const line = resultsCsv([row({ nickname: 'Lê, "Bé"', barrier: 3, finishMs: null, totalTimeMs: null })]).split('\r\n')[1];
  expect(line).toBe('1,01,"Lê, ""Bé""",3,1,490,,');
});

it('defuses spreadsheet formulas in nicknames', () => {
  const lines = resultsCsv([row({ nickname: '=1+1' }), row({ rank: 2, nickname: '@SUM(A1)' }), row({ rank: 3, nickname: 'Lan' })]).split('\r\n');
  expect(lines[1]).toBe("1,01,'=1+1,5,1,490,61000,66000");
  expect(lines[2]).toBe("2,01,'@SUM(A1),5,1,490,61000,66000");
  expect(lines[3]).toBe('3,01,Lan,5,1,490,61000,66000');
});
