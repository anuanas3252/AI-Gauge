import { describe, expect, it } from 'vitest';
import { redact } from './redact';

describe('redact', () => {
  it('redacts bearer credentials', () => {
    expect(redact('Authorization: Bearer abc.def-123')).toBe('Authorization: Bearer [REDACTED]');
  });

  it('redacts JSON web tokens', () => {
    expect(redact('t eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig_x')).toBe('t [REDACTED_JWT]');
  });

  it('redacts secret keys', () => {
    expect(redact('key sk-ant-api03-abcdefgh1234')).toBe('key [REDACTED_KEY]');
  });

  it('redacts email addresses', () => {
    expect(redact('mail user.name+x@sub.example.co')).toBe('mail [REDACTED_EMAIL]');
  });

  it('redacts the token in a Kimi ready line without changing its origin', () => {
    expect(redact('{"origin":"http://127.0.0.1:5000","token":"s3cr3t"}')).toBe(
      '{"origin":"http://127.0.0.1:5000","token":"[REDACTED]"}',
    );
  });

  it('does not treat scope_key as a secret key field', () => {
    expect(redact('"scope_key":"fable"')).toBe('"scope_key":"fable"');
  });

  it('leaves normalised usage values unchanged', () => {
    expect(redact('usedPct 15.5 resetsAt 2026-12-22T08:00:00Z')).toBe(
      'usedPct 15.5 resetsAt 2026-12-22T08:00:00Z',
    );
  });
});
