import { mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import type * as fsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BannedPathError, createFileReader, FileTooLargeError } from './fs';
import { createPaths } from './paths';
import type { Paths } from './paths';
import type { FileReader } from './ports';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>();
  return {
    ...actual,
    readFile: vi.fn(actual.readFile),
    realpath: vi.fn(actual.realpath),
    stat: vi.fn(actual.stat),
  };
});

const readFileMock = vi.mocked(readFile);
const realpathMock = vi.mocked(realpath);
const statMock = vi.mocked(stat);
let tempDir: string;

function readerBanning(bannedPath: string): FileReader {
  return createFileReader({
    isBanned: (candidate) => candidate === bannedPath,
    platform: process.platform,
    credentialRoots: {
      home: tempDir,
      defaultClaudeDir: join(tempDir, '.claude'),
    },
  });
}

function readerForPaths(paths: Paths): FileReader {
  return createFileReader({
    isBanned: (candidate, roots) => paths.isBanned(candidate, roots),
    platform: process.platform,
    credentialRoots: paths.credentialRoots,
  });
}

beforeEach(async () => {
  const createdDir = await mkdtemp(join(tmpdir(), 'ai-gauge-fs-'));
  tempDir = await realpath(createdDir);
  vi.clearAllMocks();
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe('createFileReader', () => {
  it('reads a text file', async () => {
    const filePath = join(tempDir, 'usage.json');
    await writeFile(filePath, '{"used":15}', 'utf8');

    await expect(readerBanning(join(tempDir, 'banned')).readText(filePath)).resolves.toBe(
      '{"used":15}',
    );
  });

  it('refuses a banned path without any fs call', async () => {
    const bannedPath = join(tempDir, '.credentials.json');
    const reader = readerBanning(bannedPath);

    await expect(reader.readText(bannedPath)).rejects.toBeInstanceOf(BannedPathError);
    expect(realpathMock).not.toHaveBeenCalled();
    expect(readFileMock).not.toHaveBeenCalled();
  });

  it.runIf(process.platform !== 'win32')(
    'refuses a symlink that resolves to a credential file',
    async () => {
      const credentialsPath = join(tempDir, '.credentials.json');
      const aliasPath = join(tempDir, 'alias.json');
      await writeFile(credentialsPath, 'secret', 'utf8');
      await symlink(credentialsPath, aliasPath);

      await expect(readerBanning(credentialsPath).readText(aliasPath)).rejects.toBeInstanceOf(
        BannedPathError,
      );
      expect(readFileMock).not.toHaveBeenCalled();
    },
  );

  it.runIf(process.platform !== 'win32')(
    'refuses Kimi credentials through a symlinked home and still reads ordinary files',
    async () => {
      const realHome = join(tempDir, 'real-home');
      const homeLink = join(tempDir, 'home-link');
      const credentialsPath = join(realHome, '.kimi-code', 'credentials', 'token.json');
      const ordinaryPath = join(realHome, '.kimi-code', 'config.toml');
      const aliasPath = join(tempDir, 'allowed-looking.json');
      await mkdir(join(realHome, '.kimi-code', 'credentials'), { recursive: true });
      await writeFile(credentialsPath, 'fixture', 'utf8');
      await writeFile(ordinaryPath, 'ordinary', 'utf8');
      await symlink(realHome, homeLink, 'dir');
      await symlink(credentialsPath, aliasPath);
      const reader = readerForPaths(createPaths({ home: homeLink, platform: process.platform }));

      await expect(reader.readText(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.exists(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.readText(join(homeLink, '.kimi-code', 'config.toml'))).resolves.toBe(
        'ordinary',
      );
      expect(readFileMock).toHaveBeenCalledExactlyOnceWith(ordinaryPath, {
        encoding: 'utf8',
        signal: undefined,
      });
      expect(statMock).not.toHaveBeenCalledWith(credentialsPath);
      expect(realpathMock).not.toHaveBeenCalledWith(credentialsPath);
      expect(realpathMock.mock.calls.filter(([path]) => path === homeLink)).toHaveLength(1);
    },
  );

  it.runIf(process.platform !== 'win32')(
    'refuses Claude credentials through a symlinked default config and still reads ordinary files',
    async () => {
      const home = join(tempDir, 'home');
      const realConfig = join(tempDir, 'real-config');
      const credentialsPath = join(realConfig, '.credentials.json');
      const ordinaryPath = join(realConfig, 'settings.json');
      const aliasPath = join(tempDir, 'allowed-looking.json');
      await mkdir(home, { recursive: true });
      await mkdir(realConfig, { recursive: true });
      await writeFile(credentialsPath, 'fixture', 'utf8');
      await writeFile(ordinaryPath, 'ordinary', 'utf8');
      await symlink(realConfig, join(home, '.claude'), 'dir');
      await symlink(credentialsPath, aliasPath);
      const reader = readerForPaths(createPaths({ home, platform: process.platform }));

      await expect(reader.readText(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.exists(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.readText(join(home, '.claude', 'settings.json'))).resolves.toBe(
        'ordinary',
      );
      expect(statMock).not.toHaveBeenCalledWith(credentialsPath);
      expect(realpathMock).not.toHaveBeenCalledWith(credentialsPath);
    },
  );

  it.runIf(process.platform !== 'win32')(
    'refuses Claude credentials through a symlinked custom config and still reads ordinary files',
    async () => {
      const home = join(tempDir, 'home');
      const realConfig = join(tempDir, 'real-config');
      const configLink = join(tempDir, 'config-link');
      const credentialsPath = join(realConfig, '.credentials.json');
      const ordinaryPath = join(realConfig, 'settings.json');
      const aliasPath = join(tempDir, 'allowed-looking.json');
      await mkdir(home, { recursive: true });
      await mkdir(realConfig, { recursive: true });
      await writeFile(credentialsPath, 'fixture', 'utf8');
      await writeFile(ordinaryPath, 'ordinary', 'utf8');
      await symlink(realConfig, configLink, 'dir');
      await symlink(credentialsPath, aliasPath);
      const reader = readerForPaths(
        createPaths({ home, platform: process.platform, claudeConfigDir: configLink }),
      );

      await expect(reader.readText(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.exists(aliasPath)).rejects.toBeInstanceOf(BannedPathError);
      await expect(reader.readText(join(configLink, 'settings.json'))).resolves.toBe('ordinary');
      expect(statMock).not.toHaveBeenCalledWith(credentialsPath);
      expect(realpathMock).not.toHaveBeenCalledWith(credentialsPath);
    },
  );

  it('rejects files over maxBytes with FileTooLargeError', async () => {
    const filePath = join(tempDir, 'large.txt');
    await writeFile(filePath, '12345', 'utf8');

    await expect(
      readerBanning(join(tempDir, 'banned')).readText(filePath, { maxBytes: 4 }),
    ).rejects.toBeInstanceOf(FileTooLargeError);
    expect(readFileMock).not.toHaveBeenCalled();
  });

  it('rejects when the signal is already aborted', async () => {
    const filePath = join(tempDir, 'usage.json');
    await writeFile(filePath, '{}', 'utf8');
    const controller = new AbortController();
    controller.abort();

    await expect(
      readerBanning(join(tempDir, 'banned')).readText(filePath, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(realpathMock).not.toHaveBeenCalled();
    expect(readFileMock).not.toHaveBeenCalled();
  });

  it('exists() is false for a missing file and throws for a banned one', async () => {
    const bannedPath = join(tempDir, '.credentials.json');
    const reader = readerBanning(bannedPath);

    await expect(reader.exists(join(tempDir, 'missing.json'))).resolves.toBe(false);
    await expect(reader.exists(bannedPath)).rejects.toBeInstanceOf(BannedPathError);
    await expect(reader.isExecutable(bannedPath)).rejects.toBeInstanceOf(BannedPathError);
  });
});
