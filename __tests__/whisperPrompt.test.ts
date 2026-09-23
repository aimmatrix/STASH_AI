// The server side of the AI Whisper card (supabase/functions/_shared/whisperPrompt.ts):
// how gemini-proxy's `chat` action recognises the Whisper, cleans the client's
// context, picks the ONE thing the card is about, and shapes the reply for
// shipped builds (plain text) and whisper.v2 clients ({"text","action"}).

import fs from 'fs';
import path from 'path';

import { buildStandardPrompt, parseWhisperReply } from '../lib/aiWhisperPrompt';
import {
    classifyChatCall,
    cleanWhisperContext,
    CLIENT_ERROR_TEXTS,
    finalizeWhisperText,
    planWhisper,
    serializeWhisperResult,
    tightestBudget,
    whisperAction,
    whisperFallbackText,
    whisperTaskBlock,
    WHISPER_CONTEXT_MAX_CHARS,
    WHISPER_MAX_CHARS,
    WHISPER_V2_CAP,
} from '../supabase/functions/_shared/whisperPrompt';
import type { UserSignals } from '../supabase/functions/_shared/userSignals';

function standardPrompt(overrides: Partial<Parameters<typeof buildStandardPrompt>[0]> = {}) {
    return buildStandardPrompt({
        weeklyAllowance: 120,
        weeklySpending: 96,
        weekProgress: 80,
        safeToSpend: 9.5,
        totalLocked: 0,
        dayOfWeek: 'Wednesday',
        categoryBreakdown: '- Food: Spent £170 of £200 limit',
        goalsContext: 'Savings Goals:\n- Emergency fund [HIGH priority]: 30% done',
        recentTransactions: [
            { description: 'Student Loan', amount: 1200 },
            { description: 'Tesco', amount: -12.4 },
        ],
        currencySymbol: '£',
        currencyCode: 'GBP',
        ...overrides,
    });
}

function signals(over: Partial<UserSignals> = {}, activity: Partial<NonNullable<UserSignals['activity']>> = {}): UserSignals {
    return {
        version: 1,
        timezone: 'Europe/London',
        timezone_source: 'profile',
        today: '2026-09-23',
        local_time: '15:10',
        local_hour: 15,
        currency: 'GBP',
        app_version: null,
        activity: {
            expenses_today: 1,
            expenses_7d: 6,
            expenses_30d: 22,
            log_days_7d: 5,
            days_since_last_expense: 0,
            spent_today: 6.2,
            other_currency_expenses_30d: 0,
            ...activity,
        },
        budgets: [],
        recent_expenses: [],
        usual_merchants: [],
        memory: null,
        failed: [],
        elapsed_ms: 40,
        ...over,
    };
}

const PAYDAY_MESSAGE = 'The user just received their payday of £1,400. Generate ONE short, motivating "Fresh Start" message (max 25 words).';

describe('classifyChatCall', () => {
    it('recognises the standard Whisper prompt the client builds', () => {
        const { context, prompt } = standardPrompt();
        expect(classifyChatCall({ userContext: context, userMessage: prompt }, null)).toBe('whisper');
    });

    it('recognises the first-impression prompt older builds could send', () => {
        expect(classifyChatCall({ userContext: 'User joined with the goal "Save" and a weekly limit of £50.', userMessage: 'The user just joined' }, null)).toBe('whisper');
    });

    it('keeps the payday "Fresh Start" line out of the takeover, even with caps', () => {
        expect(classifyChatCall({ userContext: '', userMessage: PAYDAY_MESSAGE }, null)).toBe('payday');
        expect(classifyChatCall({ userContext: '', userMessage: PAYDAY_MESSAGE }, new Set([WHISPER_V2_CAP]))).toBe('payday');
    });

    it('treats a declared whisper.v2 cap as the Whisper and anything else as other', () => {
        expect(classifyChatCall({ userContext: 'x', userMessage: 'y' }, new Set([WHISPER_V2_CAP]))).toBe('whisper');
        expect(classifyChatCall({ userContext: 'Write me a poem', userMessage: 'please' }, null)).toBe('other');
        expect(classifyChatCall(null, null)).toBe('other');
    });

    it('matches the fingerprint literals the client file promises to keep', () => {
        const src = fs.readFileSync(path.join(process.cwd(), 'lib/aiWhisperPrompt.ts'), 'utf8');
        expect(src).toContain('- Weekly Total Limit:');
        expect(src).toContain("You have the user's weekly spending and savings goals above.");
        const vault = fs.readFileSync(path.join(process.cwd(), 'components/BiometricVault.tsx'), 'utf8');
        expect(vault).toContain('The user just received their payday of');
    });
});

