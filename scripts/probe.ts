import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import { redact } from '../src/core/redact';
import { resolveBinary } from '../src/infra/binaries';
import { systemClock } from '../src/infra/clock';
import { createFileReader } from '../src/infra/fs';
import { createLogger } from '../src/infra/logger';
import { createPaths } from '../src/infra/paths';
import { createProcessRunner } from '../src/infra/process';
import { findFixtureLeaks } from './lib/fixture-leaks';
import { probeAgy, probeClaude } from './lib/probe-sources';
import type { ProbeResult } from './lib/probe-sources';
import { redactDeep } from './lib/redact-fixtures';

interface FixtureFile {
  readonly path: string;
  readonly text: string;
}

function jsonFixture(value: unknown): string {
  const text: unknown = JSON.stringify(value, null, 2);
  if (typeof text !== 'string') {
    throw new Error('Fixture is not JSON serializable');
  }
  return `${text}\n`;
}

async function saveFixtures(
  claudeJson: object | undefined,
  agyUsage: unknown,
  agyModels: string | undefined,
): Promise<FixtureFile[]> {
  const fixtures: FixtureFile[] = [];
  if (claudeJson !== undefined) {
    fixtures.push({
      path: 'test/fixtures/claude/claude-json.json',
      text: jsonFixture(claudeJson),
    });
  }
  if (agyUsage !== undefined) {
    fixtures.push({
      path: 'test/fixtures/agy/usage.json',
      text: jsonFixture(redactDeep(agyUsage)),
    });
  }
  if (agyModels !== undefined) {
    const redacted = redact(agyModels);
    fixtures.push({
      path: 'test/fixtures/agy/models.txt',
      text: redacted.endsWith('\n') ? redacted : `${redacted}\n`,
    });
  }

  for (const fixture of fixtures) {
    await mkdir(dirname(fixture.path), { recursive: true });
    await writeFile(fixture.path, fixture.text, 'utf8');
  }
  return fixtures;
}

function discardLogLine(): void {
  // The probe prints structured results only.
}

async function main(): Promise<void> {
  const paths = createPaths({
    home: homedir(),
    platform: process.platform,
    claudeConfigDir: process.env['CLAUDE_CONFIG_DIR'],
  });
  const files = createFileReader({
    isBanned: (path, roots) => paths.isBanned(path, roots),
    platform: process.platform,
    credentialRoots: paths.credentialRoots,
  });
  const logger = createLogger(discardLogLine, { level: 'off', clock: systemClock });
  const runner = createProcessRunner({ logger, platform: process.platform });

  try {
    const agyPath = await resolveBinary(
      'agy',
      {
        pathEnv: process.env['PATH'],
        platform: process.platform,
        fallbacks: paths.agyBinFallbacks,
      },
      (path) => files.isExecutable(path),
    );
    const deps = { paths, files, runner, agyPath };
    const [claude, agy] = await Promise.all([probeClaude(deps), probeAgy(deps)]);
    const results: readonly ProbeResult[] = [...claude.results, ...agy.results];
    const sourceWidth = Math.max(...results.map((result) => result.source.length));
    for (const result of results) {
      process.stdout.write(
        `${result.source.padEnd(sourceWidth)}  ${result.status.padEnd(4)}  ${result.detail}\n`,
      );
    }
    if (results.some((result) => result.status === 'fail')) {
      process.exitCode = 1;
    }

    if (process.argv.includes('--save-fixtures')) {
      const fixtures = await saveFixtures(claude.claudeJson, agy.agyUsage, agy.agyModels);
      let leaked = false;
      for (const fixture of fixtures) {
        for (const finding of findFixtureLeaks(fixture.text)) {
          process.stdout.write(`${fixture.path}:${String(finding.line)} ${finding.kind}\n`);
          leaked = true;
        }
      }
      if (leaked) {
        for (const fixture of fixtures) {
          await rm(fixture.path, { force: true });
        }
        process.exitCode = 1;
      }
    }
  } finally {
    await runner.killAll();
  }
}

await main();
