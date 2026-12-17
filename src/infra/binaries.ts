import { posix, win32 } from 'node:path';

export async function resolveBinary(
  name: string,
  opts: {
    setting?: string;
    pathEnv: string | undefined;
    platform: NodeJS.Platform;
    fallbacks: readonly string[];
  },
  isExecutable: (path: string) => Promise<boolean>,
): Promise<string | undefined> {
  if (opts.setting !== undefined) {
    return (await isExecutable(opts.setting)) ? opts.setting : undefined;
  }

  const pathApi = opts.platform === 'win32' ? win32 : posix;
  const fileName = opts.platform === 'win32' ? `${name}.exe` : name;
  const directories = (opts.pathEnv ?? '').split(opts.platform === 'win32' ? ';' : ':');
  for (const directory of directories) {
    if (directory === '') {
      continue;
    }
    const candidate = pathApi.join(directory, fileName);
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }

  for (const candidate of opts.fallbacks) {
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }
  return undefined;
}
