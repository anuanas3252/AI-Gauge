import { expect, it } from 'vitest';
import { totalBundleBytes } from './size-budget';

it('ignores sourcemaps when totalling dist/', () => {
  expect(
    totalBundleBytes([
      { path: 'dist/extension.cjs', size: 1000 },
      { path: 'dist/extension.cjs.map', size: 5000 },
    ]),
  ).toBe(1000);
});
