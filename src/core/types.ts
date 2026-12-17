export type ProviderId = 'claude' | 'kimi' | 'agy';
export type CardState =
  'ok' | 'stale' | 'not-connected' | 'waiting' | 'signed-out' | 'not-installed' | 'error';
export type Severity = 'normal' | 'warning' | 'critical';

export interface Limit {
  readonly id: string;
  readonly label: string;
  readonly usedPct: number;
  readonly resetsAt?: string;
  readonly subLabel?: string;
  readonly active: boolean;
  readonly appliesTo: 'all' | { readonly models: readonly string[] };
  readonly source: 'live' | 'cache';
  readonly asOf?: string;
}

export interface Model {
  readonly id: string;
  readonly name: string;
  readonly status: 'available' | 'locked' | 'overage' | 'retiring';
  readonly unlocksAt?: string;
  readonly isDefault?: boolean;
  readonly badges?: readonly string[];
}

export interface ProviderSnapshot {
  readonly provider: ProviderId;
  readonly state: CardState;
  readonly fetchedAt?: string;
  readonly plan?: { readonly name: string; readonly detail?: string };
  readonly account?: { readonly label: string };
  readonly limits: readonly Limit[];
  readonly models: readonly Model[];
  readonly extras: readonly { readonly label: string; readonly value: string }[];
  readonly message?: string;
}

export interface UsageProvider {
  readonly id: ProviderId;
  detect(): Promise<boolean>;
  fetch(signal: AbortSignal): Promise<ProviderSnapshot>;
}

export interface Thresholds {
  readonly warning: number;
  readonly critical: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = { warning: 75, critical: 90 };
