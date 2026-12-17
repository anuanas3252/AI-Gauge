import { rm } from 'node:fs/promises';
import { build } from 'esbuild';

await rm('out/integration', { recursive: true, force: true });
await build({
  entryPoints: ['test/integration/*.test.ts'],
  bundle: true,
  outdir: 'out/integration',
  outExtension: { '.js': '.cjs' },
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode', 'mocha'],
});
