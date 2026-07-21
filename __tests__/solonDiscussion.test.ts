/**
 * __tests__/solonDiscussion.test.ts
 *
 * Unit tests for the pure Solon Discuss contract (lib/solonDiscussion.ts).
 * Covers prompt details, amount formatting, missing optional data, legacy
 * raw/encoded/malformed params, canonical routing, and no double-encoding.
 */

import {
    SOLON_ASSISTANT_PATH,
    SOLON_DISCUSSION_DEFAULT_CURRENCY,
    buildPreSpendDiscussRoute,
    buildPreSpendPrompt,
    buildReactiveFlagDiscussRoute,
    buildReactiveFlagPrompt,
    buildSolonAskRoute,
    legacyFlagParamToAskRoute,
    legacyImpulseParamToAskRoute,
    parseLegacyQueryJson,
    parseLegacySolonFlagParam,
    parseLegacySolonImpulseParam,
    resolveLegacySolonDiscussRoute,
} from '../lib/solonDiscussion';

describe('buildReactiveFlagPrompt', () => {
    it('includes merchant, amount with currency, category, and reason', () => {
        const prompt = buildReactiveFlagPrompt({
            merchant: 'Nike',
            amount: 42,
            category: 'Shopping',
            solon_reason: 'Over 30% of safe-to-spend',
        });
        expect(prompt).toBe(
            'You flagged £42.00 at Nike (Shopping) — Over 30% of safe-to-spend. Let\'s talk about it.',
        );
    });

    it('formats amounts to two decimals and respects a custom currency symbol', () => {
        expect(
            buildReactiveFlagPrompt(
                { merchant: 'Cafe', amount: 3.5, category: 'Food' },
                '$',
            ),
        ).toContain('$3.50');
        expect(
            buildReactiveFlagPrompt(
                { merchant: 'Cafe', amount: 3.5, category: 'Food' },
                '$',
            ),
        ).not.toContain('£');
    });

    it('prefers reason over solon_reason when both are present', () => {
        const prompt = buildReactiveFlagPrompt({
            amount: 10,
            reason: 'Typed reason',
            solon_reason: 'Legacy reason',
        });
        expect(prompt).toContain('Typed reason');
        expect(prompt).not.toContain('Legacy reason');
    });

    it('omits missing optional fields and never emits undefined/null', () => {
        const noMerchant = buildReactiveFlagPrompt({
            amount: 12,
            category: 'Coffee',
            reason: 'Velocity spike',
            merchant: null,
        });
        expect(noMerchant).toBe(
            'You flagged £12.00 on Coffee — Velocity spike. Let\'s talk about it.',
        );
        expect(noMerchant).not.toMatch(/undefined|null/i);

        const amountOnly = buildReactiveFlagPrompt({ amount: 9.99 });
        expect(amountOnly).toBe('You flagged £9.99. Let\'s talk about it.');
        expect(amountOnly).not.toMatch(/undefined|null/i);

        const empty = buildReactiveFlagPrompt({
            merchant: '  ',
            category: null,
            reason: undefined,
            amount: Number.NaN,
        });
        expect(empty).toBe("Let's talk about this Solon flag.");
        expect(empty).not.toMatch(/undefined|null/i);
    });

    it('uses the default currency symbol when omitted', () => {
        expect(SOLON_DISCUSSION_DEFAULT_CURRENCY).toBe('£');
        expect(buildReactiveFlagPrompt({ amount: 1 })).toContain('£1.00');
    });
});

