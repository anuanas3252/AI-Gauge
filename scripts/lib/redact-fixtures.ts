import { redact } from '../../src/core/redact';

export const PLACEHOLDERS: {
  displayName: 'Test User';
  emailAddress: 'user@example.com';
  organizationName: 'Example Org';
} = {
  displayName: 'Test User',
  emailAddress: 'user@example.com',
  organizationName: 'Example Org',
};

// Account and organisation identifiers. They are dropped wherever they appear: Claude's cache
// carries `accountUuid` next to the usage data, not only inside `oauthAccount`.
export const IDENTIFIER_KEYS = ['accountUuid', 'organizationUuid', 'userID'] as const;
const identifierKeys: ReadonlySet<string> = new Set(IDENTIFIER_KEYS);

// Vendor identifiers are UUIDs, and the repo is public, so any UUID that reaches a fixture is
// replaced, whatever key or text it sits in.
export const UUID_PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
export const UUID_PATTERN_SOURCE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const uuidPattern = new RegExp(UUID_PATTERN_SOURCE, 'gi');

const planFields = [
  'planDisplayName',
  'organizationType',
  'organizationRateLimitTier',
  'billingType',
  'hasExtraUsageEnabled',
] as const;

export function redactDeep(value: unknown): unknown {
  if (typeof value === 'string') {
    return redact(value).replace(uuidPattern, UUID_PLACEHOLDER);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item));
  }
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (!identifierKeys.has(key)) {
        result[key] = redactDeep(item);
      }
    }
    return result;
  }
  return value;
}

export function redactClaudeJson(picked: {
  oauthAccount?: unknown;
  cachedUsageUtilization?: unknown;
}): object {
  const result: {
    oauthAccount?: Record<string, unknown>;
    cachedUsageUtilization?: unknown;
  } = {};

  if (typeof picked.oauthAccount === 'object' && picked.oauthAccount !== null) {
    const account: Record<string, unknown> = {};
    const accountEntries = new Map(Object.entries(picked.oauthAccount));
    for (const key of planFields) {
      if (accountEntries.has(key)) {
        account[key] = accountEntries.get(key);
      }
    }
    for (const [key, placeholder] of Object.entries(PLACEHOLDERS)) {
      if (Object.hasOwn(picked.oauthAccount, key)) {
        account[key] = placeholder;
      }
    }
    result.oauthAccount = account;
  }

  if ('cachedUsageUtilization' in picked) {
    result.cachedUsageUtilization = redactDeep(picked.cachedUsageUtilization);
  }
  return result;
}
