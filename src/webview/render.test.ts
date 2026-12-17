// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ViewToHostMessage } from '../shared/messages';
import type { CardView, LimitRowView, ModelView, ViewModel } from '../shared/view-model';
import { renderView } from './render';

function makeRow(overrides: Partial<LimitRowView> = {}): LimitRowView {
  return {
    id: 'claude.weekly',
    label: 'Weekly',
    pct: 15,
    pctText: '15%',
    severity: 'normal',
    dimmed: false,
    resetText: 'resets in 2h',
    resetExact: 'Thursday 17 December 2026, 10:00',
    ariaLabel: 'Weekly limit, 15 percent used, resets Thursday 17 December 2026, 10:00',
    ...overrides,
  };
}

function makeModel(overrides: Partial<ModelView> = {}): ModelView {
  return {
    id: 'opus',
    name: 'Opus',
    status: 'available',
    badges: [],
    isDefault: false,
    ...overrides,
  };
}

function makeCard(overrides: Partial<CardView> = {}): CardView {
  return {
    provider: 'claude',
    title: 'Claude Code',
    state: 'ok',
    planText: 'Ultra · Max 20x',
    accountTooltip: 'Sample account',
    rows: [makeRow()],
    models: [makeModel()],
    extras: ['Extra usage: off'],
    footer: 'From Claude Code · last reply 4 min ago',
    actions: [],
    ...overrides,
  };
}

function makeViewModel(overrides: Partial<ViewModel> = {}): ViewModel {
  return { cards: [makeCard()], ...overrides };
}

function render(vm: ViewModel = makeViewModel()) {
  const root = document.createElement('main');
  const post = vi.fn<(message: ViewToHostMessage) => void>();
  document.body.replaceChildren(root);
  renderView(root, vm, post);
  return { root, post };
}

