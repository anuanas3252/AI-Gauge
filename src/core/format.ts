export interface FormatContext {
  readonly now: Date;
  readonly locale: string;
  readonly timeZone: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function dateParts(
  date: Date,
  ctx: FormatContext,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat(ctx.locale, {
    ...options,
    hourCycle: 'h23',
    timeZone: ctx.timeZone,
  }).formatToParts(date);
}

function partValue(
  parts: readonly Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((part) => part.type === type)?.value ?? '';
}

function timeValue(parts: readonly Intl.DateTimeFormatPart[]): string {
  return `${partValue(parts, 'hour')}:${partValue(parts, 'minute')}`;
}

export function formatReset(resetsAt: string, ctx: FormatContext): { text: string; exact: string } {
  const resetMs = Date.parse(resetsAt);
  if (!Number.isFinite(resetMs)) {
    return { text: 'reset time unknown', exact: '' };
  }

  const reset = new Date(resetMs);
  const exactParts = dateParts(reset, ctx, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const exact = `${partValue(exactParts, 'weekday')} ${partValue(exactParts, 'day')} ${partValue(exactParts, 'month')} ${partValue(exactParts, 'year')}, ${timeValue(exactParts)} (${ctx.timeZone})`;
  const differenceMs = resetMs - ctx.now.getTime();

  if (differenceMs <= 0) {
    return { text: `reset at ${timeValue(exactParts)}`, exact };
  }

  if (differenceMs < DAY_MS) {
    const totalMinutes = Math.max(1, Math.floor(differenceMs / MINUTE_MS));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const text =
      hours === 0 ? `in ${String(minutes)}m` : `in ${String(hours)}h ${String(minutes)}m`;
    return { text, exact };
  }

  const shortParts = dateParts(reset, ctx, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const text = `${partValue(shortParts, 'weekday')} ${partValue(shortParts, 'day')} ${partValue(shortParts, 'month')}, ${timeValue(shortParts)}`;
  return { text, exact };
}

export function formatAge(iso: string, now: Date): string {
  const fetchedMs = Date.parse(iso);
  if (!Number.isFinite(fetchedMs)) {
    return 'age unknown';
  }

  const ageMs = now.getTime() - fetchedMs;
  if (ageMs < MINUTE_MS) {
    return 'just now';
  }
  if (ageMs < HOUR_MS) {
    return `${String(Math.floor(ageMs / MINUTE_MS))} min ago`;
  }
  if (ageMs < 48 * HOUR_MS) {
    return `${String(Math.floor(ageMs / HOUR_MS))} h ago`;
  }
  return `${String(Math.floor(ageMs / DAY_MS))} days ago`;
}

export function formatPct(usedPct: number): string {
  if (usedPct < 0) {
    return '0%';
  }

  const rounded = Math.round(usedPct);
  const displayed = usedPct < 100 ? Math.min(rounded, 99) : rounded;
  return `${String(displayed)}%`;
}
