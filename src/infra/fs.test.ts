import { mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import type * as fsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BannedPathError, createFileReader, FileTooLargeError } from './fs';
import type { FileReader } from './ports';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof fsPromises>();
  return {
    ...actual,
    readFile: vi.fn(actual.readFile),
    realpath: vi.fn(actual.realpath),
  };
});

const readFileMock = vi.mocked(readFile);
const realpathMock = vi.mocked(realpath);
let tempDir: string;

function readerBanning(bannedPath: string): FileReader {
  return createFileReader({
    isBanned: (candidate) => candidate === bannedPath,
    platform: process.platform,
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
