import { PROVIDER_META, PROVIDER_ORDER } from '../shared/provider-meta';
import type { CardView, LimitRowView, ModelView, ViewModel } from '../shared/view-model';
import { formatAge, formatPct, formatReset } from './format';
import type { FormatContext } from './format';
import { effectiveUsedPct, isPastReset } from './limits';
import { severityOf } from './severity';
import type { Limit, Model, ProviderSnapshot, Thresholds } from './types';

export interface ViewContext extends FormatContext {
  readonly thresholds: Thresholds;
  readonly showUninstalled: boolean;
  readonly sample: boolean;
}

function assertNever(value: never): never {
  throw new Error(`Unexpected card state: ${String(value)}`);
}

function snapshotAge(snapshot: ProviderSnapshot, now: Date): string {
  return snapshot.fetchedAt === undefined ? 'unknown' : formatAge(snapshot.fetchedAt, now);
}

function statePresentation(
  snapshot: ProviderSnapshot,
  ctx: ViewContext,
): Pick<CardView, 'banner' | 'actions'> {
  const meta = PROVIDER_META[snapshot.provider];

  switch (snapshot.state) {
    case 'ok':
      return { actions: [] };
    case 'stale': {
      const age = snapshotAge(snapshot, ctx.now);
      return {
        banner: {
          kind: 'warning',
          text:
            snapshot.provider === 'claude'
              ? `Last updated ${age}. Updates when you use Claude Code.`
              : `Couldn't refresh. Showing data from ${age}.`,
        },
        actions: [],
      };
    }
    case 'not-connected':
      return {
        banner: {
          kind: 'info',
          text: 'Lets Claude Code share your usage with this view. No login needed.',
        },
        actions: [{ kind: 'connect' }],
      };
    case 'waiting':
      return {
        banner: {
          kind: 'info',
          text: 'Connected. Send any message in Claude Code to load live usage.',
        },
        actions: [],
      };
    case 'signed-out': {
      const cmd = meta.signInCommand;
      return {
        banner: {
          kind: 'info',
          text:
            snapshot.provider === 'claude'
              ? 'Sign in to Claude Code.'
              : `Not signed in. Run ${cmd} in a terminal.`,
        },
        actions: [{ kind: 'openTerminal', cmd, label: `Run ${cmd}` }],
      };
    }
    case 'not-installed':
      return {
        banner: { kind: 'info', text: `${meta.title} isn't installed.` },
        actions: [],
      };
    case 'error':
      return {
        banner: {
          kind: 'error',
          text: snapshot.message ?? `Couldn't load ${meta.title}.`,
        },
        actions: [{ kind: 'retry' }],
      };
    default:
      return assertNever(snapshot.state);
  }
}

function buildLimitRow(limit: Limit, ctx: ViewContext): LimitRowView {
  const effective = effectiveUsedPct(limit, ctx.now);
  const past = isPastReset(limit, ctx.now);
  const reset = limit.resetsAt === undefined ? undefined : formatReset(limit.resetsAt, ctx);
  const resetText = reset === undefined ? '' : past ? reset.text : `resets ${reset.text}`;
  const resetExact = reset?.exact ?? '';
  const ageText = limit.asOf === undefined ? undefined : `as of ${formatAge(limit.asOf, ctx.now)}`;
  const ariaParts = [`${limit.label} limit, ${formatPct(effective).replace('%', '')} percent used`];

  if (reset !== undefined) {
    ariaParts.push(past ? `reset at ${reset.exact}` : `resets ${reset.exact}`);
  }
  if (!limit.active) {
    ariaParts.push('inactive');
  }
  if (ageText !== undefined) {
    ariaParts.push(ageText);
  }

  return {
    id: limit.id,
    label: limit.label,
    pct: Math.min(100, Math.max(0, effective)),
    pctText: formatPct(effective),
    severity: severityOf(effective, ctx.thresholds),
    dimmed: !limit.active,
    resetText,
    resetExact,
    subLabel: limit.subLabel,
    ageText,
    ariaLabel: ariaParts.join(', '),
  };
}

function buildModel(model: Model, ctx: ViewContext): ModelView {
  let statusText: string | undefined;
  if (model.status === 'locked') {
    statusText =
      model.unlocksAt === undefined
        ? 'locked'
        : `unlocks ${formatReset(model.unlocksAt, ctx).text}`;
  } else if (model.status === 'overage') {
    statusText = 'using extra credits';
  }

  return {
    id: model.id,
    name: model.name,
    status: model.status,
    statusText,
    badges: model.badges ?? [],
    isDefault: model.isDefault ?? false,
  };
}

function buildCard(snapshot: ProviderSnapshot, ctx: ViewContext): CardView {
  const meta = PROVIDER_META[snapshot.provider];
  const presentation = statePresentation(snapshot, ctx);
  const footer =
    snapshot.provider === 'claude'
      ? snapshot.fetchedAt === undefined
        ? 'From Claude Code · no reply yet'
        : `From Claude Code · last reply ${formatAge(snapshot.fetchedAt, ctx.now)}`
      : undefined;

  return {
    provider: snapshot.provider,
    title: meta.title,
    state: snapshot.state,
    planText:
      snapshot.plan === undefined
        ? undefined
        : snapshot.plan.detail === undefined
          ? snapshot.plan.name
          : `${snapshot.plan.name} · ${snapshot.plan.detail}`,
    accountTooltip: snapshot.account?.label,
    banner: presentation.banner,
    rows: snapshot.limits.map((limit) => buildLimitRow(limit, ctx)),
    models: snapshot.models.map((model) => buildModel(model, ctx)),
    extras: snapshot.extras.map((extra) => `${extra.label}: ${extra.value}`),
    footer,
    actions: presentation.actions,
  };
}

export function buildViewModel(
  snapshots: readonly ProviderSnapshot[],
  ctx: ViewContext,
): ViewModel {
  const cards: CardView[] = [];
  let newestFetchedAt: string | undefined;
  let newestFetchedMs = Number.NEGATIVE_INFINITY;

  for (const provider of PROVIDER_ORDER) {
    const snapshot = snapshots.find((candidate) => candidate.provider === provider);
    if (snapshot === undefined || (snapshot.state === 'not-installed' && !ctx.showUninstalled)) {
      continue;
    }

    cards.push(buildCard(snapshot, ctx));
    if (snapshot.fetchedAt !== undefined) {
      const fetchedMs = Date.parse(snapshot.fetchedAt);
      if (fetchedMs > newestFetchedMs) {
        newestFetchedAt = snapshot.fetchedAt;
        newestFetchedMs = fetchedMs;
      }
    }
  }

  return {
    ...(ctx.sample
      ? { notice: 'Sample data for preview. Real usage arrives in a later version.' }
      : {}),
    ...(newestFetchedAt === undefined
      ? {}
      : { updatedText: `updated ${formatAge(newestFetchedAt, ctx.now)}` }),
    cards,
  };
}
