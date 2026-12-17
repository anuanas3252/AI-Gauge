export function pickClaudeJson(raw: unknown): {
  oauthAccount?: unknown;
  cachedUsageUtilization?: unknown;
} {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }

  const picked: { oauthAccount?: unknown; cachedUsageUtilization?: unknown } = {};
  if ('oauthAccount' in raw) {
    picked.oauthAccount = raw.oauthAccount;
  }
  if ('cachedUsageUtilization' in raw) {
    picked.cachedUsageUtilization = raw.cachedUsageUtilization;
  }
  return picked;
}
