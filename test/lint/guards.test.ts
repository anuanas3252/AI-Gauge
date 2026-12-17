import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { expect, it } from 'vitest';
import { guardConfigs } from '../../eslint/guards.mjs';

async function lint(filePath: string, code: string): Promise<(string | null)[]> {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
      ...guardConfigs,
    ],
  });
  const results = await eslint.lintText(code, { filePath });
  return results.flatMap((result) => result.messages.map((message) => message.ruleId));
}

it.each([
  ['src/core/a.ts', "import * as vscode from 'vscode';"],
  ['src/core/a.ts', "import { readFile } from 'node:fs/promises';"],
  ['src/core/a.ts', "import { createFileReader } from '../infra/fs';"],
  ['src/providers/agy/a.ts', "import { spawn } from 'node:child_process';"],
  ['src/infra/a.ts', "import * as vscode from 'vscode';"],
  ['src/host/a.ts', "import { renderView } from '../webview/render';"],
  ['src/host/a.ts', "import { spawn } from 'node:child_process';"],
  ['src/webview/a.ts', "import { severityOf } from '../core/severity';"],
  ['src/shared/a.ts', "import { createFileReader } from '../infra/fs';"],
])('rejects a cross-layer import in %s', async (file, code) => {
  expect(await lint(file, code)).toContain('@typescript-eslint/no-restricted-imports');
});

it.each([
  ['src/infra/process.ts', "import { spawnSync } from 'node:child_process';"],
  ['src/infra/process.ts', "spawn('a', [], { shell: true });"],
  ['src/webview/a.ts', 'el.innerHTML = x;'],
  ['src/webview/a.ts', "el.insertAdjacentHTML('beforeend', x);"],
  ['src/host/a.ts', "void fetch('https://example.com');"],
  ['src/host/a.ts', "const p = '/home/u/.claude/.credentials.json';"],
  ['scripts/probe.ts', "const p = '.kimi-code/credentials';"],
  ['src/core/a.ts', "console.log('x');"],
  ['src/core/a.ts', 'export default 1;'],
  ['src/core/a.test.ts', "it.only('x', () => {});"],
])('rejects a banned pattern in %s', async (file, code) => {
  expect((await lint(file, code)).length).toBeGreaterThan(0);
});

it.each([
  ['src/webview/a.ts', "import type { CardState } from '../core/types';"],
  ['src/shared/a.ts', "import type { CardState } from '../core/types';"],
  ['src/infra/process.ts', "import { spawn } from 'node:child_process';"],
  ['src/infra/paths.ts', "const p = '.credentials.json';"],
  ['src/infra/paths.test.ts', "const p = '.credentials.json';"],
  ['src/providers/agy/a.ts', "import type { ProcessRunner } from '../../infra/ports';"],
  ['test/fakes/cli.ts', "import { spawn } from 'node:child_process';"],
])('allows %s', async (file, code) => {
  expect(await lint(file, code)).toEqual([]);
});
