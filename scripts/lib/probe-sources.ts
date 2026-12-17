import { BannedPathError } from '../../src/infra/fs';
import type { Paths } from '../../src/infra/paths';
import type { FileReader, ProcessRunner, RunResult } from '../../src/infra/ports';
import { parseAgyModels } from '../../src/providers/agy/parse-models';
import { agyUsageSchema } from '../../src/providers/agy/schemas';
import { pickClaudeJson } from '../../src/providers/claude/pick';
import { claudeAccountSchema, claudeCacheSchema } from '../../src/providers/claude/schemas';
import { redactClaudeJson } from './redact-fixtures';

export interface ProbeResult {
  readonly source:
    'claude.account' | 'claude.cache' | 'claude.feed' | 'kimi' | 'agy.usage' | 'agy.models';
  readonly status: 'pass' | 'fail' | 'skip';
  readonly detail: string;
}

export interface ProbeDeps {
  readonly paths: Paths;
  readonly files: FileReader;
  readonly runner: ProcessRunner;
  readonly agyPath: string | undefined;
}

interface JsonParseResult {
  readonly value?: unknown;
  readonly ok: boolean;
}

const phaseSkips: readonly ProbeResult[] = [
  { source: 'claude.feed', status: 'skip', detail: 'schema arrives in Phase 3' },
  { source: 'kimi', status: 'skip', detail: 'arrives in Phase 4' },
];

