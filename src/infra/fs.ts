import { constants } from 'node:fs';
import { access, readFile, realpath, stat } from 'node:fs/promises';
import type { CredentialRoots } from './paths';
import type { FileReader } from './ports';

const defaultMaxBytes = 32 * 1024 * 1024;

export class BannedPathError extends Error {
  constructor(path: string) {
    super(`Refusing to access banned path: ${path}`);
    this.name = 'BannedPathError';
  }
}

export class FileTooLargeError extends Error {
  constructor(path: string, maxBytes: number) {
    super(`File exceeds ${String(maxBytes)} byte limit: ${path}`);
    this.name = 'FileTooLargeError';
  }
}

function assertAllowed(path: string, isBanned: (path: string) => boolean): void {
  if (isBanned(path)) {
    throw new BannedPathError(path);
  }
}

function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

function isMissing(error: unknown): boolean {
  return hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR');
}

type IsBanned = (path: string, roots?: CredentialRoots) => boolean;

async function canonicalizeRoot(path: string, isBanned: IsBanned): Promise<string> {
  assertAllowed(path, isBanned);
  try {
    const resolved = await realpath(path);
    assertAllowed(resolved, isBanned);
    return resolved;
  } catch (error) {
    if (isMissing(error)) {
      return path;
    }
    throw error;
  }
}

async function canonicalizeRoots(
  roots: CredentialRoots,
  isBanned: IsBanned,
): Promise<CredentialRoots> {
  const configuredRoot = roots.claudeConfigDir;
  const [home, defaultClaudeDir, claudeConfigDir] = await Promise.all([
    canonicalizeRoot(roots.home, isBanned),
    canonicalizeRoot(roots.defaultClaudeDir, isBanned),
    configuredRoot === undefined
      ? Promise.resolve(undefined)
      : canonicalizeRoot(configuredRoot, isBanned),
  ]);
  return {
    home,
    defaultClaudeDir,
    ...(claudeConfigDir === undefined ? {} : { claudeConfigDir }),
  };
}

async function resolveAllowedPath(
  path: string,
  isBanned: IsBanned,
  getCanonicalRoots: () => Promise<CredentialRoots>,
  signal?: AbortSignal,
): Promise<string> {
  assertAllowed(path, isBanned);
  signal?.throwIfAborted();
  const resolved = await realpath(path);
  assertAllowed(resolved, isBanned);
  signal?.throwIfAborted();
  const roots = await getCanonicalRoots();
  assertAllowed(resolved, (candidate) => isBanned(candidate, roots));
  signal?.throwIfAborted();
  return resolved;
}

export function createFileReader(deps: {
  isBanned: IsBanned;
  platform: NodeJS.Platform;
  credentialRoots: CredentialRoots;
}): FileReader {
  let canonicalRoots: Promise<CredentialRoots> | undefined;
  const getCanonicalRoots = (): Promise<CredentialRoots> => {
    canonicalRoots ??= canonicalizeRoots(deps.credentialRoots, deps.isBanned);
    return canonicalRoots;
  };

  return {
    readText: async (path, opts) => {
      const maxBytes = opts?.maxBytes ?? defaultMaxBytes;
      const resolved = await resolveAllowedPath(
        path,
        deps.isBanned,
        getCanonicalRoots,
        opts?.signal,
      );
      const details = await stat(resolved);
      if (details.size > maxBytes) {
        throw new FileTooLargeError(path, maxBytes);
      }
      return await readFile(resolved, { encoding: 'utf8', signal: opts?.signal });
    },
    exists: async (path) => {
      try {
        await resolveAllowedPath(path, deps.isBanned, getCanonicalRoots);
        return true;
      } catch (error) {
        if (isMissing(error)) {
          return false;
        }
        throw error;
      }
    },
    isExecutable: async (path) => {
      let resolved: string;
      try {
        resolved = await resolveAllowedPath(path, deps.isBanned, getCanonicalRoots);
      } catch (error) {
        if (isMissing(error)) {
          return false;
        }
        throw error;
      }

      try {
        await access(resolved, deps.platform === 'win32' ? constants.F_OK : constants.X_OK);
        return true;
      } catch {
        return false;
      }
    },
  };
}
