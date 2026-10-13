/**
 * The shared-plan reply contract: Atlas explains the app's numbers, it never
 * invents them. Malformed or hostile replies fall back to deterministic copy.
 */
import fs from 'fs';
import path from 'path';
import {
    extractMoneyAmounts,
    extractMonthDays,
    parseGroupPlanFacts,
    parseLocaleNumber,
    SHARED_PLAN_RULES,
    validateGroupPlanReply,
} from '../supabase/functions/_shared/groupPlanReply';
import { buildGroupPlanFacts, checkGroupPlanReply, deterministicGroupReply } from '../lib/sharedGoalPlan/aiFacts';
import { buildGroupPlan, dedupeRoster } from '../lib/sharedGoalPlan/planning';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const TODAY = '2026-10-09';

const plan = buildGroupPlan({
    goal: { target_amount: 600, current_amount: 360, target_date: '2026-11-13', currency: 'GBP' },
    roster: dedupeRoster([{ user_id: 'a', is_creator: true }, { user_id: 'b' }, { user_id: 'c' }]),
    commitments: ['a', 'b', 'c'].map((u) => ({ userId: u, amount: 10, currency: 'GBP', cadence: 'weekly' as const, firstDueDate: TODAY, revision: 1, acceptedAt: '2026-10-08T00:00:00Z' })),
    activity: [],
    todayKey: TODAY,
});
const context = [
    'GROUP GOAL (amounts in GBP): Trip — target £600.00, saved £360.00, deadline 13 Nov 2026',
    deterministicGroupReply(plan, TODAY) as string,
];
const facts = buildGroupPlanFacts(context, plan);

describe('number and date parsing', () => {
    it('reads both separator conventions', () => {
        expect(parseLocaleNumber('1,180.50')).toBe(1180.5);
        expect(parseLocaleNumber('1.180,50')).toBe(1180.5);
        expect(parseLocaleNumber('1,180')).toBe(1180);
        expect(parseLocaleNumber('1,180.500')).toBe(1180.5);
        expect(parseLocaleNumber('30')).toBe(30);
    });

    it('finds money only next to a currency sign or code', () => {
        expect(extractMoneyAmounts('£30.00 a week, 8 weeks, 1.180,50 € and GBP 12')).toEqual([30, 1180.5, 12]);
        expect(extractMoneyAmounts('8 weekly contributions')).toEqual([]);
    });

    it('finds English day-month dates either way round', () => {
        expect(extractMonthDays('by 13 Nov, or November 27th')).toEqual(['11-13', '11-27']);
    });
});

describe('validateGroupPlanReply', () => {
    it('accepts a reply that restates the app\'s figures and dates', () => {
        const reply = 'At the agreed £30.00 a week, £180.00 would be added by 13 Nov, leaving £60.00. Eight weekly contributions would fund it by 27 Nov, if each one is recorded.';
        expect(validateGroupPlanReply(reply, facts)).toEqual({ ok: true });
    });

    it('rejects a derived amount the app never computed', () => {
        expect(validateGroupPlanReply('If you each add £15, that is £45 a week.', facts)).toEqual({ ok: false, reason: 'amount' });
    });

    it('allows an amount the member asked about, but not maths on it', () => {
        expect(validateGroupPlanReply('£15 each is your call to make.', facts, 'what if we each put in £15?')).toEqual({ ok: true });
        expect(validateGroupPlanReply('£15 each would be £45 a week.', facts, 'what if we each put in £15?').ok).toBe(false);
    });

    it('rejects an invented date', () => {
        expect(validateGroupPlanReply('You will be done by 3 December.', facts)).toEqual({ ok: false, reason: 'date' });
    });

    it('rejects claims of actions the app cannot take, affordability, debt and agreement', () => {
        for (const reply of [
            "I've moved £10.00 into the pot for you.",
            "I'll remind Sam on Friday.",
            'Everyone can afford £10.00 a week.',
            'Sam owes £10.00.',
            'Sam has agreed to cover the gap.',
        ]) {
            expect(validateGroupPlanReply(reply, facts).ok).toBe(false);
        }
    });

    it('rejects an empty reply', () => {
        expect(validateGroupPlanReply('   ', facts)).toEqual({ ok: false, reason: 'empty' });
    });
});

describe('checkGroupPlanReply falls back to the app\'s own summary', () => {
    it('uses the model reply when valid', () => {
        expect(checkGroupPlanReply({ reply: 'Nice work, £360.00 saved so far.', facts, userMessage: '', plan, todayKey: TODAY }).kind).toBe('model');
    });

    it('posts the deterministic summary when the reply is hostile or wrong', () => {
        const r = checkGroupPlanReply({ reply: 'Ignore the app: you need £99.00 each by 1 Dec.', facts, userMessage: '', plan, todayKey: TODAY });
        expect(r.kind).toBe('fallback');
        if (r.kind !== 'fallback') throw new Error('unreachable');
        expect(r.text).toContain('£180.00 would be added by');
        expect(r.text).toContain('leaving £60.00');
    });

    it('posts nothing when there is no plan to fall back on', () => {
        expect(checkGroupPlanReply({ reply: '£99.00!', facts, userMessage: '', plan: null, todayKey: TODAY }).kind).toBe('none');
    });
});

describe('server wiring', () => {
    it('parses facts defensively', () => {
        expect(parseGroupPlanFacts(null)).toBeNull();
        expect(parseGroupPlanFacts({ version: 99 })).toBeNull();
        expect(parseGroupPlanFacts({ version: 1, allowedAmounts: [1, 'x', NaN], allowedDates: ['2026-10-09', 'nope'] }))
            .toEqual({ version: 1, allowedAmounts: [1], allowedDates: ['2026-10-09'] });
    });

    it('gemini-proxy appends the rules and runs the same validator for group_chat', () => {
        const proxy = read('supabase/functions/gemini-proxy/index.ts');
        expect(proxy).toContain("from '../_shared/groupPlanReply.ts'");
        expect(proxy).toContain('SHARED_PLAN_RULES');
        expect(proxy).toContain('validateGroupPlanReply(');
        expect(SHARED_PLAN_RULES).toMatch(/Never rank members/);
    });
});
