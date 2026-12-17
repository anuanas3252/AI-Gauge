import { describe, expect, it } from 'vitest';
import { buildStatusBar } from './status-bar';
import { DEFAULT_THRESHOLDS } from './types';
import type { Limit, Model, ProviderId, ProviderSnapshot } from './types';

const NOW = new Date('2026-12-17T08:00:00Z');
const CTX = {
  now: NOW,
  locale: 'en-GB',
  timeZone: 'Asia/Dubai',
  thresholds: DEFAULT_THRESHOLDS,
};

function makeLimit(overrides: Partial<Limit> = {}): Limit {
  return {
    id: 'claude.weekly',
    label: 'Weekly',
    usedPct: 15,
    active: true,
    appliesTo: 'all',
    source: 'live',
    ...overrides,
  };
}

function makeModel(status: Model['status'] = 'available'): Model {
  return { id: 'model', name: 'Model', status };
}

function makeSnapshot(
  provider: ProviderId,
  overrides: Partial<ProviderSnapshot> = {},
): ProviderSnapshot {
  return {
    provider,
    state: 'ok',
    limits: [],
    models: [],
    extras: [],
    ...overrides,
  };
}

describe('buildStatusBar', () => {
  it('shows the highest account-wide active limit and a lock for a locked scoped model', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [
        makeLimit({ id: 'claude.five_hour', label: '5-hour', usedPct: 0 }),
        makeLimit(),
        makeLimit({
          id: 'claude.scoped.fable',
          label: 'Fable',
          usedPct: 100,
          appliesTo: { models: ['fable'] },
        }),
      ],
      models: [makeModel('locked')],
    });

    expect(buildStatusBar([snapshot], CTX)?.text).toBe('$(pulse) C 15%$(lock)');
  });

  it('ignores inactive limits for the number', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit(), makeLimit({ id: 'claude.inactive', usedPct: 90, active: false })],
    });

    expect(buildStatusBar([snapshot], CTX)?.text).toBe('$(pulse) C 15%');
  });

  it('counts a past-reset limit as 0%', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit({ usedPct: 100, resetsAt: '2026-12-17T07:00:00Z' })],
    });

    expect(buildStatusBar([snapshot], CTX)?.text).toBe('$(pulse) C 0%');
  });

  it('omits not-installed providers and returns undefined when none remain', () => {
    const installed = makeSnapshot('agy', { limits: [makeLimit({ usedPct: 0 })] });
    const notInstalled = makeSnapshot('claude', { state: 'not-installed' });

    expect(buildStatusBar([notInstalled, installed], CTX)?.text).toBe('$(pulse) A 0%');
    expect(buildStatusBar([notInstalled], CTX)).toBeUndefined();
  });

  it('shows – for a provider with no account-wide limits', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit({ appliesTo: { models: ['fable'] } })],
    });
    const model = buildStatusBar([snapshot], CTX);

    expect(model?.text).toBe('$(pulse) C –');
    expect(model?.spoken).toBe('Claude no data.');
    expect(model?.tooltipMarkdown).toContain('| Claude Code · Weekly | 15% | — | — |');
  });

  it('spells out the spoken label', () => {
    const snapshots = [
      makeSnapshot('claude', {
        limits: [makeLimit()],
        models: [makeModel('locked')],
      }),
      makeSnapshot('kimi', { limits: [makeLimit({ usedPct: 33 })] }),
      makeSnapshot('agy', { limits: [makeLimit({ usedPct: 0 })] }),
    ];

    expect(buildStatusBar(snapshots, CTX)?.spoken).toBe(
      'Claude 15 percent, Kimi 33 percent, Antigravity 0 percent. A Claude model is locked.',
    );
  });

  it('is critical when any model is locked', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit({ usedPct: 100 })],
      models: [makeModel('locked')],
    });

    expect(buildStatusBar([snapshot], CTX)?.severity).toBe('critical');
  });

  it('treats a fully covered limit at 100% as warning', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit({ usedPct: 100 })],
      models: [makeModel('overage'), { ...makeModel('overage'), id: 'second-model' }],
    });

    expect(buildStatusBar([snapshot], CTX)?.severity).toBe('warning');
  });

  it('is warning at 75% with default thresholds', () => {
    const snapshot = makeSnapshot('claude', { limits: [makeLimit({ usedPct: 75 })] });

    expect(buildStatusBar([snapshot], CTX)?.severity).toBe('warning');
  });

  it('uses explicit unknown fallbacks for malformed tooltip timestamps', () => {
    const snapshot = makeSnapshot('claude', {
      limits: [makeLimit({ asOf: 'not a date', resetsAt: 'not a date' })],
    });

    expect(buildStatusBar([snapshot], CTX)?.tooltipMarkdown).toContain(
      '| Claude Code · Weekly | 15% | reset time unknown | age unknown |',
    );
  });

  it('tooltip has one row per limit with reset and age, and escapes pipes', () => {
    const snapshot = makeSnapshot('claude', {
      fetchedAt: '2026-12-17T07:56:00Z',
      limits: [
        makeLimit({ resetsAt: '2026-12-22T08:00:00Z' }),
        makeLimit({
          id: 'claude.scoped.fable',
          label: 'Fable | Special',
          usedPct: 8,
          resetsAt: '2026-12-22T08:00:00Z',
          asOf: '2026-12-16T15:24:00Z',
          appliesTo: { models: ['fable'] },
        }),
      ],
    });

    expect(buildStatusBar([snapshot], CTX)?.tooltipMarkdown).toBe(
      '| Limit | Used | Resets | As of |\n' +
        '| --- | --- | --- | --- |\n' +
        '| Claude Code · Weekly | 15% | Tue 22 Dec, 12:00 | 4 min ago |\n' +
        '| Claude Code · Fable \\| Special | 8% | Tue 22 Dec, 12:00 | 16 h ago |',
    );
  });
});
