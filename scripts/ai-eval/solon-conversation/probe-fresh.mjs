// Offline probe (no model call): what does the deterministic purchase check say for the fresh scenarios on a commit?
//   node scripts/ai-eval/solon-conversation/probe-fresh.mjs <sha>
import { loadBuilder } from '../fixtures.mjs';
import { CONTEXTS_FRESH, FRESH_CASES } from './fresh-cases.mjs';

const sha = process.argv[2];
const b = await loadBuilder(sha, { baseDir: '/tmp/stash-ai-eval-base' });
const seen = new Set();
for (const c of FRESH_CASES) {
    const user = c.turns[0].user;
    if (seen.has(user)) continue;
    seen.add(user);
    const t = {
        persona: 'solon', voiceCall: false, userMessage: user, history: [], contextJSON: JSON.stringify(CONTEXTS_FRESH[c.context], null, 2), exchangeRateNote: null,
        regionCode: 'GB', currencySymbol: '£', currencyCode: 'GBP', affordabilityEnabled: true, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false,
        shoppingListAttached: false, shoppingContext: null, coachIntensity: 'balanced', solonCharacter: 'solon', roastSwearing: false, languageDirective: '',
        now: Date.parse('2026-10-14T12:00:00Z'), clientCaps: null, userSignals: null, chipId: null,
    };
    const p = b.deriveAtlasTurn(t).purchaseCheck;
    console.log(c.kind, c.context, p ? JSON.stringify({ verdict: p.verdict, reason: p.reason_code, price: p.price, safe_today: p.safe_today, ceiling: p.ceiling, wait_until: p.wait_until, per_day_after: p.per_day_after }) : 'NO CHECK');
}
