import { describe, expect, it } from 'vitest';
import { PLACEHOLDERS, redactClaudeJson, redactDeep } from './redact-fixtures';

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
});

describe('redactDeep', () => {
  it('redacts every nested string without changing other values', () => {
    expect(redactDeep({ token: 'Bearer abcdef', count: 2, enabled: false, missing: null })).toEqual(
      { token: 'Bearer [REDACTED]', count: 2, enabled: false, missing: null },
    );
  });
});
