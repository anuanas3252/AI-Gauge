import { describe, expect, it } from 'vitest';
import { effectiveUsedPct, isPastReset } from './limits';

const NOW = new Date('2026-12-17T08:00:00Z');

describe('isPastReset', () => {
  it('treats a reset before now as passed', () => {
    expect(isPastReset({ resetsAt: '2026-12-17T07:00:00Z' }, NOW)).toBe(true);
  });

  it('treats the reset instant as passed', () => {
    expect(isPastReset({ resetsAt: '2026-12-17T08:00:00Z' }, NOW)).toBe(true);
  });

  it('treats a future reset as active', () => {
    expect(isPastReset({ resetsAt: '2026-12-18T08:00:00Z' }, NOW)).toBe(false);
  });

  it('treats a missing reset as active', () => {
    expect(isPastReset({}, NOW)).toBe(false);
  });

  it('treats an unparseable reset as active', () => {
    expect(isPastReset({ resetsAt: 'not a date' }, NOW)).toBe(false);
  });
});

describe('effectiveUsedPct', () => {
  it('uses zero after a reset has passed', () => {
    expect(effectiveUsedPct({ usedPct: 80, resetsAt: '2026-12-17T07:00:00Z' }, NOW)).toBe(0);
  });

  it('uses zero at the reset instant', () => {
    expect(effectiveUsedPct({ usedPct: 80, resetsAt: '2026-12-17T08:00:00Z' }, NOW)).toBe(0);
  });

  it('keeps the precise percentage before a future reset', () => {
    expect(effectiveUsedPct({ usedPct: 80, resetsAt: '2026-12-18T08:00:00Z' }, NOW)).toBe(80);
  });

  it('keeps the percentage when the reset is missing', () => {
    expect(effectiveUsedPct({ usedPct: 80 }, NOW)).toBe(80);
  });

  it('keeps the percentage when the reset is unparseable', () => {
    expect(effectiveUsedPct({ usedPct: 80, resetsAt: 'not a date' }, NOW)).toBe(80);
  });

  it('clamps a negative percentage to zero', () => {
    expect(effectiveUsedPct({ usedPct: -1 }, NOW)).toBe(0);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'clamps non-finite percentage %s to zero',
    (usedPct) => {
      expect(effectiveUsedPct({ usedPct }, NOW)).toBe(0);
    },
  );
});
