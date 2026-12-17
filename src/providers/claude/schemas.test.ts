/// <reference types="vite/client" />

import claudeFixtureText from '../../../test/fixtures/claude/claude-json.handwritten.json?raw';
import { describe, expect, it } from 'vitest';
import { pickClaudeJson } from './pick';
import { claudeAccountSchema, claudeCacheSchema } from './schemas';

const claudeFixture: unknown = JSON.parse(claudeFixtureText);

describe('pickClaudeJson', () => {
  it('keeps only oauthAccount and cachedUsageUtilization', () => {
    const oauthAccount = { displayName: 'Test User' };
    const cachedUsageUtilization = { fetchedAtMs: 1_781_673_600_000 };

    const result = pickClaudeJson({
      oauthAccount,
      cachedUsageUtilization,
      projects: {},
      userID: 'not-retained',
    });

    expect(Object.keys(result)).toEqual(['oauthAccount', 'cachedUsageUtilization']);
    expect(result).toEqual({ oauthAccount, cachedUsageUtilization });
  });

  it('returns {} for non-object input', () => {
    for (const input of [null, 'text', 42, true, []]) {
      expect(pickClaudeJson(input)).toEqual({});
    }
  });
});

describe('Claude schemas', () => {
  it('parses the handwritten Claude fixture', () => {
    const picked = pickClaudeJson(claudeFixture);

    const account = claudeAccountSchema.parse(picked);
    const cache = claudeCacheSchema.parse(picked);

    expect(account.oauthAccount).toMatchObject({
      displayName: 'Test User',
      emailAddress: 'user@example.com',
      organizationName: 'Example Org',
    });
    expect(cache.cachedUsageUtilization?.utilization.limits).toHaveLength(2);
  });

  it('accepts five_hour: null and unknown extra keys', () => {
    const parsed = claudeCacheSchema.parse({
      cachedUsageUtilization: {
        fetchedAtMs: 1_781_673_600_000,
        utilization: {
          five_hour: null,
          seven_day: { utilization: 15, futureWindowField: true },
          futureField: 'ignored',
        },
      },
    });

    expect(parsed.cachedUsageUtilization?.utilization.five_hour).toBeNull();
    expect(parsed.cachedUsageUtilization?.utilization).not.toHaveProperty('futureField');
    expect(parsed.cachedUsageUtilization?.utilization.seven_day).not.toHaveProperty(
      'futureWindowField',
    );
  });

  it('fails when fetchedAtMs is missing', () => {
    const result = claudeCacheSchema.safeParse({
      cachedUsageUtilization: { utilization: {} },
    });

    expect(result.success).toBe(false);
  });
});
