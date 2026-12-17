import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../infra/ports';
import { handleViewMessage } from './message-router';
import type { ViewHandlers } from './message-router';

function makeHandlers() {
  return {
    ready: vi.fn(),
    refresh: vi.fn<() => void | Promise<void>>(),
    claudeConnect: vi.fn<() => void | Promise<void>>(),
    claudeDisconnect: vi.fn<() => void | Promise<void>>(),
    openTerminal: vi.fn(),
    openLogs: vi.fn(),
  } satisfies ViewHandlers;
}

function makeLogger() {
  return {
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    setLevel: vi.fn(),
  } satisfies Logger;
}

const simpleHandlerNames = [
  'ready',
  'refresh',
  'claudeConnect',
  'claudeDisconnect',
  'openLogs',
] as const satisfies readonly (keyof ViewHandlers)[];

describe('handleViewMessage', () => {
  it.each(simpleHandlerNames)('dispatches %s', async (type) => {
    const handlers = makeHandlers();
    const logger = makeLogger();

    await handleViewMessage({ type }, handlers, logger);

    expect(handlers[type]).toHaveBeenCalledOnce();
  });

  it.each(['kimi login', 'agy login', 'claude'] as const)(
    'dispatches openTerminal with the fixed command %s',
    async (cmd) => {
      const handlers = makeHandlers();
      const logger = makeLogger();

      await handleViewMessage({ type: 'openTerminal', cmd }, handlers, logger);

      expect(handlers.openTerminal).toHaveBeenCalledWith(cmd);
    },
  );

  it.each([
    { type: 'unknown' },
    { type: 'openTerminal', cmd: 'rm -rf ~' },
    { type: 'refresh', x: 1 },
    { type: 'openTerminal', cmd: 'claude', x: 1 },
    Object.assign(new Date(), { type: 'refresh' }),
  ])('drops invalid message %j and logs no payload', async (message) => {
    const handlers = makeHandlers();
    const logger = makeLogger();

    await handleViewMessage(message, handlers, logger);

    for (const handler of Object.values(handlers)) {
      expect(handler).not.toHaveBeenCalled();
    }
    expect(logger.debug).toHaveBeenCalledWith(expect.any(String));
  });

  it.each([
    { __proto__: { type: 'refresh' } },
    { __proto__: { cmd: 'claude' }, type: 'openTerminal' },
  ])('drops prototype-inherited message fields', async (message) => {
    const handlers = makeHandlers();
    const logger = makeLogger();

    await expect(handleViewMessage(message, handlers, logger)).resolves.toBeUndefined();

    for (const handler of Object.values(handlers)) {
      expect(handler).not.toHaveBeenCalled();
    }
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('Dropped invalid webview message');
  });

  it('drops a message whose type getter throws', async () => {
    const handlers = makeHandlers();
    const logger = makeLogger();
    const message = {
      get type(): string {
        throw new Error('type getter failed');
      },
    };

    await expect(handleViewMessage(message, handlers, logger)).resolves.toBeUndefined();

    for (const handler of Object.values(handlers)) {
      expect(handler).not.toHaveBeenCalled();
    }
    expect(logger.debug).toHaveBeenCalledExactlyOnceWith('Dropped invalid webview message');
  });

  it('logs and swallows a throwing handler', async () => {
    const handlers = makeHandlers();
    const logger = makeLogger();
    handlers.refresh.mockRejectedValue(new Error('refresh failed'));

    await expect(handleViewMessage({ type: 'refresh' }, handlers, logger)).resolves.toBeUndefined();

    expect(logger.error).toHaveBeenCalledWith('Webview message handler failed', {
      type: 'refresh',
    });
  });
});
