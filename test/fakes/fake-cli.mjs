import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [mode, ...args] = process.argv.slice(2);

function stayAlive() {
  setInterval(() => {
    process.uptime();
  }, 1_000);
}

switch (mode) {
  case 'echo-args':
    process.stdout.write(JSON.stringify(args));
    break;
  case 'out':
    process.stdout.write(args[0] ?? '');
    break;
  case 'err':
    process.stderr.write(args[0] ?? '');
    break;
  case 'exit':
    process.exitCode = Number(args[0] ?? 0);
    break;
  case 'hang':
    stayAlive();
    break;
  case 'hang-ignore-term':
    process.on('SIGTERM', () => undefined);
    stayAlive();
    break;
  case 'flood':
    setInterval(() => {
      process.stdout.write('x'.repeat(65_536));
    }, 1);
    break;
  case 'grandchild': {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'hang'], {
      stdio: 'ignore',
    });
    if (child.pid === undefined) {
      process.exitCode = 1;
      break;
    }
    await writeFile(args[0] ?? '', String(child.pid), 'utf8');
    stayAlive();
    break;
  }
  default:
    process.exitCode = 2;
}