function parseJson(text: string): JsonParseResult {
  try {
    const value: unknown = JSON.parse(text);
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}

function issueDetail(
  issues: readonly { readonly path: readonly PropertyKey[]; readonly code: string }[],
): string {
  const formatted = issues.map((issue) => {
    const path = issue.path.map((part) => String(part)).join('.');
    return `${path || '(root)'} (${issue.code})`;
  });
  return `issue paths: ${formatted.join(', ')}`;
}

function accountDetail(account: { readonly oauthAccount?: object }): string {
  const fields = Object.keys(account.oauthAccount ?? {});
  return `fields: ${fields.length > 0 ? fields.join(', ') : '0'}`;
}

function cacheDetail(cache: {
  readonly cachedUsageUtilization?: {
    readonly utilization: Readonly<Record<string, unknown>>;
  };
}): string {
  if (cache.cachedUsageUtilization === undefined) {
    return 'fields: cachedUsageUtilization(null)';
  }

  const fields: string[] = [];
  for (const [key, value] of Object.entries(cache.cachedUsageUtilization.utilization)) {
    if (Array.isArray(value)) {
      fields.push(`${key}[${String(value.length)}]`);
    } else {
      fields.push(`${key}${value === null ? '(null)' : ''}`);
    }
  }
  return `fields: ${fields.length > 0 ? fields.join(', ') : '0'}`;
}

function runFailure(result: RunResult): string | undefined {
  switch (result.kind) {
    case 'exited':
      return result.code === 0 ? undefined : 'non-zero exit';
    case 'timeout':
      return 'timeout';
    case 'aborted':
      return 'aborted';
    case 'too-much-output':
      return 'too much output';
    case 'spawn-error':
      return 'spawn error';
  }
}

async function runAgy(
  runner: ProcessRunner,
  agyPath: string,
  args: readonly string[],
): Promise<RunResult> {
  try {
    return await runner.run(agyPath, args, { timeoutMs: 20_000 });
  } catch {
    return { kind: 'spawn-error', message: 'process runner rejected' };
  }
}

export async function probeClaude(
  deps: ProbeDeps,
): Promise<{ results: readonly ProbeResult[]; claudeJson?: object }> {
  let installed: boolean;
  try {
    installed = await deps.files.exists(deps.paths.claudeDir);
  } catch (error) {
    const detail = error instanceof BannedPathError ? 'banned path' : 'existence check failed';
    return {
      results: [
        { source: 'claude.account', status: 'fail', detail },
        { source: 'claude.cache', status: 'fail', detail },
        ...phaseSkips,
      ],
    };
  }

  if (!installed) {
    return {
      results: [
        { source: 'claude.account', status: 'skip', detail: 'claudeDir missing' },
        { source: 'claude.cache', status: 'skip', detail: 'claudeDir missing' },
        ...phaseSkips,
      ],
    };
  }

  let text: string;
  try {
    text = await deps.files.readText(deps.paths.claudeJson);
  } catch (error) {
    const detail = error instanceof BannedPathError ? 'banned path' : 'read failed';
    return {
      results: [
        { source: 'claude.account', status: 'fail', detail },
        { source: 'claude.cache', status: 'fail', detail },
        ...phaseSkips,
      ],
    };
  }

  const parsedJson = parseJson(text);
  if (!parsedJson.ok) {
    return {
      results: [
        { source: 'claude.account', status: 'fail', detail: 'invalid JSON' },
        { source: 'claude.cache', status: 'fail', detail: 'invalid JSON' },
        ...phaseSkips,
      ],
    };
  }

  const picked = pickClaudeJson(parsedJson.value);
  const account = claudeAccountSchema.safeParse(picked);
  const cache = claudeCacheSchema.safeParse(picked);
  const results: ProbeResult[] = [
    account.success
      ? { source: 'claude.account', status: 'pass', detail: accountDetail(account.data) }
      : { source: 'claude.account', status: 'fail', detail: issueDetail(account.error.issues) },
    cache.success
      ? { source: 'claude.cache', status: 'pass', detail: cacheDetail(cache.data) }
      : { source: 'claude.cache', status: 'fail', detail: issueDetail(cache.error.issues) },
    ...phaseSkips,
  ];
  return { results, claudeJson: redactClaudeJson(picked) };
}

export async function probeAgy(
  deps: ProbeDeps,
): Promise<{ results: readonly ProbeResult[]; agyUsage?: unknown; agyModels?: string }> {
  if (deps.agyPath === undefined) {
    return {
      results: [
        { source: 'agy.usage', status: 'skip', detail: 'agy binary missing' },
        { source: 'agy.models', status: 'skip', detail: 'agy binary missing' },
      ],
    };
  }

  const usageRun = await runAgy(deps.runner, deps.agyPath, ['usage', '--json']);
  const usageFailure = runFailure(usageRun);
  let usageResult: ProbeResult;
  let agyUsage: unknown;
  if (usageFailure !== undefined) {
    usageResult = { source: 'agy.usage', status: 'fail', detail: usageFailure };
  } else if (usageRun.kind !== 'exited') {
    usageResult = { source: 'agy.usage', status: 'fail', detail: 'process error' };
  } else {
    const parsedJson = parseJson(usageRun.stdout);
    if (!parsedJson.ok) {
      usageResult = { source: 'agy.usage', status: 'fail', detail: 'invalid JSON' };
    } else {
      agyUsage = parsedJson.value;
      const usage = agyUsageSchema.safeParse(agyUsage);
      if (usage.success) {
        const groups = usage.data.command.data.groups;
        const buckets = groups.reduce((total, group) => total + group.buckets.length, 0);
        usageResult = {
          source: 'agy.usage',
          status: 'pass',
          detail: `groups: ${String(groups.length)}, buckets: ${String(buckets)}`,
        };
      } else {
        usageResult = {
          source: 'agy.usage',
          status: 'fail',
          detail: issueDetail(usage.error.issues),
        };
      }
    }
  }

  const modelsRun = await runAgy(deps.runner, deps.agyPath, ['models']);
  const modelsFailure = runFailure(modelsRun);
  let modelsResult: ProbeResult;
  let agyModels: string | undefined;
  if (modelsFailure !== undefined) {
    modelsResult = { source: 'agy.models', status: 'fail', detail: modelsFailure };
  } else if (modelsRun.kind !== 'exited') {
    modelsResult = { source: 'agy.models', status: 'fail', detail: 'process error' };
  } else {
    agyModels = modelsRun.stdout;
    modelsResult = {
      source: 'agy.models',
      status: 'pass',
      detail: `models: ${String(parseAgyModels(agyModels).length)}`,
    };
  }

  const results: ProbeResult[] = [usageResult, modelsResult];
  if (agyUsage !== undefined && agyModels !== undefined) {
    return { results, agyUsage, agyModels };
  }
  if (agyUsage !== undefined) {
    return { results, agyUsage };
  }
  if (agyModels !== undefined) {
    return { results, agyModels };
  }
  return { results };
}
