/**
 * __tests__/atlasCardProseAgreement.test.ts
 *
 * Atlas's affordability card and the prose above it must state the same
 * verdict and date. Seen 14 Oct: prose "Yes, if you go easy after…" under a card
 * reading "Yes, if you wait until Tue". Root cause: for a yes_if judged against
 * today the purchase check sets wait_until (the card headline is "Yes, if you
 * wait until {date}", lib/affordabilityResult.ts), while the verdict sentence the
 * prompt hands Atlas said "go easy after". The sentence now states the card's
 * condition and date, and an English finalizer backstop replaces prose that
 * names another condition, another weekday, or the opposite verdict.
 */
import {
    finalizeAtlasResponse,
    purchaseFallbackEnvelope,
} from '../supabase/functions/_shared/atlasResponse';
import { cardProseConflict, isEnglishReplyDirective } from '../supabase/functions/_shared/affordabilityProse';
import { ENGLISH_ONLY_DIRECTIVE, languageDirective } from '../supabase/functions/_shared/language';
import { checkPurchase, purchaseVerdictSentence, readPurchaseContext, toAffordabilityResult, type AffordabilityResult } from '../supabase/functions/_shared/purchaseCheck';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import type { UserSignals } from '../supabase/functions/_shared/userSignals';

const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'affordability_result.v1'];
const signals = {
    version: 1, timezone: 'Africa/Lagos', timezone_source: 'profile', today: '2026-09-24', local_time: '13:00', local_hour: 13,
    currency: 'NGN', app_version: null,
    activity: { expenses_today: 1, expenses_7d: 10, expenses_30d: 39, log_days_7d: 7, days_since_last_expense: 0, spent_today: 1500, other_currency_expenses_30d: 0 },
    budgets: [], recent_expenses: [], usual_merchants: [], memory: null, failed: [], elapsed_ms: 12,
} as unknown as UserSignals;
const ctx = JSON.stringify({ currency: 'NGN', wallet_balance: '₦48000.00', safe_to_spend_today: '₦1500.00', true_safe_to_spend: '₦45000.00', cashflow: { cycle_days_remaining: 7 }, current_date: 'Thursday, 24 September 2026' });
const turn = (o: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({
    persona: 'atlas', voiceCall: false, userMessage: 'abeg I fit buy suya 2k today?', history: [], contextJSON: ctx,
    regionCode: 'NG', currencySymbol: '₦', currencyCode: 'NGN', affordabilityEnabled: true, nearbyMode: 'no_location',
    hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced',
    solonCharacter: 'solon', languageDirective: ENGLISH_ONLY_DIRECTIVE, now: Date.parse('2026-09-24T12:00:00Z'),
    clientCaps: CAPS, userSignals: signals, ...o,
} as AtlasTurnInput);
const reply = (text_reply: string) => JSON.stringify({ type: 'chat', text_reply, action_proposal: null });
const finalize = (text: string, o: Partial<AtlasTurnInput> = {}) => {
    const out = finalizeAtlasResponse({ text: reply(text) }, turn(o));
    return { env: JSON.parse(out.envelope), telemetry: out.telemetry };
};

const card = (o: Partial<AffordabilityResult>): AffordabilityResult => ({
    version: 1, verdict: 'yes_if', currency: 'NGN', item: 'suya', price: 2000, per: 'once', split_ways: null, your_share: null,
    window: 'today', window_days: 1, window_budget: 1500, left_after: 8500, per_day_after: 1214, ceiling: 10500,
    next_money_date: null, wait_until: '2026-09-25', daily_impact: null, yearly_cost: null, reason_code: 'uses_future_days', ...o,
});

describe('the verdict sentence states the card’s condition and date', () => {
    const res = checkPurchase(readPurchaseContext(ctx), {
        item: 'suya', price: 2000, per: 'once', window: 'today', currency: 'NGN',
    } as never, '2026-09-24T12:00:00Z');

    it('Atlas: "Yes, if you wait until <date>", never "go easy after"', () => {
        expect(res).toMatchObject({ verdict: 'yes_if', reason_code: 'uses_future_days', wait_until: '2026-09-25' });
        const sentence = purchaseVerdictSentence(res, 'NGN');
        expect(sentence).toMatch(/^Yes, if you wait until Friday 25 September: /);
        expect(sentence).not.toMatch(/go easy/i);
        expect(purchaseVerdictSentence(res, 'NGN', { persona: 'atlas' })).toBe(sentence);
    });

    it('Solon (no card) keeps his own wording', () => {
        expect(purchaseVerdictSentence(res, 'NGN', { persona: 'solon' })).toMatch(/^Only if you go easy after/);
    });

    it('the failed-model fallback carries the same date as its card', () => {
        const env = JSON.parse(purchaseFallbackEnvelope(turn())!);
        expect(env.affordability_result).toMatchObject({ verdict: 'yes_if', wait_until: '2026-09-25' });
        expect(env.text_reply).toMatch(/^Yes, if you wait until Friday 25 September/);
    });
});

describe('cardProseConflict', () => {
    it('flags another condition or another weekday under a wait-until card', () => {
        expect(cardProseConflict('Yes, if you go easy after: ₦2,000 is more than today’s ₦1,500.', card({}))).toBe('other_condition');
        expect(cardProseConflict('You can, but go easy for the rest of the week.', card({}))).toBe('other_condition');
        expect(cardProseConflict('Yes, if you wait until Tuesday.', card({}))).toBe('other_date');
        expect(cardProseConflict('Yes, go for it.', card({}))).toBe('missing_condition');
    });
    it('passes prose that says the card’s verdict and date', () => {
        expect(cardProseConflict('Yes, if you wait until Friday: ₦2,000 is more than today’s ₦1,500.', card({}))).toBeNull();
        expect(cardProseConflict('Hold on till Fri 25 Sep and it fits.', card({}))).toBeNull();
        expect(cardProseConflict('Not yet. Wait until Friday and your daily allowance covers it.', card({}))).toBeNull();
    });
    it('flags the opposite verdict on a yes or not-yet card, and leaves hedged openers alone', () => {
        expect(cardProseConflict('Yes, go for it!', card({ verdict: 'not_yet', wait_until: null }))).toBe('approves_not_yet');
        expect(cardProseConflict('Yes, if you find it cheaper.', card({ verdict: 'not_yet', wait_until: null }))).toBeNull();
        expect(cardProseConflict('No, hold off.', card({ verdict: 'yes', wait_until: null }))).toBe('refuses_yes');
        expect(cardProseConflict('No problem, it fits.', card({ verdict: 'yes', wait_until: null }))).toBeNull();
        expect(cardProseConflict('You can spend up to ₦1,500.', card({ verdict: 'no_price', wait_until: null }))).toBeNull();
    });
    it('reads only English replies', () => {
        expect(isEnglishReplyDirective('')).toBe(true);
        expect(isEnglishReplyDirective(ENGLISH_ONLY_DIRECTIVE)).toBe(true);
        expect(isEnglishReplyDirective(languageDirective('nl'))).toBe(false);
    });
});

describe('finalizeAtlasResponse keeps the prose and the card in agreement', () => {
    it('replaces "go easy after" under a wait-until card with the card’s verdict and date', () => {
        const { env, telemetry } = finalize('Yes, if you go easy after: ₦2,000 is more than today’s ₦1,500.');
        expect(env.affordability_result).toMatchObject({ verdict: 'yes_if', wait_until: '2026-09-25' });
        expect(env.text_reply).toMatch(/^Yes, if you wait until Friday 25 September: /);
        expect(telemetry.cardProseRepaired).toBe(true);
    });
    it('also for the legacy empty English marker', () => {
        expect(finalize('Yes, if you go easy after.', { languageDirective: '' }).env.text_reply).toMatch(/^Yes, if you wait until Friday 25 September/);
    });
    it('keeps prose that already agrees, byte for byte', () => {
        const text = 'Yes, if you wait until Friday. Today you have ₦1,500 left.';
        const { env, telemetry } = finalize(text);
        expect(env.text_reply).toBe(text);
        expect(telemetry.cardProseRepaired).toBe(false);
    });
    it('leaves translated replies, replies without a card and Solon alone', () => {
        const text = 'Yes, if you go easy after.';
        expect(finalize(text, { languageDirective: languageDirective('nl') }).env.text_reply).toBe(text);
        expect(finalize(text, { clientCaps: ['envelope.v1', 'type.chat'] }).env).not.toHaveProperty('affordability_result');
        expect(finalize(text, { clientCaps: ['envelope.v1', 'type.chat'] }).env.text_reply).toBe(text);
        expect(finalize('Only if you go easy after.', { persona: 'solon' }).telemetry.cardProseRepaired).toBe(false);
    });
});

it('a not_yet card never sits under a plain yes', () => {
    const { env } = finalize('Yes, go for it!', { userMessage: 'abeg I fit buy suya 20k today?' });
    expect(env.affordability_result?.verdict).toBe('not_yet');
    expect(env.text_reply).toMatch(/^Not yet/);
});

it('the same date reaches the card the user sees', () => {
    const res = toAffordabilityResult(checkPurchase(readPurchaseContext(ctx), { item: 'suya', price: 2000, per: 'once', window: 'today', currency: 'NGN' } as never, '2026-09-24T12:00:00Z'))!;
    expect(res.wait_until).toBe('2026-09-25');
});
