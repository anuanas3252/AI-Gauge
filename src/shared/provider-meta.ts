import type { ProviderId } from '../core/types';

export type TerminalCommand = 'kimi login' | 'agy login' | 'claude';

export interface ProviderMeta {
  readonly title: string;
  readonly letter: string;
  readonly spokenName: string;
  readonly signInCommand: TerminalCommand;
}

export const PROVIDER_ORDER: readonly ProviderId[] = ['claude', 'kimi', 'agy'];

export const PROVIDER_META: Readonly<Record<ProviderId, ProviderMeta>> = {
  claude: {
    title: 'Claude Code',
    letter: 'C',
    spokenName: 'Claude',
    signInCommand: 'claude',
  },
  kimi: {
    title: 'Kimi Code',
    letter: 'K',
    spokenName: 'Kimi',
    signInCommand: 'kimi login',
  },
  agy: {
    title: 'Antigravity (agy)',
    letter: 'A',
    spokenName: 'Antigravity',
    signInCommand: 'agy login',
  },
};
