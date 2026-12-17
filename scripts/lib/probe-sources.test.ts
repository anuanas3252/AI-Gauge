import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFileReader } from '../../src/infra/fs';
import { createPaths } from '../../src/infra/paths';
import type { FileReader, ProcessRunner, RunResult } from '../../src/infra/ports';
import type { Paths } from '../../src/infra/paths';
import { probeAgy, probeClaude } from './probe-sources';
import type { ProbeDeps } from './probe-sources';

let tempHome: string;
let paths: Paths;
let files: FileReader;
let claudeFixture: string;
let agyUsageFixture: string;
let agyModelsFixture: string;

function createRunner() {
  const run = vi.fn<ProcessRunner['run']>();
  const runner: ProcessRunner = {
    run,
    killAll: () => Promise.resolve(),
    liveCount: () => 0,
  };
  return { run, runner };
}

function exited(stdout: string, code = 0): RunResult {
  return { kind: 'exited', code, signal: null, stdout, stderr: '' };
}

function deps(runner: ProcessRunner, agyPath: string | undefined): ProbeDeps {
  return { paths, files, runner, agyPath };
}

beforeEach(async () => {
  const createdHome = await mkdtemp(join(tmpdir(), 'ai-gauge-probe-'));
  tempHome = await realpath(createdHome);
  paths = createPaths({ home: tempHome, platform: process.platform });
  files = createFileReader({
    isBanned: (path, roots) => paths.isBanned(path, roots),
    platform: process.platform,
    credentialRoots: paths.credentialRoots,
  });
  [claudeFixture, agyUsageFixture, agyModelsFixture] = await Promise.all([
    readFile('test/fixtures/claude/claude-json.handwritten.json', 'utf8'),
    readFile('test/fixtures/agy/usage.handwritten.json', 'utf8'),
    readFile('test/fixtures/agy/models.handwritten.txt', 'utf8'),
  ]);
});

afterEach(async () => {
  await rm(tempHome, { recursive: true, force: true });
});

describe('probeClaude', () => {
  it('passes claude.account and claude.cache on the handwritten fixture', async () => {
    await mkdir(paths.claudeDir);
    await writeFile(paths.claudeJson, claudeFixture, 'utf8');
    const { runner } = createRunner();

    const result = await probeClaude(deps(runner, undefined));

    expect(result.results).toContainEqual({
      source: 'claude.account',
      status: 'pass',
      detail:
        'fields: planDisplayName, organizationType, organizationRateLimitTier, billingType, hasExtraUsageEnabled, displayName, emailAddress, organizationName',
    });
    expect(result.results).toContainEqual({
      source: 'claude.cache',
      status: 'pass',
      detail:
        'fields: five_hour(null), seven_day, seven_day_opus(null), seven_day_sonnet(null), limits[2], meter, extra_usage, spend',
    });
    expect(result.claudeJson).toBeDefined();
  });

  it('skips claude when ~/.claude is missing', async () => {
    const { runner, run } = createRunner();

    const result = await probeClaude(deps(runner, undefined));

    expect(result.results).toContainEqual({
      source: 'claude.account',
      status: 'skip',
      detail: 'claudeDir missing',
    });
    expect(result.results).toContainEqual({
      source: 'claude.cache',
      status: 'skip',
      detail: 'claudeDir missing',
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('reports zod issue paths without values when the cache is malformed', async () => {
    await mkdir(paths.claudeDir);
    await writeFile(
      paths.claudeJson,
      JSON.stringify({
        oauthAccount: { displayName: 'Test User' },
        cachedUsageUtilization: { fetchedAtMs: 'LEAKME', utilization: {} },
      }),
      'utf8',
    );
    const { runner } = createRunner();

    const result = await probeClaude(deps(runner, undefined));
    const cache = result.results.find((item) => item.source === 'claude.cache');

    expect(cache?.status).toBe('fail');
    expect(cache?.detail).toContain('cachedUsageUtilization.fetchedAtMs');
    expect(cache?.detail).toContain('invalid_type');
    expect(cache?.detail).not.toContain('LEAKME');
  });

  it('never reads the credentials file', async () => {
    await mkdir(paths.claudeDir);
    const credentialsPath = join(paths.claudeDir, '.credentials.json');
    await writeFile(credentialsPath, 'SECRET', 'utf8');
    await writeFile(paths.claudeJson, claudeFixture, 'utf8');
    const readText = vi.spyOn(files, 'readText');
    const { runner } = createRunner();

    const result = await probeClaude(deps(runner, undefined));

    expect(readText).toHaveBeenCalledTimes(1);
    expect(readText).toHaveBeenCalledWith(paths.claudeJson);
    expect(readText.mock.calls.flat()).not.toContain(credentialsPath);
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });

  it('skips claude.feed and kimi with their phase notes', async () => {
    const { runner } = createRunner();

    const result = await probeClaude(deps(runner, undefined));

    expect(result.results).toContainEqual({
      source: 'claude.feed',
      status: 'skip',
      detail: 'schema arrives in Phase 3',
    });
    expect(result.results).toContainEqual({
      source: 'kimi',
      status: 'skip',
      detail: 'arrives in Phase 4',
    });
  });
});

describe('probeAgy', () => {
  it('fails agy.usage on a non-zero exit, a timeout and malformed JSON', async () => {
    const outcomes: readonly RunResult[] = [
      exited('LEAKME', 1),
      { kind: 'timeout' },
      exited('LEAKME'),
    ];
    const details: string[] = [];

    for (const outcome of outcomes) {
      const { runner, run } = createRunner();
      run.mockImplementation((_file, args) =>
        Promise.resolve(args[0] === 'usage' ? outcome : exited(agyModelsFixture)),
      );
      const result = await probeAgy(deps(runner, join(tempHome, 'agy')));
      const usage = result.results.find((item) => item.source === 'agy.usage');

      expect(usage?.status).toBe('fail');
      expect(usage?.detail).not.toContain('LEAKME');
      if (usage !== undefined) {
        details.push(usage.detail);
      }
    }

    expect(details).toEqual(['non-zero exit', 'timeout', 'invalid JSON']);
  });

  it('counts agy models while ignoring noise lines', async () => {
    const { runner, run } = createRunner();
    const agyPath = join(tempHome, 'agy');
    run.mockImplementation((_file, args) =>
      Promise.resolve(args[0] === 'usage' ? exited(agyUsageFixture) : exited(agyModelsFixture)),
    );

    const result = await probeAgy(deps(runner, agyPath));

    expect(result.results).toContainEqual({
      source: 'agy.usage',
      status: 'pass',
      detail: 'groups: 2, buckets: 3',
    });
    expect(result.results).toContainEqual({
      source: 'agy.models',
      status: 'pass',
      detail: 'models: 4',
    });
    expect(result.agyUsage).toBeDefined();
    expect(result.agyModels).toBe(agyModelsFixture);
    expect(run).toHaveBeenCalledWith(agyPath, ['usage', '--json'], { timeoutMs: 20_000 });
    expect(run).toHaveBeenCalledWith(agyPath, ['models'], { timeoutMs: 20_000 });
  });

  it('skips both agy sources when the binary is unresolved', async () => {
    const { runner, run } = createRunner();

    const result = await probeAgy(deps(runner, undefined));

    expect(result.results).toEqual([
      { source: 'agy.usage', status: 'skip', detail: 'agy binary missing' },
      { source: 'agy.models', status: 'skip', detail: 'agy binary missing' },
    ]);
    expect(run).not.toHaveBeenCalled();
  });
});
