import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { basename } from 'node:path';
import type { Logger, ProcessRunner, RunOptions, RunResult } from './ports';

const defaultMaxOutputBytes = 1_048_576;
const defaultKillGraceMs = 2_000;

interface LiveProcess {
  readonly completion: Promise<RunResult>;
  readonly stop: (result: RunResult) => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createProcessRunner(deps: {
  logger: Logger;
  platform: NodeJS.Platform;
  killGraceMs?: number;
}): ProcessRunner {
  const liveProcesses = new Map<ChildProcess, LiveProcess>();
  const killGraceMs = deps.killGraceMs ?? defaultKillGraceMs;

  function logResult(file: string, startedAt: number, result: RunResult): void {
    deps.logger.info('Process finished', {
      binary: basename(file),
      result: result.kind,
      durationMs: Date.now() - startedAt,
    });
  }

  function sendPosixSignal(child: ChildProcess, signal: NodeJS.Signals): void {
    try {
      if (child.pid === undefined) {
        child.kill(signal);
      } else {
        process.kill(-child.pid, signal);
      }
    } catch {
      child.kill(signal);
    }
  }

  function killOnWindows(child: ChildProcess): void {
    if (child.pid === undefined) {
      child.kill('SIGKILL');
      return;
    }

    const taskkill = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
    });
    taskkill.once('error', () => {
      child.kill('SIGKILL');
    });
  }

  function run(file: string, args: readonly string[], opts: RunOptions): Promise<RunResult> {
    const startedAt = Date.now();
    if (opts.signal?.aborted === true) {
      const result: RunResult = { kind: 'aborted' };
      logResult(file, startedAt, result);
      return Promise.resolve(result);
    }

    let child: ChildProcess;
    try {
      child = spawn(file, args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: deps.platform !== 'win32',
        env: opts.env,
      });
    } catch (error) {
      const result: RunResult = { kind: 'spawn-error', message: errorMessage(error) };
      logResult(file, startedAt, result);
      return Promise.resolve(result);
    }

    let stop: (result: RunResult) => void = () => undefined;
    const completion = new Promise<RunResult>((resolve) => {
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      const maxOutputBytes = opts.maxOutputBytes ?? defaultMaxOutputBytes;
      let outputBytes = 0;
      let outcome: RunResult | undefined;
      let settled = false;
      let terminating = false;
      let escalation: NodeJS.Timeout | undefined;

      function finish(result: RunResult): void {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timeout);
        if (escalation !== undefined) {
          clearTimeout(escalation);
        }
        if (opts.signal !== undefined) {
          opts.signal.removeEventListener('abort', onAbort);
        }
        liveProcesses.delete(child);
        logResult(file, startedAt, result);
        resolve(result);
      }

      function terminate(): void {
        if (terminating || settled) {
          return;
        }
        terminating = true;
        if (deps.platform === 'win32') {
          killOnWindows(child);
        } else {
          sendPosixSignal(child, 'SIGTERM');
        }
        escalation = setTimeout(() => {
          if (!settled) {
            if (deps.platform === 'win32') {
              killOnWindows(child);
            } else {
              sendPosixSignal(child, 'SIGKILL');
            }
          }
        }, killGraceMs);
        escalation.unref();
      }

      stop = (result) => {
        if (settled || outcome !== undefined) {
          return;
        }
        outcome = result;
        terminate();
      };

      function onAbort(): void {
        stop({ kind: 'aborted' });
      }

      function onOutput(chunks: Buffer[], chunk: Buffer): void {
        if (settled || outcome !== undefined) {
          return;
        }
        chunks.push(chunk);
        outputBytes += chunk.length;
        if (outputBytes > maxOutputBytes) {
          stdoutChunks.length = 0;
          stderrChunks.length = 0;
          stop({ kind: 'too-much-output' });
        }
      }

      child.stdout?.on('data', (chunk: Buffer) => {
        onOutput(stdoutChunks, chunk);
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        onOutput(stderrChunks, chunk);
      });
      child.once('error', (error) => {
        if (outcome === undefined) {
          finish({ kind: 'spawn-error', message: errorMessage(error) });
        }
      });
      child.once('close', (code, signal) => {
        finish(
          outcome ?? {
            kind: 'exited',
            code,
            signal,
            stdout: Buffer.concat(stdoutChunks).toString('utf8'),
            stderr: Buffer.concat(stderrChunks).toString('utf8'),
          },
        );
      });

      if (opts.signal !== undefined) {
        opts.signal.addEventListener('abort', onAbort, { once: true });
      }
      const timeout = setTimeout(() => {
        stop({ kind: 'timeout' });
      }, opts.timeoutMs);
      timeout.unref();
    });

    liveProcesses.set(child, { completion, stop });
    return completion;
  }

  async function killAll(): Promise<void> {
    const processes = [...liveProcesses.values()];
    for (const live of processes) {
      live.stop({ kind: 'aborted' });
    }
    await Promise.all(processes.map((live) => live.completion));
  }

  return {
    run,
    killAll,
    liveCount: () => liveProcesses.size,
  };
}
