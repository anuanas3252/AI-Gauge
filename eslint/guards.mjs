import { builtinModules } from 'node:module';
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments';
import vitest from '@vitest/eslint-plugin';
import tseslint from 'typescript-eslint';

const sourceFiles = ['src/**/*', 'scripts/**/*'];
const layerFiles = [
  'src/core/**/*',
  'src/providers/**/*',
  'src/infra/**/*',
  'src/host/**/*',
  'src/webview/**/*',
  'src/shared/**/*',
];
const credentialExemptions = ['src/infra/paths.ts', '**/*.test.ts'];
const nodeBuiltins = [...builtinModules, ...builtinModules.map((name) => `node:${name}`)];
const childProcess = ['child_process', 'node:child_process'];
const networkModules = ['http', 'node:http', 'https', 'node:https', 'net', 'node:net'];
const restrictedIo = [...childProcess, ...networkModules];

const layerPattern = (layer) => ({ regex: `(?:^|/)${layer}(?:/|$)` });
const infraPortsPatterns = [
  { regex: '(?:^|/)infra(?:$|/(?!ports(?:/|$)))' },
  { regex: '(?:^|/)infra/ports(?:/|$)', allowTypeImports: true },
];
const coreTypePattern = { ...layerPattern('core'), allowTypeImports: true };

const importGuard = (files, paths, patterns = [], ignores = []) => ({
  files,
  ignores,
  rules: {
    '@typescript-eslint/no-restricted-imports': ['error', { paths: [...new Set(paths)], patterns }],
  },
});

const bannedSyntax = [
  {
    selector: 'Identifier[name=/^(?:exec|execSync|spawnSync|execFileSync)$/]',
    message: 'Use the asynchronous process runner with an argument array.',
  },
  {
    selector: ":matches(Property[key.name='shell'], Property[key.value='shell'])[value.value=true]",
    message: 'Shell execution is forbidden; pass an argument array with shell: false.',
  },
  {
    selector: 'AssignmentExpression[left.property.name=/^(?:innerHTML|outerHTML)$/]',
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector: "CallExpression[callee.object.name='document'][callee.property.name='write']",
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector: "CallExpression[callee.name='eval']",
    message: 'Dynamic code evaluation is forbidden.',
  },
  {
    selector: "NewExpression[callee.name='Function']",
    message: 'Dynamic code evaluation is forbidden.',
  },
];

const credentialSyntax = [
  {
    selector:
      'Literal[value=/\\.credentials\\.json|\\.kimi-code\\/credentials|find-generic-password|keytar/]',
    message: 'Credential path literals are forbidden outside infra/paths and tests.',
  },
  {
    selector:
      'TemplateElement[value.raw=/\\.credentials\\.json|\\.kimi-code\\/credentials|find-generic-password|keytar/]',
    message: 'Credential path literals are forbidden outside infra/paths and tests.',
  },
];

export const guardConfigs = [
  {
    plugins: {
      '@eslint-community/eslint-comments': eslintComments,
      '@typescript-eslint': tseslint.plugin,
    },
    rules: { '@eslint-community/eslint-comments/require-description': 'error' },
  },
  {
    files: ['**/*.test.ts'],
    plugins: { vitest },
    rules: {
      'vitest/no-focused-tests': 'error',
      'vitest/no-disabled-tests': 'error',
    },
  },
  {
    files: ['src/**/*'],
    rules: {
      'no-console': 'error',
      'no-restricted-exports': [
        'error',
        { restrictDefaultExports: { direct: true, named: true, defaultFrom: true } },
      ],
    },
  },
  {
    files: sourceFiles,
    ignores: credentialExemptions,
    rules: { 'no-restricted-syntax': ['error', ...bannedSyntax, ...credentialSyntax] },
  },
  {
    files: ['src/infra/paths.ts', 'src/**/*.test.ts', 'scripts/**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', ...bannedSyntax] },
  },
  {
    files: sourceFiles,
    ignores: ['src/infra/loopback-http.ts'],
    rules: { 'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest', 'WebSocket'] },
  },
  importGuard(
    ['src/core/**/*'],
    ['vscode', ...nodeBuiltins, ...restrictedIo],
    ['infra', 'providers', 'host', 'webview'].map(layerPattern),
  ),
  importGuard(
    ['src/providers/**/*'],
    ['vscode', 'fs', 'node:fs', 'fs/promises', 'node:fs/promises', ...restrictedIo],
    [...['host', 'webview'].map(layerPattern), ...infraPortsPatterns],
  ),
  importGuard(
    ['src/infra/**/*'],
    ['vscode', ...restrictedIo],
    ['providers', 'host', 'webview'].map(layerPattern),
    ['src/infra/process.ts', 'src/infra/loopback-http.ts'],
  ),
  importGuard(
    ['src/infra/process.ts'],
    ['vscode', ...networkModules],
    ['providers', 'host', 'webview'].map(layerPattern),
  ),
  importGuard(
    ['src/infra/loopback-http.ts'],
    ['vscode', ...childProcess],
    ['providers', 'host', 'webview'].map(layerPattern),
  ),
  importGuard(['src/host/**/*'], restrictedIo, [layerPattern('webview')]),
  importGuard(
    ['src/webview/**/*'],
    ['vscode', 'zod', ...nodeBuiltins],
    [...['infra', 'providers', 'host', 'extension'].map(layerPattern), coreTypePattern],
  ),
  importGuard(
    ['src/shared/**/*'],
    ['vscode', ...nodeBuiltins],
    [...['infra', 'providers', 'host', 'extension'].map(layerPattern), coreTypePattern],
  ),
  importGuard(sourceFiles, restrictedIo, [], layerFiles),
];
