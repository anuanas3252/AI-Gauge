import type { ProviderSnapshot } from './types';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function offset(now: Date, milliseconds: number): string {
  return new Date(now.getTime() + milliseconds).toISOString();
}

export function sampleSnapshots(now: Date): readonly ProviderSnapshot[] {
  const claudeFetchedAt = offset(now, -4 * MINUTE_MS);
  const recentFetchedAt = offset(now, -2 * MINUTE_MS);
  const weeklyReset = offset(now, 5 * DAY_MS);

  return [
    {
      provider: 'claude',
      state: 'ok',
      fetchedAt: claudeFetchedAt,
      plan: { name: 'Ultra', detail: 'Max 20x' },
      account: { label: 'Sample account' },
      limits: [
        {
          id: 'claude.five_hour',
          label: '5-hour',
          usedPct: 0,
          subLabel: 'no active window',
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
        {
          id: 'claude.weekly',
          label: 'Weekly',
          usedPct: 15,
          resetsAt: weeklyReset,
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
        {
          id: 'claude.scoped.fable',
          label: 'Fable',
          usedPct: 8,
          subLabel: 'own weekly limit',
          active: false,
          appliesTo: { models: ['fable'] },
          source: 'cache',
          asOf: offset(now, -16 * HOUR_MS),
        },
      ],
      models: [
        { id: 'opus', name: 'Opus', status: 'available' },
        { id: 'sonnet', name: 'Sonnet', status: 'available' },
        { id: 'haiku', name: 'Haiku', status: 'available' },
        { id: 'fable', name: 'Fable', status: 'available' },
      ],
      extras: [{ label: 'Extra usage', value: 'off' }],
    },
    {
      provider: 'kimi',
      state: 'ok',
      fetchedAt: recentFetchedAt,
      plan: { name: 'Max' },
      account: { label: 'Sample account' },
      limits: [
        {
          id: 'kimi.limit5h',
          label: '5-hour',
          usedPct: 0,
          resetsAt: offset(now, 5 * HOUR_MS + MINUTE_MS + 24_000),
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
        {
          id: 'kimi.monthTotal',
          label: 'Monthly',
          usedPct: 33.37,
          resetsAt: weeklyReset,
          subLabel: 'Kimi Code 28%',
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
      ],
      models: [
        { id: 'k3.1-pro', name: 'K3.1 Pro', status: 'available', isDefault: true },
        {
          id: 'k3.1-pro-highspeed',
          name: 'K3.1 Pro Highspeed',
          status: 'available',
          badges: ['2× cost'],
        },
        { id: 'k2.8-preview', name: 'K2.8 Preview', status: 'available' },
        {
          id: 'k2.7-code-highspeed',
          name: 'K2.7 Code Highspeed',
          status: 'available',
        },
        {
          id: 'k3',
          name: 'K3',
          status: 'retiring',
          badges: ['retiring Dec 18'],
        },
        {
          id: 'k3-256k',
          name: 'K3-256k',
          status: 'retiring',
          badges: ['retiring Dec 18'],
        },
      ],
      extras: [],
    },
    {
      provider: 'agy',
      state: 'ok',
      fetchedAt: recentFetchedAt,
      plan: { name: 'Google account' },
      account: { label: 'Sample account' },
      limits: [
        {
          id: 'agy.gemini-5h',
          label: '5-hour',
          usedPct: 0,
          resetsAt: offset(now, 4 * HOUR_MS + 38 * MINUTE_MS + 39_000),
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
        {
          id: 'agy.gemini-weekly',
          label: 'Weekly',
          usedPct: 0,
          resetsAt: offset(now, 6 * DAY_MS),
          active: true,
          appliesTo: 'all',
          source: 'live',
        },
      ],
      models: [
        {
          id: 'gemini-4-hydrogen',
          name: 'Gemini 4 Hydrogen',
          status: 'available',
          badges: ['low', 'medium', 'high', 'xhigh'],
        },
      ],
      extras: [],
    },
  ];
}
