import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { checkPurchase, extractPurchase, purchaseVerdictSentence, readPurchaseContext } from '../supabase/functions/_shared/purchaseCheck';
import { localizedCopy } from '../supabase/functions/_shared/localizedCopy';
import { finalizeAtlasResponse, rewriteClaimWithoutCard } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';

const moneyTokens = (text: string) => (text.match(/[£€]\d(?:[\d,.]*\d)?/g) ?? []).sort();

describe('deterministic financial reply language', () => {
    it.each(['GBP', 'EUR'])('localizes all verdict branches without changing %s amounts or computed data', currency => {
        const symbol = currency === 'GBP' ? '£' : '€';
        const context = readPurchaseContext(JSON.stringify({ currency, wallet_balance: `${symbol}300.00`, safe_to_spend_today: `${symbol}30.00`, true_safe_to_spend: `${symbol}210.00`, cashflow: { cycle_days_remaining: 7 } }));
        const purchase = extractPurchase(`Can I buy Save for ${symbol}20 today?`, currency, '2026-10-14')!;
        const base = checkPurchase(context, purchase, '2026-10-14');
        const variants = [
            { ...base, verdict: null },
            { ...base, verdict: 'no_price' as const },
            { ...base, verdict: 'no_price' as const, foreign_price: { amount: 20, currency: 'USD' } },
            ...(['yes', 'yes_if', 'not_yet'] as const).map(verdict => ({ ...base, verdict, per: 'month' as const, item: 'Save', daily_impact: 5, daily_allowance: 30, yearly_cost: 1825 })),
            { ...base, verdict: 'yes' as const, per_day_after: 25 },
            { ...base, verdict: 'yes' as const, per_day_after: null },
            { ...base, verdict: 'yes_if' as const, reason_code: 'uses_future_days', per_day_after: 25 },
            { ...base, verdict: 'yes_if' as const, reason_code: 'uses_future_days', per_day_after: null },
            { ...base, verdict: 'yes_if' as const, reason_code: 'tight_until_next_money', left_after: 12.34 },
            { ...base, verdict: 'yes_if' as const, reason_code: 'other', window: 'weekend' as const },
            { ...base, verdict: 'not_yet' as const, shortfall: 40, weekly_save: 20, weeks_to_save: 1 },
            { ...base, verdict: 'not_yet' as const, shortfall: 40, weekly_save: 20, weeks_to_save: 2, window: 'date' as const, window_date: '2026-10-20' },
        ];
        for (const check of variants) {
            const before = JSON.stringify(check);
            for (const persona of ['atlas', 'solon'] as const) {
                const english = purchaseVerdictSentence(check, currency, { persona });
                for (const language of SUPPORTED_LANGUAGE_CODES) {
                    const text = purchaseVerdictSentence(check, currency, { persona, language });
                    expect(moneyTokens(text)).toEqual(moneyTokens(english));
                    expect(text).not.toMatch(/\{\w+\}/);
                    if (language === 'en') expect(text).toBe(english);
                    else {
                        expect(text).not.toBe(english);
                        expect(text).not.toMatch(/Yes,|Only if|Not yet:|You can spend|I can't see/);
                    }
                    if (check.per !== 'once' && check.verdict === 'yes') expect(text).toContain('Save');
                }
            }
            expect(JSON.stringify(check)).toBe(before);
        }
    });
    it('keeps interpolated personal text literal, including replacement syntax and braces', () => {
        expect(localizedCopy('To do it yourself, {directions}.', 'nl', { directions: 'Save {cost} $&' })).toBe('Zo doe je het zelf: Save {cost} $&.');
    });
    it('localizes an empty provider reply and honest manual directions', () => {
        const input: AtlasTurnInput = {
            persona: 'atlas', voiceCall: false, userMessage: 'hello', history: [], contextJSON: '{}',
            regionCode: 'GB', currencySymbol: '£', currencyCode: 'GBP', affordabilityEnabled: false,
            nearbyMode: 'off', hasLocation: false, halalOnly: null, roastMode: false, shoppingListAttached: false,
            coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: 'Respond ONLY in Dutch.', replyLanguage: 'nl', now: Date.parse('2026-10-14T12:00:00Z'),
        };
        const output = JSON.parse(finalizeAtlasResponse({ text: '' }, input).envelope);
        expect(output.text_reply).toBe('Ik ben de draad kwijt. Kun je je vraag nog eens stellen?');
        const repaired = rewriteClaimWithoutCard("I've created your goal.", 'create_goal', null, null, 'nl');
        expect(repaired.rewritten).toBe(true);
        expect(repaired.text).toContain('Ik kan dit hier niet aanpassen.');
        expect(repaired.text).toContain('Nieuw spaardoel');
        expect(repaired.text).not.toContain('Goals tab');
    });
});
