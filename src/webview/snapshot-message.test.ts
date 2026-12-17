import { describe, expect, it } from 'vitest';
import { isSnapshotMessage } from './snapshot-message';

describe('isSnapshotMessage', () => {
  it('accepts a snapshot with a cards array', () => {
    expect(isSnapshotMessage({ type: 'snapshot', data: { cards: [] } })).toBe(true);
  });

  it.each([
    { label: 'missing cards', message: { type: 'snapshot', data: {} } },
    { label: 'non-array cards', message: { type: 'snapshot', data: { cards: 'x' } } },
  ])('ignores a snapshot with $label without throwing', ({ message }) => {
    expect(isSnapshotMessage(message)).toBe(false);
  });
});
