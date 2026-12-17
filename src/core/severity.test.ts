import { describe, expect, it } from 'vitest';
import { severityOf, worstSeverity } from './severity';
import { DEFAULT_THRESHOLDS } from './types';

describe('severityOf', () => {
  it('is normal below the warning threshold', () => {
    expect(severityOf(74.9, DEFAULT_THRESHOLDS)).toBe('normal');
  });

  it('is warning at the warning threshold', () => {
    expect(severityOf(75, DEFAULT_THRESHOLDS)).toBe('warning');
  });

  it('is warning below the critical threshold', () => {
    expect(severityOf(89.99, DEFAULT_THRESHOLDS)).toBe('warning');
  });

  it('is critical at the critical threshold', () => {
    expect(severityOf(90, DEFAULT_THRESHOLDS)).toBe('critical');
  });

  it('uses custom thresholds', () => {
    expect(severityOf(60, { warning: 50, critical: 80 })).toBe('warning');
  });
});

describe('worstSeverity', () => {
  it('is normal for an empty list', () => {
    expect(worstSeverity([])).toBe('normal');
  });

  it('is normal when every severity is normal', () => {
    expect(worstSeverity(['normal', 'normal'])).toBe('normal');
  });

  it('is warning when no severity is critical', () => {
    expect(worstSeverity(['normal', 'warning', 'normal'])).toBe('warning');
  });

  it('is critical when any severity is critical', () => {
    expect(worstSeverity(['warning', 'critical', 'normal'])).toBe('critical');
  });
});
