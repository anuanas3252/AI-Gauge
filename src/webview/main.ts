import type { ViewToHostMessage } from '../shared/messages';
import { renderView } from './render';
import { isSnapshotMessage } from './snapshot-message';

const api = acquireVsCodeApi();
const root = document.getElementById('root');
const post = (message: ViewToHostMessage): void => {
  api.postMessage(message);
};

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (isSnapshotMessage(event.data) && root !== null) {
    renderView(root, event.data.data, post);
  }
});

post({ type: 'ready' });
