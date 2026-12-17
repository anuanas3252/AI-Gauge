import { describe, expect, it } from 'vitest';
import { createPaths } from './paths';

describe('createPaths', () => {
  it('defaults claudeDir to ~/.claude and claudeJson to ~/.claude.json', () => {
    const paths = createPaths({ home: '/h', platform: 'linux' });

    expect(paths.claudeDir).toBe('/h/.claude');
    expect(paths.claudeJson).toBe('/h/.claude.json');
  });

  it('puts .claude.json inside CLAUDE_CONFIG_DIR when set', () => {
    const paths = createPaths({ home: '/h', platform: 'linux', claudeConfigDir: '/config' });

    expect(paths.claudeDir).toBe('/config');
    expect(paths.claudeJson).toBe('/config/.claude.json');
  });

  it('bans the Claude credentials file in both the default and the configured dir', () => {
    const paths = createPaths({ home: '/h', platform: 'linux', claudeConfigDir: '/config' });

    expect(paths.isBanned('/h/.claude/.credentials.json')).toBe(true);
    expect(paths.isBanned('/config/.credentials.json')).toBe(true);
    expect(paths.isBanned('/config/settings.json')).toBe(false);
  });

  it('bans everything under ~/.kimi-code/credentials but not ~/.kimi-code/config.toml', () => {
    const paths = createPaths({ home: '/h', platform: 'linux' });

    expect(paths.isBanned('/h/.kimi-code/credentials')).toBe(true);
    expect(paths.isBanned('/h/.kimi-code/credentials/token.json')).toBe(true);
    expect(paths.isBanned('/h/.kimi-code/credentials-other/token.json')).toBe(false);
    expect(paths.isBanned('/h/.kimi-code/config.toml')).toBe(false);
  });

  it('bans a path that reaches a credential file through ..', () => {
    const paths = createPaths({ home: '/h', platform: 'linux' });

    expect(paths.isBanned('/h/.claude/x/../.credentials.json')).toBe(true);
  });

  it('builds ban targets from canonicalised credential roots', () => {
    const paths = createPaths({ home: '/home-link', platform: 'linux' });
    const roots = {
      home: '/real-home',
      defaultClaudeDir: '/real-default-claude',
      claudeConfigDir: '/real-custom-claude',
    };

    expect(paths.isBanned('/real-default-claude/.credentials.json', roots)).toBe(true);
    expect(paths.isBanned('/real-custom-claude/.credentials.json', roots)).toBe(true);
    expect(paths.isBanned('/real-home/.kimi-code/credentials/token.json', roots)).toBe(true);
    expect(paths.isBanned('/real-custom-claude/settings.json', roots)).toBe(false);
  });

  it('ignores case on darwin and win32 only', () => {
    const candidate = '/h/.claude/.CREDENTIALS.json';

    expect(createPaths({ home: '/h', platform: 'linux' }).isBanned(candidate)).toBe(false);
    expect(createPaths({ home: '/h', platform: 'darwin' }).isBanned(candidate)).toBe(true);
    expect(createPaths({ home: '/h', platform: 'win32' }).isBanned(candidate)).toBe(true);
  });

  it('adds /opt/homebrew/bin/agy only on darwin', () => {
    expect(createPaths({ home: '/h', platform: 'linux' }).agyBinFallbacks).toEqual([
      '/h/.local/bin/agy',
    ]);
    expect(createPaths({ home: '/h', platform: 'darwin' }).agyBinFallbacks).toEqual([
      '/h/.local/bin/agy',
      '/opt/homebrew/bin/agy',
    ]);
  });
});
