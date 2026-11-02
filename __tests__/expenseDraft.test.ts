/**
 * __tests__/expenseDraft.test.ts
 *
 * The expense form's kept draft (lib/expenseDraft.ts, stream F 2 Nov 2026): what may come back, and the
 * per-account store. The form's own wiring is in quickExpenseModal.test.tsx ("kept draft").
 * TZ is London so the "same calendar day" rule is checked against a real UTC offset (BST/GMT).
 */
process.env.TZ = 'Europe/London';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { EXPENSE_DRAFT_TRANSLATIONS, EXPENSE_DRAFT_UI_STRINGS } from '../constants/i18n/expenseDraftStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    clearExpenseDraft, DRAFT_MAX_AGE_MS, draftHasContent, freshExpenseDraft, parseExpenseDraft, readExpenseDraft, writeExpenseDraft,
    type ExpenseDraft,
} from '../lib/expenseDraft';

const form = { amount: '4.50', merchant: 'Pret', category: 'Food & Dining', categoryTouched: true, day: 'today' as const };
const draftAt = (iso: string, over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({ ...form, savedAt: iso, ...over });

beforeEach(async () => { await AsyncStorage.clear(); });

describe('what counts as a draft', () => {
    it('needs an amount or a name; spaces, a category or a day alone are nothing', () => {
        expect(draftHasContent({ amount: '3', merchant: '' })).toBe(true);
        expect(draftHasContent({ amount: '', merchant: 'Bus' })).toBe(true);
        expect(draftHasContent({ amount: '  ', merchant: ' ' })).toBe(false);
    });
});

describe('what may come back', () => {
    // 2 Nov 2026 is GMT (BST ended 25 Oct).
    const now = new Date('2026-11-02T18:00:00Z');

    it('a draft from earlier today comes back', () => {
        expect(freshExpenseDraft(draftAt('2026-11-02T09:00:00Z'), now)).toEqual(draftAt('2026-11-02T09:00:00Z'));
    });

    it('one from another calendar day does not: "Today" would mean the wrong day', () => {
        expect(freshExpenseDraft(draftAt('2026-11-01T23:30:00Z'), new Date('2026-11-02T00:30:00Z'))).toBeNull();
    });

    it('the local day decides, not the UTC one (BST: 23:30 UTC on 30 Sep is 00:30 on 1 Oct in London)', () => {
        expect(freshExpenseDraft(draftAt('2026-09-30T23:30:00Z'), new Date('2026-10-01T08:00:00Z'))).not.toBeNull();
    });

    it('older than DRAFT_MAX_AGE_MS on the same day does not', () => {
        const late = new Date('2026-11-02T23:00:00Z');
        expect(freshExpenseDraft(draftAt(new Date(late.getTime() - DRAFT_MAX_AGE_MS - 60_000).toISOString()), late)).toBeNull();
    });

    it('a draft from the future (clock moved back) does not', () => {
        expect(freshExpenseDraft(draftAt('2026-11-02T19:00:00Z'), now)).toBeNull();
    });

    it('malformed storage is no draft', () => {
        expect(parseExpenseDraft(null, now)).toBeNull();
        expect(parseExpenseDraft('{nope', now)).toBeNull();
        expect(parseExpenseDraft(JSON.stringify({ amount: 3, merchant: 'x', category: 'y', savedAt: now.toISOString() }), now)).toBeNull();
        expect(parseExpenseDraft(JSON.stringify({ ...form, savedAt: 'not a date' }), now)).toBeNull();
    });

    it('an unknown day reads as today, and only `true` is a picked category', () => {
        const parsed = parseExpenseDraft(JSON.stringify({ ...form, day: 'tomorrow', categoryTouched: 'yes', savedAt: '2026-11-02T17:00:00Z' }), now);
        expect(parsed).toEqual(expect.objectContaining({ day: 'today', categoryTouched: false }));
    });
});

describe('the store', () => {
    it('is per account: another account on the same phone never sees it', async () => {
        await writeExpenseDraft('u1', form);
        expect(await readExpenseDraft('u1')).toEqual(expect.objectContaining({ amount: '4.50', merchant: 'Pret' }));
        expect(await readExpenseDraft('u2')).toBeNull();
    });

    it('an emptied form clears it, and so does clear', async () => {
        await writeExpenseDraft('u1', form);
        await writeExpenseDraft('u1', { ...form, amount: '', merchant: '' });
        expect(await readExpenseDraft('u1')).toBeNull();
        await writeExpenseDraft('u1', form);
        await clearExpenseDraft('u1');
        expect(await readExpenseDraft('u1')).toBeNull();
    });

    it('writes land in order: a clear after the last keystroke wins', async () => {
        void writeExpenseDraft('u1', { ...form, amount: '4' });
        void writeExpenseDraft('u1', { ...form, amount: '4.5' });
        await clearExpenseDraft('u1');
        expect(await readExpenseDraft('u1')).toBeNull();
    });

    it('no user id is a no-op', async () => {
        await writeExpenseDraft('', form);
        expect(await AsyncStorage.getAllKeys()).toEqual([]);
        expect(await readExpenseDraft('')).toBeNull();
    });
});

describe('copy', () => {
    it('every new source resolves in every app language, Arabic included', () => {
        for (const code of SUPPORTED_LANGUAGE_CODES) {
            if (code === 'en') continue;
            for (const src of EXPENSE_DRAFT_UI_STRINGS) {
                const translated = EXPENSE_DRAFT_TRANSLATIONS[code]?.[src];
                expect({ code, src, ok: !!translated && translated !== src }).toEqual({ code, src, ok: true });
                expect(translateUiString(src, code)).toBe(translated);
            }
            // The Clear link reuses the generic table.
            expect(translateUiString('Clear', code)).not.toBe('Clear');
        }
    });
});
