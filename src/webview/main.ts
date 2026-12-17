import type { HostToViewMessage, ViewToHostMessage } from '../shared/messages';
import { renderView } from './render';

const api = acquireVsCodeApi();
const root = document.getElementById('root');
const post = (message: ViewToHostMessage): void => {
  api.postMessage(message);
};

function isSnapshotMessage(value: unknown): value is HostToViewMessage {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'snapshot' &&
    'data' in value &&
    typeof value.data === 'object' &&
    value.data !== null
  );
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (isSnapshotMessage(event.data) && root !== null) {
    renderView(root, event.data.data, post);
  }
});

post({ type: 'ready' });
