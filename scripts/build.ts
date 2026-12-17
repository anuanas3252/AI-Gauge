import { copyFile, mkdir, rm } from 'node:fs/promises';
import { build, context } from 'esbuild';
import type { BuildOptions } from 'esbuild';

const watch = process.argv.includes('--watch');
const mode = {
  minify: !watch,
  sourcemap: watch ? 'linked' : false,
} satisfies Pick<BuildOptions, 'minify' | 'sourcemap'>;

const extensionOptions: BuildOptions = {
  ...mode,
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
};

const webviewOptions: BuildOptions = {
  ...mode,
  entryPoints: ['src/webview/main.ts'],
  bundle: true,
  outfile: 'dist/webview.js',
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
};

const codiconSource = 'node_modules/@vscode/codicons/dist';
const codiconTarget = 'dist/codicons';
await rm('dist', { recursive: true, force: true });
await mkdir(codiconTarget, { recursive: true });
await Promise.all(
  ['codicon.css', 'codicon.ttf'].map((file) =>
    copyFile(`${codiconSource}/${file}`, `${codiconTarget}/${file}`),
  ),
);

if (watch) {
  const contexts = await Promise.all([context(extensionOptions), context(webviewOptions)]);
  await Promise.all(contexts.map((buildContext) => buildContext.watch()));
} else {
  await Promise.all([build(extensionOptions), build(webviewOptions)]);
}
