// lib/goalCoach/explain.ts
//
// "Why this amount?" — the auditable breakdown behind a suggestion, in words,
// or the one thing that is missing when we cannot check.

import { fillTokens, translateUiString as t } from '../i18n/translationStore';
import type { Capacity } from './capacity';
import { toMajor } from './schedule';

export function capacityExplanation(
    capacity: Capacity,
    currency: string,
    format: (amount: number, currency: string) => string,
): string {
    if (capacity.status === 'unknown') {
        switch (capacity.reason) {
            case 'irregular_income':
                return t('Your income varies, so there’s no fixed pay cycle to check a plan against. Choose an amount to add when money comes in.');
            case 'no_income_or_budget':
                return t('Add your income or a monthly budget so I can check a plan against your bills and everyday spending.');
            case 'not_enough_history':
                return t('This pay cycle has less than a week of spending so far, so I can’t yet tell what your everyday costs are.');
            case 'unlogged_days':
                return t('Some days this cycle have no spending logged, so I can’t tell what your everyday costs are yet.');
            case 'foreign_currency':
                return t('This goal is in a different currency from your money, so I can’t check it against your bills yet.');
            case 'data_unavailable':
                return t('I couldn’t load your bills and income just now, so this amount hasn’t been checked.');
        }
    }
    const b = capacity.breakdown;
    const m = (minor: number) => format(toMajor(minor, currency), currency);
    const basis = b.basis === 'income' ? t('income this pay cycle') : t('budget this pay cycle');
    const summary = fillTokens(
        t('{basis} {amount}, minus bills {bills}, everyday spending {living} (from your last {days} days), other goals {goals} and {buffer} kept spare, leaves {spare}.'),
        {
            '{basis}': basis.charAt(0).toUpperCase() + basis.slice(1),
            '{amount}': m(b.basisMinor),
            '{bills}': m(b.billsMinor),
            '{living}': m(b.livingMinor),
            '{days}': String(b.evidenceDays),
            '{goals}': m(b.otherGoalsMinor),
            '{buffer}': m(b.bufferMinor),
            '{spare}': m(Math.max(0, b.spareMinor)),
        },
    );
    return capacity.status === 'none'
        ? `${summary} ${t('That leaves no room for a contribution right now.')}`
        : `${summary} ${t('The suggestion is part of that, rounded down.')}`;
}
