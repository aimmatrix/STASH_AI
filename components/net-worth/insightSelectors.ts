/**
 * Presentation adapters for the linked net worth hub.
 * Insight math lives in lib/netWorthInsights.ts (Grok); this file maps facts to UI.
 */
import type {
    NetWorthChangeEntry,
    NetWorthResponse,
    NetWorthWindow,
} from '../../hooks/useNetWorth';
import { translateUiString } from '../../lib/i18n/translationStore';
import { isNetWorthAvailable } from '../../lib/netWorthAvailability';
import {
    selectNetWorthInsights,
    selectPrimaryNetWorthInsight,
    type HighUtilizationInsight,
    type PeriodChangeInsight,
} from '../../lib/netWorthInsights';
import { formatBalance } from '../../lib/banking/trueLayer';

const STALE_SYNC_MS = 48 * 60 * 60 * 1000;
const HIGH_UTIL_BODY_KEY =
    '{institution} · {account} is at {pct}% of its limit. Paying about {amount} would bring it below 30%.';

export type NetWorthTrustBanner =
    | 'no_accounts'
    | 'history_building'
    | 'incomplete_coverage'
    | 'stale_sync'
    | 'fx_unconverted';

export type NetWorthNextStepKind = 'connect_account' | 'open_card' | 'ask_atlas' | 'guidance';

export interface NetWorthNextStep {
    kind: NetWorthNextStepKind;
    title: string;
    body: string;
    /** Interpolated after source-key translation (account names, amounts). */
    bodyVars?: Record<string, string>;
    ctaLabel?: string;
    accountId?: string;
    atlasSeed?: string;
}

export interface NetWorthChangeAttribution {
    netDeltaMinor: number;
    liquidDeltaMinor: number | null;
    debtDeltaMinor: number | null;
    drivers: PeriodChangeInsight['topDrivers'];
    fromDate: string | null;
    toDate: string | null;
    source: 'comparison' | 'legacy_change';
}

export type NetWorthEmptyState = 'none' | 'no_accounts' | 'no_included';

export function hasNoLinkedAccounts(data: NetWorthResponse): boolean {
    if (data.coverage) {
        return data.coverage.accountCount === 0 || data.coverage.includedAccountCount === 0;
    }
    return data.breakdown.liquid.length === 0 && data.breakdown.debt.length === 0;
}

export function getEmptyNetWorthState(data: NetWorthResponse): NetWorthEmptyState {
    if (!hasNoLinkedAccounts(data)) return 'none';
    if (data.coverage && data.coverage.accountCount > 0 && data.coverage.includedAccountCount === 0) {
        return 'no_included';
    }
    return 'no_accounts';
}

export function isNetWorthTileVisible(data: NetWorthResponse): boolean {
    if (data.coverage) {
        return data.coverage.accountCount > 0 && data.coverage.includedAccountCount > 0;
    }
    return (
        data.netWorthMinor !== 0
        || data.breakdown.liquid.length > 0
        || data.breakdown.debt.length > 0
    );
}

export function resolveTrustBanners(data: NetWorthResponse): NetWorthTrustBanner[] {
    const banners: NetWorthTrustBanner[] = [];
    if (hasNoLinkedAccounts(data)) return ['no_accounts'];
    if (data.fx_converted === false) banners.push('fx_unconverted');
    if (data.coverage && !data.coverage.historyComplete) banners.push('incomplete_coverage');
    if (data.coverage && data.coverage.excludedAccountCount > 0) banners.push('incomplete_coverage');
    if (!data.coverage && !data.historyAvailable) banners.push('history_building');
    if (data.coverage?.latestSyncedAt) {
        const synced = new Date(data.coverage.latestSyncedAt).getTime();
        if (Number.isFinite(synced) && Date.now() - synced > STALE_SYNC_MS) {
            banners.push('stale_sync');
        }
    }
    const primary = selectPrimaryNetWorthInsight(data);
    if (primary?.kind === 'incomplete_history') banners.push('history_building');
    return [...new Set(banners)];
}

function legacyChangeForWindow(data: NetWorthResponse, window: NetWorthWindow): NetWorthChangeEntry | null {
    if (window === '30d') return data.change.change30d;
    if (window === '90d') return data.change.change90d;
    return data.change.change90d ?? data.change.change30d;
}

export function selectNetWorthChangeAttribution(
    data: NetWorthResponse,
    window: NetWorthWindow,
): NetWorthChangeAttribution | null {
    if (!isNetWorthAvailable(data)) return null;

    if (data.comparison) {
        return {
            netDeltaMinor: data.comparison.netWorthDeltaMinor,
            liquidDeltaMinor: data.comparison.liquidDeltaMinor,
            debtDeltaMinor: data.comparison.debtDeltaMinor,
            drivers: data.comparison.topDrivers,
            fromDate: data.comparison.fromDate,
            toDate: data.comparison.toDate,
            source: 'comparison',
        };
    }

    const legacy = legacyChangeForWindow(data, window);
    if (!legacy) return null;
    return {
        netDeltaMinor: legacy.deltaMinor,
        liquidDeltaMinor: null,
        debtDeltaMinor: null,
        drivers: [],
        fromDate: null,
        toDate: data.asOfDate,
        source: 'legacy_change',
    };
}

