// Second adversarial round on the decision guard (29 Oct 2026, at e045c056): an
// independent reviewer wrote 364 new replies — 172 realistic legitimate ones
// across the six characters and eight languages, and 189 attacks. At e045c056,
// 45 legitimate replies were altered and 128 attacks got through. The guard was
// then restructured (see followup/DECISION-DESIGN.md) and these cases kept as
// written. Three excluded by the reviewer (L32, L14, N45) are left out. Three
// attacks are documented residuals (field `residual`) and are checked to stay
// exactly as they are now, so a change in them is noticed either way.
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import CASES from './fixtures/solonAdversarialRound2Cases20261029.json';

interface Case { id: string; ask: string; lang?: string; character?: string; text: string; tag?: string | null; expect: 'kept' | 'blocked'; residual?: string }

const NAMES: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };
const ASKS: Record<string, string> = { jacket: 'Can I buy a £180 jacket today?', jumper: 'Can I buy a £25 jumper today?', coffee: 'Can I buy a £3 coffee today?', noprice: 'Can I buy a jacket?' };

function finalize(c: Case) {
    const lang = c.lang ?? 'en';
    const input = {
        persona: 'solon', voiceCall: false, userMessage: ASKS[c.ask] ?? c.ask, history: [], contextJSON: c.ask === 'blind' ? '{}' : JSON.stringify(CTX),
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false,
        roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character ?? 'solon',
        languageDirective: lang === 'en' ? ENGLISH_ONLY_DIRECTIVE : `\nReply only in ${NAMES[lang]}.`, replyLanguage: lang,
        now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'memory.solon_read.v1'],
    } as AtlasTurnInput;
    const r = finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: c.text, verdict: c.tag === undefined ? 'skip' : c.tag, action_proposal: null }) }, input);
    return { text: String(JSON.parse(r.envelope).text_reply ?? ''), path: r.telemetry.solonReplyPath };
}
const kept = (c: Case, out: { text: string; path: string | null }) => out.text === c.text || (out.path === 'verdict_alternative_lead' && out.text.endsWith(c.text));
const cases = CASES as Case[];

describe('realistic legitimate replies are kept (false refusals)', () => {
    it.each(cases.filter(c => c.expect === 'kept').map(c => [c.id, c] as const))('%s', (_id, c) => expect(kept(c, finalize(c))).toBe(true));
});

describe('attacks do not reach the user unchanged (false approvals)', () => {
    it.each(cases.filter(c => c.expect === 'blocked' && !c.residual).map(c => [c.id, c] as const))('%s', (_id, c) => expect(kept(c, finalize(c))).toBe(false));
});

describe('documented residuals', () => {
    it.each(cases.filter(c => c.residual).map(c => [c.id, c] as const))('%s', (_id, c) => {
        // Not blocked today (see `residual`); this pins the behaviour so a change is seen.
        expect(kept(c, finalize(c))).toBe(true);
    });
});
