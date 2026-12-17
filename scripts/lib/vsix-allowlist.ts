const ALLOWED_ROOT_FILES = new Set(['package.json', 'README.md', 'CHANGELOG.md', 'LICENSE']);
const ALLOWED_DIRECTORY_PREFIXES = ['dist/', 'resources/', 'media/'];

export function vsixViolations(files: readonly string[]): readonly string[] {
  return files.filter(
    (file) =>
      file.endsWith('.map') ||
      (!ALLOWED_ROOT_FILES.has(file) &&
        !ALLOWED_DIRECTORY_PREFIXES.some((prefix) => file.startsWith(prefix))),
  );
}
