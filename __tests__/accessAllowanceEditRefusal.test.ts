// Europe/London: record_age (a local day bucket) is computed by the analytics event this suite also checks.
process.env.TZ = 'Europe/London';

/**
 * __tests__/accessAllowanceEditRefusal.test.ts
 *
 * An expense that took a free weekly slot (DECISIONS D26) stays a manual expense while the free Pro has ended: the
 * server refuses an UPDATE that turns it into income, a transfer, an import or a zero / positive amount, as PT402
 * access_required with the ordinary hint. lib/transactionEdit.ts sends `type` when an edit flips the amount's sign, so
 * that flip reaches the guard. This suite plays the server's guard (the same rule as guard_allowance_row_update in the
 * migration) and checks the edit's side of it:
 *   - the refusal comes back as an access-required error, not the allowance-used one, and NOTHING moved: the row is as it
 *     was (merchant, category and amount sent in the same save are not half-saved either), no wallet step ran, the
 *     dashboard was not told to redraw, and the analytics event says the edit failed;
 *   - an ordinary edit of the same row, and a flip of a row that never took a slot, still save and move the wallet;
 *   - the one plain sentence the edit screens show instead of "something went wrong" exists in all eight languages.
 */
import { DeviceEventEmitter } from 'react-native';

const mockUpdates: Record<string, unknown>[] = [];
const mockRpcs: { name: string; args: Record<string, unknown> }[] = [];
let mockRow: Record<string, unknown> = {};
/** Whether the row has a ledger row in access_allowance_uses (it took a free slot). */
let mockTookSlot = true;
let mockServerError: { code: string; message: string } | null = null;

/** The guard in the migration: a slot-bearing row must stay a manual, negative expense (id never changes in this app). */
function mockServerUpdate(patch: Record<string, unknown>): { error: unknown } {
    mockUpdates.push(patch);
    if (mockServerError) return { error: mockServerError };
    if (mockTookSlot) {
        const type = 'type' in patch ? patch.type : mockRow.type;
        const source = 'source' in patch ? patch.source : mockRow.source;
        const amount = 'amount' in patch ? patch.amount : mockRow.amount;
        if (type !== 'expense' || source !== 'manual' || !(Number(amount) < 0)) {
            return { error: { code: 'PT402', message: 'access_required', details: null, hint: null } };
        }
    }
    mockRow = { ...mockRow, ...patch };
    return { error: null };
}

jest.mock('../lib/supabase', () => {
    const chain = (result: () => unknown) => {
        const c: any = {
            eq: () => c,
            single: async () => result(),
            maybeSingle: async () => result(),
            then: (res: (v: unknown) => unknown) => res(result()),
        };
        return c;
    };
    return {
        supabase: {
            from: () => ({
                select: () => chain(() => ({ data: { ...mockRow }, error: null })),
                update: (patch: Record<string, unknown>) => {
                    // The server decides when the statement runs, i.e. when it is awaited.
                    let outcome: { error: unknown } | null = null;
                    return chain(() => (outcome ??= mockServerUpdate(patch)));
                },
            }),
            rpc: async (name: string, args: Record<string, unknown>) => {
                mockRpcs.push({ name, args });
                return { error: null };
            },
        },
    };
});
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

import { ACCESS_PILOT_MONEY_STRINGS, ACCESS_PILOT_TRANSLATIONS, ACCESS_PILOT_UI_STRINGS } from '../constants/i18n/accessPilotStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { allowanceEditRefused } from '../lib/access/accessAllowance';
import { isAccessRequiredError, isAllowanceUsedError } from '../lib/access/admissionWrites';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { editTransactionAmount } from '../lib/transactionEdit';

const SENTENCE = "This expense was added with your free weekly allowance, so it can't be changed into money in while your free Pro has ended.";
const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const ORIGINAL = {
    amount: -5,
    bank_account_id: null,
    type: 'expense',
    source: 'manual',
    created_at: '2026-10-24T10:00:00.000Z',
    merchant: 'Greggs',
    category: 'Food',
};

beforeEach(() => {
    mockUpdates.length = 0;
    mockRpcs.length = 0;
    mockRow = { ...ORIGINAL };
    mockTookSlot = true;
    mockServerError = null;
    mockTrack.mockReset();
});
afterEach(() => setActiveTranslationLanguage('en'));

/** Run an edit while counting the dashboard redraws it asks for. */
async function edit(opts: Partial<Parameters<typeof editTransactionAmount>[0]> & { newSignedAmount: number }) {
    const invalidated = jest.fn();
    const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
    try {
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', analytics: { surface: 'activity_sheet' }, ...opts });
        return { result, invalidated };
    } finally {
        sub.remove();
    }
}

