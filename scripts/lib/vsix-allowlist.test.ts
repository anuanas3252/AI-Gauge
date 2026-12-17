import { expect, it } from 'vitest';
import { vsixViolations } from './vsix-allowlist';

it('accepts the allowlisted files', () => {
  expect(
    vsixViolations([
      'package.json',
      'README.md',
      'CHANGELOG.md',
      'LICENSE',
      'dist/extension.cjs',
      'media/view.css',
    ]),
  ).toEqual([]);
});

it.each([
  'src/extension.ts',
  'dist/extension.cjs.map',
  '.env',
  'test/fixtures/agy/usage.json',
  'node_modules/zod/index.js',
])('flags %s', (file) => {
  expect(vsixViolations([file])).toEqual([file]);
});
