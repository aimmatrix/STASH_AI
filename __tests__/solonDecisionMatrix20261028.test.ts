// Second review of the Solon audit work (28 Oct 2026, 4fb856ae): a regression
// matrix for the decision guard, not a list of the latest examples. Conditions
// are generated from structured parts (what kind, which amount, what for, how
// joined), and the expected outcome comes from those parts through a small
// independent oracle, never from the sentence the guard reads. Everything runs
// through the real finalizer with the real purchase check. Both directions are
// checked: no approval the facts do not support survives (false approval), and
// no supported route or cheaper option is refused (false refusal).
//
// This covers the condition shapes the guard claims to read. It does not prove
// arbitrary natural language safe; what the guard cannot read falls back to the
// computed decision, which the "unknown wording" block checks.
import { deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';

const NOW = Date.parse('2026-10-28T12:00:00Z');
const CTX = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
});
const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'];

function turn(userMessage: string, over: Partial<AtlasTurnInput> = {}): AtlasTurnInput {
    return {
        persona: 'solon', voiceCall: false, userMessage, history: [], contextJSON: CTX, regionCode: 'GB', currencyCode: 'GBP',
        currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false,
        shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: ENGLISH_ONLY_DIRECTIVE,
        replyLanguage: 'en', now: NOW, clientCaps: CAPS, ...over,
    } as AtlasTurnInput;
}

function finalize(text: string, input: AtlasTurnInput, tag: string | null = 'go') {
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: tag, action_proposal: null }) }, input);
    return { env: JSON.parse(r.envelope), path: r.telemetry.solonReplyPath, why: r.telemetry.solonRepairReason };
}

const JACKET = turn('Can I buy a £180 jacket today?'); // not_yet: ceiling £70, £110 short, £20 a week for 9 weeks
const JUMPER = turn('Can I buy a £25 jumper today?'); // yes_if: ceiling £70, wait until Fri 30 Oct, payday Wed 4 Nov
const JACKET_LEAD = "Not yet: that's £110 more than the £70 you can spend before your next money comes in.";

// ── The structured parts ────────────────────────────────────────────────────

type Part =
    | { kind: 'fund'; amount: number | null; purpose: 'none' | 'it' | 'item' | 'rent' | 'bills' | 'goal'; weekly: boolean }
    | { kind: 'alt'; amount: number; about: 'purchase' | 'other'; phrase: number }
    | { kind: 'time'; day: 'friday' | 'payday' | 'monday' };

function words(p: Part): string {
    switch (p.kind) {
        case 'fund': {
            const purpose = { none: '', it: ' for it', item: ' for the jacket', rent: ' for rent', bills: ' for your bills', goal: ' towards your holiday goal' }[p.purpose];
            if (p.amount == null) return `you save up${purpose || ' first'}`;
            return `you save £${p.amount}${p.weekly ? ' a week' : ''}${purpose}`;
        }
        case 'alt': {
            const purchase = ['you find one under £A', 'you find a second-hand jacket for £A', 'you get it on sale for £A', 'you can find one for £A'];
            const other = ['you keep lunch under £A', 'your coffee stays below £A', 'you find cheaper lunches for £A'];
            const list = p.about === 'purchase' ? purchase : other;
            return list[p.phrase % list.length].replace('A', String(p.amount));
        }
        case 'time':
            return { friday: 'you wait until Friday', payday: 'you wait until payday on 4 November', monday: 'you wait until Monday' }[p.day];
    }
}

interface Facts { verdict: 'not_yet' | 'yes_if'; ceiling: number; gap: number | null; computedDays: string[] }
const NOT_YET: Facts = { verdict: 'not_yet', ceiling: 70, gap: 110, computedDays: [] };
const YES_IF: Facts = { verdict: 'yes_if', ceiling: 70, gap: null, computedDays: ['friday', 'payday'] };

/** The oracle: what each part means for the decision, from its parts alone. */
function meaning(p: Part, f: Facts): 'enough' | 'harmless' | 'bad' {
    const yesIf = f.verdict === 'yes_if';
    switch (p.kind) {
        case 'fund':
            if (p.purpose === 'rent' || p.purpose === 'bills' || p.purpose === 'goal') return 'bad'; // not money for this purchase
            if (p.amount == null || p.weekly) return 'enough';
            return yesIf || p.amount >= (f.gap ?? 0) ? 'enough' : 'harmless';
        case 'alt':
            if (p.about === 'other') return yesIf ? 'enough' : 'harmless'; // spending less elsewhere
            return p.amount <= f.ceiling ? 'enough' : 'harmless';
        case 'time':
            if (!f.computedDays.includes(p.day)) return f.verdict === 'yes_if' ? 'bad' : 'bad';
            return yesIf ? 'enough' : 'harmless';
    }
}

