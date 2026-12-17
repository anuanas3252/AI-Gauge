import { DEFAULT_THRESHOLDS } from '../core/types';
import type { ProviderId, Thresholds } from '../core/types';
import type { LogLevel } from '../infra/ports';

export interface GaugeConfig {
  readonly refreshIntervalMinutes: number;
  readonly providers: Readonly<Record<ProviderId, { readonly enabled: boolean }>>;
  readonly showUninstalled: boolean;
  readonly statusBarEnabled: boolean;
  readonly thresholds: Thresholds;
  readonly claudeConfigDir?: string;
  readonly kimiPath?: string;
  readonly agyPath?: string;
  readonly logLevel: LogLevel;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readPath(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readLogLevel(value: unknown): LogLevel {
  switch (value) {
    case 'off':
    case 'error':
    case 'info':
    case 'debug':
      return value;
    default:
      return 'info';
  }
}

function readThresholds(get: (key: string) => unknown, warn: (msg: string) => void): Thresholds {
  const warningValue = get('thresholds.warning');
  const criticalValue = get('thresholds.critical');
  const warning = warningValue === undefined ? DEFAULT_THRESHOLDS.warning : warningValue;
  const critical = criticalValue === undefined ? DEFAULT_THRESHOLDS.critical : criticalValue;

  if (
    typeof warning === 'number' &&
    typeof critical === 'number' &&
    warning > 0 &&
    warning < critical &&
    critical <= 100
  ) {
    return { warning, critical };
  }

  warn('aiGauge.thresholds: warning must be below critical; using 75/90');
  return DEFAULT_THRESHOLDS;
}

export function readConfig(
  get: (key: string) => unknown,
  warn: (msg: string) => void,
): GaugeConfig {
  const interval = get('refreshIntervalMinutes');

  return {
    refreshIntervalMinutes:
      typeof interval === 'number' && Number.isFinite(interval) ? Math.max(1, interval) : 3,
    providers: {
      claude: { enabled: readBoolean(get('providers.claude.enabled'), true) },
      kimi: { enabled: readBoolean(get('providers.kimi.enabled'), true) },
      agy: { enabled: readBoolean(get('providers.agy.enabled'), true) },
    },
    showUninstalled: readBoolean(get('showUninstalled'), false),
    statusBarEnabled: readBoolean(get('statusBar.enabled'), true),
    thresholds: readThresholds(get, warn),
    claudeConfigDir: readPath(get('claude.configDir')),
    kimiPath: readPath(get('kimi.path')),
    agyPath: readPath(get('agy.path')),
    logLevel: readLogLevel(get('logLevel')),
  };
}
