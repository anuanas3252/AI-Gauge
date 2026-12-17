import type { ViewToHostMessage } from '../shared/messages';

declare global {
  function acquireVsCodeApi(): {
    postMessage(message: ViewToHostMessage): void;
  };
}

export {};