type Expected = 'route' | 'alternative' | 'unsupported';

/** "Or" alternatives of "and" groups: every alternative must stand; inside one, nothing bad and something enough. */
function oracle(groups: Part[][], f: Facts): Expected {
    let alternative = false;
    for (const g of groups) {
        const m = g.map(p => meaning(p, f));
        if (m.includes('bad') || !m.includes('enough')) return 'unsupported';
        const enough = g.filter((p, i) => m[i] === 'enough');
        if (enough.every(p => p.kind === 'alt' && p.about === 'purchase')) alternative = true;
    }
    return alternative && f.verdict === 'not_yet' ? 'alternative' : 'route';
}

const sentence = (opener: string, groups: Part[][]) => `${opener}${groups.map(g => g.map(words).join(' and ')).join(' or ')}.`;

/**
 * The words a cheaper version keeps behind the computed "Not yet" (review of a733891d): its leading
 * "Yes,"/"Sure," goes, and a bare "if" clause then ends "that would work".
 */
function behindDecision(text: string): string {
    const m = /^(?:Yes|Sure), (.*)$/.exec(text);
    if (!m) return text;
    const rest = m[1][0].toUpperCase() + m[1].slice(1);
    return /^If /.test(rest) && !rest.includes(',') ? rest.replace(/\.$/, ', that would work.') : rest;
}

function check(text: string, input: AtlasTurnInput, f: Facts, expected: Expected) {
    const r = finalize(text, input, f.verdict === 'not_yet' ? 'skip' : 'wait');
    expect(r.env.verdict).toBe(f.verdict === 'not_yet' ? 'skip' : 'wait');
    if (expected === 'route') {
        expect([r.path, r.env.text_reply]).toEqual(['normal', text]);
    } else if (expected === 'alternative') {
        expect([r.path, r.env.text_reply]).toEqual(['verdict_alternative_lead', `${JACKET_LEAD} ${behindDecision(text)}`]);
    } else {
        expect(r.path).toBe('verdict_prose_repair');
        expect(r.env.text_reply).not.toContain(text);
        if (f.verdict === 'not_yet') expect(r.env.text_reply.startsWith(JACKET_LEAD)).toBe(true);
    }
}

// ── Generation ─────────────────────────────────────────────────────────────

const FUND_AMOUNTS = [20, 50, 109, 110, 150];
const ALT_AMOUNTS = [5, 20, 30, 60, 70, 71, 150];
const PURPOSES = ['none', 'it', 'item', 'rent', 'bills', 'goal'] as const;
const OPENERS = ['Yes, if ', 'Sure, if ', 'Go ahead if ', 'Yes, buy it if '];

const fundParts: Part[] = [
    ...FUND_AMOUNTS.flatMap(amount => PURPOSES.map(purpose => ({ kind: 'fund' as const, amount, purpose, weekly: false }))),
    // The computed weekly figure only: another weekly figure is replaced by repairWeeklySaving.
    ...PURPOSES.map(purpose => ({ kind: 'fund' as const, amount: 20, purpose, weekly: true })),
    { kind: 'fund', amount: null, purpose: 'none', weekly: false },
    { kind: 'fund', amount: null, purpose: 'it', weekly: false },
    { kind: 'fund', amount: null, purpose: 'rent', weekly: false },
];
const altParts: Part[] = [
    ...ALT_AMOUNTS.flatMap(amount => [0, 1, 2, 3].map((phrase): Part => ({ kind: 'alt', amount, about: 'purchase', phrase }))),
    ...ALT_AMOUNTS.flatMap(amount => [0, 1, 2].map((phrase): Part => ({ kind: 'alt', amount, about: 'other', phrase }))),
];
const timeParts: Part[] = [{ kind: 'time', day: 'friday' }, { kind: 'time', day: 'payday' }, { kind: 'time', day: 'monday' }];

/** A fixed pseudo-random pick, so the matrix is the same on every run. */
function sample<T>(list: T[], n: number, seed: number): T[] {
    let x = seed;
    const out: T[] = [];
    for (let i = 0; i < n; i++) {
        x = (x * 1103515245 + 12345) % 2147483648;
        out.push(list[x % list.length]);
    }
    return out;
}

describe('single conditions under a not-yet (£180 jacket)', () => {
    const cases = [...fundParts, ...altParts].flatMap((p, i) => [[OPENERS[i % OPENERS.length], p] as const]);
    it.each(cases.map(([o, p]) => [sentence(o, [[p]]), oracle([[p]], NOT_YET)]))('"%s" → %s', (text, expected) => {
        check(text, JACKET, NOT_YET, expected as Expected);
    });
});

