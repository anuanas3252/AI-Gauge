import { describe, expect, it } from 'vitest';
import { buildWebviewHtml, createNonce } from './html';

describe('buildWebviewHtml', () => {
  it('sets a strict CSP with the nonce and lang="en"', () => {
    const html = buildWebviewHtml({
      cspSource: 'vscode-resource://extension',
      nonce: 'test-nonce',
      scriptUri: 'vscode-resource://extension/webview.js',
      styleUris: [
        'vscode-resource://extension/base.css',
        'vscode-resource://extension/codicon.css',
      ],
    });

    expect(html).toContain('<html lang="en">');
    expect(html).toContain(
      "content=\"default-src 'none'; style-src vscode-resource://extension; font-src vscode-resource://extension; script-src 'nonce-test-nonce';\"",
    );
    expect(html.match(/<link rel="stylesheet"/g)).toHaveLength(2);
    expect(html.match(/<script /g)).toHaveLength(1);
    expect(html).toContain(
      '<script nonce="test-nonce" src="vscode-resource://extension/webview.js"></script>',
    );
    expect(html).toContain('<main id="root"></main>');
  });

  it('escapes every interpolated attribute value', () => {
    const html = buildWebviewHtml({
      cspSource: 'source"><&\'',
      nonce: 'nonce"><&\'',
      scriptUri: 'script.js"><&\'',
      styleUris: ['style.css"><&\''],
    });
    const escaped = '&quot;&gt;&lt;&amp;&#39;';

    expect(html).toContain(`style-src source${escaped}`);
    expect(html).toContain(`nonce="nonce${escaped}"`);
    expect(html).toContain(`src="script.js${escaped}"`);
    expect(html).toContain(`href="style.css${escaped}"`);
  });
});

describe('createNonce', () => {
  it('returns 32 url-safe characters and differs per call', () => {
    const first = createNonce();
    const second = createNonce();

    expect(first).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(second).not.toBe(first);
  });
});
