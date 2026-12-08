import { describe, expect, it } from 'vitest';
import { formatClock, formatTime } from './format';

describe('formatClock', () => {
  it('pads minutes and seconds and floors partial seconds', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(61_999)).toBe('01:01');
    expect(formatClock(600_000)).toBe('10:00');
    expect(formatClock(3_599_999)).toBe('59:59');
  });

  it('never shows a negative clock', () => {
    expect(formatClock(-1500)).toBe('00:00');
  });
});

describe('formatTime', () => {
  it('shows minutes, seconds and floored tenths', () => {
    expect(formatTime(35_400)).toBe('00:35.4');
    expect(formatTime(61_049)).toBe('01:01.0');
    expect(formatTime(0)).toBe('00:00.0');
  });

  it('renders a missing time as a dash', () => {
    expect(formatTime(null)).toBe('—');
  });
});
