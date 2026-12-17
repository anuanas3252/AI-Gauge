import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChildProcessMock, spawnedChildren } from '../../test/fakes/child-process-spy';
import { createLogger } from './logger';
import type { Clock, ProcessRunner, RunOptions, RunResult } from './ports';
import { createProcessRunner } from './process';

vi.mock('node:child_process', (importOriginal) => createChildProcessMock(importOriginal));

const fakeCli = fileURLToPath(new URL('../../test/fakes/fake-cli.mjs', import.meta.url));
const clock: Clock = {
  now: () => new Date('2026-12-17T10:00:00.000Z'),
};

let lines: string[];
let runner: ProcessRunner;

function makeRunner(killGraceMs?: number): ProcessRunner {
  const logger = createLogger(
    (line) => {
      lines.push(line);
    },
    { level: 'info', clock },
  );
  return createProcessRunner({ logger, platform: process.platform, killGraceMs });
}

function runFake(args: readonly string[], opts?: Partial<RunOptions>): Promise<RunResult> {
  return runner.run(process.execPath, [fakeCli, ...args], { timeoutMs: 5_000, ...opts });
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitForPidFile(pidFile: string): Promise<number> {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    try {
      const pid = Number(await readFile(pidFile, 'utf8'));
      if (Number.isInteger(pid) && pid > 0) {
        return pid;
      }
    } catch {
      // The grandchild may not have written the file yet.
    }
    await delay(25);
  }
  throw new Error('Timed out waiting for the grandchild pid file');
}

async function waitForExit(pid: number): Promise<void> {
  const deadline = Date.now() + 2_000;
  while (isAlive(pid) && Date.now() < deadline) {
    await delay(25);
  }
  expect(isAlive(pid)).toBe(false);
}

beforeEach(() => {
  lines = [];
  spawnedChildren.length = 0;
  runner = makeRunner();
});

afterEach(async () => {
  await runner.killAll();
});

describe('createProcessRunner', () => {
  it('returns stdout, stderr and the exit code', async () => {
    await expect(runFake(['out', 'hello'])).resolves.toEqual({
      kind: 'exited',
      code: 0,
      signal: null,
      stdout: 'hello',
      stderr: '',
    });
    await expect(runFake(['err', 'problem'])).resolves.toEqual({
      kind: 'exited',
      code: 0,
      signal: null,
      stdout: '',
      stderr: 'problem',
    });
    await expect(runFake(['exit', '7'])).resolves.toMatchObject({ kind: 'exited', code: 7 });
  });

  it('passes arguments verbatim without a shell', async () => {
    const args = ['$(echo hi)', 'a b', '"q"'];

    const result = await runFake(['echo-args', ...args]);

    expect(result).toMatchObject({ kind: 'exited', stdout: JSON.stringify(args) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`binary=${basename(process.execPath)}`);
    expect(lines[0]).toContain('result=exited');
    expect(lines[0]).toMatch(/durationMs=\d+/);
    expect(lines.join('\n')).not.toContain(args[0] ?? '');
    expect(lines.join('\n')).not.toContain(JSON.stringify(args));
  });

  it('times out and kills the child', async () => {
    await expect(runFake(['hang'], { timeoutMs: 200 })).resolves.toEqual({ kind: 'timeout' });
    expect(runner.liveCount()).toBe(0);
  });

  it.runIf(process.platform !== 'win32')(
    'escalates to SIGKILL after the grace period',
    async () => {
      runner = makeRunner(100);

      await expect(runFake(['hang-ignore-term'], { timeoutMs: 200 })).resolves.toEqual({
        kind: 'timeout',
      });
      expect(runner.liveCount()).toBe(0);
    },
  );

  it.runIf(process.platform !== 'win32')(
    'preserves the timeout result and continues killing after a termination error',
    async () => {
      runner = makeRunner(100);
      const running = runFake(['hang-ignore-term'], { timeoutMs: 200 });
      const child = spawnedChildren[0];
      if (child === undefined) {
        throw new Error('The child process was not observed');
      }
      const pid = child.pid;
      if (pid === undefined) {
        throw new Error('The child process has no pid');
      }

      try {
        await delay(225);
        child.emit('error', new Error('Simulated kill failure'));

        await expect(running).resolves.toEqual({ kind: 'timeout' });
        expect(runner.liveCount()).toBe(0);
      } finally {
        if (isAlive(pid)) {
          process.kill(pid, 'SIGKILL');
        }
        await running;
        await waitForExit(pid);
      }
    },
  );

  it('kills the whole process tree', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'ai-gauge-process-'));
    const pidFile = join(tempDir, 'grandchild.pid');
    let grandchildPid: number | undefined;

    try {
      const running = runFake(['grandchild', pidFile], { timeoutMs: 10_000 });
      grandchildPid = await waitForPidFile(pidFile);
      await runner.killAll();
      await expect(running).resolves.toEqual({ kind: 'aborted' });
      await waitForExit(grandchildPid);
    } finally {
      await runner.killAll();
      if (grandchildPid !== undefined && isAlive(grandchildPid)) {
        process.kill(grandchildPid, 'SIGKILL');
        await waitForExit(grandchildPid);
      }
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('stops when the AbortSignal fires', async () => {
    const controller = new AbortController();
    const running = runFake(['hang'], { signal: controller.signal });

    controller.abort();

    await expect(running).resolves.toEqual({ kind: 'aborted' });
    expect(runner.liveCount()).toBe(0);
  });

  it('stops a child that floods output', async () => {
    await expect(runFake(['flood'], { maxOutputBytes: 1_024 })).resolves.toEqual({
      kind: 'too-much-output',
    });
    expect(runner.liveCount()).toBe(0);
  });

  it('reports spawn-error for a missing binary instead of rejecting', async () => {
    const result = await runner.run(join(tmpdir(), 'ai-gauge-missing-binary'), [], {
      timeoutMs: 200,
    });

    expect(result.kind).toBe('spawn-error');
    expect(runner.liveCount()).toBe(0);
  });

  it('killAll stops every live child', async () => {
    const first = runFake(['hang']);
    const second = runFake(['hang']);
    expect(runner.liveCount()).toBe(2);

    await runner.killAll();

    await expect(Promise.all([first, second])).resolves.toEqual([
      { kind: 'aborted' },
      { kind: 'aborted' },
    ]);
    expect(runner.liveCount()).toBe(0);
  });
});
