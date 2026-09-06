// lib/scorePillars.ts
//
// StatementScore → the three rows PillarStack renders. Lives here so the
// onboarding finale and the in-app Money Scan build identical rows from
// identical data — the design treats ScoreBlock + PillarStack as components
// shared by both surfaces, not as two similar-looking compositions.

import type { StatementScore } from './statementScore';
import { translateUiString } from './i18n/translationStore';
import type { Pillar } from '../components/score/PillarStack';

export function pillarsFromScore(score: StatementScore): Pillar[] {
    const { pillars, weights } = score;

    const savingsDetail =
        pillars.savings.keptPct == null
            ? translateUiString(score.studentContext ? 'Not scored for student funding' : 'needs income')
            : translateUiString('{n}% kept · target {t}%')
                  .replace('{n}', String(pillars.savings.keptPct))
                  .replace('{t}', String(pillars.savings.targetPct));

    const subsCount = pillars.subscriptions.count;
    const dupes = pillars.subscriptions.duplicateGroups;
    const subsDetail =
        dupes > 0
            ? translateUiString('{n} · {d} duplicates')
                  .replace('{n}', String(subsCount))
                  .replace('{d}', String(dupes))
            : translateUiString('{n} · no duplicates').replace('{n}', String(subsCount));

    return [
        {
            label: translateUiString('Savings rate'),
            detail: savingsDetail,
            score: pillars.savings.score,
            weightPct: weights.savings,
        },
        {
            label: translateUiString('Spending balance'),
            // The wants share is measured against income when we have it and
            // against total spend only when we don't (computeStatementScore's
            // denominator) — the label must say which, or a stretched month
            // reads as an impossible ">100% of spend".
            detail: translateUiString(
                (pillars.balance.basis ? pillars.balance.basis === 'income' : pillars.savings.keptPct != null) ? 'wants {n}% of income' : 'wants {n}% of spend',
            ).replace('{n}', String(pillars.balance.wantsSharePct)),
            score: pillars.balance.score,
            weightPct: weights.balance,
        },
        {
            label: translateUiString('Subscriptions'),
            detail: subsDetail,
            score: pillars.subscriptions.score,
            weightPct: weights.subscriptions,
        },
    ];
}
