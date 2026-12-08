import { CAR_BODIES } from '@ioe-race/shared';
import { describe, expect, it } from 'vitest';
import base from './base.css?raw';
import tokens from './tokens.css?raw';

/** Exact values from the DESIGN.md frontmatter. */
const COLORS: Record<string, string> = {
  'livery-yellow': 'oklch(0.857 0.175 88)',
  'livery-yellow-deep': 'oklch(0.763 0.157 84)',
  'livery-yellow-tint': 'oklch(0.956 0.074 96)',
  ink: 'oklch(0.209 0.010 268)',
  'ink-2': 'oklch(0.367 0.020 266)',
  'ink-3': 'oklch(0.493 0.025 268)',
  paper: 'oklch(0.987 0.004 106)',
  concrete: 'oklch(0.930 0.007 97)',
  'concrete-2': 'oklch(0.872 0.010 100)',
  line: 'oklch(0.781 0.011 101)',
  'gate-red': 'oklch(0.558 0.207 29)',
  'go-green': 'oklch(0.512 0.117 158)',
  'go-green-tint': 'oklch(0.945 0.028 162)',
  'penalty-red': 'oklch(0.501 0.178 29)',
  'penalty-red-tint': 'oklch(0.937 0.026 27)',
  'car-vermilion': 'oklch(0.621 0.170 48)',
  'car-amber': 'oklch(0.753 0.158 77)',
  'car-lime': 'oklch(0.875 0.167 112)',
  'car-green': 'oklch(0.620 0.130 165)',
  'car-sky': 'oklch(0.735 0.117 236)',
  'car-blue': 'oklch(0.532 0.131 244)',
  'car-pink': 'oklch(0.679 0.118 346)',
  'car-graphite': 'oklch(0.302 0.015 269)',
};

const OTHER: Record<string, string> = {
  'r-plate': '6px',
  'r-control': '10px',
  'r-card': '14px',
  'r-full': '999px',
  'sp-1': '4px',
  'sp-2': '8px',
  'sp-3': '12px',
  'sp-4': '16px',
  'sp-6': '24px',
  'sp-8': '32px',
  'sp-12': '48px',
  'sp-16': '64px',
  'dur-tap': '120ms',
  'dur-state': '240ms',
  'dur-gate': '600ms',
  'dur-drive': '800ms',
  'dur-count': '900ms',
  'ease-out': 'cubic-bezier(0.25, 1, 0.5, 1)',
  'ease-in': 'cubic-bezier(0.5, 0, 0.75, 0)',
  slant: '-12deg',
};

function declared(css: string): Map<string, string> {
  return new Map([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const sheets = import.meta.glob('/src/**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

describe('design tokens', () => {
  it('declares every DESIGN.md colour with its exact oklch value, including one per car body', () => {
    const vars = declared(tokens);
    for (const [name, value] of Object.entries(COLORS)) expect(vars.get(name), name).toBe(value);
    for (const body of CAR_BODIES) expect(vars.has(`car-${body}`), body).toBe(true);
  });

  it('declares radius, spacing, motion and slant tokens', () => {
    const vars = declared(tokens);
    for (const [name, value] of Object.entries(OTHER)) expect(vars.get(name), name).toBe(value);
  });

  it('base.css draws the focus ring and zeroes motion under prefers-reduced-motion', () => {
    expect(base).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px solid var\(--ink\)/);
    expect(base).toMatch(/outline-offset:\s*2px/);
    expect(base).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration:\s*0ms/);
    // B9: the question timer bar is information, not decoration; it keeps draining.
    const reduced = base.slice(base.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced.slice(0, reduced.indexOf('animation-duration'))).toMatch(/\*:not\(\.timer-fill\)/);
    expect(reduced.slice(0, reduced.indexOf('animation-duration'))).not.toMatch(/(^|[\s,])\*\s*[,{]/);
  });

  it('no stylesheet uses shadows, gradients, filters or url()', () => {
    expect(Object.keys(sheets).length).toBeGreaterThanOrEqual(2);
    for (const [path, css] of Object.entries(sheets)) {
      expect(css, path).not.toMatch(/box-shadow|gradient\(|drop-shadow|backdrop-filter|filter:|url\(/);
    }
  });
});
