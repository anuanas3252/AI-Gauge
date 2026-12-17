/// <reference types="vite/client" />

import modelsFixture from '../../../test/fixtures/agy/models.handwritten.txt?raw';
import { describe, expect, it } from 'vitest';
import { parseAgyModels } from './parse-models';

describe('parseAgyModels', () => {
  it('ignores lines without a tab, blank lines and CRLF', () => {
    const models = parseAgyModels(modelsFixture.replaceAll('\n', '\r\n'));

    expect(models).toHaveLength(4);
    expect(models.map((model) => model.id)).toEqual([
      'gemini-4-hydrogen-low',
      'gemini-4-hydrogen-medium',
      'gemini-4-hydrogen-high',
      'gemini-4-hydrogen-xhigh',
    ]);
  });

  it('splits at the first tab only', () => {
    expect(parseAgyModels('id\tName\twith tab')).toEqual([{ id: 'id', name: 'Name\twith tab' }]);
  });
});
