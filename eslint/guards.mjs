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
const nodeBuiltins = [...builtinModules, ...builtinModules.map((name) => `node:${name}`)];
const childProcess = ['child_process', 'node:child_process'];
const networkModules = ['http', 'node:http', 'https', 'node:https', 'net', 'node:net'];
const restrictedIo = [...childProcess, ...networkModules];

const layerPattern = (layer) => ({ regex: `(?:^|/)${layer}(?:/|$)` });
const extensionPattern = { regex: '(?:^|/)extension(?:\\.[cm]?[jt]s)?$' };
const infraPortsPatterns = [
  { regex: '(?:^|/)infra(?:$|/(?!ports(?:/|$)))' },
  { regex: '(?:^|/)infra/ports(?:/|$)', allowTypeImports: true },
];
const coreTypePattern = { ...layerPattern('core'), allowTypeImports: true };

const bannedSyntax = [
  {
    selector: 'Identifier[name=/^(?:exec|execSync|spawnSync|execFileSync)$/]',
    message: 'Use the asynchronous process runner with an argument array.',
  },
  {
    selector:
      'CallExpression[callee.computed=true][callee.property.value=/^(?:exec|execSync|spawnSync|execFileSync)$/]',
    message: 'Use the asynchronous process runner with an argument array.',
  },
  {
    selector: ":matches(Property[key.name='shell'], Property[key.value='shell'])[value.value=true]",
    message: 'Shell execution is forbidden; pass an argument array with shell: false.',
  },
  {
    selector:
      ':matches(AssignmentExpression[left.property.name=/^(?:innerHTML|outerHTML)$/], AssignmentExpression[left.property.value=/^(?:innerHTML|outerHTML)$/])',
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector:
      ":matches(CallExpression[callee.property.name='insertAdjacentHTML'], CallExpression[callee.property.value='insertAdjacentHTML'])",
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector:
      ":matches(CallExpression[callee.object.name='document'][callee.property.name='write'], CallExpression[callee.object.name='document'][callee.property.value='write'])",
    message: 'Build DOM with createElement and textContent.',
  },
  {
    selector:
      ":matches(CallExpression[callee.name='eval'], CallExpression[callee.object.name=/^(?:globalThis|window|self)$/][callee.property.name='eval'], CallExpression[callee.object.name=/^(?:globalThis|window|self)$/][callee.property.value='eval'])",
    message: 'Dynamic code evaluation is forbidden.',
  },
  {
    selector:
      ":matches(NewExpression[callee.name='Function'], NewExpression[callee.object.name=/^(?:globalThis|window|self)$/][callee.property.name='Function'], NewExpression[callee.object.name=/^(?:globalThis|window|self)$/][callee.property.value='Function'])",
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
  {
    selector:
      'TemplateElement[value.cooked=/\\.credentials\\.json|\\.kimi-code\\/credentials|find-generic-password|keytar/]',
    message: 'Credential path literals are forbidden outside infra/paths and tests.',
  },
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const restrictedModuleSyntax = (paths, patterns) => {
  const exactNames = paths.map(escapeRegExp);
  const alternatives = [
    ...(exactNames.length > 0 ? [`^(?:${exactNames.join('|')})$`] : []),
    ...patterns.map((pattern) => pattern.regex),
  ];
  const valuePattern = alternatives.join('|').replaceAll('/', '\\/');
  return [
    {
      selector: `:matches(CallExpression[callee.name='require'] > Literal, ImportExpression > Literal)[value=/${valuePattern}/]`,
      message: 'This module is restricted in this layer.',
    },
  ];
};

const importGuard = (files, paths, patterns = [], ignores = [], allowCredentials = false) => {
  const uniquePaths = [...new Set(paths)];
  return {
    files,
    ignores,
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { paths: uniquePaths, patterns }],
      'no-restricted-syntax': [
        'error',
        ...bannedSyntax,
        ...restrictedModuleSyntax(uniquePaths, patterns),
        ...(allowCredentials ? [] : credentialSyntax),
      ],
    },
  };
};

const testFilePattern = (file) => file.replace(/\/\*\*\/\*$/, '/**/*.test.ts');

const importGuardWithTests = (files, paths, patterns = [], ignores = []) => [
  importGuard(files, paths, patterns, [...ignores, '**/*.test.ts']),
  importGuard(files.map(testFilePattern), paths, patterns, ignores, true),
];

const networkGlobals = ['fetch', 'XMLHttpRequest', 'WebSocket'];

export const guardConfigs = [
  {
    languageOptions: {
      globals: { globalThis: 'readonly', window: 'readonly', self: 'readonly' },
    },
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
    files: ['src/**/*'],
    ignores: ['src/infra/loopback-http.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { globals: ['console', ...networkGlobals], checkGlobalObject: true },
      ],
    },
  },
  {
    files: ['scripts/**/*'],
    rules: {
      'no-restricted-globals': ['error', { globals: networkGlobals, checkGlobalObject: true }],
    },
  },
  {
    files: ['src/infra/loopback-http.ts'],
    rules: {
      'no-restricted-globals': ['error', { globals: ['console'], checkGlobalObject: true }],
    },
  },
  ...importGuardWithTests(
    ['src/core/**/*'],
    ['vscode', ...nodeBuiltins, ...restrictedIo],
    ['infra', 'providers', 'host', 'webview'].map(layerPattern),
  ),
  ...importGuardWithTests(
    ['src/providers/**/*'],
    ['vscode', 'fs', 'node:fs', 'fs/promises', 'node:fs/promises', ...restrictedIo],
    [...['host', 'webview'].map(layerPattern), ...infraPortsPatterns],
  ),
  importGuard(
    ['src/infra/**/*'],
    ['vscode', ...restrictedIo],
    ['providers', 'host', 'webview'].map(layerPattern),
    ['src/infra/process.ts', 'src/infra/loopback-http.ts', 'src/infra/paths.ts', '**/*.test.ts'],
  ),
  importGuard(
    ['src/infra/**/*.test.ts'],
    ['vscode', ...restrictedIo],
    ['providers', 'host', 'webview'].map(layerPattern),
    [],
    true,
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
  importGuard(
    ['src/infra/paths.ts'],
    ['vscode', ...restrictedIo],
    ['providers', 'host', 'webview'].map(layerPattern),
    [],
    true,
  ),
  ...importGuardWithTests(['src/host/**/*'], restrictedIo, [layerPattern('webview')]),
  ...importGuardWithTests(
    ['src/webview/**/*'],
    ['vscode', 'zod', ...nodeBuiltins],
    [...['infra', 'providers', 'host'].map(layerPattern), extensionPattern, coreTypePattern],
  ),
  ...importGuardWithTests(
    ['src/shared/**/*'],
    ['vscode', ...nodeBuiltins],
    [...['infra', 'providers', 'host'].map(layerPattern), extensionPattern, coreTypePattern],
  ),
  ...importGuardWithTests(sourceFiles, restrictedIo, [], layerFiles),
];
