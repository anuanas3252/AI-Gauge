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

const planFields = [
  'planDisplayName',
  'organizationType',
  'organizationRateLimitTier',
  'billingType',
  'hasExtraUsageEnabled',
] as const;

export function redactDeep(value: unknown): unknown {
  if (typeof value === 'string') {
    return redact(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item));
  }
  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = redactDeep(item);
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
