import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { BUNDLE_BUDGET_BYTES, totalBundleBytes } from './lib/size-budget';

interface BundleFile {
  path: string;
  size: number;
}

async function walk(directory: string): Promise<BundleFile[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry): Promise<BundleFile[]> => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return walk(path);
      }
      const details = await stat(path);
      return [{ path, size: details.size }];
    }),
  );
  return nestedFiles.flat();
}

try {
  const files = await walk('dist');
  const total = totalBundleBytes(files);
  process.stdout.write(
    `dist/ total: ${String(total)} bytes (budget ${String(BUNDLE_BUDGET_BYTES)})\n`,
  );
  if (total > BUNDLE_BUDGET_BYTES) {
    process.exitCode = 1;
  }
} catch (error: unknown) {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
    process.stderr.write('dist/ is missing\n');
    process.exitCode = 1;
  } else {
    throw error;
  }
}
