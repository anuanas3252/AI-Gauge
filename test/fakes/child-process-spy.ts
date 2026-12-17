import type * as childProcess from 'node:child_process';

export const spawnedChildren: childProcess.ChildProcess[] = [];

type ImportOriginal = () => Promise<typeof childProcess>;

export async function createChildProcessMock(importOriginal: ImportOriginal) {
  const actual = await importOriginal();
  return {
    ...actual,
    spawn: (...args: Parameters<typeof actual.spawn>) => {
      const child = actual.spawn(...args);
      spawnedChildren.push(child);
      return child;
    },
  };
}
