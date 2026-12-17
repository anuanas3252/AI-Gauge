import {
  IDENTIFIER_KEYS,
  PLACEHOLDERS,
  UUID_PATTERN_SOURCE,
  UUID_PLACEHOLDER,
} from './redact-fixtures';

type LeakKind = 'email' | 'jwt' | 'sk-key' | 'bearer' | 'avatar-url' | 'identity-field' | 'uuid';

const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const jwtPattern = /eyJ[A-Za-z0-9_-]{10,}/;
const keyPattern = /sk-[A-Za-z0-9_-]{8,}/;
const bearerPattern = /\bBearer\s+(?!\[REDACTED\](?:["']|$))(?=\S)/i;
const avatarPattern = /https?:\/\/\S*avatar\S*/i;
const identifierPattern = new RegExp(`"(?:${IDENTIFIER_KEYS.join('|')})"\\s*:`);
const uuidPattern = new RegExp(UUID_PATTERN_SOURCE, 'gi');

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findFixtureLeaks(text: string): readonly { line: number; kind: LeakKind }[] {
  const findings: { line: number; kind: LeakKind }[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const emails = line.match(emailPattern) ?? [];
    if (emails.some((email) => email !== PLACEHOLDERS.emailAddress)) {
      findings.push({ line: lineNumber, kind: 'email' });
    }
    const uuids = line.match(uuidPattern) ?? [];
    if (uuids.some((uuid) => uuid !== UUID_PLACEHOLDER)) {
      findings.push({ line: lineNumber, kind: 'uuid' });
    }
    if (jwtPattern.test(line)) {
      findings.push({ line: lineNumber, kind: 'jwt' });
    }
    if (keyPattern.test(line)) {
      findings.push({ line: lineNumber, kind: 'sk-key' });
    }
    if (bearerPattern.test(line)) {
      findings.push({ line: lineNumber, kind: 'bearer' });
    }
    if (avatarPattern.test(line)) {
      findings.push({ line: lineNumber, kind: 'avatar-url' });
    }

    const hasIdentityLeak = Object.entries(PLACEHOLDERS).some(([key, placeholder]) =>
      new RegExp(`"${key}"\\s*:(?!\\s*"${escapeRegExp(placeholder)}")`).test(line),
    );
    if (hasIdentityLeak || identifierPattern.test(line)) {
      findings.push({ line: lineNumber, kind: 'identity-field' });
    }
  });

  return findings;
}
