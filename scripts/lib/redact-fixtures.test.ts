import { describe, expect, it } from 'vitest';
import { findFixtureLeaks } from './fixture-leaks';
import { PLACEHOLDERS, UUID_PLACEHOLDER, redactClaudeJson, redactDeep } from './redact-fixtures';

const realUuid = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';

describe('redactClaudeJson', () => {
  it('drops accountUuid, organizationUuid and unknown oauthAccount keys', () => {
    const result = redactClaudeJson({
      oauthAccount: {
        accountUuid: 'account-id',
        organizationUuid: 'organization-id',
        unknown: 'unknown-value',
      },
    });

    expect(result).toEqual({ oauthAccount: {} });
  });

  it('replaces identity fields with placeholders and keeps plan fields', () => {
    const result = redactClaudeJson({
      oauthAccount: {
        planDisplayName: 'Ultra',
        organizationType: 'claude_max',
        organizationRateLimitTier: 'default_claude_max_20x',
        billingType: 'stripe',
        hasExtraUsageEnabled: false,
        displayName: 'Private Name',
        emailAddress: 'private@example.org',
        organizationName: 'Private Org',
        userID: 'user-id',
      },
    });

    expect(result).toEqual({
      oauthAccount: {
        planDisplayName: 'Ultra',
        organizationType: 'claude_max',
        organizationRateLimitTier: 'default_claude_max_20x',
        billingType: 'stripe',
        hasExtraUsageEnabled: false,
        ...PLACEHOLDERS,
      },
    });
  });

  it('redacts an email inside cachedUsageUtilization strings', () => {
    const result = redactClaudeJson({
      cachedUsageUtilization: {
        fetchedAtMs: 1,
        utilization: { notes: ['Contact private@example.org'] },
      },
    });

    expect(result).toEqual({
      cachedUsageUtilization: {
        fetchedAtMs: 1,
        utilization: { notes: ['Contact [REDACTED_EMAIL]'] },
      },
    });
  });

  it('drops identifier keys inside cachedUsageUtilization at any depth', () => {
    const result = redactClaudeJson({
      cachedUsageUtilization: {
        fetchedAtMs: 1,
        accountUuid: realUuid,
        utilization: {
          limits: [{ kind: 'weekly_all', organizationUuid: realUuid, userID: 7 }],
        },
      },
    });

    expect(result).toEqual({
      cachedUsageUtilization: { fetchedAtMs: 1, utilization: { limits: [{ kind: 'weekly_all' }] } },
    });
  });

  // The 2026-12-17 probe run: the real cache carries accountUuid, and the saved fixture failed
  // the leak check. Whatever redaction writes must pass that check.
  it('writes a fixture that passes the leak check when the cache carries identifiers', () => {
    const result = redactClaudeJson({
      oauthAccount: { planDisplayName: 'Ultra', emailAddress: 'private@example.org' },
      cachedUsageUtilization: {
        fetchedAtMs: 1,
        accountUuid: realUuid,
        utilization: { usage_credits_settings_path: `/settings/${realUuid}/usage` },
      },
    });

    expect(findFixtureLeaks(JSON.stringify(result, null, 2))).toEqual([]);
  });
});

describe('redactDeep', () => {
  it('redacts every nested string without changing other values', () => {
    expect(redactDeep({ token: 'Bearer abcdef', count: 2, enabled: false, missing: null })).toEqual(
      { token: 'Bearer [REDACTED]', count: 2, enabled: false, missing: null },
    );
  });

  it('replaces every UUID inside a string with the zero placeholder', () => {
    expect(
      redactDeep({
        conversation_id: realUuid,
        path: `/settings/${realUuid.toUpperCase()}/usage`,
        id: 'gemini-5h',
      }),
    ).toEqual({
      conversation_id: UUID_PLACEHOLDER,
      path: `/settings/${UUID_PLACEHOLDER}/usage`,
      id: 'gemini-5h',
    });
  });
});
