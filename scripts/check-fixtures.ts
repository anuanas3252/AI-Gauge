import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { findFixtureLeaks } from './lib/fixture-leaks';

async function fixtureFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry): Promise<string[]> => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return await fixtureFiles(path);
      }
      return [path];
    }),
  );
  return nestedFiles.flat();
}

let findingsCount = 0;
for (const path of await fixtureFiles('test/fixtures')) {
  const text = await readFile(path, 'utf8');
  for (const finding of findFixtureLeaks(text)) {
    process.stdout.write(`${path}:${String(finding.line)} ${finding.kind}\n`);
    findingsCount += 1;
  }
}
if (findingsCount > 0) {
  process.exitCode = 1;
}
