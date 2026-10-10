/**
 * __tests__/scanBalanceMatchLogic.test.ts
 *
 * lib/scanBalanceMatch.ts: when the scanner's done step offers to match the
 * bank's balance, when it only reassures, and when it says nothing.
 */
import { isValidCheckInBalance } from '../lib/balanceCheckIn';
import { decideBalanceMatch, shortDayLabel, type BalanceMatchInput } from '../lib/scanBalanceMatch';
import { SCAN_BALANCE_MATCH_TRANSLATIONS, SCAN_BALANCE_MATCH_UI_STRINGS } from '../constants/i18n/scanBalanceMatchStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Hoisted above the imports: balanceCheckIn pulls in the Supabase client.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

const base: BalanceMatchInput = {
    bank: { amount: 826.77, currency: 'GBP' },
    walletCurrencyCode: 'GBP',
    walletBalanceAfter: 833.71,
    allToWallet: true,
    queued: 0,
};

describe('decideBalanceMatch', () => {
    it('offers the match when Stash is off by a penny or more', () => {
        expect(decideBalanceMatch(base)).toEqual({ kind: 'offer', bank: 826.77, stash: 833.71 });
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: 826.78 })).toEqual({ kind: 'offer', bank: 826.77, stash: 826.78 });
    });

    it('reads a null currency as the wallet currency, and ignores case', () => {
        expect(decideBalanceMatch({ ...base, bank: { amount: 826.77, currency: null } }).kind).toBe('offer');
        expect(decideBalanceMatch({ ...base, bank: { amount: 826.77, currency: 'gbp' } }).kind).toBe('offer');
    });

    it('reassures when the balances agree to the penny', () => {
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: 826.77 })).toEqual({ kind: 'matches' });
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: 826.774 })).toEqual({ kind: 'matches' });
    });

    it.each([
        ['no balance read', { bank: null }],
        ['a non-finite balance', { bank: { amount: Number.NaN, currency: null } }],
        ['another currency', { bank: { amount: 826.77, currency: 'USD' } }],
        ['a row saved to a bank account', { allToWallet: false }],
        ['an unknown wallet balance', { walletBalanceAfter: null }],
        ['rows still queued offline', { queued: 2 }],
        ['an overdrawn bank balance', { bank: { amount: -40, currency: null } }],
    ])('says nothing for %s', (_label, patch) => {
        expect(decideBalanceMatch({ ...base, ...patch })).toEqual({ kind: 'none' });
    });

    it('still reassures for an overdrawn bank that Stash already agrees with', () => {
        expect(decideBalanceMatch({ ...base, bank: { amount: -40, currency: null }, walletBalanceAfter: -40 })).toEqual({ kind: 'matches' });
    });

    it('a failed wallet move offers the match with no Stash figure', () => {
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: null, walletUpdateFailed: true }))
            .toEqual({ kind: 'offer', bank: 826.77, stash: null });
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: null, walletUpdateFailed: true, allToWallet: false }).kind).toBe('none');
        expect(decideBalanceMatch({ ...base, walletBalanceAfter: null, walletUpdateFailed: true, bank: { amount: -1, currency: null } }).kind).toBe('none');
    });
});

describe('the offer rule follows the check-in rule', () => {
    it.each([0, 0.5, 826.77, -0.01, -40, Number.NaN, Number.POSITIVE_INFINITY])('bank balance %p', (amount) => {
        const decision = decideBalanceMatch({ ...base, bank: { amount, currency: null }, walletBalanceAfter: 1000 });
        expect(decision.kind === 'offer').toBe(isValidCheckInBalance(amount));
    });
});

describe('shortDayLabel', () => {
    it('reads the day as a local date, day-first in English', () => {
        expect(shortDayLabel('2026-10-06', 'en')).toMatch(/^6 Oct/);
    });
    it('hands back text that is not a date', () => {
        expect(shortDayLabel('soon', 'en')).toBe('soon');
    });
});

describe('scan balance match copy', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
    const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

    it.each(NON_ENGLISH)('every string is translated in %s, placeholders intact, merged into the app table', (lang) => {
        const dict = SCAN_BALANCE_MATCH_TRANSLATIONS[lang] ?? {};
        for (const src of SCAN_BALANCE_MATCH_UI_STRINGS) {
            const t = dict[src];
            expect({ src, ok: typeof t === 'string' && t.trim().length > 0 }).toEqual({ src, ok: true });
            if (!/^Matches your bank/.test(src)) expect(t).not.toBe(src);
            expect((t.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
            if (/\bStash\b/.test(src)) expect(t).toContain('Stash');
            expect(getAutoTranslations(lang)?.[src]).toBe(t);
        }
        expect(Object.keys(dict).filter((k) => !(SCAN_BALANCE_MATCH_UI_STRINGS as readonly string[]).includes(k))).toEqual([]);
        // Reused, not redeclared.
        for (const reused of [
            'Not now',
            'Couldn’t save your balance. Check your connection and try again.',
            'Some spends are still saving. Try again in a moment.',
        ]) {
            expect({ reused, ok: (getAutoTranslations(lang)?.[reused] ?? '').trim().length > 0 }).toEqual({ reused, ok: true });
        }
    });

    it('every source string is what the screen renders', () => {
        const screen = readFileSync(join(__dirname, '..', 'app/scan-expenses.tsx'), 'utf8');
        for (const reused of [
            'Couldn’t save your balance. Check your connection and try again.',
            'Some spends are still saving. Try again in a moment.',
        ]) expect(screen).toContain(reused);
        for (const src of SCAN_BALANCE_MATCH_UI_STRINGS) {
            expect({ src, used: screen.includes(src) }).toEqual({ src, used: true });
        }
    });
});
