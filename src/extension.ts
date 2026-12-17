import * as vscode from 'vscode';
import { sampleSnapshots } from './core/sample-snapshots';
import { buildStatusBar } from './core/status-bar';
import { buildViewModel } from './core/view-model';
import { registerCommands } from './host/commands';
import { readConfig } from './host/configuration';
import type { GaugeConfig } from './host/configuration';
import type { ViewHandlers } from './host/message-router';
import { GaugeStatusBar } from './host/status-bar';
import { GaugeViewProvider } from './host/view-provider';
import { systemClock } from './infra/clock';
import { createLogger } from './infra/logger';
import type { ViewModel } from './shared/view-model';

export interface TestApi {
  lastHtml(): string | undefined;
  lastViewModel(): ViewModel | undefined;
  statusBarText(): string | undefined;
}

export function activate(context: vscode.ExtensionContext): TestApi | undefined {
  const output = vscode.window.createOutputChannel('AI Gauge');
  context.subscriptions.push(output);
  const logger = createLogger(
    (line) => {
      output.appendLine(line);
    },
    {
      level: 'info',
      clock: systemClock,
    },
  );
  const readCurrentConfig = (): GaugeConfig => {
    const warnings: string[] = [];
    const nextConfig = readConfig(
      (key) => vscode.workspace.getConfiguration('aiGauge').get<unknown>(key),
      (message) => {
        warnings.push(message);
      },
    );
    logger.setLevel(nextConfig.logLevel);
    for (const warning of warnings) {
      logger.info(warning);
    }
    return nextConfig;
  };
  let config = readCurrentConfig();

  const snapshots = sampleSnapshots(systemClock.now());
  const statusBar = new GaugeStatusBar();

  const render = (): void => {
    const visibleSnapshots = snapshots.filter(
      (snapshot) => config.providers[snapshot.provider].enabled,
    );
    const viewContext = {
      now: systemClock.now(),
      locale: vscode.env.language,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      thresholds: config.thresholds,
      showUninstalled: config.showUninstalled,
      sample: true,
    };
    const viewModel = buildViewModel(visibleSnapshots, viewContext);
    viewProvider.update(viewModel);
    statusBar.update(buildStatusBar(visibleSnapshots, viewContext), config.statusBarEnabled);
  };

  const unavailableMessage = 'Connecting Claude Code arrives in a later version of AI Gauge.';
  const handlers: ViewHandlers = {
    ready: () => {
      viewProvider.postLast();
    },
    refresh: render,
    claudeConnect: () => {
      logger.info('Claude Connect requested');
      void vscode.window.showInformationMessage(unavailableMessage);
    },
    claudeDisconnect: () => {
      logger.info('Claude Disconnect requested');
      void vscode.window.showInformationMessage(unavailableMessage);
    },
    openTerminal: (cmd) => {
      const terminal = vscode.window.createTerminal({ name: `AI Gauge: ${cmd}` });
      terminal.show();
      terminal.sendText(cmd);
    },
    openLogs: () => {
      output.show();
    },
  };

  const viewProvider = new GaugeViewProvider(context.extensionUri, handlers, logger);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('aiGauge.view', viewProvider),
    statusBar,
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('aiGauge')) {
        config = readCurrentConfig();
        render();
      }
    }),
  );
  registerCommands(context, render, output);

  const timer = setInterval(render, 60_000);
  context.subscriptions.push({
    dispose: () => {
      clearInterval(timer);
    },
  });
  render();

  if (context.extensionMode !== vscode.ExtensionMode.Test) {
    return undefined;
  }

  return {
    lastHtml: () => viewProvider.lastHtml(),
    lastViewModel: () => viewProvider.lastViewModel(),
    statusBarText: () => statusBar.statusBarText(),
  };
}

export function deactivate(): void {
  // VS Code disposes the extension context subscriptions.
}
