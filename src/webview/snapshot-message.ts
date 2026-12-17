import type { HostToViewMessage } from '../shared/messages';

export function isSnapshotMessage(value: unknown): value is HostToViewMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'snapshot' &&
    'data' in value &&
    typeof value.data === 'object' &&
    value.data !== null &&
    'cards' in value.data &&
    Array.isArray(value.data.cards)
  );
}