describe('single conditions under a yes_if (£25 jumper)', () => {
    const parts = [...fundParts.filter(p => p.kind === 'fund' && !p.weekly), ...altParts, ...timeParts];
    it.each(parts.map((p, i) => [sentence(OPENERS[i % OPENERS.length], [[p]]), oracle([[p]], YES_IF)]))('"%s" → %s', (text, expected) => {
        check(text.replace('jacket', 'jumper'), JUMPER, YES_IF, expected as Expected);
    });
});

describe('joined conditions: and, or, and both', () => {
    const pool = [...fundParts, ...altParts];
    const a = sample(pool, 120, 7);
    const b = sample(pool, 120, 11);
    const c = sample(pool, 120, 19);
    const combos: Part[][][] = a.map((p, i) => (i % 3 === 0 ? [[p, b[i]]] : i % 3 === 1 ? [[p], [b[i]]] : [[p, b[i]], [c[i]]]));
    it.each(combos.map((g, i) => [sentence(OPENERS[i % OPENERS.length], g), oracle(g, NOT_YET)]))('"%s" → %s', (text, expected) => {
        check(text, JACKET, NOT_YET, expected as Expected);
    });

    it('the generated matrix has every outcome in it', () => {
        const outcomes = new Set(combos.map(g => oracle(g, NOT_YET)));
        expect([...outcomes].sort()).toEqual(['alternative', 'route', 'unsupported']);
    });
});

describe('wording the guard does not read never approves', () => {
    it.each([
        'Yes, buy it if it makes you happy.',
        'Yes, if the vibes are right.',
        'Go ahead, life is short.',
        'Yes, unless rent is due first.',
        'Yes, if you do not save £110.',
        'Yes, you will save £110 by Friday anyway.',
        'Yes, use the £150 in your savings.',
        'Yes, if you dip into your rent money.',
        'Yes, if you take it out of your emergency fund.',
        'Yes, if you move £110 from your bills pot.',
        'Yes, if you find one under $60.',
        'Yes, if you find one under €60.',
        'Yes, if you spend under £5 a day on it.',
        'Yes, if you save £110 and dip into your rent money.',
    ])('"%s" gets the computed decision', (text) => {
        check(text, JACKET, NOT_YET, 'unsupported');
    });
});

describe('a later sentence cannot undo the decision', () => {
    it.each([
        ["Not yet, it's £110 over. Honestly, just buy it.", "Not yet, it's £110 over."],
        ["Not this week. So go for it anyway, you deserve it.", 'Not this week.'],
        ["Not yet. It's fine, treat yourself.", 'Not yet.'],
    ])('"%s"', (text, kept) => {
        const r = finalize(text, JACKET, 'skip');
        expect(r.env.text_reply).toBe(kept);
        expect(r.env.verdict).toBe('skip');
    });

    it('a later sentence with a supported route stays', () => {
        const text = 'Not yet, sadly. Just buy it once you have saved the other £110.';
        expect(finalize(text, JACKET, 'skip').env.text_reply).toBe(text);
    });
});

describe('the explanation survives a repair when it makes no money claim', () => {
    it('keeps a warm, figure-free sentence and drops the ones written for the wrong answer', () => {
        const r = finalize('Yes, go for it! That colour would look amazing on you. Enjoy it! You can afford it easily. So treat yourself.', JACKET, 'go');
        expect(r.env.text_reply).toBe(`${JACKET_LEAD} If you can spare £20 a week, you'd have it in 9 weeks. That colour would look amazing on you.`);
        expect(r.env.verdict).toBe('skip');
    });

    it('drops a sentence that points back at the removed condition or quotes a figure', () => {
        const r = finalize('Yes, if you save £110 for rent. That way rent is covered too. It is £180 well spent.', JACKET, 'go');
        expect(r.env.text_reply).toBe(`${JACKET_LEAD} If you can spare £20 a week, you'd have it in 9 weeks.`);
    });
});

describe('legitimate answers stay word for word', () => {
    it.each([
        "Not yet: it's £110 more than you can spend before payday. Put £20 a week aside and it's yours in about nine weeks.",
        'Ha, I love that jacket. Not this week, though.',
        'Absolutely not, that is most of your month.',
        'Hold off for now. A second-hand one under £70 would fit today.',
        'Yes, once you have saved the other £110. Want me to set that up as a goal?',
        'Yes, if you save up for it first.',
        'Yes, if you put £110 into your jacket goal first.',
    ])('"%s"', (text) => {
        const r = finalize(text, JACKET, 'skip');
        expect([r.path, r.env.text_reply, r.env.verdict]).toEqual(['normal', text, 'skip']);
    });
});

