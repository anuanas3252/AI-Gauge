import type { CardState, Model, ProviderId, Severity } from '../core/types';
import type { TerminalCommand } from './provider-meta';

export interface ViewModel {
  readonly notice?: string;
  readonly updatedText?: string;
  readonly cards: readonly CardView[];
}

export interface CardView {
  readonly provider: ProviderId;
  readonly title: string;
  readonly state: CardState;
  readonly planText?: string;
  readonly accountTooltip?: string;
  readonly banner?: {
    readonly kind: 'info' | 'warning' | 'error';
    readonly text: string;
  };
  readonly rows: readonly LimitRowView[];
  readonly models: readonly ModelView[];
  readonly extras: readonly string[];
  readonly footer?: string;
  readonly actions: readonly CardAction[];
}

export interface LimitRowView {
  readonly id: string;
  readonly label: string;
  readonly pct: number;
  readonly pctText: string;
  readonly severity: Severity;
  readonly dimmed: boolean;
  readonly resetText: string;
  readonly resetExact: string;
  readonly subLabel?: string;
  readonly ageText?: string;
  readonly ariaLabel: string;
}

export interface ModelView {
  readonly id: string;
  readonly name: string;
  readonly status: Model['status'];
  readonly statusText?: string;
  readonly badges: readonly string[];
  readonly isDefault: boolean;
}

export type CardAction =
  | { readonly kind: 'connect' }
  | { readonly kind: 'retry' }
  | { readonly kind: 'openTerminal'; readonly cmd: TerminalCommand; readonly label: string };
