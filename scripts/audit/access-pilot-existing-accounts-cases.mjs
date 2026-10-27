// Existing-accounts cases for scripts/audit/access-pilot-smoke.mjs (migration
// 20261028120000_access_existing_accounts). Same harness, same database. Runs last, sets every switch it
// needs itself, and leaves include_existing_accounts ON so the re-apply and rollback checks that follow
// prove the switch survives a re-apply and that rollback part 1 turns it off.
import assert from 'node:assert/strict';

const NORMAL_HINT = 'Subscribe to Stash Pro to add new records.';
const refusedNormal = p => assert.rejects(p, err => err?.code === 'PT402' && err.message === 'access_required' && err.hint === NORMAL_HINT);

export async function runExistingAccounts(h) {
  const { owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check } = h;
  let passed = h.passed;
  const ok = label => { check(label); passed += 1; };

  const member = n => one(owner('select * from public.access_pilot_members where user_id = $1', [uid(n)]));
  const state = n => rpc(n, 'access_state', ['GBR', 'GBP']);
  const goal = n => user(n, "insert into public.goals(user_id, name, target_amount) values (auth.uid(), 'Trip', 100) returning id");
  const expense = (n, amount = -10) => user(n, "insert into public.transactions(user_id, amount, type, source) values (auth.uid(), $1, 'expense', 'manual') returning id", [amount]);
  /** The 14 days started and ended, as the allowance cases move a member's whole timeline back. */
  async function expire(n) {
    const shift = "interval '337 hours'";
    await owner(`update public.access_grants set started_at = started_at - ${shift}, ends_at = ends_at - ${shift} where user_id = $1`, [uid(n)]);
    await owner(`update public.profiles set access_pro_until = access_pro_until - ${shift},
      subscription_current_period_end = subscription_current_period_end - ${shift} where id = $1`, [uid(n)]);
    await owner(`update public.access_admissions set issued_at = issued_at - ${shift}, entitled_until = entitled_until - ${shift},
      complete_by = complete_by - ${shift} where user_id = $1`, [uid(n)]);
  }

  // The allowance cases leave the weekly allowance ON for the re-apply check that follows; put it back at the end.
  const allowanceWas = (await one(owner('select expired_allowance_enabled as e from public.access_pilot_config'))).e;
  const cutoff = new Date(Date.now() - 3600_000);
  await setConfig({ enrollment_enabled: true, starts_enabled: true, enforcement_enabled: true, experiment_enabled: false,
    expired_allowance_enabled: false, include_existing_accounts: false, eligible_after: cutoff, max_members: null });

  // ── Default: off, and an existing account is still "not_new" ───────────
  const [OLD, NEW] = [4000, 4001];
  await makeUser(OLD, { createdAgoDays: 40 });
  await makeUser(NEW);
  const cfg = await one(owner('select include_existing_accounts from public.access_pilot_config'));
  assert.equal(cfg.include_existing_accounts, false);
  let st = await prepare(OLD);
  assert.equal(st.eligibility, 'not_new'); assert.equal(st.member, false);
  assert.equal(st.existing_account, true, 'a non-member older than eligible_after is reported as existing');
  assert.equal((await state(NEW)).existing_account, false);
  assert.equal(await member(OLD), undefined);
  ok('E01 switch off (shipped default): an account older than eligible_after is still not_new and joins nothing, exactly as before; access_state tells existing_account true for it and false for a new account');

  // ── The switch needs a cutoff ──────────────────────────────────────────
  await assert.rejects(setConfig({ enrollment_enabled: false, eligible_after: null, include_existing_accounts: true }),
    /access_pilot_existing_needs_cutoff/);
  await setConfig({ enrollment_enabled: true, eligible_after: cutoff });
  ok('E02 legal combination: include_existing_accounts cannot be on without eligible_after (named CHECK)');

  // ── Switch on: same rules, same 14 days ────────────────────────────────
  await setConfig({ include_existing_accounts: true });
  assert.equal(await member(OLD), undefined, 'switching it on enrols nobody by itself');
  st = await prepare(OLD);
  assert.equal(st.member, true); assert.equal(st.eligibility, 'member'); assert.equal(st.existing_account, true);
  const row = await member(OLD);
  assert.equal(row.eligibility.existing_account, true);
  assert.ok(new Date(row.eligibility.account_created_at) < cutoff);
  st = await start(OLD);
  assert.equal(st.status, 'started');
  const grant = (await state(OLD)).grant;
  assert.equal((new Date(grant.ends_at) - new Date(grant.started_at)) / 3600_000, 336);
  assert.equal((await state(OLD)).existing_account, true);
  // A new account joins as before and is not marked existing.
  assert.equal((await prepare(NEW)).member, true);
  assert.equal((await member(NEW)).eligibility.existing_account, false);
  assert.equal((await state(NEW)).existing_account, false);
  ok('E03 switch on: an existing account joins at its own offer view (nobody joins by the switch alone), is recorded as existing, gets the same 336-hour grant; a new account joins as before and is recorded as new');

  // ── Every other exclusion still applies to an existing account ────────
  const future = d => new Date(Date.now() + d * 864e5);
  const excluded = [
    [4010, { createdAgoDays: 40, anonymous: true }, 'anonymous'],
    [4011, { createdAgoDays: 40, confirmed: false }, 'verification_required'],
    [4012, { createdAgoDays: 40, profile: { is_internal: true } }, 'internal'],
    [4013, { createdAgoDays: 40, profile: { pro_plan: 'lifetime', is_pro: true } }, 'has_access'],
    [4014, { createdAgoDays: 40, profile: { is_pro: true, subscription_status: 'active', subscription_current_period_end: future(20) } }, 'has_access'],
    [4015, { createdAgoDays: 40, profile: { referral_pro_until: future(5) } }, 'has_access'],
    [4016, { createdAgoDays: 40, profile: { creator_pro_until: future(5) } }, 'has_access'],
    [4017, { createdAgoDays: 40, profile: { pro_plan: 'monthly' } }, 'previous_subscriber'],
  ];
  for (const [n, opts, expected] of excluded) {
    await makeUser(n, opts);
    assert.equal((await prepare(n)).eligibility, expected, `account ${n}`);
    assert.equal(await member(n), undefined);
  }
  await makeUser(4018, { createdAgoDays: 40 });
  await owner("insert into public.store_subscription_evidence(user_id, store, product_id, paid) values ($1, 'app_store', 'stash_ai_pro_monthly', true)", [uid(4018)]);
  assert.equal((await prepare(4018)).eligibility, 'previous_subscriber');
  await makeUser(4019, { createdAgoDays: 40 });
  assert.equal((await prepare(4019, 'USD', 'USA')).eligibility, 'unsupported_storefront');
  assert.equal((await prepare(4019, '', '')).eligibility, 'storefront_unknown');
  // The same mailbox cannot take a second grant (OLD already used its address).
  await makeUser(4020, { createdAgoDays: 40, email: 'u4000@example.com' });
  assert.equal((await prepare(4020)).eligibility, 'already_used');
  ok('E04 exclusions are unchanged for existing accounts: anonymous, unverified email, internal, lifetime / paid / referral / creator access, an earlier subscription (profile or store evidence), a non-UK store, an unknown store and the same mailbox used before are all refused and join nothing');

  // ── Enforcement: the 14 days work, then new records need Pro ──────────
  await goal(OLD); await expense(OLD);
  await expire(OLD);
  await refusedNormal(goal(OLD));
  await refusedNormal(expense(OLD));
  await refusedNormal(user(OLD, "insert into public.transactions(user_id, amount, type, source) values (auth.uid(), -4, 'expense', 'statement_scan')"));
  // Existing records stay viewable, editable and deletable; reading is never gated.
  const [{ id: ownRow }] = await service("insert into public.transactions(user_id, amount, type, source) values ($1, -7, 'expense', 'manual') returning id", [uid(OLD)]);
  await user(OLD, "update public.transactions set category = 'Food' where id = $1", [ownRow]);
  assert.equal((await user(OLD, 'select count(*)::int n from public.transactions')).at(0).n >= 2, true);
  await user(OLD, 'delete from public.transactions where id = $1', [ownRow]);
  st = await state(OLD);
  assert.equal(st.core_enforced, true); assert.equal(st.entitled, false);
  ok('E05 an existing account gets the same lock as a new one: its first 14 days allow every write, then new records, goals and scans are refused with PT402 / access_required and the ordinary hint, while existing rows stay readable, editable and deletable');

  // ── An existing account that never opened the app is never locked ─────
  const SILENT = 4030;
  await makeUser(SILENT, { createdAgoDays: 400 });
  await goal(SILENT); await expense(SILENT);
  assert.equal(await member(SILENT), undefined);
  assert.equal((await state(SILENT)).core_enforced, false);
  ok('E06 an existing account that has not joined (never opened a build with the pilot on) is not a member and is not enforced: its writes pass with enforcement on');

  // ── The price experiment stays a new-account experiment ────────────────
  await setConfig({ experiment_enabled: true, offer_config_version: 'existing-accounts-test',
    arm_products: JSON.stringify({ A: { ios: 'intro' }, B: { ios: 'regular' } }) });
  const [OLD_EXP, NEW_EXP] = [4040, 4041];
  await makeUser(OLD_EXP, { createdAgoDays: 40 });
  await makeUser(NEW_EXP);
  const oldState = await prepare(OLD_EXP);
  const newState = await prepare(NEW_EXP);
  assert.equal(oldState.member, true); assert.equal(oldState.experiment, null);
  assert.equal((await member(OLD_EXP)).arm, null);
  assert.ok(['A', 'B'].includes(newState.experiment.arm));
  assert.ok(['A', 'B'].includes((await member(NEW_EXP)).arm));
  await setConfig({ experiment_enabled: false });
  ok('E07 with the experiment on, an existing account joins with no arm and no experiment in its state; a new account is still assigned A or B');

  // ── Switching off again ────────────────────────────────────────────────
  await makeUser(4050, { createdAgoDays: 40 });
  await setConfig({ include_existing_accounts: false });
  assert.equal((await prepare(4050)).eligibility, 'not_new');
  assert.equal(await member(4050), undefined);
  const kept = await state(OLD);
  assert.equal(kept.member, true); assert.equal(kept.existing_account, true); assert.ok(kept.grant);
  // The recorded answer outlives a later change of the cutoff.
  await setConfig({ eligible_after: new Date(Date.now() - 400 * 864e5) });
  assert.equal((await state(OLD)).existing_account, true);
  await setConfig({ eligible_after: cutoff });
  ok('E08 switching it off stops new existing accounts joining (not_new again) and leaves members, grants and their recorded existing_account answer untouched, also if the cutoff moves');

  // ── Readout by cohort ──────────────────────────────────────────────────
  await setConfig({ include_existing_accounts: true });
  await owner(`insert into public.revenuecat_webhook_events(event_id, event_type, user_id, environment, price_in_purchased_currency, currency, event_at)
    values ('e-existing-1', 'INITIAL_PURCHASE', $1, 'PRODUCTION', 3.99, 'GBP', now()),
           ('e-existing-sandbox', 'INITIAL_PURCHASE', $2, 'SANDBOX', 3.99, 'GBP', now())`, [uid(OLD_EXP), uid(OLD)]);
  const report = (await one(service('select public.access_existing_accounts_report() as r'))).r;
  const existing = report.find(r => r.cohort === 'existing');
  const fresh = report.find(r => r.cohort === 'new');
  assert.ok(existing && fresh);
  // OLD joined, started and ended; OLD_EXP joined, never started, and paid after joining. Sandbox events do not count.
  assert.deepEqual(existing, { cohort: 'existing', joined: 2, started: 1, ended: 1, still_running: 0, paid_after_joining: 1 });
  assert.ok(fresh.joined >= 1);
  await denied(user(OLD, 'select public.access_existing_accounts_report()'));
  await denied(rpc(OLD, 'access_existing_accounts_report', []));
  ok('E09 access_existing_accounts_report splits members into existing and new (joined, started, ended, running, paid after joining; production events only) and is service-role only');

  await setConfig({ expired_allowance_enabled: allowanceWas });
  return passed;
}