describe('buildPreSpendPrompt', () => {
    it('matches the historical item seed shape and appends verdict/reason', () => {
        const prompt = buildPreSpendPrompt({
            item: 'Air Max',
            amount: 120,
            category: 'Shopping',
            verdict: 'reconsider',
            reason: 'Velocity spike in Shopping',
        });
        expect(prompt).toBe(
            'I\'m thinking of buying Air Max for £120.00 (Shopping). You said reconsider — Velocity spike in Shopping. What do you reckon?',
        );
    });

    it('uses the no-item seed shape with lowercased category', () => {
        const prompt = buildPreSpendPrompt({
            amount: 25.5,
            category: 'Food',
            verdict: 'reject',
        }, '$');
        expect(prompt).toBe(
            'I\'m thinking of an impulse purchase: $25.50 on food. You said reject. What do you reckon?',
        );
    });

    it('omits missing optional data without leaking undefined/null', () => {
        const prompt = buildPreSpendPrompt({
            item: null,
            amount: 40,
            category: undefined,
            verdict: null,
            reason: '  ',
        });
        expect(prompt).toBe('I\'m thinking of an impulse purchase: £40.00. What do you reckon?');
        expect(prompt).not.toMatch(/undefined|null/i);
    });

    it('falls back to legacy seed when structured fields are empty', () => {
        expect(
            buildPreSpendPrompt({ seed: 'Legacy seed from an old link.' }),
        ).toBe('Legacy seed from an old link.');
    });

    it('falls back to a generic impulse prompt when nothing is available', () => {
        expect(buildPreSpendPrompt({})).toBe(
            "I'm thinking of an impulse purchase. What do you reckon?",
        );
    });
});

describe('parseLegacyQueryJson / legacy param parsers', () => {
    const flagObj = {
        id: 'tx-1',
        merchant: 'Tesco',
        amount: 18.2,
        category: 'Groceries',
        solon_reason: 'Late-night spend',
        solon_flagged_at: '2026-07-21T12:00:00.000Z',
    };

    const impulseObj = {
        kind: 'pre_spend',
        item: 'Headphones',
        amount: 80,
        category: 'Shopping',
        verdict: 'reconsider',
        reason: 'Big hit to safe-to-spend',
        seed: 'ignored when structured fields exist',
    };

    it('parses raw JSON objects', () => {
        expect(parseLegacyQueryJson(JSON.stringify(flagObj))).toEqual(flagObj);
        expect(parseLegacySolonFlagParam(JSON.stringify(flagObj))).toMatchObject({
            merchant: 'Tesco',
            amount: 18.2,
            category: 'Groceries',
            solon_reason: 'Late-night spend',
        });
    });

    it('parses URI-encoded-once JSON', () => {
        const encoded = encodeURIComponent(JSON.stringify(impulseObj));
        expect(parseLegacySolonImpulseParam(encoded)).toMatchObject({
            kind: 'pre_spend',
            item: 'Headphones',
            amount: 80,
            verdict: 'reconsider',
        });
    });

    it('returns null for malformed, empty, or non-object values', () => {
        expect(parseLegacyQueryJson(undefined)).toBeNull();
        expect(parseLegacyQueryJson('')).toBeNull();
        expect(parseLegacyQueryJson('not-json')).toBeNull();
        expect(parseLegacyQueryJson('%E0%A4%A')).toBeNull(); // invalid URI sequence
        expect(parseLegacyQueryJson(JSON.stringify(['array']))).toBeNull();
        expect(parseLegacyQueryJson(JSON.stringify('string'))).toBeNull();
        expect(parseLegacySolonFlagParam('{bad')).toBeNull();
        expect(parseLegacySolonImpulseParam(null)).toBeNull();
    });

    it('accepts expo-router string[] param shapes', () => {
        const raw = JSON.stringify(flagObj);
        expect(parseLegacySolonFlagParam([raw])?.merchant).toBe('Tesco');
    });

    it('coerces finite numeric-string amounts from legacy payloads', () => {
        expect(
            parseLegacySolonFlagParam(JSON.stringify({ amount: '120.50' }))?.amount,
        ).toBe(120.5);
        expect(
            parseLegacySolonImpulseParam(JSON.stringify({ amount: 'not-a-number' }))?.amount,
        ).toBeNull();
    });

    it('trims blank strings to null on mapped payloads', () => {
        const parsed = parseLegacySolonImpulseParam(
            JSON.stringify({ item: '  ', amount: 10, category: 'Food', reason: '' }),
        );
        expect(parsed).toEqual({
            kind: undefined,
            item: null,
            amount: 10,
            category: 'Food',
            verdict: null,
            reason: null,
            seed: null,
        });
    });
});

