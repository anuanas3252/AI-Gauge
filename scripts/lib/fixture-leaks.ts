import { PLACEHOLDERS } from './redact-fixtures';

const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const jwtPattern = /eyJ[A-Za-z0-9_-]{10,}/;
const keyPattern = /sk-[A-Za-z0-9_-]{8,}/;
const bearerPattern = /\bBearer\s+(?!\[REDACTED\](?:\s|$|["',}]))(?=\S)/i;
const avatarPattern = /https?:\/\/\S*avatar\S*/i;
const identifierPattern = /"(?:accountUuid|organizationUuid|userID)"\s*:/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findFixtureLeaks(text: string): readonly {
  line: number;
  kind: 'email' | 'jwt' | 'sk-key' | 'bearer' | 'avatar-url' | 'identity-field';
}[] {
  const findings: {
    line: number;
    kind: 'email' | 'jwt' | 'sk-key' | 'bearer' | 'avatar-url' | 'identity-field';
  }[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const emails = line.match(emailPattern) ?? [];
    if (emails.some((email) => email !== PLACEHOLDERS.emailAddress)) {
      findings.push({ line: lineNumber, kind: 'email' });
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
