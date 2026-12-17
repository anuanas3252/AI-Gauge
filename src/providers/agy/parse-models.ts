export interface AgyModelLine {
  readonly id: string;
  readonly name: string;
}

export function parseAgyModels(text: string): readonly AgyModelLine[] {
  const models: AgyModelLine[] = [];
  for (const line of text.split(/\r?\n/)) {
    const firstTab = line.indexOf('\t');
    if (firstTab === -1) {
      continue;
    }
    models.push({ id: line.slice(0, firstTab), name: line.slice(firstTab + 1) });
  }
  return models;
}
