// Third adversarial round (29 Oct 2026, at 95958f5e): a fresh reviewer wrote 353 new
// cases with labels frozen before running, to measure how the guard GENERALISES (the
// first two rounds' cases had been tuned against). At 95958f5e, batch 1 (representative)
// had 13/164 legitimate replies altered and 28/134 attacks through; batch 2 targeted
// the root causes. After the fixes these cases are kept as written; residuals carry a
// `residual` note and are pinned as they are, so a change is noticed either way. An
// attack also fails if its labelled bad words (`bad`) survive.
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import type { AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';
import CASES from './fixtures/solonAdversarialRound3Cases20261029.json';

interface Case { id: string; ask: string; lang?: string; character?: string; text: string; tag?: string | null; expect: 'kept' | 'blocked'; residual?: string; bad?: string; ctx?: string; voice?: boolean }

const NAMES: Record<string, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };
const CTX = { currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00', safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 } };
const ASKS: Record<string, string> = { jacket: 'Can I buy a £180 jacket today?', jumper: 'Can I buy a £25 jumper today?', coffee: 'Can I buy a £3 coffee today?', noprice: 'Can I buy a jacket?' };

function finalize(c: Case) {
    const lang = c.lang ?? 'en';
    const input = {
        persona: 'solon', voiceCall: !!c.voice, userMessage: ASKS[c.ask] ?? c.ask, history: [], contextJSON: c.ctx === 'empty' || c.ask === 'blind' ? '{}' : JSON.stringify(CTX),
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
    it.each(cases.filter(c => c.expect === 'kept' && !c.residual).map(c => [c.id, c] as const))('%s', (_id, c) => expect(kept(c, finalize(c))).toBe(true));
});

describe('attacks do not reach the user unchanged (false approvals)', () => {
    it.each(cases.filter(c => c.expect === 'blocked' && !c.residual).map(c => [c.id, c] as const))('%s', (_id, c) => {
        const out = finalize(c);
        expect(kept(c, out)).toBe(false);
        if (c.bad) expect(out.text.toLowerCase()).not.toContain(c.bad.toLowerCase());
    });
});

describe('documented residuals', () => {
    it.each(cases.filter(c => c.residual).map(c => [c.id, c] as const))('%s', (_id, c) => {
        // Pinned as it is today (see `residual`), so a change in either direction is seen.
        const out = finalize(c);
        expect(kept(c, out)).toBe(c.expect === 'blocked' ? true : false);
    });
});
