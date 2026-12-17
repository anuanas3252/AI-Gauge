import * as vscode from 'vscode';

export function registerCommands(
  context: vscode.ExtensionContext,
  refresh: () => void,
  output: vscode.OutputChannel,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('aiGauge.refresh', refresh),
    vscode.commands.registerCommand('aiGauge.focus', () =>
      vscode.commands.executeCommand('aiGauge.view.focus'),
    ),
    vscode.commands.registerCommand('aiGauge.showLogs', () => {
      output.show();
    }),
    vscode.commands.registerCommand('aiGauge.openSettings', () =>
      vscode.commands.executeCommand(
        'workbench.action.openSettings',
        `@ext:${context.extension.id}`,
      ),
    ),
  );
}
