import * as vscode from 'vscode';
import type { StatusBarModel } from '../core/status-bar';

export class GaugeStatusBar {
  private readonly item: vscode.StatusBarItem;
  private text: string | undefined;

  constructor() {
    this.item = vscode.window.createStatusBarItem(
      'aiGauge.status',
      vscode.StatusBarAlignment.Right,
      100,
    );
    this.item.command = 'aiGauge.focus';
  }

  update(model: StatusBarModel | undefined, enabled: boolean): void {
    if (!enabled || model === undefined) {
      this.text = undefined;
      this.item.hide();
      return;
    }

    this.text = model.text;
    this.item.text = model.text;
    this.item.accessibilityInformation = { label: model.spoken };
    this.item.tooltip = new vscode.MarkdownString(model.tooltipMarkdown);
    this.item.backgroundColor =
      model.severity === 'warning'
        ? new vscode.ThemeColor('statusBarItem.warningBackground')
        : model.severity === 'critical'
          ? new vscode.ThemeColor('statusBarItem.errorBackground')
          : undefined;
    this.item.show();
  }

  statusBarText(): string | undefined {
    return this.text;
  }

  dispose(): void {
    this.item.dispose();
  }
}
