import { posix, win32 } from 'node:path';

export interface PathEnv {
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly claudeConfigDir?: string;
}

export interface Paths {
  readonly claudeDir: string;
  readonly claudeJson: string;
  readonly kimiBinFallback: string;
  readonly agyBinFallbacks: readonly string[];
  isBanned(path: string): boolean;
}

export function createPaths(env: PathEnv): Paths {
  const pathApi = env.platform === 'win32' ? win32 : posix;
  const ignoreCase = env.platform === 'darwin' || env.platform === 'win32';
  const claudeDir = env.claudeConfigDir ?? pathApi.join(env.home, '.claude');
  const claudeJson =
    env.claudeConfigDir === undefined
      ? pathApi.join(env.home, '.claude.json')
      : pathApi.join(env.claudeConfigDir, '.claude.json');
  const agyBinFallbacks = [pathApi.join(env.home, '.local', 'bin', 'agy')];
  if (env.platform === 'darwin') {
    agyBinFallbacks.push('/opt/homebrew/bin/agy');
  }

  const normalize = (candidate: string): string => {
    const resolved = pathApi.resolve(candidate);
    return ignoreCase ? resolved.toLowerCase() : resolved;
  };
  const claudeCredentials = [
    pathApi.join(env.home, '.claude', '.credentials.json'),
    pathApi.join(claudeDir, '.credentials.json'),
  ].map(normalize);
  const kimiCredentials = normalize(pathApi.join(env.home, '.kimi-code', 'credentials'));

  return {
    claudeDir,
    claudeJson,
    kimiBinFallback: pathApi.join(env.home, '.kimi-code', 'bin', 'kimi'),
    agyBinFallbacks,
    isBanned: (candidate: string): boolean => {
      const normalized = normalize(candidate);
      if (claudeCredentials.includes(normalized)) {
        return true;
      }

      const relative = pathApi.relative(kimiCredentials, normalized);
      return (
        relative === '' ||
        (relative !== '..' &&
          !relative.startsWith(`..${pathApi.sep}`) &&
          !pathApi.isAbsolute(relative))
      );
    },
  };
}
