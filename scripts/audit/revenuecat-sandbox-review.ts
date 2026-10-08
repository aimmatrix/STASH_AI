// Desired-behaviour check (2026-10-08 hardening): a sandbox-only subscriber is
// NOT production Pro, a tester allowance is explicit, and a real production
// purchase next to a sandbox one still counts. Mocked fetch, no network.
// Run: deno run scripts/audit/revenuecat-sandbox-review.ts
import { fetchRevenueCatState } from '../../supabase/functions/_shared/revenueCatState.ts';

const originalFetch = globalThis.fetch;
const expiry = new Date(Date.now() + 86400000).toISOString();
const serve = (subscriptions: Record<string, unknown>) => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    subscriber: { entitlements: { stash_ai_pro: { product_identifier: 'audit.monthly', expires_date: expiry } }, subscriptions },
  }));
};
const fail = (message: string) => { throw new Error(message); };
try {
  serve({ 'audit.monthly': { is_sandbox: true, store: 'app_store', expires_date: expiry } });
  const plain = await fetchRevenueCatState('isolated-fixture', 'not-a-real-key');
  if (plain.isPro || !plain.sandboxIgnored) fail('REGRESSION: sandbox-only subscriber resolved as production Pro');
  const tester = await fetchRevenueCatState('isolated-fixture', 'not-a-real-key', { allowSandbox: true });
  if (!tester.isPro || tester.evidence !== null) fail('tester sandbox access must be explicit and never become store evidence');
  serve({
    'audit.monthly': { is_sandbox: true, store: 'app_store', expires_date: expiry },
    'stash_ai_pro_yearly': { is_sandbox: false, store: 'app_store', period_type: 'normal', expires_date: expiry },
  });
  const mixed = await fetchRevenueCatState('isolated-fixture', 'not-a-real-key');
  if (!mixed.isPro || mixed.environment !== 'production') fail('a real production purchase must not be hidden by a sandbox one');
  console.log('OK: sandbox-only is not Pro; tester access is explicit; mixed production purchase still counts.');
} finally {
  globalThis.fetch = originalFetch;
}
