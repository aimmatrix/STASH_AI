// Find (and optionally clear) profile Pro that came only from SANDBOX purchases.
//
// Why: before 2026-10-08 the webhook and sync-entitlement trusted any active
// RevenueCat entitlement, so a sandbox purchase could write is_pro=true with
// a store plan into profiles. Fixing the resolver (or RevenueCat's sandbox
// setting) does not clear what is already cached; the DB fast path would keep
// honouring it until its stored period end.
//
// DRY RUN by default: prints counts and pseudonymous user ids, writes nothing.
// --apply writes the same "inactive" state the webhook writes, ONLY for rows
// where the production-aware resolver is CERTAIN (a known answer, not Pro,
// and an active sandbox record was ignored). Unknown lookups are skipped.
// Server-owned free windows (referral, creator, retention, points, family) are
// re-asserted by their protect triggers, so they survive this write.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... REVENUECAT_SECRET_API_KEY=... \
//     deno run --allow-env --allow-net scripts/ops/reconcile-sandbox-entitlements.ts [--apply] [--limit=500]
//
// Never prints keys. Run against staging first. Production --apply needs the
// owner's explicit go-ahead (it changes customer entitlements).
// Deno resolves URL imports; the app's tsc and the Node ESLint resolver do not.
// @ts-ignore -- URL import, resolved by Deno only
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { fetchRevenueCatState, sandboxAllowedFor } from '../../supabase/functions/_shared/revenueCatState.ts';

// Deno script; this declaration keeps the app's tsc (which includes scripts/) happy.
declare const Deno: { args: string[]; env: { get(key: string): string | undefined } };

const apply = Deno.args.includes('--apply');
const limit = Number(Deno.args.find((a: string) => a.startsWith('--limit='))?.split('=')[1] ?? 500);
const need = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const supabase = createClient(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'));
const rcKey = need('REVENUECAT_SECRET_API_KEY');

const { data: rows, error } = await supabase.from('profiles')
  .select('id, pro_plan, subscription_current_period_end')
  .eq('is_pro', true)
  .in('pro_plan', ['monthly', 'yearly', 'student_annual', 'lifetime'])
  .limit(limit);
if (error) throw new Error(`profiles read failed: ${error.message}`);

const counts = { scanned: 0, production: 0, sandboxOnly: 0, unknown: 0, cleared: 0 };
for (const row of rows ?? []) {
  counts.scanned += 1;
  let state;
  try {
    state = await fetchRevenueCatState(row.id, rcKey, {
      allowSandbox: sandboxAllowedFor(row.id, (k) => Deno.env.get(k)),
    });
  } catch {
    counts.unknown += 1;
    continue;
  }
  if (state.isPro) { counts.production += 1; continue; }
  if (!state.sandboxIgnored) continue; // not Pro for another reason: the webhook owns that
  counts.sandboxOnly += 1;
  console.log(`sandbox-only Pro: ${row.id} plan=${row.pro_plan}`);
  if (!apply) continue;
  const { error: writeError } = await supabase.from('profiles').update({
    is_pro: false, subscription_status: 'inactive', subscription_current_period_end: state.expiresAt,
    pro_plan: null, subscription_tier: 'free',
  }).eq('id', row.id);
  if (writeError) console.warn(`  not cleared: ${writeError.message}`);
  else counts.cleared += 1;
  await supabase.rpc('record_store_subscription_evidence', { p_user: row.id, p: state.evidence });
}
console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...counts }));
