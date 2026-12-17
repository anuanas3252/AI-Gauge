import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['test/integration/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        'src/extension.ts',
        'src/host/view-provider.ts',
        'src/host/status-bar.ts',
        'src/host/commands.ts',
        'src/webview/main.ts',
      ],
      thresholds: {
        lines: 80,
        branches: 75,
        'src/core/**': { lines: 90, branches: 90 },
      },
    },
  },
});
