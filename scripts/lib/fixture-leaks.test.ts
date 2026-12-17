import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { findFixtureLeaks } from './fixture-leaks';
import { UUID_PLACEHOLDER } from './redact-fixtures';

const leakCases = [
  { kind: 'uuid', text: '"conversation_id": "3f2504e0-4f89-11d3-9a0c-0305e82c3301"' },
  { kind: 'email', text: 'private@example.org' },
  { kind: 'jwt', text: 'eyJabcdefghijk' },
  { kind: 'sk-key', text: 'sk-abcdefgh' },
  { kind: 'bearer', text: 'Bearer private-token' },
  { kind: 'avatar-url', text: 'https://example.org/avatar/private' },
  { kind: 'identity-field', text: '"displayName": "Private Name"' },
] as const;

describe('findFixtureLeaks', () => {
  it('finds nothing in the handwritten fixtures', async () => {
    const paths = [
      'test/fixtures/claude/claude-json.handwritten.json',
      'test/fixtures/agy/usage.handwritten.json',
      'test/fixtures/agy/models.handwritten.txt',
    ];
    const fixtures = await Promise.all(paths.map(async (path) => await readFile(path, 'utf8')));

    expect(fixtures.flatMap((text) => findFixtureLeaks(text))).toEqual([]);
  });

  it.each(leakCases)('flags a $kind leak with its line number', ({ kind, text }) => {
    const findings = findFixtureLeaks(`first line\n${text}\nthird line`);

    expect(findings).toContainEqual({ line: 2, kind });
  });

  it('accepts all identity placeholders and a redacted bearer', () => {
    const text = JSON.stringify({
      displayName: 'Test User',
      emailAddress: 'user@example.com',
      organizationName: 'Example Org',
      authorization: 'Bearer [REDACTED]',
    });

    expect(findFixtureLeaks(text)).toEqual([]);
  });

  it.each([
    'Bearer [REDACTED]private',
    'Bearer [REDACTED] private',
    'Bearer [REDACTED],private',
    'Bearer [REDACTED]}x',
  ])('flags trailing content after a redacted bearer value: %s', (text) => {
    expect(findFixtureLeaks(text)).toEqual([{ line: 1, kind: 'bearer' }]);
  });

  it.each(['"Authorization": "Bearer [REDACTED]"', 'Bearer [REDACTED]'])(
    'accepts a complete redacted bearer value: %s',
    (text) => {
      expect(findFixtureLeaks(text)).toEqual([]);
    },
  );

  it('accepts the zero UUID placeholder', () => {
    expect(findFixtureLeaks(`"conversation_id": "${UUID_PLACEHOLDER}"`)).toEqual([]);
  });

  it('flags a near-placeholder identity value', () => {
    expect(findFixtureLeaks('"emailAddress": "user@exampleXcom"')).toContainEqual({
      line: 1,
      kind: 'identity-field',
    });
  });

  it.each(['user@exampleX.com', 'user@example.com.evil'])(
    'flags the near-placeholder email %s',
    (email) => {
      expect(findFixtureLeaks(email)).toEqual([{ line: 1, kind: 'email' }]);
    },
  );

  it('flags account and user identifiers with any value', () => {
    const text = '"accountUuid": null\n"organizationUuid": "id"\n"userID": 42';

    expect(findFixtureLeaks(text)).toEqual([
      { line: 1, kind: 'identity-field' },
      { line: 2, kind: 'identity-field' },
      { line: 3, kind: 'identity-field' },
    ]);
  });

  it('never includes the leaked text in a finding', () => {
    const leaked = 'private@example.org';

    const findings = findFixtureLeaks(leaked);

    expect(JSON.stringify(findings)).not.toContain(leaked);
    expect(findings).toEqual([{ line: 1, kind: 'email' }]);
  });
});
