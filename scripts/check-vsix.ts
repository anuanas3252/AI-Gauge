import { listFiles, PackageManager } from '@vscode/vsce';
import { vsixViolations } from './lib/vsix-allowlist';

const violations = vsixViolations(await listFiles({ packageManager: PackageManager.Npm }));
for (const violation of violations) {
  process.stdout.write(`${violation}\n`);
}
if (violations.length > 0) {
  process.exitCode = 1;
}