describe('canonical routing', () => {
    it('buildSolonAskRoute returns /assistant/solon?ask=<encoded prompt>', () => {
        const prompt = 'You flagged £10.00 at Nike (Shopping). Let\'s talk about it.';
        const route = buildSolonAskRoute(prompt);
        expect(route.startsWith(`${SOLON_ASSISTANT_PATH}?ask=`)).toBe(true);
        const encoded = route.slice(`${SOLON_ASSISTANT_PATH}?ask=`.length);
        expect(decodeURIComponent(encoded)).toBe(prompt);
    });

    it('typed helpers build discuss routes from payloads', () => {
        const flagRoute = buildReactiveFlagDiscussRoute({
            merchant: 'Nike',
            amount: 42,
            category: 'Shopping',
            reason: 'Too rich',
        });
        expect(flagRoute.startsWith('/assistant/solon?ask=')).toBe(true);
        expect(decodeURIComponent(flagRoute.split('ask=')[1]!)).toContain('Nike');

        const impulseRoute = buildPreSpendDiscussRoute({
            item: 'Lamp',
            amount: 30,
            category: 'Home',
        }, '€');
        expect(decodeURIComponent(impulseRoute.split('ask=')[1]!)).toContain('€30.00');
    });

    it('applies exactly one URL-encoding layer (no double-encoding)', () => {
        const prompt = 'Cost is £12.50 — talk?';
        const route = buildSolonAskRoute(prompt);
        const encoded = route.slice(`${SOLON_ASSISTANT_PATH}?ask=`.length);

        // One decode restores the prompt; a second decode must not be required.
        expect(decodeURIComponent(encoded)).toBe(prompt);
        // Double-encoding would turn `%` into `%25` (e.g. `%20` → `%2520`).
        expect(encoded.includes('%2520')).toBe(false);
        expect(encoded.includes('%253F')).toBe(false);
        expect(encoded).toBe(encodeURIComponent(prompt));
    });

    it('legacy flag/impulse helpers produce canonical ask routes', () => {
        const flagRaw = JSON.stringify({
            merchant: 'Boots',
            amount: 9,
            category: 'Health',
            solon_reason: 'Caution',
        });
        const flagRoute = legacyFlagParamToAskRoute(encodeURIComponent(flagRaw));
        expect(flagRoute).toBe(
            buildSolonAskRoute(
                buildReactiveFlagPrompt({
                    merchant: 'Boots',
                    amount: 9,
                    category: 'Health',
                    solon_reason: 'Caution',
                }),
            ),
        );

        const impulseRaw = JSON.stringify({
            kind: 'pre_spend',
            amount: 50,
            category: 'Shopping',
            verdict: 'allow',
        });
        const impulseRoute = legacyImpulseParamToAskRoute(impulseRaw, '$');
        expect(impulseRoute).toBe(
            buildPreSpendDiscussRoute(
                { amount: 50, category: 'Shopping', verdict: 'allow' },
                '$',
            ),
        );
    });

    it('resolveLegacySolonDiscussRoute prefers solonFlag and returns null when malformed', () => {
        const flag = JSON.stringify({ merchant: 'A', amount: 1, category: 'B' });
        const impulse = JSON.stringify({ kind: 'pre_spend', amount: 2, category: 'C' });
        const resolved = resolveLegacySolonDiscussRoute({
            solonFlag: flag,
            solonImpulse: impulse,
        });
        expect(resolved).toBe(legacyFlagParamToAskRoute(flag));
        expect(resolveLegacySolonDiscussRoute({ solonFlag: '%%%', solonImpulse: '%%%' })).toBeNull();
        expect(
            resolveLegacySolonDiscussRoute({ solonImpulse: impulse }),
        ).toBe(legacyImpulseParamToAskRoute(impulse));
        expect(
            resolveLegacySolonDiscussRoute({ solonFlag: '{bad', solonImpulse: impulse }),
        ).toBe(legacyImpulseParamToAskRoute(impulse));
    });
});
