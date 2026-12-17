/// <reference types="vite/client" />

import agyFixtureText from '../../../test/fixtures/agy/usage.handwritten.json?raw';
import { describe, expect, it } from 'vitest';
import { agyUsageSchema } from './schemas';

const agyFixture: unknown = JSON.parse(agyFixtureText);

describe('agyUsageSchema', () => {
  it('parses the handwritten agy fixture, including a second group', () => {
    const parsed = agyUsageSchema.parse(agyFixture);

    expect(parsed.command.data.groups).toHaveLength(2);
    expect(parsed.command.data.groups[0]).toMatchObject({
      name: 'Gemini Models',
      description: 'Models within this group: Gemini 4 Hydrogen',
    });
    expect(parsed.command.data.groups[1]).toEqual({
      name: 'Second Group',
      buckets: [{ id: 'second-weekly', remaining_fraction: 0.25 }],
    });
  });

  it('fails when a bucket lacks remaining_fraction', () => {
    const result = agyUsageSchema.safeParse({
      command: {
        data: {
          groups: [{ name: 'Gemini Models', buckets: [{ id: 'gemini-weekly' }] }],
        },
      },
    });

    expect(result.success).toBe(false);
  });
});
