import { posix, win32 } from 'node:path';

export interface PathEnv {
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly claudeConfigDir?: string;
}

export interface CredentialRoots {
  readonly home: string;
  readonly defaultClaudeDir: string;
  readonly claudeConfigDir?: string;
}

export interface Paths {
  readonly claudeDir: string;
  readonly claudeJson: string;
  readonly kimiBinFallback: string;
  readonly agyBinFallbacks: readonly string[];
  readonly credentialRoots: CredentialRoots;
  isBanned(path: string, roots?: CredentialRoots): boolean;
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
  const credentialRoots: CredentialRoots = {
    home: env.home,
    defaultClaudeDir: pathApi.join(env.home, '.claude'),
    ...(env.claudeConfigDir === undefined ? {} : { claudeConfigDir: env.claudeConfigDir }),
  };

  return {
    claudeDir,
    claudeJson,
    kimiBinFallback: pathApi.join(env.home, '.kimi-code', 'bin', 'kimi'),
    agyBinFallbacks,
    credentialRoots,
    isBanned: (candidate: string, roots = credentialRoots): boolean => {
      const normalized = normalize(candidate);
      const claudeCredentials = [
        pathApi.join(roots.defaultClaudeDir, '.credentials.json'),
        pathApi.join(roots.claudeConfigDir ?? roots.defaultClaudeDir, '.credentials.json'),
      ].map(normalize);
      if (claudeCredentials.includes(normalized)) {
        return true;
      }

      const kimiCredentials = normalize(pathApi.join(roots.home, '.kimi-code', 'credentials'));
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