function getButton(root: HTMLElement, key: string): HTMLButtonElement {
  const button = root.querySelector(`button[data-key="${key}"]`);
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`Missing button ${key}`);
  }
  return button;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('renderView', () => {
  it('renders one section per card headed by an h2', () => {
    const { root } = render(
      makeViewModel({
        cards: [makeCard(), makeCard({ provider: 'kimi', title: 'Kimi Code' })],
      }),
    );

    const sections = root.querySelectorAll('section');
    expect(sections).toHaveLength(2);
    for (const section of sections) {
      const heading = section.querySelector('h2');
      expect(heading).not.toBeNull();
      expect(section.getAttribute('aria-labelledby')).toBe(heading?.id);
    }
    expect(root.querySelector('.card__plan')?.getAttribute('title')).toBe('Sample account');
    expect(root.querySelector('p')?.textContent).toBe('Ultra · Max 20x');
  });

  it('renders each limit as a meter with valuenow and the aria label, and the percentage as text', () => {
    const { root } = render(
      makeViewModel({
        cards: [
          makeCard({
            rows: [
              makeRow({ pct: 75.5, pctText: '75%', ariaLabel: 'Weekly limit, 75 percent used' }),
              makeRow({ id: 'claude.scoped.fable', dimmed: true }),
            ],
          }),
        ],
      }),
    );

    const meters = root.querySelectorAll('[role="meter"]');
    expect(meters).toHaveLength(2);
    expect(meters[0]?.getAttribute('aria-valuemin')).toBe('0');
    expect(meters[0]?.getAttribute('aria-valuemax')).toBe('100');
    expect(meters[0]?.getAttribute('aria-valuenow')).toBe('75.5');
    expect(meters[0]?.getAttribute('aria-label')).toBe('Weekly limit, 75 percent used');
    expect(root.querySelector('.limit__pct')?.textContent).toBe('75%');
    expect(root.querySelector('.limit--dimmed')).not.toBeNull();
    const fill = root.querySelector('.meter__fill');
    if (!(fill instanceof HTMLElement)) {
      throw new Error('Missing meter fill');
    }
    expect(fill.style.width).toBe('75.5%');
  });

  it('gives warning and critical rows a text label, not only colour', () => {
    const { root } = render(
      makeViewModel({
        cards: [
          makeCard({
            rows: [
              makeRow({ severity: 'warning', pct: 80, pctText: '80%' }),
              makeRow({ id: 'critical', severity: 'critical', pct: 95, pctText: '95%' }),
            ],
          }),
        ],
      }),
    );

    const rows = root.querySelectorAll('.limit');
    expect(rows[0]?.textContent).toContain('Warning');
    expect(rows[0]?.querySelector('.codicon-warning')).not.toBeNull();
    expect(rows[1]?.textContent).toContain('Critical');
    expect(rows[1]?.querySelector('.codicon-error')).not.toBeNull();
  });

  it('posts refresh from Retry, claudeConnect from Connect, and openTerminal with the fixed command', () => {
    const { root, post } = render(
      makeViewModel({
        cards: [
          makeCard({
            actions: [
              { kind: 'connect' },
              { kind: 'retry' },
              { kind: 'openTerminal', cmd: 'kimi login', label: 'Run kimi login' },
            ],
          }),
        ],
      }),
    );

    const connect = getButton(root, 'claude:connect');
    const retry = getButton(root, 'claude:retry');
    const terminal = getButton(root, 'claude:openTerminal');
    expect(connect.textContent).toBe('Connect Claude Code');
    expect(retry.textContent).toBe('Retry');
    expect(terminal.textContent).toBe('Run kimi login');
    retry.click();
    connect.click();
    terminal.click();
    expect(post.mock.calls).toEqual([
      [{ type: 'refresh' }],
      [{ type: 'claudeConnect' }],
      [{ type: 'openTerminal', cmd: 'kimi login' }],
    ]);
  });

  it('keeps focus on the same button across re-renders', () => {
    const vm = makeViewModel({ cards: [makeCard({ actions: [{ kind: 'retry' }] })] });
    const { root, post } = render(vm);
    const original = getButton(root, 'claude:retry');
    original.focus();
    expect(document.activeElement).toBe(original);

    renderView(root, vm, post);

    const replacement = getButton(root, 'claude:retry');
    expect(replacement).not.toBe(original);
    expect(document.activeElement).toBe(replacement);
  });

  it('renders the notice and banners with role="status"', () => {
    const { root } = render(
      makeViewModel({
        notice: 'Sample data for preview.',
        updatedText: 'updated 2 min ago',
        cards: [
          makeCard({ banner: { kind: 'warning', text: 'Showing stale data.' } }),
          makeCard({
            provider: 'kimi',
            title: 'Kimi Code',
            banner: { kind: 'error', text: 'Could not load usage.' },
          }),
        ],
      }),
    );

    const statuses = root.querySelectorAll('[role="status"]');
    expect(statuses).toHaveLength(3);
    expect(statuses[0]?.textContent).toBe('Sample data for preview.');
    expect(statuses[1]?.textContent).toBe('Showing stale data.');
    expect(statuses[2]?.textContent).toBe('Could not load usage.');
    expect(root.querySelector('.updated')?.textContent).toBe('updated 2 min ago');
  });

  it('renders markup in data as literal text', () => {
    const markup = '<img src=x onerror=alert(1)>';
    const { root } = render(makeViewModel({ cards: [makeCard({ title: markup })] }));

    expect(root.querySelector('h2')?.textContent).toBe(markup);
    expect(root.querySelector('img')).toBeNull();
  });

  it('renders model status icons and text, badges, extras and footer', () => {
    const { root } = render(
      makeViewModel({
        cards: [
          makeCard({
            models: [
              makeModel(),
              makeModel({
                id: 'locked',
                name: 'Locked',
                status: 'locked',
                statusText: 'unlocks in 1h',
              }),
              makeModel({
                id: 'overage',
                name: 'Overage',
                status: 'overage',
                statusText: 'using extra credits',
              }),
              makeModel({
                id: 'retiring',
                name: 'Retiring',
                status: 'retiring',
                badges: ['retiring Dec 18'],
                isDefault: true,
              }),
            ],
          }),
        ],
      }),
    );

    const models = root.querySelectorAll('.model');
    expect(models[0]?.querySelector('.codicon-check')?.getAttribute('aria-hidden')).toBe('true');
    expect(models[0]?.querySelector('.visually-hidden')?.textContent).toBe('available');
    expect(models[1]?.querySelector('.codicon-lock')).not.toBeNull();
    expect(models[1]?.textContent).toContain('unlocks in 1h');
    expect(models[2]?.querySelector('.codicon-credit-card')).not.toBeNull();
    expect(models[2]?.textContent).toContain('using extra credits');
    expect(models[3]?.querySelector('.codicon-warning')).not.toBeNull();
    expect(models[3]?.textContent).toContain('retiring Dec 18');
    expect(models[3]?.textContent).toContain('(default)');
    expect(root.querySelector('.extras')?.textContent).toContain('Extra usage: off');
    expect(root.querySelector('.card__footer')?.textContent).toBe(
      'From Claude Code · last reply 4 min ago',
    );
  });

  it('renders textual retiring status when the model has an unrelated badge', () => {
    const { root } = render(
      makeViewModel({
        cards: [
          makeCard({
            models: [makeModel({ status: 'retiring', badges: ['1M context'] })],
          }),
        ],
      }),
    );

    expect(root.querySelector('.model .visually-hidden')?.textContent).toBe('retiring');
    expect(root.querySelector('.model__badge')?.textContent).toBe('1M context');
  });
});
