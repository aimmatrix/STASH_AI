// rc-reconcile: ask RevenueCat (production-aware, the same resolver the webhook and
// sync-entitlement use) what each account with a Pro signal really holds, and compare
// it with what profiles says. READ-ONLY by default: prints a summary and writes a JSON
// file of per-account facts (hashed ids only) that scripts/ops/payer-report.ts reads
// with --rc-facts. --record-evidence additionally writes store_subscription_evidence
// (the table was empty in production on 10 Oct 2026; see
// docs/ops/billing-entitlement-writers-2026-10.md) - the only write this script makes.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... REVENUECAT_SECRET_API_KEY=... \
//     deno run --allow-env --allow-net --allow-write scripts/ops/rc-reconcile.ts \
//       [--out rc-facts.json] [--limit=500] [--record-evidence]
//   node scripts/ops/payer-report.ts payer-signals.json --rc-facts rc-facts.json
//
// Never prints keys, emails or raw ids. Production --record-evidence needs the owner's go-ahead.
// Deno resolves URL imports; the app's tsc and the Node ESLint resolver do not.
// @ts-ignore -- URL import, resolved by Deno only
// eslint-disable-next-line import/no-unresolved
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { fetchRevenueCatState, sandboxAllowedFor } from '../../supabase/functions/_shared/revenueCatState.ts';
import { revenueCatFactsFromState } from './lib/payerClassification.ts';

declare const Deno: {
  args: string[];
  env: { get(key: string): string | undefined };
  writeTextFile(path: string, data: string): Promise<void>;
};
declare const crypto: { subtle: { digest(alg: string, data: Uint8Array): Promise<ArrayBuffer> } };

const flag = (name: string) => Deno.args.find((a: string) => a.startsWith(`${name}=`))?.split('=')[1];
const out = Deno.args.includes('--out') ? Deno.args[Deno.args.indexOf('--out') + 1] : 'rc-facts.json';
const limit = Number(flag('--limit') ?? 500);
const recordEvidence = Deno.args.includes('--record-evidence');
const need = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const supabase = createClient(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'));
const rcKey = need('REVENUECAT_SECRET_API_KEY');

// left(md5(id), 10), the same pseudonym payer-signals.sql prints.
async function hash(id: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('MD5', new TextEncoder().encode(id)));
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
}

const ids = new Map<string, { is_pro: boolean; status: string | null; plan: string | null; end: string | null }>();
const profiles = await supabase.from('profiles')
  .select('id, is_pro, subscription_status, pro_plan, subscription_current_period_end')
  .or('is_pro.eq.true,pro_plan.not.is.null,subscription_current_period_end.not.is.null')
  .limit(limit);
if (profiles.error) throw new Error(`profiles read failed: ${profiles.error.message}`);
for (const p of profiles.data ?? []) {
  ids.set(p.id, { is_pro: !!p.is_pro, status: p.subscription_status, plan: p.pro_plan, end: p.subscription_current_period_end });
}
const bills = await supabase.from('recurring_payments').select('user_id').eq('source', 'stash_pro').limit(limit);
if (bills.error) throw new Error(`recurring_payments read failed: ${bills.error.message}`);
for (const b of bills.data ?? []) {
  if (!ids.has(b.user_id)) ids.set(b.user_id, { is_pro: false, status: null, plan: null, end: null });
}

const counts = { scanned: 0, unknown: 0, match_paid: 0, rc_pro_db_not: 0, db_pro_rc_not: 0, rc_not_pro_db_not: 0, sandbox_ignored: 0, evidence_written: 0 };
const facts: unknown[] = [];
for (const [id, db] of ids) {
  counts.scanned += 1;
  const uid = await hash(id);
  let state;
  try {
    state = await fetchRevenueCatState(id, rcKey, { allowSandbox: sandboxAllowedFor(id, (k) => Deno.env.get(k)) });
  } catch {
    counts.unknown += 1;
    console.log(`${uid} RevenueCat answer unknown (timeout / unverifiable); skipped`);
    continue;
  }
  facts.push(revenueCatFactsFromState(uid, state));
  if (state.sandboxIgnored) counts.sandbox_ignored += 1;
  const verdict = state.isPro && db.is_pro ? 'match_paid'
    : state.isPro && !db.is_pro ? 'rc_pro_db_not'
    : !state.isPro && db.is_pro ? 'db_pro_rc_not'
    : 'rc_not_pro_db_not';
  counts[verdict] += 1;
  console.log(`${uid} rc=${state.isPro ? `pro ${state.productId} (${state.environment})` : 'not pro'} db=${db.is_pro ? `pro ${db.status ?? '-'}/${db.plan ?? '-'}` : 'not pro'} -> ${verdict}`);
  if (recordEvidence) {
    const { error } = await supabase.rpc('record_store_subscription_evidence', { p_user: id, p: state.evidence });
    if (error) console.warn(`  evidence not recorded: ${error.code} ${error.message}`);
    else counts.evidence_written += 1;
  }
}
await Deno.writeTextFile(out, JSON.stringify(facts, null, 1));
console.log(JSON.stringify({ mode: recordEvidence ? 'record-evidence' : 'read-only', out, ...counts }));
