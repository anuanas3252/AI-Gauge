import { describe, expect, it } from 'vitest';
import type { CardAction, CardView } from '../shared/view-model';
import { sampleSnapshots } from './sample-snapshots';
import { buildStatusBar } from './status-bar';
import { DEFAULT_THRESHOLDS } from './types';
import type { CardState, Limit, Model, ProviderId, ProviderSnapshot } from './types';
import { buildViewModel } from './view-model';
import type { ViewContext } from './view-model';

const NOW = new Date('2026-12-17T08:00:00Z');
const CTX: ViewContext = {
  now: NOW,
  locale: 'en-GB',
  timeZone: 'Asia/Dubai',
  thresholds: DEFAULT_THRESHOLDS,
  showUninstalled: false,
  sample: true,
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

function makeModel(overrides: Partial<Model> = {}): Model {
  return { id: 'model', name: 'Model', status: 'available', ...overrides };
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

function sampleCard(provider: ProviderId): CardView {
  const card = buildViewModel(sampleSnapshots(NOW), CTX).cards.find(
    (candidate) => candidate.provider === provider,
  );
  if (card === undefined) {
    throw new Error(`Missing ${provider} sample card`);
  }
  return card;
}

function onlyCard(snapshot: ProviderSnapshot, overrides: Partial<ViewContext> = {}): CardView {
  const card = buildViewModel([snapshot], { ...CTX, ...overrides }).cards[0];
  if (card === undefined) {
    throw new Error(`Missing ${snapshot.provider} card`);
  }
  return card;
}

interface StateCase {
  readonly provider: ProviderId;
  readonly state: CardState;
  readonly banner: CardView['banner'];
  readonly actions: readonly CardAction[];
}

const STATE_CASES: readonly StateCase[] = [
  { provider: 'claude', state: 'ok', banner: undefined, actions: [] },
  { provider: 'kimi', state: 'ok', banner: undefined, actions: [] },
  { provider: 'agy', state: 'ok', banner: undefined, actions: [] },
  {
    provider: 'claude',
    state: 'stale',
    banner: {
      kind: 'warning',
      text: 'Last updated 4 min ago. Updates when you use Claude Code.',
    },
    actions: [],
  },
  {
    provider: 'kimi',
    state: 'stale',
    banner: { kind: 'warning', text: "Couldn't refresh. Showing data from 4 min ago." },
    actions: [],
  },
  {
    provider: 'agy',
    state: 'stale',
    banner: { kind: 'warning', text: "Couldn't refresh. Showing data from 4 min ago." },
    actions: [],
  },
  {
    provider: 'claude',
    state: 'not-connected',
    banner: {
      kind: 'info',
      text: 'Lets Claude Code share your usage with this view. No login needed.',
    },
    actions: [{ kind: 'connect' }],
  },
  {
    provider: 'claude',
    state: 'waiting',
    banner: {
      kind: 'info',
      text: 'Connected. Send any message in Claude Code to load live usage.',
    },
    actions: [],
  },
  {
    provider: 'claude',
    state: 'signed-out',
    banner: { kind: 'info', text: 'Sign in to Claude Code.' },
    actions: [{ kind: 'openTerminal', cmd: 'claude', label: 'Run claude' }],
  },
  {
    provider: 'kimi',
    state: 'signed-out',
    banner: { kind: 'info', text: 'Not signed in. Run kimi login in a terminal.' },
    actions: [{ kind: 'openTerminal', cmd: 'kimi login', label: 'Run kimi login' }],
  },
  {
    provider: 'agy',
    state: 'signed-out',
    banner: { kind: 'info', text: 'Not signed in. Run agy login in a terminal.' },
    actions: [{ kind: 'openTerminal', cmd: 'agy login', label: 'Run agy login' }],
  },
  {
    provider: 'claude',
    state: 'error',
    banner: { kind: 'error', text: 'Could not read usage.' },
    actions: [{ kind: 'retry' }],
  },
  {
    provider: 'kimi',
    state: 'error',
    banner: { kind: 'error', text: 'Could not read usage.' },
    actions: [{ kind: 'retry' }],
  },
  {
    provider: 'agy',
    state: 'error',
    banner: { kind: 'error', text: 'Could not read usage.' },
    actions: [{ kind: 'retry' }],
  },
  {
    provider: 'claude',
    state: 'not-installed',
    banner: { kind: 'info', text: "Claude Code isn't installed." },
    actions: [],
  },
  {
    provider: 'kimi',
    state: 'not-installed',
    banner: { kind: 'info', text: "Kimi Code isn't installed." },
    actions: [],
  },
  {
    provider: 'agy',
    state: 'not-installed',
    banner: { kind: 'info', text: "Antigravity (agy) isn't installed." },
    actions: [],
  },
];

describe('buildViewModel', () => {
  it('builds the §5.1 Claude card from the sample', () => {
    const claude = sampleCard('claude');

    expect(claude.planText).toBe('Ultra · Max 20x');
    expect(claude.rows.map((row) => row.label)).toEqual(['5-hour', 'Weekly', 'Fable']);
    expect(claude.rows[0]).toMatchObject({
      pctText: '0%',
      resetText: '',
      resetExact: '',
      subLabel: 'no active window',
    });
    expect(claude.rows[1]).toMatchObject({
      pctText: '15%',
      resetText: 'resets Tue 22 Dec, 12:00',
    });
    expect(claude.rows[2]).toMatchObject({
      pctText: '8%',
      resetText: '',
      subLabel: 'own weekly limit',
      ageText: 'as of 16 h ago',
      dimmed: true,
    });
    expect(claude.models.map((model) => [model.name, model.status])).toEqual([
      ['Opus', 'available'],
      ['Sonnet', 'available'],
      ['Haiku', 'available'],
      ['Fable', 'available'],
    ]);
    expect(claude.extras).toEqual(['Extra usage: off']);
    expect(claude.footer).toBe('From Claude Code · last reply 4 min ago');
  });

  it('builds the §5.1 Kimi and agy cards from the sample', () => {
    const kimi = sampleCard('kimi');
    const agy = sampleCard('agy');

    expect(kimi.planText).toBe('Max');
    expect(kimi.rows).toMatchObject([
      { label: '5-hour', pctText: '0%' },
      {
        label: 'Monthly',
        pctText: '33%',
        resetText: 'resets Tue 22 Dec, 12:00',
        subLabel: 'Kimi Code 28%',
      },
    ]);
    expect(kimi.models).toMatchObject([
      { name: 'K3.1 Pro', isDefault: true },
      { name: 'K3.1 Pro Highspeed', badges: ['2× cost'] },
      { name: 'K2.8 Preview' },
      { name: 'K2.7 Code Highspeed' },
      { name: 'K3', status: 'retiring', badges: ['retiring Dec 18'] },
      { name: 'K3-256k', status: 'retiring', badges: ['retiring Dec 18'] },
    ]);
    expect(agy.planText).toBe('Google account');
    expect(agy.rows.map((row) => [row.label, row.pctText])).toEqual([
      ['5-hour', '0%'],
      ['Weekly', '0%'],
    ]);
    expect(agy.models).toMatchObject([
      { name: 'Gemini 4 Hydrogen', badges: ['low', 'medium', 'high', 'xhigh'] },
    ]);
    expect(
      sampleSnapshots(NOW).every((snapshot) => snapshot.account?.label === 'Sample account'),
    ).toBe(true);
    expect(
      sampleSnapshots(NOW).every((snapshot) =>
        snapshot.models.every((model) => model.status !== 'locked'),
      ),
    ).toBe(true);
  });

  it('produces the expected status-bar text from the sample', () => {
    expect(buildStatusBar(sampleSnapshots(NOW), CTX)?.text).toBe('$(pulse) C 15% · K 33% · A 0%');
  });

  it('header says updated 2 min ago and carries the sample notice only for sample data', () => {
    const sample = buildViewModel(sampleSnapshots(NOW), CTX);
    const live = buildViewModel(sampleSnapshots(NOW), { ...CTX, sample: false });

    expect(sample.updatedText).toBe('updated 2 min ago');
    expect(sample.notice).toBe('Sample data for preview. Real usage arrives in a later version.');
    expect(live.notice).toBeUndefined();
    expect(buildViewModel([makeSnapshot('kimi')], CTX).updatedText).toBeUndefined();
  });

  it('shows 0% and reset at for a past reset', () => {
    const card = onlyCard(
      makeSnapshot('claude', {
        limits: [makeLimit({ usedPct: 80, resetsAt: '2026-12-17T07:00:00Z' })],
      }),
    );

    expect(card.rows[0]).toMatchObject({
      pct: 0,
      pctText: '0%',
      resetText: 'reset at 11:00',
      severity: 'normal',
    });
  });

  it('clamps the meter but keeps the real percentage', () => {
    const card = onlyCard(makeSnapshot('claude', { limits: [makeLimit({ usedPct: 137.2 })] }));

    expect(card.rows[0]).toMatchObject({ pct: 100, pctText: '137%' });
  });

  it('describes locked and overage models', () => {
    const card = onlyCard(
      makeSnapshot('claude', {
        models: [
          makeModel({ status: 'locked', unlocksAt: '2026-12-17T09:20:00Z' }),
          makeModel({ id: 'overage', status: 'overage' }),
          makeModel({ id: 'locked', status: 'locked' }),
        ],
      }),
    );

    expect(card.models.map((model) => model.statusText)).toEqual([
      'unlocks in 1h 20m',
      'using extra credits',
      'locked',
    ]);
  });

  it('hides not-installed cards unless showUninstalled is on', () => {
    const snapshot = makeSnapshot('agy', { state: 'not-installed' });

    expect(buildViewModel([snapshot], CTX).cards).toEqual([]);
    expect(onlyCard(snapshot, { showUninstalled: true }).banner).toEqual({
      kind: 'info',
      text: "Antigravity (agy) isn't installed.",
    });
  });

  it.each(STATE_CASES)('$provider $state card gets its banner and actions', (testCase) => {
    const card = onlyCard(
      makeSnapshot(testCase.provider, {
        state: testCase.state,
        fetchedAt: testCase.state === 'stale' ? '2026-12-17T07:56:00Z' : undefined,
        message: testCase.state === 'error' ? 'Could not read usage.' : undefined,
      }),
      { showUninstalled: true },
    );

    expect(card.banner).toEqual(testCase.banner);
    expect(card.actions).toEqual(testCase.actions);
  });

  it('uses a provider-specific fallback error message', () => {
    expect(onlyCard(makeSnapshot('kimi', { state: 'error' })).banner).toEqual({
      kind: 'error',
      text: "Couldn't load Kimi Code.",
    });
  });

  it('shows when Claude has no reply yet', () => {
    expect(onlyCard(makeSnapshot('claude', { state: 'waiting' })).footer).toBe(
      'From Claude Code · no reply yet',
    );
  });

  it('uses explicit unknown fallbacks for malformed snapshot and row timestamps', () => {
    const viewModel = buildViewModel(
      [
        makeSnapshot('claude', {
          state: 'stale',
          fetchedAt: 'not a date',
          limits: [
            makeLimit({
              asOf: 'not a date',
              resetsAt: 'not a date',
            }),
          ],
          models: [makeModel({ status: 'locked', unlocksAt: 'not a date' })],
        }),
      ],
      CTX,
    );
    const card = viewModel.cards[0];

    expect(viewModel.updatedText).toBeUndefined();
    expect(card?.banner).toEqual({
      kind: 'warning',
      text: 'Last updated age unknown. Updates when you use Claude Code.',
    });
    expect(card?.footer).toBe('From Claude Code · last reply age unknown');
    expect(card?.rows[0]).toMatchObject({
      ageText: 'as of age unknown',
      resetText: 'resets reset time unknown',
      resetExact: '',
    });
    expect(card?.models[0]?.statusText).toBe('unlocks reset time unknown');
    expect(JSON.stringify(viewModel)).not.toContain('NaN');
  });

  it('keeps account identity only in accountTooltip', () => {
    const card = onlyCard(makeSnapshot('claude', { account: { label: 'user@example.com' } }));
    const occurrences = JSON.stringify(card).split('user@example.com').length - 1;

    expect(card.accountTooltip).toBe('user@example.com');
    expect(occurrences).toBe(1);
  });

  it('aria label spells out percent and exact reset', () => {
    expect(sampleCard('claude').rows[1]?.ariaLabel).toBe(
      'Weekly limit, 15 percent used, resets Tuesday 22 December 2026, 12:00 (Asia/Dubai)',
    );
  });

  it('aria label includes past resets, inactive state and row age', () => {
    const card = onlyCard(
      makeSnapshot('claude', {
        limits: [
          makeLimit({
            usedPct: 80,
            resetsAt: '2026-12-17T07:00:00Z',
            active: false,
            asOf: '2026-12-17T06:00:00Z',
          }),
        ],
      }),
    );

    expect(card.rows[0]?.ariaLabel).toBe(
      'Weekly limit, 0 percent used, reset at Thursday 17 December 2026, 11:00 (Asia/Dubai), inactive, as of 2 h ago',
    );
  });
});
