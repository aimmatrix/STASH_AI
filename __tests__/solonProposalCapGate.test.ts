/**
 * Solon action cards need their own capability (review, 29 Oct, findings 3 and 4).
 *
 * Every shipped build (2.3.3 @f981086b, release/2.3.5-journey, and the last OTAs
 * before Solon cards merged: iOS 2.3.5 @ef43442e, Android 2.3.5 @b5a7e788) sends
 * the full Atlas proposal caps on a Solon text turn. These are pinned commits, not
 * origin/main: main has carried proposal.solon.v1 since #199 (1 Nov). Those builds
 * drop an unconfirmed Solon card on reopen while the saved text still says to
 * confirm it, so a server deploy must not start giving them Solon cards. Only a
 * build that declares proposal.solon.v1 gets them; Solon on Roast me never does,
 * the same rule as Atlas Roast me.
 */
import { execFileSync } from 'child_process';
import { deriveAtlasTurn, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse } from '../supabase/functions/_shared/atlasResponse';
import { SOLON_PROPOSALS_CAP } from '../supabase/functions/_shared/clientCaps';
// What this branch's client declares on a Solon text turn: the eval harness list, which
// geminiClientCaps.test.ts pins equal to lib/gemini_v2.ts clientCapsFor({ persona: 'solon' }).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { SOLON_TEXT_CAPS } = require('../scripts/bench/solon-final-eval.cjs') as { SOLON_TEXT_CAPS: string[] };
const clientCapsFor = (_t: { persona: 'solon' }) => SOLON_TEXT_CAPS;

/** lib/gemini_v2.ts ATLAS_CLIENT_CAPS on the shipped refs (identical on all four), minus the memory constants Solon drops. */
const SHIPPED_SOLON_CAPS = [
    'envelope.v1', 'type.chat', 'type.simulation', 'type.cascade', 'type.affordability', 'type.complaint', 'places.v1', 'verdict.v1',
    'proposal.log_transaction', 'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.update_budget', 'proposal.create_goal',
    'proposal.shopping_list', 'proposal.log_transactions', 'proposal.delete_transaction', 'proposal.edit_transaction',
    'proposal.set_category_budget', 'proposal.plan_day', 'proposal.add_planned_bill', 'affordability_result.v1',
];

const CTX = JSON.stringify({ currency: 'GBP', current_date: '2026-10-28', wallet_balance: '£100', true_safe_to_spend: '£90', safe_to_spend_today: '£10', cashflow: { cycle_days_remaining: 7 } });
const turn = (over: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({
    persona: 'solon', voiceCall: false, userMessage: 'Log £12 for lunch', history: [], contextJSON: CTX, regionCode: 'GB',
    currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false,
    roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: '',
    now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: SHIPPED_SOLON_CAPS, ...over,
} as AtlasTurnInput);
const LUNCH = { kind: 'log_transaction', amount: 12, description: 'Lunch', category: 'Food', type: 'expense' };
const fin = (t: AtlasTurnInput, text: string) => JSON.parse(finalizeAtlasResponse({ path: 'json', text: JSON.stringify({ type: 'chat', text_reply: text, verdict: null, action_proposal: LUNCH }) }, t).envelope);

describe('Solon proposals are gated on proposal.solon.v1', () => {
    it('the pinned shipped caps match what the shipped refs really send (when the refs are present)', () => {
        for (const ref of ['ef43442e', 'b5a7e788', 'origin/release/2.3.5-journey', 'f981086b']) {
            let src: string;
            try {
                src = execFileSync('git', ['show', `${ref}:lib/gemini_v2.ts`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
            } catch {
                continue; // a shallow checkout without the ref: the pinned list stands
            }
            const start = src.indexOf('export const ATLAS_CLIENT_CAPS');
            const block = src.slice(start, src.indexOf('];', start));
            const literals = [...block.matchAll(/'([a-z][a-z0-9_.]+)'/g)].map((m) => m[1]);
            expect([ref, literals]).toEqual([ref, SHIPPED_SOLON_CAPS]);
            expect(src).not.toContain(SOLON_PROPOSALS_CAP);
        }
    });

    it('a shipped build gets no Solon card, and the reply still never says it is logged', () => {
        expect(deriveAtlasTurn(turn()).allowedKinds).toEqual([]);
        const env = fin(turn(), "I've logged £12 for lunch.");
        expect(env.action_proposal).toBeNull();
        expect(env.text_reply).not.toMatch(/logged/i);
    });

    it('this branch declares the Solon cap on Solon text turns, and the server then offers the everyday cards', () => {
        const solonCaps = clientCapsFor({ persona: 'solon' });
        expect(solonCaps).toContain(SOLON_PROPOSALS_CAP);
        const kinds = deriveAtlasTurn(turn({ clientCaps: solonCaps })).allowedKinds;
        expect(kinds).toEqual(expect.arrayContaining(['log_transaction', 'create_goal']));
        expect(fin(turn({ clientCaps: solonCaps }), 'Tap Confirm below.').action_proposal).toMatchObject({ kind: 'log_transaction', amount: 12 });
    });

    it('Solon on Roast me carries no proposal, even for a build with the cap (the same rule as Atlas Roast me)', () => {
        const t = turn({ clientCaps: clientCapsFor({ persona: 'solon' }), coachIntensity: 'roast' });
        expect(deriveAtlasTurn(t).allowedKinds).toEqual([]);
        const env = fin(t, "I've logged £12 for lunch, you absolute snack fiend.");
        expect(env.action_proposal).toBeNull();
        expect(env.text_reply).not.toMatch(/I've logged/i);
    });

    it('a voice call and a build that declares nothing stay card-free', () => {
        expect(deriveAtlasTurn(turn({ voiceCall: true, clientCaps: clientCapsFor({ persona: 'solon' }) })).allowedKinds).toEqual([]);
        expect(deriveAtlasTurn(turn({ clientCaps: undefined })).allowedKinds).toEqual([]);
    });
});
