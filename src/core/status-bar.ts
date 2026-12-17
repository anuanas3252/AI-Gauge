import { PROVIDER_META, PROVIDER_ORDER } from '../shared/provider-meta';
import { formatAge, formatPct, formatReset } from './format';
import type { FormatContext } from './format';
import { effectiveUsedPct } from './limits';
import { severityOf, worstSeverity } from './severity';
import type { ProviderSnapshot, Severity, Thresholds } from './types';

export interface StatusBarModel {
  readonly text: string;
  readonly spoken: string;
  readonly severity: Severity;
  readonly tooltipMarkdown: string;
}

export function buildStatusBar(
  snapshots: readonly ProviderSnapshot[],
  ctx: FormatContext & { readonly thresholds: Thresholds },
): StatusBarModel | undefined {
  const shown: ProviderSnapshot[] = [];

  for (const provider of PROVIDER_ORDER) {
    const snapshot = snapshots.find(
      (candidate) => candidate.provider === provider && candidate.state !== 'not-installed',
    );
    if (snapshot !== undefined) {
      shown.push(snapshot);
    }
  }

  if (shown.length === 0) {
    return undefined;
  }

  const parts: string[] = [];
  const spokenParts: string[] = [];
  const lockedProviders: string[] = [];
  const severities: Severity[] = [];
  const tooltipRows: string[] = [];

  for (const snapshot of shown) {
    const meta = PROVIDER_META[snapshot.provider];
    const hasLockedModel = snapshot.models.some((model) => model.status === 'locked');
    const allModelsOnOverage =
      snapshot.models.length > 0 && snapshot.models.every((model) => model.status === 'overage');
    const activeAccountLimits = snapshot.limits.filter(
      (limit) => limit.active && limit.appliesTo === 'all',
    );
    let maxUsedPct: number | undefined;

    for (const limit of activeAccountLimits) {
      const usedPct = effectiveUsedPct(limit, ctx.now);
      maxUsedPct = maxUsedPct === undefined ? usedPct : Math.max(maxUsedPct, usedPct);
      severities.push(
        usedPct >= 100 && allModelsOnOverage ? 'warning' : severityOf(usedPct, ctx.thresholds),
      );
    }

    if (hasLockedModel) {
      severities.push('critical');
      lockedProviders.push(meta.spokenName);
    }

    const displayedPct = maxUsedPct === undefined ? '–' : formatPct(maxUsedPct);
    parts.push(`${meta.letter} ${displayedPct}${hasLockedModel ? '$(lock)' : ''}`);
    spokenParts.push(
      maxUsedPct === undefined
        ? `${meta.spokenName} no data`
        : `${meta.spokenName} ${formatPct(maxUsedPct).replace('%', ' percent')}`,
    );

    for (const limit of snapshot.limits) {
      const label = `${meta.title} · ${limit.label}`.replace(/\|/g, '\\|');
      const used = formatPct(effectiveUsedPct(limit, ctx.now));
      const resets = limit.resetsAt === undefined ? '—' : formatReset(limit.resetsAt, ctx).text;
      const asOf = limit.asOf ?? snapshot.fetchedAt;
      const age = asOf === undefined ? '—' : formatAge(asOf, ctx.now);
      tooltipRows.push(`| ${label} | ${used} | ${resets} | ${age} |`);
    }
  }

  return {
    text: `$(pulse) ${parts.join(' · ')}`,
    spoken: `${spokenParts.join(', ')}.${lockedProviders
      .map((provider) => ` A ${provider} model is locked.`)
      .join('')}`,
    severity: worstSeverity(severities),
    tooltipMarkdown: [
      '| Limit | Used | Resets | As of |',
      '| --- | --- | --- | --- |',
      ...tooltipRows,
    ].join('\n'),
  };
}
