export const NICKNAME_MAX = 16;

/**
 * Whole-word matches, compared lowercase with Vietnamese marks intact.
 * Marks matter: "lồn" is blocked, the name "Lộc" and the word "lớn" are not.
 */
const BLOCKED_WORDS = new Set([
  'địt', 'đụ', 'đéo', 'lồn', 'cặc', 'buồi', 'đĩ', 'điếm',
  'đm', 'dm', 'đmm', 'dmm', 'đcm', 'dcm', 'vcl', 'vkl', 'vl', 'cl', 'cc', 'clgt', 'đkm', 'dkm',
]);

/** Substring matches, compared with marks removed. Kept short and unambiguous. */
const BLOCKED_SUBSTRINGS = ['fuck', 'shit', 'bitch', 'pussy', 'nigg', 'porn', 'ditme', 'dume'];

export function cleanNickname(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    // Invisible fillers: soft hyphen, grapheme joiner, Hangul fillers, Khmer inherent vowels, MVS, braille blank.
    .replace(/[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180e\u2800\u3164\uffa0]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isProfane(nickname: string): boolean {
  const lower = nickname.toLowerCase();
  const words = lower.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.some((w) => BLOCKED_WORDS.has(w))) return true;
  const folded = lower
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
  return BLOCKED_SUBSTRINGS.some((s) => folded.includes(s));
}

export function validateNickname(
  raw: string,
  taken: readonly string[],
): { ok: true; nickname: string } | { ok: false; error: 'bad_nickname' | 'nickname_taken' } {
  const nickname = cleanNickname(raw);
  const length = [...nickname].length;
  if (length < 1 || length > NICKNAME_MAX || !/[\p{L}\p{N}]/u.test(nickname) || isProfane(nickname)) return { ok: false, error: 'bad_nickname' };
  const key = nickname.toLowerCase();
  if (taken.some((t) => cleanNickname(t).toLowerCase() === key)) return { ok: false, error: 'nickname_taken' };
  return { ok: true, nickname };
}
