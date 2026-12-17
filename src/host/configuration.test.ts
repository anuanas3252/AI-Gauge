import { describe, expect, it, vi } from 'vitest';
import { readConfig } from './configuration';

function getter(values: Readonly<Record<string, unknown>>) {
  return (key: string): unknown => values[key];
}

describe('readConfig', () => {
  it('returns the §11 defaults for an empty config', () => {
    const warn = vi.fn();

    const config = readConfig(getter({}), warn);

    expect(config).toEqual({
      refreshIntervalMinutes: 3,
      providers: {
        claude: { enabled: true },
        kimi: { enabled: true },
        agy: { enabled: true },
      },
      showUninstalled: false,
      statusBarEnabled: true,
      thresholds: { warning: 75, critical: 90 },
      claudeConfigDir: undefined,
      kimiPath: undefined,
      agyPath: undefined,
      logLevel: 'info',
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('reads each setting under the aiGauge section', () => {
    const config = readConfig(
      getter({
        refreshIntervalMinutes: 10,
        'providers.claude.enabled': false,
        'providers.kimi.enabled': false,
        'providers.agy.enabled': true,
        showUninstalled: true,
        'statusBar.enabled': false,
        'thresholds.warning': 80,
        'thresholds.critical': 95,
        'claude.configDir': '  /tmp/claude  ',
        'kimi.path': '  /tmp/kimi  ',
        'agy.path': '  /tmp/agy  ',
        logLevel: 'debug',
      }),
      vi.fn(),
    );

    expect(config).toEqual({
      refreshIntervalMinutes: 10,
      providers: {
        claude: { enabled: false },
        kimi: { enabled: false },
        agy: { enabled: true },
      },
      showUninstalled: true,
      statusBarEnabled: false,
      thresholds: { warning: 80, critical: 95 },
      claudeConfigDir: '/tmp/claude',
      kimiPath: '/tmp/kimi',
      agyPath: '/tmp/agy',
      logLevel: 'debug',
    });
  });

  it('clamps refreshIntervalMinutes 0 to 1', () => {
    expect(readConfig(getter({ refreshIntervalMinutes: 0 }), vi.fn()).refreshIntervalMinutes).toBe(
      1,
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, '5'])(
    'uses the default interval for non-finite or non-number value %s',
    (refreshIntervalMinutes) => {
      expect(readConfig(getter({ refreshIntervalMinutes }), vi.fn()).refreshIntervalMinutes).toBe(
        3,
      );
    },
  );

  it('falls back to 75/90 and warns when warning >= critical', () => {
    const warn = vi.fn();

    const config = readConfig(
      getter({ 'thresholds.warning': 95, 'thresholds.critical': 80 }),
      warn,
    );

    expect(config.thresholds).toEqual({ warning: 75, critical: 90 });
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'aiGauge.thresholds: warning must be below critical; using 75/90',
    );
  });

  it('falls back to info for an unknown logLevel', () => {
    expect(readConfig(getter({ logLevel: 'verbose' }), vi.fn()).logLevel).toBe('info');
  });

  it('treats a blank path as unset', () => {
    const config = readConfig(
      getter({ 'claude.configDir': '  ', 'kimi.path': '\t', 'agy.path': '\n' }),
      vi.fn(),
    );

    expect(config.claudeConfigDir).toBeUndefined();
    expect(config.kimiPath).toBeUndefined();
    expect(config.agyPath).toBeUndefined();
  });
});
