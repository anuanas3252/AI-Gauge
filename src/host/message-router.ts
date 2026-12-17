import type { Logger } from '../infra/ports';
import { viewToHostSchema } from '../shared/messages';
import type { ViewToHostMessage } from '../shared/messages';
import type { TerminalCommand } from '../shared/provider-meta';

export interface ViewHandlers {
  ready(): void;
  refresh(): void | Promise<void>;
  claudeConnect(): void | Promise<void>;
  claudeDisconnect(): void | Promise<void>;
  openTerminal(cmd: TerminalCommand): void;
  openLogs(): void;
}

function assertNever(value: never): never {
  throw new Error(`Unexpected webview message: ${String(value)}`);
}

export async function handleViewMessage(
  raw: unknown,
  handlers: ViewHandlers,
  logger: Logger,
): Promise<void> {
  let message: ViewToHostMessage;
  try {
    let normalized: object | undefined;
    if (raw !== null && typeof raw === 'object') {
      const prototype: unknown = Object.getPrototypeOf(raw);
      if (prototype === Object.prototype || prototype === null) {
        normalized = { ...raw };
      }
    }

    const parsed = viewToHostSchema.safeParse(normalized);
    if (!parsed.success) {
      logger.debug('Dropped invalid webview message');
      return;
    }
    message = parsed.data;
  } catch {
    logger.debug('Dropped invalid webview message');
    return;
  }

  try {
    switch (message.type) {
      case 'ready':
        handlers.ready();
        return;
      case 'refresh':
        await handlers.refresh();
        return;
      case 'claudeConnect':
        await handlers.claudeConnect();
        return;
      case 'claudeDisconnect':
        await handlers.claudeDisconnect();
        return;
      case 'openTerminal':
        handlers.openTerminal(message.cmd);
        return;
      case 'openLogs':
        handlers.openLogs();
        return;
      default:
        assertNever(message);
    }
  } catch {
    logger.error('Webview message handler failed', { type: message.type });
  }
}
