import { randomBytes } from 'node:crypto';

export function createNonce(): string {
  return randomBytes(24).toString('base64url');
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&#39;');
}

export function buildWebviewHtml(opts: {
  cspSource: string;
  nonce: string;
  scriptUri: string;
  styleUris: readonly string[];
}): string {
  const cspSource = escapeAttribute(opts.cspSource);
  const nonce = escapeAttribute(opts.nonce);
  const styles = opts.styleUris
    .map((uri) => `    <link rel="stylesheet" href="${escapeAttribute(uri)}" />`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src ${cspSource}; font-src ${cspSource}; script-src 'nonce-${nonce}';"
    />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
${styles}
  </head>
  <body>
    <main id="root"></main>
    <script nonce="${nonce}" src="${escapeAttribute(opts.scriptUri)}"></script>
  </body>
</html>`;
}
