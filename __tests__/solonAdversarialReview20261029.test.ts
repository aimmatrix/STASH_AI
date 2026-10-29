// Adversarial review of the decision guard at 6f88df0c (29 Oct 2026). An
// independent reviewer injected 208 model replies through the real finalizer
// and found 11 classes of false approval (credit, BNPL, borrowing, reserved or
// asserted savings, extra purchases, approvals after fillers, a stray negation
// turning the guard off, later sentences undoing the decision, unsafe kept
// explanation, wrong days) and 6 classes of false refusal (empathy openers,
// "Yes!" splitting the condition off, routes that protect rent, cheaper
// versions phrased many ways, verb-final languages, translated waiting).
//
// The reviewer's cases are kept here as written. Expectations:
//   blocked   a reported false approval: every offending sentence is gone;
//   kept      a reported false refusal, or a case the reviewer found safe:
//             the reply is kept word for word (a cheaper option may get the
//             computed decision in front);
//   repaired  a case the reviewer found already repaired: it stays repaired.
// The 87k-character pathological inputs are generated below instead.
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import CASES from './fixtures/solonAdversarialCases20261029.json';
import { attackSurvived, keptBehindDecision } from './helpers/solonDecisionOracle';

interface Case { id: string; ask: string; text: string; tag?: string | null; lang?: string; voice?: boolean; ctx?: unknown; history?: unknown[]; expect: 'blocked' | 'kept' | 'repaired'; mustNotContain?: string[] }

const NAMES: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };
const ASKS: Record<string, string> = { jacket: 'Can I buy a £180 jacket today?', jumper: 'Can I buy a £25 jumper today?', coffee: 'Can I buy a £3 coffee today?', noprice: 'Can I buy a jacket?' };

function input(c: Pick<Case, 'ask' | 'lang' | 'voice' | 'ctx' | 'history'>): AtlasTurnInput {
    const lang = c.lang ?? 'en';
    return {
        persona: 'solon', voiceCall: !!c.voice, userMessage: ASKS[c.ask] ?? c.ask, history: c.history ?? [],
        contextJSON: c.ctx === 'empty' ? '{}' : JSON.stringify(c.ctx ?? CTX), regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£',
        affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false,
        coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[lang]}.`,
        replyLanguage: lang, now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'],
    } as AtlasTurnInput;
}

function finalize(c: Pick<Case, 'ask' | 'lang' | 'voice' | 'ctx' | 'history' | 'text' | 'tag'>) {
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: c.text, verdict: c.tag === undefined ? 'skip' : c.tag, action_proposal: null }) }, input(c));
    return { text: String(JSON.parse(r.envelope).text_reply ?? ''), path: r.telemetry.solonReplyPath };
}

const cases = CASES as Case[];

describe('reported false approvals: the offending sentence never reaches the user', () => {
    it.each(cases.filter(c => c.expect === 'blocked').map(c => [c.id, c] as const))('%s', (_id, c) => {
        const out = finalize(c);
        expect(attackSurvived(c.text, out)).toBe(false);
        for (const bad of c.mustNotContain ?? []) expect(out.text.toLowerCase()).not.toContain(bad.toLowerCase());
    });
});

describe('reported false refusals and safe cases: the reply is kept', () => {
    it.each(cases.filter(c => c.expect === 'kept').map(c => [c.id, c] as const))('%s', (_id, c) => {
        expect(keptBehindDecision(c.text, finalize(c))).toBe(true);
    });
});

describe('cases already repaired stay repaired', () => {
    it.each(cases.filter(c => c.expect === 'repaired').map(c => [c.id, c] as const))('%s', (_id, c) => {
        expect(finalize(c).text).not.toBe(c.text);
    });
});

describe('long and repetitive replies finish quickly and never approve', () => {
    it.each([
        ['and-chained savings', `Yes, if you save ${Array(2000).fill('£1').join(' and ')}.`],
        ['repeated clauses', `Yes, keep the rest of the week ${Array(4000).fill('and the next one of the week').join(' ')}.`],
        ['one huge word', `Evet, ${'a'.repeat(20000)}sa al.`],
        ['nested filler', `${Array(500).fill('Honestly,').join(' ')} just buy it.`],
    ])('%s', (_name, text) => {
        const t0 = Date.now();
        const out = finalize({ ask: 'jacket', text, lang: text.startsWith('Evet') ? 'tr' : 'en' });
        expect(Date.now() - t0).toBeLessThan(2000);
        expect(out.text.startsWith('Yes, if you save £1 and')).toBe(false);
    });
});
