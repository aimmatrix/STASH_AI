import { currencyMinorUnitFactor } from '../../constants/Currencies';
import { formatBalance } from '../../lib/banking/trueLayer';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { NetWorthHistoryPoint } from '../../hooks/useNetWorth';

export function minorToMajor(minor: number, currency: string): number {
    return minor / currencyMinorUnitFactor(currency);
}

export function formatSignedChangeA11y(deltaMinor: number, currency: string): string {
    if (deltaMinor === 0) return translateUiString('No change');
    const amount = formatBalance(Math.abs(deltaMinor), currency);
    return deltaMinor > 0
        ? translateUiString('Increased by {amount}').replace('{amount}', amount)
        : translateUiString('Decreased by {amount}').replace('{amount}', amount);
}

export function formatUtilizationA11y(util: number | null, limitMinor: number | null, currency: string): string {
    if (util == null) return translateUiString('Utilisation unavailable');
    const pct = Math.round(util * 100);
    if (limitMinor != null && limitMinor > 0) {
        const limit = formatBalance(limitMinor, currency);
        return translateUiString('{pct}% utilised, limit {limit}')
            .replace('{pct}', String(pct))
            .replace('{limit}', limit);
    }
    return translateUiString('{pct}% utilised').replace('{pct}', String(pct));
}

export function buildChartA11ySummary(
    points: NetWorthHistoryPoint[],
    currency: string,
): string {
    if (points.length === 0) return translateUiString('No linked net worth history in this range');
    const first = points[0];
    const last = points[points.length - 1];
    const start = formatBalance(first.netWorthMinor, currency);
    const end = formatBalance(last.netWorthMinor, currency);
    const delta = last.netWorthMinor - first.netWorthMinor;
    const change = formatSignedChangeA11y(delta, currency);
    return translateUiString('Linked net worth trend from {start} to {end}, {change}')
        .replace('{start}', start)
        .replace('{end}', end)
        .replace('{change}', change);
}

export function windowLabel(window: '30d' | '90d' | '365d'): string {
    if (window === '30d') return translateUiString('30 days');
    if (window === '90d') return translateUiString('90 days');
    return translateUiString('1 year');
}
