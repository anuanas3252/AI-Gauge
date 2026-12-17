export const BUNDLE_BUDGET_BYTES = 300_000;

export function totalBundleBytes(files: readonly { path: string; size: number }[]): number {
  return files.reduce((total, file) => (file.path.endsWith('.map') ? total : total + file.size), 0);
}