export function buildNetWorthAtlasSeed(
    data: NetWorthResponse,
    attribution: NetWorthChangeAttribution | null,
): string {
    const windowLabel = data.window === '365d' ? 'year' : data.window.replace('d', ' days');
    const driverNames = attribution?.drivers
        .slice(0, 2)
        .map((d) => `${d.institutionName} ${d.accountName}`)
        .join(', ');
    if (driverNames) {
        return `My linked net worth shifted over the last ${windowLabel}. The main movers were ${driverNames}. Walk me through what changed and what I should do next.`;
    }
    return `My linked net worth shifted over the last ${windowLabel}. Help me understand what drove the change and the one practical step I should take next.`;
}

function highUtilBodyVars(insight: HighUtilizationInsight): Record<string, string> {
    return {
        institution: insight.institutionName,
        account: insight.accountName,
        pct: String(Math.round(insight.utilization * 100)),
        amount: formatBalance(insight.reduceBelowMinor, insight.currency),
    };
}

function mapInsightToNextStep(
    insight: ReturnType<typeof selectNetWorthInsights>[number],
    data: NetWorthResponse,
    attribution: NetWorthChangeAttribution | null,
): NetWorthNextStep | null {
    switch (insight.kind) {
        case 'no_linked_accounts':
            return {
                kind: 'connect_account',
                title: 'Connect a linked account',
                body: 'Linked net worth uses balances from your connected cash, card, and loan accounts. Link an account to see your position here.',
                ctaLabel: 'Connect an account',
            };
        case 'no_included_accounts':
            return {
                kind: 'connect_account',
                title: 'Review your linked accounts',
                body: 'None of your linked accounts are included in linked net worth yet. Review your connections or link a supported cash, card, or loan account.',
                ctaLabel: 'Review connections',
            };
        case 'high_utilization':
            if (insight.accountId) {
                return {
                    kind: 'open_card',
                    title: 'High card utilisation',
                    body: HIGH_UTIL_BODY_KEY,
                    bodyVars: highUtilBodyVars(insight),
                    ctaLabel: 'View card details',
                    accountId: insight.accountId,
                };
            }
            return {
                kind: 'guidance',
                title: 'High card utilisation',
                body: HIGH_UTIL_BODY_KEY,
                bodyVars: highUtilBodyVars(insight),
            };
        case 'period_change':
            return {
                kind: 'ask_atlas',
                title: 'Understand the shift',
                body: 'Your linked net worth moved in this period. Atlas can help you interpret the drivers using your linked account data.',
                ctaLabel: 'Ask Atlas',
                atlasSeed: buildNetWorthAtlasSeed(data, attribution),
            };
        case 'cash_concentration':
            return {
                kind: 'guidance',
                title: 'Cash is concentrated',
                body: 'Most of your linked cash sits in one account. Spreading buffers or reviewing that balance may reduce single-account risk.',
            };
        default:
            return null;
    }
}

/** Pick the first actionable next step from Grok's prioritized insight list. */
export function selectNetWorthNextStep(
    data: NetWorthResponse,
    window: NetWorthWindow,
): NetWorthNextStep | null {
    const attribution = selectNetWorthChangeAttribution(data, window);

    for (const insight of selectNetWorthInsights(data)) {
        const mapped = mapInsightToNextStep(insight, data, attribution);
        if (mapped) return mapped;
    }

    if (attribution && Math.abs(attribution.netDeltaMinor) > 0 && attribution.source === 'legacy_change') {
        return {
            kind: 'ask_atlas',
            title: 'Understand the shift',
            body: 'Your linked net worth moved in this period. Atlas can help you interpret the drivers using your linked account data.',
            ctaLabel: 'Ask Atlas',
            atlasSeed: buildNetWorthAtlasSeed(data, attribution),
        };
    }

    return null;
}

export function formatFreshnessLabel(
    asOfDate: string,
    latestSyncedAt: string | null | undefined,
): string {
    if (latestSyncedAt) {
        const d = new Date(latestSyncedAt);
        if (!Number.isNaN(d.getTime())) {
            const stamp = d.toLocaleString(undefined, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
            });
            return translateUiString('Balances last synced {stamp}').replace('{stamp}', stamp);
        }
    }
    const asOf = new Date(asOfDate);
    if (!Number.isNaN(asOf.getTime())) {
        const stamp = asOf.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
        return translateUiString('As of {date}').replace('{date}', stamp);
    }
    return translateUiString('Based on your latest linked balances');
}
