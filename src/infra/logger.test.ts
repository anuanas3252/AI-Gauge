import { describe, expect, it } from 'vitest';
import { createLogger } from './logger';
import type { Clock } from './ports';

const clock: Clock = {
  now: () => new Date('2026-12-17T10:00:00.000Z'),
};

describe('createLogger', () => {
  it('formats ISO time, level and fields', () => {
    const lines: string[] = [];
    const logger = createLogger(
      (line) => {
        lines.push(line);
      },
      { level: 'info', clock },
    );

    logger.info('refreshed', { provider: 'agy', state: 'ok', ms: 812 });

    expect(lines).toEqual([
      '2026-12-17T10:00:00.000Z [info] refreshed provider=agy state=ok ms=812',
    ]);
  });

  it('drops debug at info level and everything at off', () => {
    const lines: string[] = [];
    const logger = createLogger(
      (line) => {
        lines.push(line);
      },
      { level: 'info', clock },
    );

    logger.debug('details');
    logger.info('visible');
    logger.setLevel('off');
    logger.error('hidden error');
    logger.info('hidden info');
    logger.debug('hidden debug');

    expect(lines).toEqual(['2026-12-17T10:00:00.000Z [info] visible']);
  });

  it('redacts message and fields at every level', () => {
    const lines: string[] = [];
    const logger = createLogger(
      (line) => {
        lines.push(line);
      },
      { level: 'debug', clock },
    );

    logger.error('failed for a@b.org', { auth: 'Bearer abc123' });
    logger.info('token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig_x', {
      key: 'sk-ant-api03-abcdefgh1234',
    });
    logger.debug('contact user.name+x@sub.example.co', { token: 's3cr3t' });

    expect(lines).toEqual([
      '2026-12-17T10:00:00.000Z [error] failed for [REDACTED_EMAIL] auth=Bearer [REDACTED]',
      '2026-12-17T10:00:00.000Z [info] token [REDACTED_JWT] key=[REDACTED]',
      '2026-12-17T10:00:00.000Z [debug] contact [REDACTED_EMAIL] token=[REDACTED]',
    ]);
    expect(lines.join('\n')).not.toContain('a@b.org');
    expect(lines.join('\n')).not.toContain('abc123');
  });

  it('omits undefined fields', () => {
    const lines: string[] = [];
    const logger = createLogger(
      (line) => {
        lines.push(line);
      },
      { level: 'info', clock },
    );

    logger.info('fields', { omitted: undefined, enabled: true, retries: 0 });

    expect(lines).toEqual(['2026-12-17T10:00:00.000Z [info] fields enabled=true retries=0']);
  });

  it('applies setLevel immediately', () => {
    const lines: string[] = [];
    const logger = createLogger(
      (line) => {
        lines.push(line);
      },
      { level: 'info', clock },
    );

    logger.debug('before');
    logger.setLevel('debug');
    logger.debug('after');
    logger.setLevel('off');
    logger.error('hidden');

    expect(lines).toEqual(['2026-12-17T10:00:00.000Z [debug] after']);
  });
});
