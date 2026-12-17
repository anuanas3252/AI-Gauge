import { describe, expect, it } from 'vitest';
import { formatAge, formatPct, formatReset } from './format';

const NOW = new Date('2026-12-17T08:00:00Z');
const dubai = { now: NOW, locale: 'en-GB', timeZone: 'Asia/Dubai' };

describe('formatReset', () => {
  it('shows hours and floored minutes for a reset under 24 hours ahead', () => {
    expect(formatReset('2026-12-17T10:14:30Z', dubai).text).toBe('in 2h 14m');
  });

  it('omits zero hours for a reset under an hour ahead', () => {
    expect(formatReset('2026-12-17T08:45:00Z', dubai).text).toBe('in 45m');
  });

  it('shows at least one minute for an imminent reset', () => {
    expect(formatReset('2026-12-17T08:00:20Z', dubai).text).toBe('in 1m');
  });

  it('shows an absolute reset with its exact timestamp at least 24 hours ahead', () => {
    expect(formatReset('2026-12-22T08:00:00Z', dubai)).toEqual({
      text: 'Tue 22 Dec, 12:00',
      exact: 'Tuesday 22 December 2026, 12:00 (Asia/Dubai)',
    });
  });

  it('uses the absolute form exactly 24 hours ahead', () => {
    expect(formatReset('2026-12-18T08:00:00Z', dubai).text).toBe('Fri 18 Dec, 12:00');
  });

  it('formats the reset in Los Angeles time', () => {
    expect(
      formatReset('2026-12-22T08:00:00Z', { ...dubai, timeZone: 'America/Los_Angeles' }).text,
    ).toBe('Tue 22 Dec, 00:00');
  });

  it('formats the reset in Kiritimati time', () => {
    expect(
      formatReset('2026-12-22T08:00:00Z', { ...dubai, timeZone: 'Pacific/Kiritimati' }).text,
    ).toBe('Tue 22 Dec, 22:00');
  });

  it('preserves the reset minutes in Tokyo time', () => {
    expect(formatReset('2026-12-23T07:38:39Z', { ...dubai, timeZone: 'Asia/Tokyo' }).text).toBe(
      'Wed 23 Dec, 16:38',
    );
  });

  it('handles a half-hour time zone', () => {
    expect(formatReset('2026-12-22T08:00:00Z', { ...dubai, timeZone: 'Asia/Kolkata' }).text).toBe(
      'Tue 22 Dec, 13:30',
    );
  });

  it('shows the local reset time when the reset has passed', () => {
    expect(formatReset('2026-12-17T07:01:00Z', dubai)).toEqual({
      text: 'reset at 11:01',
      exact: 'Thursday 17 December 2026, 11:01 (Asia/Dubai)',
    });
  });

  it('shows the local reset time at the reset instant', () => {
    expect(formatReset('2026-12-17T08:00:00Z', dubai).text).toBe('reset at 12:00');
  });

  it('reports an unknown reset for unparseable input', () => {
    expect(formatReset('not a date', dubai)).toEqual({ text: 'reset time unknown', exact: '' });
  });
});

describe('formatAge', () => {
  it('reports an unknown age for unparseable input', () => {
    expect(formatAge('not a date', NOW)).toBe('age unknown');
  });

  it('shows just now under 60 seconds', () => {
    expect(formatAge('2026-12-17T07:59:30Z', NOW)).toBe('just now');
  });

  it('shows just now for a future timestamp from a skewed clock', () => {
    expect(formatAge('2026-12-17T08:05:00Z', NOW)).toBe('just now');
  });

  it('shows floored minutes under 60 minutes', () => {
    expect(formatAge('2026-12-17T07:56:00Z', NOW)).toBe('4 min ago');
  });

  it('shows hours from 60 minutes', () => {
    expect(formatAge('2026-12-17T07:00:00Z', NOW)).toBe('1 h ago');
  });

  it('shows floored hours under 48 hours', () => {
    expect(formatAge('2026-12-16T15:24:00Z', NOW)).toBe('16 h ago');
  });

  it('shows days from 48 hours', () => {
    expect(formatAge('2026-12-15T08:00:00Z', NOW)).toBe('2 days ago');
  });

  it('shows floored days beyond 48 hours', () => {
    expect(formatAge('2026-12-14T08:00:00Z', NOW)).toBe('3 days ago');
  });
});

describe('formatPct', () => {
  it('rounds a percentage for display', () => {
    expect(formatPct(14.6)).toBe('15%');
  });

  it('rounds a small positive percentage down to zero', () => {
    expect(formatPct(0.4)).toBe('0%');
  });

  it('never rounds usage below 100 up to 100', () => {
    expect(formatPct(99.6)).toBe('99%');
  });

  it('shows 100 at 100', () => {
    expect(formatPct(100)).toBe('100%');
  });

  it('rounds percentages above 100', () => {
    expect(formatPct(137.2)).toBe('137%');
  });

  it('clamps negative percentages to zero', () => {
    expect(formatPct(-3.2)).toBe('0%');
  });
});
