import type { Severity, Thresholds } from './types';

export function severityOf(usedPct: number, t: Thresholds): Severity {
  if (usedPct >= t.critical) {
    return 'critical';
  }
  if (usedPct >= t.warning) {
    return 'warning';
  }
  return 'normal';
}

export function worstSeverity(list: readonly Severity[]): Severity {
  let worst: Severity = 'normal';

  for (const severity of list) {
    if (severity === 'critical') {
      return 'critical';
    }
    if (severity === 'warning') {
      worst = 'warning';
    }
  }

  return worst;
}