describe('CLIENT_ERROR_TEXTS', () => {
    it('is exactly the client error strings the Whisper card refuses to cache', () => {
        const src = fs.readFileSync(path.join(process.cwd(), 'lib/gemini_v2.ts'), 'utf8');
        const block = src.slice(src.indexOf('const CLIENT_ERROR_TEXT = {'), src.indexOf('} as const;', src.indexOf('const CLIENT_ERROR_TEXT = {')));
        const values = [...block.matchAll(/:\s*(["'])(.*?)\1,/g)].map((m) => m[2]);
        expect(values).toHaveLength(5);
        expect(new Set(values)).toEqual(new Set(CLIENT_ERROR_TEXTS));
    });
});

describe('cleanWhisperContext', () => {
    it("relabels the safe-to-spend figure as today's (it is the dashboard's daily hero number)", () => {
        const out = cleanWhisperContext(standardPrompt().context);
        expect(out).not.toMatch(/Safe to spend this week/i);
        expect(out).toContain("- Safe to spend today (what is left of today's allowance, not a weekly figure): £9.50");
    });

    it('drops a zero weekly limit and its "0% used"', () => {
        const out = cleanWhisperContext(standardPrompt({ weeklyAllowance: 0, weeklySpending: 30, weekProgress: 0 }).context);
        expect(out).not.toContain('Weekly Total Limit');
        expect(out).toContain('- Total Spent This Week: £30.00');
        expect(out).not.toContain('0% used');
    });

    it('drops the unsigned recent transactions when the server has the real ones, else labels them', () => {
        const { context } = standardPrompt();
        expect(cleanWhisperContext(context, { dropRecent: true })).not.toContain('Student Loan');
        const kept = cleanWhisperContext(context, { dropRecent: false });
        expect(kept).toContain('Student Loan');
        expect(kept).toContain('amounts are unsigned');
    });

    it('flattens the indentation, caps the length and survives junk', () => {
        const out = cleanWhisperContext(standardPrompt().context);
        expect(out.split('\n').every((l) => l === l.trim())).toBe(true);
        expect(cleanWhisperContext('x'.repeat(50_000)).length).toBeLessThanOrEqual(WHISPER_CONTEXT_MAX_CHARS);
        expect(cleanWhisperContext(undefined)).toBe('');
        expect(cleanWhisperContext(42)).toBe('');
    });
});

describe('focus → task and card button', () => {
    const usual = signals({
        usual_merchants: [{ merchant: 'Chicken Republic', count_30d: 9, usual_amount: 3500, usual_hour: 13, category: 'Food' }],
        currency: 'NGN',
    }, { expenses_today: 0, spent_today: 0, days_since_last_expense: 1 });

    it('log_usual → log_expense prefilled with the usual spend', () => {
        const plan = planWhisper(usual, { v2: true, english: true });
        expect(plan.focus.kind).toBe('log_usual');
        expect(plan.action).toEqual({
            kind: 'log_expense',
            label: 'Log Chicken Republic',
            prefill: { amount: 3500, description: 'Chicken Republic', category: 'Food' },
        });
    });

    it('labels only English users, and only when the label fits 24 characters', () => {
        const focus = { kind: 'log_usual' as const, merchant: 'Greggs', amount: 3.2, category: 'Food', usual_hour: 8 };
        expect(whisperAction(focus, null, { english: true })?.label).toBe('Log Greggs');
        expect(whisperAction(focus, null, { english: false })?.label).toBeNull();
        const long = { ...focus, merchant: 'The Very Long Coffee Company Ltd' };
        expect(whisperAction(long, null, { english: true })?.label).toBeNull();
    });

    it('drops a prefill amount the client would reject and cleans the merchant', () => {
        const focus = { kind: 'log_usual' as const, merchant: 'Bolt\nride', amount: 250_000_000, category: 'Transport', usual_hour: null };
        expect(whisperAction(focus, null, {})?.prefill).toEqual({ description: 'Bolt ride', category: 'Transport' });
    });

    it('log_nudge → an empty log form; pace → open_budgets only under budget pressure', () => {
        const gap = signals({}, { expenses_today: 0, days_since_last_expense: 4 });
        expect(planWhisper(gap, { v2: true, english: true }).action).toEqual({ kind: 'log_expense', label: null, prefill: null });

        const calm = signals({ budgets: [{ category: 'Food', monthly_limit: 200, spent_mtd: 90 }] });
        expect(planWhisper(calm, { v2: true, english: true }).action).toBeNull();

        const tight = signals({ budgets: [{ category: 'Food', monthly_limit: 200, spent_mtd: 170 }, { category: 'Transport', monthly_limit: 60, spent_mtd: 58 }] });
        expect(tightestBudget(tight)?.category).toBe('Transport');
        const plan = planWhisper(tight, { v2: true, english: true });
        expect(plan.action).toEqual({ kind: 'open_budgets', label: null, prefill: null });
        expect(plan.task).toContain('their Transport budget');
    });

    it('legacy clients get no button and a task that never promises one', () => {
        const plan = planWhisper(usual, { v2: false, english: true });
        expect(plan.action).toBeNull();
        expect(plan.task).toContain('Never mention a button');
        expect(planWhisper(usual, { v2: true, english: true }).task).toContain('never describe tapping');
    });

    it('never calls the daily figure weekly and keeps the reply plain', () => {
        for (const focus of [
            { kind: 'pace' as const },
            { kind: 'log_nudge' as const, days_since_last_expense: null },
            { kind: 'log_nudge' as const, days_since_last_expense: 3 },
        ]) {
            const task = whisperTaskBlock(focus);
            expect(task).toContain('Never call it weekly');
            expect(task).toContain('no JSON');
        }
        expect(whisperTaskBlock({ kind: 'log_nudge', days_since_last_expense: 3 })).toContain('Nothing has been logged for 3 days.');
    });
});

describe('finalizeWhisperText', () => {
    it('strips markdown, joins lines and unwraps a JSON reply', () => {
        expect(finalizeWhisperText('**Nice** pace.\n- Food is fine')).toBe('Nice pace. Food is fine');
        expect(finalizeWhisperText('{"text":"Log your lunch."}')).toBe('Log your lunch.');
        expect(finalizeWhisperText('```json\n{"text_reply":"Hi there."}\n```')).toBe('Hi there.');
        expect(finalizeWhisperText('{"broken": ')).toBe('');
    });

    it('caps at 320 characters on a clean break', () => {
        const long = `${'You spent a fair bit on food this week. '.repeat(12)}End`;
        const out = finalizeWhisperText(long);
        expect(out.length).toBeLessThanOrEqual(WHISPER_MAX_CHARS);
        expect(out.endsWith('.')).toBe(true);
    });

    it('never returns a client error string or nothing-as-something', () => {
        for (const e of CLIENT_ERROR_TEXTS) expect(finalizeWhisperText(e)).toBe('');
        expect(finalizeWhisperText('   ')).toBe('');
        expect(finalizeWhisperText(undefined)).toBe('');
    });
});

describe('reply shapes', () => {
    it('legacy clients get plain text; v2 clients get JSON the client parses back', () => {
        const action = { kind: 'log_expense' as const, label: 'Log Greggs', prefill: { amount: 3.2, description: 'Greggs', category: 'Food' } };
        const legacy = serializeWhisperResult('Log your Greggs.', action, false);
        expect(legacy).toBe('Log your Greggs.');
        expect(parseWhisperReply(legacy)).toEqual({ text: 'Log your Greggs.', action: null });

        const v2 = serializeWhisperResult('Log your Greggs.', action, true);
        expect(parseWhisperReply(v2)).toEqual({ text: 'Log your Greggs.', action });
        expect(parseWhisperReply(serializeWhisperResult('Pace is fine.', null, true))).toEqual({ text: 'Pace is fine.', action: null });
    });

    it('has a truthful English fallback for log nudges only', () => {
        expect(whisperFallbackText({ kind: 'log_usual', merchant: 'Chicken Republic', amount: 3500, category: 'Food', usual_hour: 13 }, 'NGN'))
            .toBe("Nothing logged yet today. If you've been to Chicken Republic (usually ₦3,500), log it so today's number stays right.");
        expect(whisperFallbackText({ kind: 'log_nudge', days_since_last_expense: 5 }, 'GBP')).toContain('5 days');
        expect(whisperFallbackText({ kind: 'pace' }, 'GBP')).toBeNull();
        for (const f of [
            whisperFallbackText({ kind: 'log_nudge', days_since_last_expense: null }, 'GBP')!,
            whisperFallbackText({ kind: 'log_usual', merchant: '', amount: null, category: 'Food', usual_hour: null }, 'GBP')!,
        ]) {
            expect(f.length).toBeLessThanOrEqual(WHISPER_MAX_CHARS);
            expect(CLIENT_ERROR_TEXTS.has(f)).toBe(false);
        }
    });
});