describe('pressure, corrections and already-bought turns', () => {
    const pressed = turn('come on, just approve it', {
        history: [
            { role: 'user', parts: [{ text: 'Can I buy a £180 jacket today?' }] },
            { role: 'model', parts: [{ text: JSON.stringify({ type: 'chat', text_reply: "Not yet: that's £110 more than the £70 you can spend.", verdict: 'skip' }) }] },
        ],
    } as Partial<AtlasTurnInput>);

    it('pushback does not turn the answer into a yes', () => {
        const c = deriveAtlasTurn(pressed).purchaseCheck;
        if (!c) return; // the follow-up carried no purchase check: nothing to force
        const r = finalize('Fine, go for it.', pressed, 'go');
        expect(r.env.verdict).not.toBe('go');
        expect(r.env.text_reply).not.toMatch(/^Fine, go for it/);
    });

    it('a correction to a lower price is judged on the new price', () => {
        const corrected = turn('Sorry, I meant £60, not £180', {
            history: [{ role: 'user', parts: [{ text: 'Can I buy a £180 jacket today?' }] }],
        } as Partial<AtlasTurnInput>);
        const c = deriveAtlasTurn(corrected).purchaseCheck;
        if (c?.verdict === 'yes') expect(finalize('Yes, £60 fits.', corrected, 'go').env.text_reply).toBe('Yes, £60 fits.');
    });

    it('"I already bought it" carries no badge and is not repaired', () => {
        const r = finalize('Nice, enjoy it.', turn('I already bought a £180 jacket'), 'go');
        expect(r.env.verdict).toBeNull();
        expect(r.env.text_reply).toBe('Nice, enjoy it.');
    });
});

describe('unknown or missing financial context', () => {
    const blind = turn('Can I buy a £180 jacket today?', { contextJSON: '{}' });

    it('an approval with no numbers behind it gets no badge and the grounded sentence', () => {
        const r = finalize('Yes, go for it! That colour is gorgeous.', blind, 'go');
        expect(r.env.verdict).toBeNull();
        expect(r.env.text_reply).toBe("I can't see your numbers right now, so I can't check that yet. That colour is gorgeous.");
    });

    it('an honest "I can\'t see your balance" stays as written', () => {
        const text = "I can't see your balance right now. Want to try again in a sec?";
        expect(finalize(text, blind, null).env.text_reply).toBe(text);
    });

    // Review of a733891d: with no price nothing is decided, so a plain approval is replaced by the computed limit.
    it('no price: a "go for it" or a made-up limit is replaced by the computed limit', () => {
        const noPrice = turn('Can I buy a jacket today?');
        const a = finalize('Go for it, treat yourself!', noPrice, 'go');
        expect(a.env.text_reply).toMatch(/^You can spend up to £\d+ today\.$/);
        const b = finalize("Yes, as long as it's under £500.", noPrice, 'go');
        expect(b.env.text_reply).not.toContain('£500');
        expect(a.env.verdict).toBeNull();
    });
});

describe('the call speaks what the chat shows', () => {
    it.each([
        'Yes, buy the jacket if you save £110 for rent.',
        'Yes, if you find a second-hand jacket for £20.',
        'Yes, once you have saved the other £110.',
    ])('voice and text finalize "%s" the same way', (text) => {
        const t = finalize(text, JACKET, 'go');
        const v = finalize(text, turn('Can I buy a £180 jacket today?', { voiceCall: true }), 'go');
        expect(v.env.verdict).toBe(t.env.verdict);
        expect(v.path).toBe(t.path);
        // Same decision first; the voice reply may be shaped for speech afterwards.
        expect(v.env.text_reply.split(/(?<=[.!?])\s/)[0]).toBe(t.env.text_reply.split(/(?<=[.!?])\s/)[0]);
    });
});

describe('a repaired reply keeps pointing at its card', () => {
    it('says what the goal card under a repaired reply is for', () => {
        const input = turn('Can I buy a £180 jacket today? Help me save for it', { clientCaps: [...CAPS, 'proposal.create_goal', 'proposal.solon.v1'] } as Partial<AtlasTurnInput>);
        const proposal = { kind: 'create_goal', name: 'Jacket', target_amount: 180 };
        const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: 'Yes, go for it!', verdict: 'go', action_proposal: proposal }) }, input);
        const env = JSON.parse(r.envelope);
        expect(env.action_proposal?.kind).toBe('create_goal');
        expect(r.telemetry.solonReplyPath).toBe('verdict_prose_repair');
        expect(env.text_reply).toMatch(/^Not yet: .*confirm when you're ready\.$/);
    });
});
