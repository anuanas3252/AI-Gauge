import * as z from 'zod';
import type { ViewModel } from './view-model';

export const viewToHostSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('ready') }),
  z.strictObject({ type: z.literal('refresh') }),
  z.strictObject({ type: z.literal('claudeConnect') }),
  z.strictObject({ type: z.literal('claudeDisconnect') }),
  z.strictObject({
    type: z.literal('openTerminal'),
    cmd: z.enum(['kimi login', 'agy login', 'claude']),
  }),
  z.strictObject({ type: z.literal('openLogs') }),
]);

export type ViewToHostMessage = z.infer<typeof viewToHostSchema>;

export interface HostToViewMessage {
  readonly type: 'snapshot';
  readonly data: ViewModel;
}
