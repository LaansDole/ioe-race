import { describe, expect, it } from 'vitest';
import { cleanNickname, validateNickname } from './nickname';

describe('nickname', () => {
  it('cleanNickname composes marks, drops control characters and collapses whitespace', () => {
    expect(cleanNickname('  Ánh \t Tuyết\u0000 ')).toBe('Ánh Tuyết');
    expect(cleanNickname('Vie\u0302\u0323t')).toBe('Việt');
  });

  it('accepts 1 to 16 characters counted as code points, and rejects empty or longer names', () => {
    expect(validateNickname('A', [])).toEqual({ ok: true, nickname: 'A' });
    expect(validateNickname('Nguyễn Thị Ánh Tu', []).ok).toBe(false); // 17
    expect(validateNickname('Nguyễn Thị Ánh T', [])).toEqual({ ok: true, nickname: 'Nguyễn Thị Ánh T' }); // 16
    expect(validateNickname('   ', [])).toEqual({ ok: false, error: 'bad_nickname' });
  });

  it('rejects a name already taken, ignoring case and surrounding space', () => {
    expect(validateNickname(' minh ', ['Minh', 'Lan'])).toEqual({ ok: false, error: 'nickname_taken' });
    expect(validateNickname('Minh2', ['Minh', 'Lan']).ok).toBe(true);
  });

  it('blocks profanity as whole words and inside English compounds, without blocking innocent names', () => {
    expect(validateNickname('đm cả lớp', []).ok).toBe(false);
    expect(validateNickname('VCL', []).ok).toBe(false);
    expect(validateNickname('xXfuckerXx', []).ok).toBe(false);
    expect(validateNickname('Long', []).ok).toBe(true);
    expect(validateNickname('Các bạn', []).ok).toBe(true);
    expect(validateNickname('Đức Lộc', []).ok).toBe(true);
    expect(validateNickname('Essex', []).ok).toBe(true);
  });
  it('strips bidi overrides, isolates and zero-width characters that spoof names on the projector', () => {
    // A name that renders as something else on every screen that shows it.
    expect(validateNickname('An\u202Ebol', ['Lan'])).toEqual({ ok: true, nickname: 'Anbol' });
    // Zero-width characters make a visually identical duplicate of a taken name.
    expect(validateNickname('An\u200B', ['An'])).toEqual({ ok: false, error: 'nickname_taken' });
    expect(cleanNickname('L\u2066an\u2069\uFEFF')).toBe('Lan');
  });
});

describe('nickname: invisible characters (review A5)', () => {
  it('strips invisible fillers and requires at least one letter or digit', () => {
    const invisible = ['\u00AD', '\u034F', '\u115F', '\u1160', '\u17B4', '\u17B5', '\u180E', '\u2800', '\u3164', '\uFFA0'];
    for (const ch of invisible) {
      const hex = ch.codePointAt(0)!.toString(16);
      expect(cleanNickname(`L${ch}an`), hex).toBe('Lan');
      expect(validateNickname(ch.repeat(3), []), hex).toEqual({ ok: false, error: 'bad_nickname' });
      expect(validateNickname(`An${ch}`, ['An']), hex).toEqual({ ok: false, error: 'nickname_taken' });
    }
    expect(validateNickname('...', [])).toEqual({ ok: false, error: 'bad_nickname' });
    expect(validateNickname('🙂🙂', [])).toEqual({ ok: false, error: 'bad_nickname' });
    expect(validateNickname('An 🙂', [])).toEqual({ ok: true, nickname: 'An 🙂' });
    expect(validateNickname('7', [])).toEqual({ ok: true, nickname: '7' });
  });
});
