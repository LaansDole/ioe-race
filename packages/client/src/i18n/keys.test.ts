import { describe, expect, it } from 'vitest';
import enJson from './en.json';
import viJson from './vi.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

const vi = flatten(viJson as Tree);
const en = flatten(enJson as Tree);
const vars = (s: string) => [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();

const ISSUE_CODES = [
  'too_few_barriers', 'too_many_barriers', 'barrier_gap', 'too_many_backups', 'empty_prompt', 'timer_range',
  'mc_options_count', 'mc_empty_option', 'mc_no_answer', 'fill_no_answer', 'order_too_short', 'order_mismatch',
  'race_limit_range', 'penalty_range', 'barrier_count_range', 'no_backups', 'mc_duplicate_option',
];
const IMPORT_CODES = [
  'empty', 'missing_column', 'bad_type', 'empty_prompt', 'bad_options', 'bad_answer', 'bad_timer',
  'orphan_backup', 'bad_json', 'too_large', 'ambiguous_answer',
];
const ERROR_CODES = [
  'unauthenticated', 'bad_credentials', 'already_setup', 'bad_password', 'bad_name', 'bad_request', 'not_found',
  'import_failed', 'quiz_invalid', 'internal', 'network', 'unknown',
  'bad_pin', 'bad_nickname', 'nickname_taken', 'session_full', 'ended', 'bad_token', 'kicked', 'not_running',
  'stale_question', 'rate_limited', 'finished', 'bad_payload', 'not_in_lobby', 'no_players', 'not_paused',
  'already_ended', 'unknown_player', 'expired', 'too_large', 'already_bound',
];

describe('locale files', () => {
  it('vi and en have identical key sets and the same interpolation variables', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
    for (const key of Object.keys(vi)) expect(vars(en[key]), key).toEqual(vars(vi[key]));
  });

  it('has no empty string, no exclamation mark and no plural suffix', () => {
    for (const [key, value] of [...Object.entries(vi), ...Object.entries(en)]) {
      expect(value.trim(), key).not.toBe('');
      // The start call is the one exclamation DESIGN.md asks for (Motion: `ĐUA!`).
      if (key !== 'screen.go') expect(value, key).not.toContain('!');
      expect(key, key).not.toMatch(/_(one|other|zero|few|many)$/);
    }
  });

  it('has a message for every validation issue, import issue and error code', () => {
    for (const code of ISSUE_CODES) expect(vi[`issues.${code}`], code).toBeDefined();
    for (const code of IMPORT_CODES) expect(vi[`importIssues.${code}`], code).toBeDefined();
    for (const code of ERROR_CODES) expect(vi[`errors.${code}`], code).toBeDefined();
  });
});
