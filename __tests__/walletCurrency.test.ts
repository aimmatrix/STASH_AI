/**
 * lib/walletCurrency.ts — the wallet currency every client transactions insert
 * stamps, and the rule a wallet-currency change uses to pick the rows whose
 * money is in the old currency.
 *
 * Regression for 2026-09-22: transactions.currency_code defaults to 'GBP' and
 * no client insert set it, so an NGN wallet's expenses were tagged GBP and
 * Atlas's spending review dropped them as foreign currency.
 */
import {
    currencyCodeField,
    isWalletCurrencyTxn,
    knownWalletCurrency,
    normalizeCurrencyCode,
    rememberWalletCurrency,
    resolveWalletCurrency,
} from '../lib/walletCurrency';

/** A client whose profiles read resolves to `result` (or never, or throws). */
function profilesClient(result: unknown | 'hang' | 'throw') {
    const maybeSingle = jest.fn(() => {
        if (result === 'throw') throw new Error('offline');
        if (result === 'hang') return new Promise(() => {});
        return Promise.resolve(result);
    });
    const eq = jest.fn(() => ({ maybeSingle }));
    const select = jest.fn(() => ({ eq }));
    const from = jest.fn(() => ({ select }));
    return { client: { from }, from, select, eq };
}

// The remembered value is module state: park it on an unrelated user first.
beforeEach(() => rememberWalletCurrency('someone-else', 'USD'));

describe('normalizeCurrencyCode / currencyCodeField', () => {
    it('upper-cases and trims a three-letter code', () => {
        expect(normalizeCurrencyCode(' ngn ')).toBe('NGN');
        expect(currencyCodeField('eur')).toEqual({ currency_code: 'EUR' });
    });

    it('rejects anything that is not a currency code, so the column default applies', () => {
        for (const bad of [null, undefined, '', 'NG', 'NAIRA', '₦', 12, {}]) {
            expect(normalizeCurrencyCode(bad)).toBeNull();
        }
        expect(currencyCodeField(null)).toEqual({});
        expect(currencyCodeField(undefined)).toEqual({});
    });
});

describe('remembered wallet currency', () => {
    it('is per user — another user never gets it', () => {
        rememberWalletCurrency('user-1', 'NGN');
        expect(knownWalletCurrency('user-1')).toBe('NGN');
        expect(knownWalletCurrency('user-2')).toBeNull();
        expect(knownWalletCurrency(null)).toBeNull();
    });

    it('ignores an invalid code instead of forgetting the good one', () => {
        rememberWalletCurrency('user-1', 'NGN');
        rememberWalletCurrency('user-1', '');
        rememberWalletCurrency(undefined, 'EUR');
        expect(knownWalletCurrency('user-1')).toBe('NGN');
    });
});

describe('resolveWalletCurrency', () => {
    it('uses the remembered currency without a network read', async () => {
        rememberWalletCurrency('user-1', 'NGN');
        const { client, from } = profilesClient({ data: { currency_code: 'EUR' }, error: null });
        await expect(resolveWalletCurrency(client, 'user-1')).resolves.toBe('NGN');
        expect(from).not.toHaveBeenCalled();
    });

    it('reads profiles.currency_code when nothing is remembered, and remembers it', async () => {
        const { client, from, eq } = profilesClient({ data: { currency_code: 'ngn' }, error: null });
        await expect(resolveWalletCurrency(client, 'user-1')).resolves.toBe('NGN');
        expect(from).toHaveBeenCalledWith('profiles');
        expect(eq).toHaveBeenCalledWith('id', 'user-1');
        expect(knownWalletCurrency('user-1')).toBe('NGN');
    });

    it('returns null when the read fails, errors or has no currency', async () => {
        await expect(resolveWalletCurrency(profilesClient('throw').client, 'user-1')).resolves.toBeNull();
        await expect(resolveWalletCurrency(profilesClient({ data: null, error: { message: 'x' } }).client, 'user-1')).resolves.toBeNull();
        await expect(resolveWalletCurrency(profilesClient({ data: { currency_code: null }, error: null }).client, 'user-1')).resolves.toBeNull();
        await expect(resolveWalletCurrency({ from: () => ({}) }, 'user-1')).resolves.toBeNull();
        await expect(resolveWalletCurrency(profilesClient('throw').client, null)).resolves.toBeNull();
    });

    it('gives up after 3s so a stalled read cannot strand a save', async () => {
        jest.useFakeTimers();
        try {
            const pending = resolveWalletCurrency(profilesClient('hang').client, 'user-1');
            jest.advanceTimersByTime(3000);
            await expect(pending).resolves.toBeNull();
        } finally {
            jest.useRealTimers();
        }
    });

    it('lets a currency switch that lands mid-read win over the stale read', async () => {
        let finish: (v: unknown) => void = () => {};
        const maybeSingle = jest.fn(() => new Promise((r) => { finish = r; }));
        const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) };
        const pending = resolveWalletCurrency(client, 'user-1');
        rememberWalletCurrency('user-1', 'EUR');
        finish({ data: { currency_code: 'NGN' }, error: null });
        await expect(pending).resolves.toBe('EUR');
        expect(knownWalletCurrency('user-1')).toBe('EUR');
    });
});

describe('isWalletCurrencyTxn', () => {
    const none = new Set<string>();
    const linked = new Set(['acct-linked']);

    it('counts untagged rows and rows tagged with the wallet currency', () => {
        expect(isWalletCurrencyTxn({ currency_code: null }, 'NGN', none)).toBe(true);
        expect(isWalletCurrencyTxn({}, 'NGN', none)).toBe(true);
        expect(isWalletCurrencyTxn({ currency_code: 'NGN' }, 'NGN', none)).toBe(true);
        expect(isWalletCurrencyTxn({ currency_code: 'ngn' }, 'NGN', none)).toBe(true);
    });

    it("treats the legacy 'GBP' column default on a manual row as wallet money", () => {
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', external_id: null }, 'NGN', none)).toBe(true);
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', external_id: 'local:abc' }, 'NGN', none)).toBe(true);
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', external_id: 'subscription:x:2026-09-01' }, 'NGN', none)).toBe(true);
    });

    it('never counts a linked-account row — the provider sets its currency', () => {
        expect(isWalletCurrencyTxn({ currency_code: 'EUR', bank_account_id: 'acct-linked' }, 'EUR', linked)).toBe(false);
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', bank_account_id: 'acct-linked' }, 'NGN', linked)).toBe(false);
    });

    it('counts a manual-account row like a wallet row', () => {
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', bank_account_id: 'acct-manual' }, 'NGN', linked)).toBe(true);
    });

    it('trusts split-ledger tags, which are stamped on purpose', () => {
        expect(isWalletCurrencyTxn({ currency_code: 'GBP', external_id: 'split:p1:payer' }, 'NGN', none)).toBe(false);
        expect(isWalletCurrencyTxn({ currency_code: 'NGN', external_id: 'split:p1:payer' }, 'NGN', none)).toBe(true);
    });

    it('leaves a row tagged with a third currency alone', () => {
        expect(isWalletCurrencyTxn({ currency_code: 'EUR' }, 'NGN', none)).toBe(false);
        // A retry after a partial switch sees already-moved rows as foreign, so
        // it does not convert them twice.
        expect(isWalletCurrencyTxn({ currency_code: 'USD' }, 'NGN', none)).toBe(false);
    });
});
