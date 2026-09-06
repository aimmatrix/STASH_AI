// lib/scoreBreakdown.ts
//
// StatementScore → the shape the breakdown cards render, for BOTH surfaces.
//
// Two jobs, and the second one is the whole design:
//
//  1. Restore the GROUPING. The finale used to flatten doingWell / watchOut /
//     steps into one undifferentiated array, which threw away the only thing
//     that made nine rows scannable: they are three different kinds of
//     information — something you did right, something to look at, something
//     to do.
//  2. Choose the give-away. Exactly one row is handed over free, fully
//     readable, and it is chosen by BAND, not by position:
//       · low band  → a "doing well" row. One true kind thing before we list
//         eight problems; it is the only band where the compliment beats the
//         diagnosis.
//       · otherwise → a "watch out" row, preferring the duplicate-subscription
//         finding. Free = the diagnosis, Pro = the prescription: the row is
//         surprising, checkable against their own statement, and its fix stays
//         behind the paywall.
//
// Counts are honest everywhere. The header count, each group's count and the
// CTA's "Unlock {n} insights" are all the real remaining number — a padded
// count would make the one free row stop working as evidence.

import type { StatementScore } from './statementScore';
import { translateUiString } from './i18n/translationStore';
import type { BreakdownGroup } from '../components/score/BreakdownLocked';

export interface ScoreBreakdownView {
    /** All rows, grouped and readable — what a Pro viewer sees. */
    allGroups: BreakdownGroup[];
    /** The one free row, or null when there is nothing worth giving away. */
    free: { kind: 'watch' | 'well'; label: string; text: string; footnote: string } | null;
    /** Everything except the free row, still grouped. */
    lockedGroups: BreakdownGroup[];
    /** Total rows, including the free one. */
    total: number;
    /** Rows still behind the paywall. */
    lockedCount: number;
}

const GROUP_LABELS: Record<'well' | 'watch' | 'steps', string> = {
    well: 'Doing well',
    watch: 'Watch out',
    steps: 'Next steps',
};

function group(key: 'well' | 'watch' | 'steps', rows: string[]): BreakdownGroup {
    return { key, label: translateUiString(GROUP_LABELS[key]), rows };
}

export function buildScoreBreakdown(
    score: StatementScore,
    opts: { extraInsights?: string[]; extraWarnings?: string[] } = {},
): ScoreBreakdownView {
    const well = [
        ...score.doingWell.map((item) => item.text),
        ...(opts.extraInsights ?? []),
    ];
    const watch = [
        ...score.watchOut.map((item) => item.text),
        ...(opts.extraWarnings ?? []),
    ];
    const steps = [...score.steps];

    const allGroups = [group('well', well), group('watch', watch), group('steps', steps)];
    const total = well.length + watch.length + steps.length;

    // The give-away, by band. Low band gets the compliment.
    const lowBand = score.band === 'rebuild';
    let free: ScoreBreakdownView['free'] = null;
    let freeWell = [...well];
    let freeWatch = [...watch];

    if (lowBand && well.length > 0) {
        free = {
            kind: 'well',
            label: translateUiString("Something you're already getting right"),
            text: well[0],
            footnote: translateUiString('We looked for this before we looked for problems.'),
        };
        freeWell = well.slice(1);
    } else if (watch.length > 0) {
        // Prefer the duplicate-subscriptions finding: it is the most surprising
        // thing we can prove from their own statement, and the fix stays Pro.
        const preferred = score.watchOut.find((item) => /duplicate/i.test(item.text))?.text;
        const chosen = preferred ?? watch[0];
        free = {
            kind: 'watch',
            label: translateUiString('Your first insight'),
            text: chosen,
            footnote: translateUiString('Counted from your statement, not estimated.'),
        };
        freeWatch = watch.filter((row) => row !== chosen);
    } else if (well.length > 0) {
        free = {
            kind: 'well',
            label: translateUiString("Something you're already getting right"),
            text: well[0],
            footnote: translateUiString('We looked for this before we looked for problems.'),
        };
        freeWell = well.slice(1);
    }

    // A usable next step is part of the free result, not a paid prescription.
    if (steps.length > 0) {
        free = { kind: 'well', label: translateUiString('Your next step'), text: steps[0],
            footnote: translateUiString('A practical action you can take now.') };
        freeWell = [...well]; freeWatch = [...watch];
    }
    const lockedGroups = [group('well', freeWell), group('watch', freeWatch), group('steps', steps.length > 0 ? steps.slice(1) : steps)];
    const lockedCount = lockedGroups.reduce((n, g) => n + g.rows.length, 0);

    return { allGroups, free, lockedGroups, total, lockedCount };
}

/**
 * "Based on 2 months · 486 transactions". Every clause is dropped when we don't
 * actually know it — a confidence line that pads is worse than no chip, because
 * the chip's entire job is to say how much we really read.
 */
export function confidenceLine(input: {
    monthsCovered?: number | null;
    transactionCount?: number | null;
    accountCount?: number | null;
}): string | null {
    const parts: string[] = [];
    const months = Math.round(Number(input.monthsCovered) || 0);
    const transactions = Math.round(Number(input.transactionCount) || 0);
    const accounts = Math.round(Number(input.accountCount) || 0);

    if (months >= 1) {
        parts.push(
            months === 1
                ? translateUiString('Based on 1 month')
                : translateUiString('Based on {n} months').replace('{n}', String(months)),
        );
    }
    if (transactions > 0) {
        parts.push(
            translateUiString('{n} transactions').replace('{n}', transactions.toLocaleString()),
        );
    }
    if (accounts > 1) {
        parts.push(translateUiString('{n} accounts').replace('{n}', String(accounts)));
    }

    return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Too little statement to stand behind the number. Only ever true when we
 * genuinely know how thin the data is — an unknown transaction count is not
 * evidence of thinness, so it does not trigger the provisional presentation.
 *
 * The score is NOT suppressed when this fires: hiding a number we computed is
 * worse than qualifying it. It gets "~", a dimmed arc and the word Provisional.
 */
export function isProvisionalScan(input: {
    monthsCovered?: number | null;
    transactionCount?: number | null;
}): boolean {
    const transactions = Math.round(Number(input.transactionCount) || 0);
    const months = Number(input.monthsCovered) || 0;
    if (transactions > 0 && transactions < 60) return true;
    if (months > 0 && months < 1) return true;
    return false;
}
