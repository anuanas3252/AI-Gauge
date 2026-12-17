import type { Limit } from './types';

export function isPastReset(limit: Pick<Limit, 'resetsAt'>, now: Date): boolean {
  if (limit.resetsAt === undefined) {
    return false;
  }

  const resetMs = Date.parse(limit.resetsAt);
  return Number.isFinite(resetMs) && resetMs <= now.getTime();
}

export function effectiveUsedPct(limit: Pick<Limit, 'usedPct' | 'resetsAt'>, now: Date): number {
  if (isPastReset(limit, now) || !Number.isFinite(limit.usedPct) || limit.usedPct < 0) {
    return 0;
  }

  return limit.usedPct;
}
