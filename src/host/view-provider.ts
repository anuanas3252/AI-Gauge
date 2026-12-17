import * as vscode from 'vscode';
import type { Logger } from '../infra/ports';
import type { HostToViewMessage } from '../shared/messages';
import type { ViewModel } from '../shared/view-model';
import { buildWebviewHtml, createNonce } from './html';
import { handleViewMessage } from './message-router';
import type { ViewHandlers } from './message-router';

export class GaugeViewProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private model: ViewModel | undefined;
  private html: string | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly handlers: ViewHandlers,
    private readonly logger: Logger,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, 'dist'),
        vscode.Uri.joinPath(this.extensionUri, 'media'),
      ],
    };
    view.webview.onDidReceiveMessage((raw: unknown) => {
      void handleViewMessage(raw, this.handlers, this.logger);
    });
    view.onDidDispose(() => {
      if (this.view === view) {
        this.view = undefined;
      }
    });

    const webviewUri = (...path: string[]): string =>
      view.webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, ...path)).toString();
    this.html = buildWebviewHtml({
      cspSource: view.webview.cspSource,
      nonce: createNonce(),
      scriptUri: webviewUri('dist', 'webview.js'),
      styleUris: [webviewUri('dist', 'codicons', 'codicon.css'), webviewUri('media', 'view.css')],
    });
    view.webview.html = this.html;
  }

  update(model: ViewModel): void {
    this.model = model;
    this.post(model);
  }

  postLast(): void {
    if (this.model !== undefined) {
      this.post(this.model);
    }
  }

  lastHtml(): string | undefined {
    return this.html;
  }

  lastViewModel(): ViewModel | undefined {
    return this.model;
  }

  private post(model: ViewModel): void {
    const message: HostToViewMessage = { type: 'snapshot', data: model };
    void this.view?.webview.postMessage(message);
  }
}
