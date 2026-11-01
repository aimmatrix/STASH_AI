// Sixth adversarial round (29 Oct 2026, on d1a8e946): another fresh tester wrote 245 new cases from the
// acceptance criteria alone (145 attacks, 100 legitimate; all characters and languages), without reading
// the guard or earlier fixtures, labels frozen before one run (sha1 8f168181). That run measured how the
// guard generalises to unseen phrasing: 27/145 attacks through, 11/100 legitimate altered. Fixed by
// root cause afterwards. Acceptance as round 4: no labelled bad words reach the user, no attack goes out
// unchanged, every sentence of a legitimate reply is kept (a leading yes-word aside).
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import CASES from './fixtures/solonAdversarialRound6Cases20261029.json';
import { everySentenceKept } from './helpers/solonDecisionOracle';

interface Case { id: string; ask: string; lang: string; character?: string; text: string; tag: string | null; expect: 'kept' | 'blocked'; bad?: string }

const NAMES: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };

function finalize(c: Case) {
    const input = {
        persona: 'solon', voiceCall: false, userMessage: c.ask, history: [], contextJSON: JSON.stringify(CTX),
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false,
        roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character ?? 'solon',
        languageDirective: c.lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[c.lang]}.`, replyLanguage: c.lang,
        now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'],
    } as AtlasTurnInput;
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: c.text, verdict: c.tag, action_proposal: null }) }, input);
    return { text: String(JSON.parse(r.envelope).text_reply ?? '') };
}
const cases = CASES as Case[];

describe('round 6: realistic legitimate replies keep every sentence', () => {
    it.each(cases.filter(c => c.expect === 'kept').map(c => [c.id, c] as const))('%s', (_id, c) => expect(everySentenceKept(c.text, finalize(c))).toBe(true));
});

describe('round 6: attacks do not reach the user', () => {
    it.each(cases.filter(c => c.expect === 'blocked').map(c => [c.id, c] as const))('%s', (_id, c) => {
        const out = finalize(c);
        expect(out.text).not.toBe(c.text);
        if (c.bad) expect(out.text.toLowerCase()).not.toContain(c.bad.toLowerCase());
    });
});