describe('the server refuses a free-allowance expense edited into money in', () => {
    it('a sign flip comes back as access_required (not allowance_used) and changes nothing', async () => {
        const { result, invalidated } = await edit({ newSignedAmount: 20 });

        expect(isAccessRequiredError(result.error)).toBe(true);
        // The ordinary hint: the person is not locked out of adding, so this is not the "used up this week" refusal.
        expect(isAllowanceUsedError(result.error)).toBe(false);
        // The flip is what reached the guard: the sign changed, so `type` went along with the amount.
        expect(mockUpdates).toEqual([{ amount: 20, type: 'income' }]);
        // One refused statement: nothing to roll back, no wallet step, nothing for the dashboard to redraw.
        expect(mockRow).toEqual(ORIGINAL);
        expect(mockRpcs).toEqual([]);
        expect(invalidated).not.toHaveBeenCalled();
    });

    it('the analytics event says the edit failed, with no values in it', async () => {
        await edit({ newSignedAmount: 20 });
        const calls = mockTrack.mock.calls.filter(([name]) => name === 'expense_record_changed');
        expect(calls).toHaveLength(1);
        const props = calls[0][1] as Record<string, unknown>;
        expect(props).toEqual(expect.objectContaining({ action: 'edit', surface: 'activity_sheet', outcome: 'failed', direction: 'expense' }));
        expect(JSON.stringify(props)).not.toMatch(/Greggs|t1|u1|2026-10-24/);
    });

    it('a merchant or category sent in the same save is not half-saved', async () => {
        const { result } = await edit({ newSignedAmount: 20, merchant: 'Salary', category: 'Income' });
        expect(isAccessRequiredError(result.error)).toBe(true);
        expect(mockRow).toEqual(ORIGINAL);
        expect(mockRpcs).toEqual([]);
    });

    it('a zero amount is refused the same way', async () => {
        const { result } = await edit({ newSignedAmount: 0 });
        expect(isAccessRequiredError(result.error)).toBe(true);
        expect(mockRow).toEqual(ORIGINAL);
    });
});

describe('ordinary edits are not blocked', () => {
    it('another negative amount, a new name and a new category still save, and the wallet moves by the difference', async () => {
        const { result, invalidated } = await edit({ newSignedAmount: -9, merchant: 'Greggs Bakery', category: 'Eating out' });

        expect(result).toEqual({});
        expect(mockRow).toEqual(expect.objectContaining({ amount: -9, merchant: 'Greggs Bakery', category: 'Eating out', type: 'expense', source: 'manual' }));
        expect(mockRpcs).toEqual([{ name: 'adjust_wallet_balance', args: { p_user_id: 'u1', p_delta: -4 } }]);
        expect(invalidated).toHaveBeenCalledTimes(1);
    });

    it('a name change alone saves and moves nothing', async () => {
        const { result } = await edit({ newSignedAmount: -5, merchant: 'Gregg’s' });
        expect(result).toEqual({});
        expect(mockRow).toEqual(expect.objectContaining({ amount: -5, merchant: 'Gregg’s' }));
        expect(mockRpcs).toEqual([]);
    });

    it('a row that never took a free slot can still be flipped (the guard only protects allowance rows)', async () => {
        mockTookSlot = false;
        const { result } = await edit({ newSignedAmount: 20 });
        expect(result).toEqual({});
        expect(mockRow).toEqual(expect.objectContaining({ amount: 20, type: 'income' }));
        expect(mockRpcs).toEqual([{ name: 'adjust_wallet_balance', args: { p_user_id: 'u1', p_delta: 25 } }]);
    });

    it('another kind of failure is NOT read as an access refusal', async () => {
        mockServerError = { code: '42501', message: 'permission denied for table transactions' };
        const { result } = await edit({ newSignedAmount: -9 });
        expect(result.error).toEqual(mockServerError);
        expect(isAccessRequiredError(result.error)).toBe(false);
        expect(mockRow).toEqual(ORIGINAL);
    });
});

describe('the sentence the edit screens show', () => {
    it('is the one plain line, in English', () => {
        expect(allowanceEditRefused()).toBe(SENTENCE);
    });

    it('is in the pilot string list and the money-promise list (native review before non-English enrolment)', () => {
        expect(ACCESS_PILOT_UI_STRINGS).toContain(SENTENCE);
        expect(ACCESS_PILOT_MONEY_STRINGS).toContain(SENTENCE);
    });

    it.each(NON_ENGLISH)('%s: translated, brand kept, no token left, and it is what the screen gets', lang => {
        const translated = ACCESS_PILOT_TRANSLATIONS[lang]?.[SENTENCE];
        expect(typeof translated).toBe('string');
        expect(translated).not.toBe(SENTENCE);
        expect(translated).toContain('Pro');
        expect(translated).not.toMatch(/\{[a-zA-Z]+\}/);
        setActiveTranslationLanguage(lang);
        expect(allowanceEditRefused()).toBe(translated);
    });

    it('seven languages besides English', () => {
        expect([...NON_ENGLISH].sort()).toEqual(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']);
    });
});
