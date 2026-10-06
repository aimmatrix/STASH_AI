import {
    buildStandardPrompt,
    parseWhisperAction,
    parseWhisperReply,
    restoreCurrencySymbol,
    serializeWhisperReply,
} from '../lib/aiWhisperPrompt';

describe('aiWhisperPrompt', () => {
    describe('buildStandardPrompt', () => {
        const manyTransactions = Array.from({ length: 8 }, (_, i) => ({
            description: `Purchase ${i + 1}`,
            amount: -(i + 1) * 10,
        }));

        const result = buildStandardPrompt({
            weeklyAllowance: 200,
            weeklySpending: 120,
            weekProgress: 60,
            safeToSpend: 80,
            totalLocked: 500,
            dayOfWeek: 'Wednesday',
            categoryBreakdown: '- Food: Spent £50 of £100 limit',
            goalsContext: 'Savings Goals:\n- 🎌 Japan Trip [HIGH priority]: 40% done, £600 remaining',
            recentTransactions: manyTransactions,
            currencySymbol: '£',
            currencyCode: 'GBP',
        });

        it('does not re-declare a role that conflicts with the server persona', () => {
            expect(result.context).not.toMatch(/Act as/i);
            expect(result.prompt).not.toMatch(/Act as/i);
            expect(result.context).not.toMatch(/Role:/i);
            expect(result.prompt).not.toMatch(/Role:/i);
        });

        it('does not reference Time of Day but keeps Current Day', () => {
            expect(result.context).not.toMatch(/Time of Day/i);
            expect(result.prompt).not.toMatch(/Time of Day/i);
            expect(result.context).toContain('Current Day: Wednesday');
        });

        it('includes the currency symbol and the goal name', () => {
            expect(result.prompt).toContain('£');
            expect(result.context).toContain('Japan Trip');
        });

        it('caps recent transactions at 5', () => {
            const matches = result.context.match(/Purchase \d+/g) || [];
            expect(matches.length).toBe(5);
            expect(result.context).toContain('Purchase 1');
            expect(result.context).toContain('Purchase 5');
            expect(result.context).not.toContain('Purchase 6');
        });

        it('omits the recent transactions block when there are none', () => {
            const noTxns = buildStandardPrompt({
                weeklyAllowance: 200,
                weeklySpending: 120,
                weekProgress: 60,
                safeToSpend: 80,
                totalLocked: 0,
                dayOfWeek: 'Monday',
                categoryBreakdown: '- Food: Spent £0 of £100 limit',
                goalsContext: '',
                recentTransactions: [{ description: 'Starting Balance', amount: 0 }],
                currencySymbol: '£',
                currencyCode: 'GBP',
            });
            expect(noTxns.context).not.toContain('Recent transactions');
        });

        it('keeps the two literals the server fingerprints a Whisper call by', () => {
            // client-contract.md §4: the server tells the Whisper apart from the
            // payday line by these exact strings. Rewording either silently
            // drops every Whisper back to the generic chat prompt.
            expect(result.context).toContain('Weekly Total Limit:');
            expect(result.prompt).toContain("You have the user's weekly spending and savings goals above.");
        });
    });

    describe('parseWhisperReply (whisper.v2)', () => {
        it('reads a v2 reply with a log_expense action and its prefill', () => {
            const raw = JSON.stringify({
                text: 'Nothing logged since Tuesday. Chicken Republic again?',
                action: {
                    kind: 'log_expense',
                    label: 'Log it',
                    prefill: { amount: 3500, description: 'Chicken Republic', category: 'Food' },
                },
            });
            expect(parseWhisperReply(raw)).toEqual({
                text: 'Nothing logged since Tuesday. Chicken Republic again?',
                action: {
                    kind: 'log_expense',
                    label: 'Log it',
                    prefill: { amount: 3500, description: 'Chicken Republic', category: 'Food' },
                },
            });
        });

        it('reads open_atlas and open_budgets, and ignores a prefill on them', () => {
            expect(parseWhisperReply('{"text":"Food is running hot.","action":{"kind":"open_budgets","label":"Edit budget","prefill":{"amount":5}}}'))
                .toEqual({ text: 'Food is running hot.', action: { kind: 'open_budgets', label: 'Edit budget', prefill: null } });
            expect(parseWhisperReply('{"text":"Ask me before the weekend.","action":{"kind":"open_atlas","label":"Ask Atlas","prefill":null}}').action)
                .toEqual({ kind: 'open_atlas', label: 'Ask Atlas', prefill: null });
        });

        it('keeps the text and drops the button when action is null or malformed', () => {
            expect(parseWhisperReply('{"text":"On track today.","action":null}')).toEqual({ text: 'On track today.', action: null });
            expect(parseWhisperReply('{"text":"On track.","action":{"kind":"delete_everything","label":"Go"}}').action).toBeNull();
            expect(parseWhisperReply('{"text":"On track.","action":"log_expense"}').action).toBeNull();
            expect(parseWhisperReply('{"text":"On track.","action":[1]}').action).toBeNull();
        });

        it('falls back to plain text for a plain reply, broken JSON, or JSON without text', () => {
            expect(parseWhisperReply('  You have £12 left for today.  ')).toEqual({ text: 'You have £12 left for today.', action: null });
            expect(parseWhisperReply('{"text":"cut off')).toEqual({ text: '{"text":"cut off', action: null });
            // A legacy text_reply envelope is left for the caller's scrubAtlasReply.
            const legacy = '{"type":"chat","text_reply":"Coffee is 40% of your week."}';
            expect(parseWhisperReply(legacy)).toEqual({ text: legacy, action: null });
            expect(parseWhisperReply('{"text":"   ","action":{"kind":"open_atlas"}}').action).toBeNull();
            expect(parseWhisperReply('')).toEqual({ text: '', action: null });
        });

        it('unwraps a code-fenced v2 reply', () => {
            const fenced = '```json\n{"text":"Log lunch?","action":{"kind":"log_expense","label":"Log it","prefill":null}}\n```';
            expect(parseWhisperReply(fenced)).toEqual({
                text: 'Log lunch?',
                action: { kind: 'log_expense', label: 'Log it', prefill: null },
            });
        });

        it('falls back to the default label when the label is missing, empty or too long', () => {
            expect(parseWhisperAction({ kind: 'open_atlas' })).toEqual({ kind: 'open_atlas', label: null, prefill: null });
            expect(parseWhisperAction({ kind: 'open_atlas', label: '   ' })?.label).toBeNull();
            expect(parseWhisperAction({ kind: 'open_atlas', label: 'x'.repeat(25) })?.label).toBeNull();
            expect(parseWhisperAction({ kind: 'open_atlas', label: 'x'.repeat(24) })?.label).toBe('x'.repeat(24));
        });

        it('keeps only valid prefill fields', () => {
            const action = (prefill: unknown) => parseWhisperAction({ kind: 'log_expense', label: 'Log it', prefill });
            expect(action({ amount: -5, description: '', category: 7 })?.prefill).toBeNull();
            expect(action({ amount: '3500' })?.prefill).toBeNull();
            expect(action({ amount: Number.NaN })?.prefill).toBeNull();
            expect(action({ amount: 200_000_000 })?.prefill).toBeNull();
            expect(action({ amount: 4.5, description: 'x'.repeat(81) })?.prefill).toEqual({ amount: 4.5 });
            expect(action({ description: '  Greggs  ' })?.prefill).toEqual({ description: 'Greggs' });
            expect(action(null)?.prefill).toBeNull();
        });

        it('round-trips through the day cache, and old plain-text cache entries still read', () => {
            const withAction = {
                text: 'Log lunch?',
                action: { kind: 'log_expense' as const, label: null, prefill: { amount: 6 } },
            };
            expect(parseWhisperReply(serializeWhisperReply(withAction))).toEqual(withAction);
            // No action → stored as plain text, byte-identical to the old cache format.
            expect(serializeWhisperReply({ text: 'On track.', action: null })).toBe('On track.');
            expect(parseWhisperReply('On track.')).toEqual({ text: 'On track.', action: null });
        });
    });
    describe('restoreCurrencySymbol', () => {
        it('puts the symbol back on amounts the model wrote bare', () => {
            expect(restoreCurrencySymbol(
                'You have 57.27 left for today and £0 spent so far this week, leaving your pace wide open to push another 20.00 into your Interrail fund.',
                '£',
            )).toBe('You have £57.27 left for today and £0 spent so far this week, leaving your pace wide open to push another £20.00 into your Interrail fund.');
        });

        it('handles thousands separators and per-day rates', () => {
            expect(restoreCurrencySymbol('1,234.50 to go, about 57.27/day', '£')).toBe('£1,234.50 to go, about £57.27/day');
        });

        it('leaves amounts that already have a symbol or a code alone', () => {
            expect(restoreCurrencySymbol('£57.27 and $20.00 and €5.10', '£')).toBe('£57.27 and $20.00 and €5.10');
            expect(restoreCurrencySymbol('Spent GBP 57.27 so far', '£')).toBe('Spent GBP 57.27 so far');
        });

        it('leaves percentages, whole numbers and version-like numbers alone', () => {
            expect(restoreCurrencySymbol('You are 57.27% there with 5 days left', '£')).toBe('You are 57.27% there with 5 days left');
            expect(restoreCurrencySymbol('Version 2.3.10 is out', '£')).toBe('Version 2.3.10 is out');
        });

        it('does nothing without a symbol', () => {
            expect(restoreCurrencySymbol('You have 57.27 left', '')).toBe('You have 57.27 left');
        });
    });
});
