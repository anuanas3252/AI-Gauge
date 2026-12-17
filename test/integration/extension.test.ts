import * as assert from 'node:assert/strict';
import { suite, test } from 'mocha';
import * as vscode from 'vscode';
import type { ViewModel } from '../../src/shared/view-model';

interface TestApi {
  lastHtml(): string | undefined;
  lastViewModel(): ViewModel | undefined;
  statusBarText(): string | undefined;
}

const extensionId = 'ai-gauge-placeholder.ai-gauge';
let activatedApi: TestApi | undefined;

async function getApi(): Promise<TestApi> {
  if (activatedApi !== undefined) {
    return activatedApi;
  }

  const extension = vscode.extensions.getExtension<TestApi | undefined>(extensionId);
  assert.ok(extension, `Extension ${extensionId} is installed`);
  const api = await extension.activate();
  assert.ok(api, 'Activation returns the test API in extension test mode');
  activatedApi = api;
  return api;
}

async function waitFor<T>(read: () => T | undefined): Promise<T> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const value = read();
    if (value !== undefined) {
      return value;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  }

  const value = read();
  assert.ok(value, 'Expected a value within 10 seconds');
  return value;
}

suite('AI Gauge Phase 1', () => {
  test('activates and returns the test API', async () => {
    const extension = vscode.extensions.getExtension<TestApi | undefined>(extensionId);
    assert.ok(extension, `Extension ${extensionId} is installed`);

    const api = await extension.activate();

    assert.ok(api, 'Activation returns the test API in extension test mode');
    activatedApi = api;
  });

  test('Show renders three sample cards', async () => {
    const api = await getApi();

    await vscode.commands.executeCommand('aiGauge.focus');
    const model = await waitFor(() => {
      const current = api.lastViewModel();
      return current?.cards.length === 3 ? current : undefined;
    });

    assert.equal(model.cards.length, 3);
  });

  test('the webview page carries a strict CSP', async () => {
    const api = await getApi();
    const html = await waitFor(() => api.lastHtml());

    assert.ok(html.includes("default-src 'none'"));
    assert.ok(html.includes("script-src 'nonce-"));
  });

  test('Refresh Now resolves and the status bar shows all three providers', async () => {
    const api = await getApi();

    await vscode.commands.executeCommand('aiGauge.refresh');

    assert.equal(api.statusBarText(), '$(pulse) C 15% · K 33% · A 0%');
  });

  test('contributes the Phase 1 commands', async () => {
    await getApi();

    const commands = await vscode.commands.getCommands(true);

    for (const command of [
      'aiGauge.refresh',
      'aiGauge.focus',
      'aiGauge.showLogs',
      'aiGauge.openSettings',
    ]) {
      assert.ok(commands.includes(command), `${command} is contributed`);
    }
  });
});
