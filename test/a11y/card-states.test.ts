// @vitest-environment jsdom

import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleSnapshots } from '../../src/core/sample-snapshots';
import { buildViewModel } from '../../src/core/view-model';
import type { ViewContext } from '../../src/core/view-model';
import type { CardState, ProviderId } from '../../src/core/types';
import { renderView } from '../../src/webview/render';

const NOW = new Date('2026-12-17T08:00:00Z');
const CONTEXT: ViewContext = {
  now: NOW,
  locale: 'en-GB',
  timeZone: 'Asia/Dubai',
  thresholds: { warning: 75, critical: 90 },
  showUninstalled: true,
  sample: true,
};
const ALL_STATES = [
  'ok',
  'stale',
  'not-connected',
  'waiting',
  'signed-out',
  'not-installed',
  'error',
] satisfies readonly CardState[];
const PROVIDERS = ['claude', 'kimi', 'agy'] satisfies readonly ProviderId[];
const CASES = ALL_STATES.flatMap((state) => PROVIDERS.map((provider) => ({ provider, state })));

afterEach(() => {
  document.body.replaceChildren();
});

describe('webview accessibility', () => {
  it.each(CASES)('$provider $state card has no axe violations', async ({ provider, state }) => {
    document.documentElement.lang = 'en';
    const snapshot = sampleSnapshots(NOW).find((candidate) => candidate.provider === provider);
    if (snapshot === undefined) {
      throw new Error(`Missing ${provider} sample`);
    }
    const vm = buildViewModel([{ ...snapshot, state }], CONTEXT);
    const root = document.createElement('main');
    document.body.replaceChildren(root);
    renderView(root, vm, vi.fn());

    const results = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false } },
    });

    expect(results.violations).toEqual([]);
  });
});
