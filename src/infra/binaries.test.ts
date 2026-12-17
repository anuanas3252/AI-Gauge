import { describe, expect, it } from 'vitest';
import { resolveBinary } from './binaries';

function executableFake(executables: ReadonlySet<string>, checked: string[]) {
  return (candidate: string): Promise<boolean> => {
    checked.push(candidate);
    return Promise.resolve(executables.has(candidate));
  };
}

describe('resolveBinary', () => {
  it('uses the setting alone when it is set', async () => {
    const checked: string[] = [];

    await expect(
      resolveBinary(
        'kimi',
        {
          setting: '/configured/kimi',
          pathEnv: '/path/bin',
          platform: 'linux',
          fallbacks: ['/fallback/kimi'],
        },
        executableFake(new Set(['/path/bin/kimi', '/fallback/kimi']), checked),
      ),
    ).resolves.toBeUndefined();
    expect(checked).toEqual(['/configured/kimi']);
  });

  it('searches PATH in order and skips empty entries', async () => {
    const checked: string[] = [];

    await expect(
      resolveBinary(
        'kimi',
        {
          pathEnv: '/first::/second',
          platform: 'linux',
          fallbacks: [],
        },
        executableFake(new Set(['/second/kimi']), checked),
      ),
    ).resolves.toBe('/second/kimi');
    expect(checked).toEqual(['/first/kimi', '/second/kimi']);
  });

  it('falls back to the fallback paths last', async () => {
    const checked: string[] = [];

    await expect(
      resolveBinary(
        'kimi',
        {
          pathEnv: '/path/bin',
          platform: 'linux',
          fallbacks: ['/first/kimi', '/second/kimi'],
        },
        executableFake(new Set(['/second/kimi']), checked),
      ),
    ).resolves.toBe('/second/kimi');
    expect(checked).toEqual(['/path/bin/kimi', '/first/kimi', '/second/kimi']);
  });

  it('uses ; and appends .exe on win32', async () => {
    const checked: string[] = [];

    await expect(
      resolveBinary(
        'agy',
        {
          pathEnv: 'C:\\first;;D:\\second',
          platform: 'win32',
          fallbacks: [],
        },
        executableFake(new Set(['D:\\second\\agy.exe']), checked),
      ),
    ).resolves.toBe('D:\\second\\agy.exe');
    expect(checked).toEqual(['C:\\first\\agy.exe', 'D:\\second\\agy.exe']);
  });
});
