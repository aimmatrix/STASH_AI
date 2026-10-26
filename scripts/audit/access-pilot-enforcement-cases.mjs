// Enforcement cases for scripts/audit/access-pilot-smoke.mjs (migration
// 20261023120100_seven_day_access_enforcement). Same harness, same database.
import assert from 'node:assert/strict';

const PT402 = err => err?.code === 'PT402' && /access_required/.test(err.message);

export async function runEnforcement(h) {
  const { owner, service, user, rpc, one, makeUser, setConfig, prepare, start, uid, check } = h;
  let passed = h.passed;
  const ok = label => { check(label); passed += 1; };
  const blocked = p => assert.rejects(p, PT402);
  const tx = (n, extra = {}) => user(n, `insert into public.transactions(user_id, amount, category, external_id)
    values (auth.uid(), $1, 'Food', $2) returning id`, [extra.amount ?? 10, extra.externalId ?? null]);
  const goal = n => user(n, "insert into public.goals(user_id, name, target_amount) values (auth.uid(), 'Trip', 100) returning id");

  /** Move one member's whole timeline back so that "now" is 1 h after the end. */
  async function expire(n) {
    const shift = "interval '337 hours'"; // the 336 h (14-day) grant plus one hour
    await owner(`update public.access_grants set started_at = started_at - ${shift}, ends_at = ends_at - ${shift} where user_id = $1`, [uid(n)]);
    await owner(`update public.profiles set access_pro_until = access_pro_until - ${shift},
      subscription_current_period_end = subscription_current_period_end - ${shift} where id = $1`, [uid(n)]);
    await owner(`update public.access_admissions set issued_at = issued_at - ${shift}, entitled_until = entitled_until - ${shift},
      complete_by = complete_by - ${shift} where user_id = $1`, [uid(n)]);
  }

  await setConfig({ enrollment_enabled: true, starts_enabled: true, experiment_enabled: false, enforcement_enabled: true });
  const LEGACY = 600, PRE = 601, ACTIVE = 602, EXPIRED = 603, PAID = 604, SCAN = 605;
  await makeUser(LEGACY, { createdAgoDays: 40 });
  for (const n of [PRE, ACTIVE, EXPIRED, PAID, SCAN]) { await makeUser(n); await prepare(n); }
  for (const n of [ACTIVE, EXPIRED, PAID, SCAN]) assert.equal((await start(n)).status, 'started');

  // Legacy and active members write as before.
  await tx(LEGACY); await goal(LEGACY); await tx(ACTIVE); await goal(ACTIVE);
  ok('A08/A22 legacy account and active member: core inserts unchanged with enforcement on');

  // Not started: asked to start, not to pay.
  await blocked(tx(PRE)); await blocked(goal(PRE));
  await setConfig({ starts_enabled: false });
  await tx(PRE);
  await setConfig({ starts_enabled: true });
  ok('D2/D6 a member who has not started is refused new records; pausing starts releases them');

  // Expired: preservation mode.
  const [kept] = await tx(EXPIRED, { externalId: 'local:kept' });
  await user(EXPIRED, "insert into public.obligations(user_id, name, amount, due_date) values (auth.uid(), 'Rent', 400, current_date + 3)");
  await user(EXPIRED, "insert into public.category_budgets(user_id, category, amount) values (auth.uid(), 'Bills', 300)");
  const lease = (await rpc(EXPIRED, 'request_access_admission', ['offline_lease', null])).admission;
  assert.equal((await rpc(EXPIRED, 'register_admitted_writes', [lease.id, ['local:offline-1', 'local:offline-2']])).status, 'ok');
  await expire(EXPIRED);
  const st = await rpc(EXPIRED, 'access_state', [null, null]);
  assert.equal(st.entitled, false); assert.equal(st.core_enforced, true);
  await blocked(tx(EXPIRED)); await blocked(goal(EXPIRED));
  await blocked(user(EXPIRED, "insert into public.weekly_plans(user_id, plan) values (auth.uid(), '{}')"));
  await blocked(user(EXPIRED, "insert into public.category_budgets(user_id, category, amount) values (auth.uid(), 'Food', 50)"));
  await blocked(user(EXPIRED, "insert into public.split_bills(creator_id, title, total_amount) values (auth.uid(), 'Dinner', 90)"));
  // Reading, correcting, marking a bill paid and deleting are preserved.
  assert.equal((await user(EXPIRED, 'select count(*)::int n from public.transactions'))[0].n, 1);
  await user(EXPIRED, "update public.transactions set category = 'Groceries' where id = $1", [kept.id]);
  await user(EXPIRED, "update public.obligations set is_paid = true where name = 'Rent'");
  const exported = await user(EXPIRED, 'select * from public.export_my_transactions(null, null)');
  assert.equal(exported.length, 1); assert.equal(exported[0].category, 'Groceries');
  // An edit saved as an upsert (budget editor, plan recovery) updates the
  // existing row; an upsert that would create a new row is refused.
  const upsert = (cat, amt) => user(EXPIRED, `insert into public.category_budgets(user_id, category, amount) values (auth.uid(), '${cat}', ${amt})
    on conflict (user_id, category) do update set amount = excluded.amount`);
  await upsert('Bills', 320);
  assert.equal((await user(EXPIRED, "select amount::int a from public.category_budgets where category = 'Bills'"))[0].a, 320);
  await blocked(upsert('Fun', 20));
  assert.equal((await user(EXPIRED, "select count(*)::int n from public.category_budgets where category = 'Fun'"))[0].n, 0);
  await user(EXPIRED, 'delete from public.transactions where id = $1', [kept.id]);
  ok('A18/A20/P04/H7 expired member: new records refused (PT402), also through upsert; read, edit (incl. upsert edits), mark-paid, CSV export and delete still work');

  // A17 admitted offline work completes exactly once; unadmitted does not.
  await tx(EXPIRED, { externalId: 'local:offline-1' });
  await assert.rejects(tx(EXPIRED, { externalId: 'local:offline-1' }), err => err.code === '23505');
  await blocked(tx(EXPIRED, { externalId: 'local:never-admitted' }));
  const reg = await rpc(EXPIRED, 'register_admitted_writes', [lease.id, ['local:after-end']]);
  assert.equal(reg.status, 'ok', 'lease still inside its completion window');
  await owner("update public.access_admissions set complete_by = now() - interval '1 second' where id = $1", [lease.id]);
  await blocked(tx(EXPIRED, { externalId: 'local:offline-2' }));
  assert.equal((await rpc(EXPIRED, 'register_admitted_writes', [lease.id, ['local:late']])).status, 'expired');
  assert.equal((await rpc(EXPIRED, 'request_access_admission', ['offline_lease', null])).status, 'not_entitled');
  ok('A17/M07 admitted offline write lands once (replay = unique violation, no second row); unadmitted and late writes refused; no new lease after expiry');

  // A19 scan accepted before the end, saved after it, once.
  const scanAdm = (await rpc(SCAN, 'request_access_admission', ['scan_review', 2])).admission;
  assert.equal(scanAdm.max_uses, 2);
  await expire(SCAN);
  // The scan started 2 h before the end (1 h ago the access ended): its 24 h window is still open.
  await owner(`update public.access_admissions set issued_at = now() - interval '2 hours',
    complete_by = now() + interval '22 hours' where id = $1`, [scanAdm.id]);
  const scanReg = await rpc(SCAN, 'register_admitted_writes', [scanAdm.id, ['local:s1', 'local:s2', 'local:s3']]);
  assert.equal(scanReg.status, 'exhausted'); assert.deepEqual(scanReg.refused, ['local:s3']);
  await tx(SCAN, { externalId: 'local:s1' }); await tx(SCAN, { externalId: 'local:s2' });
  await blocked(tx(SCAN, { externalId: 'local:s3' }));
  assert.equal((await rpc(SCAN, 'request_access_admission', ['scan_review', 5])).status, 'not_entitled');
  ok('A19 scan admitted before expiry: its reviewed rows save after the end, capped at the scan size; no new scan admission');

  // A14 independent paid access survives the grant end.
  await expire(PAID);
  await blocked(tx(PAID));
  await service(`update public.profiles set is_pro = true, subscription_status = 'active', pro_plan = 'monthly',
    subscription_current_period_end = now() + interval '30 days' where id = $1`, [uid(PAID)]);
  await tx(PAID); await goal(PAID);
  ok('A14/B05 a subscription bought after the free week unlocks core writes immediately');

  // Free-tier allowances are not part of the cohort's terms.
  assert.equal((await one(service('select public.consume_free_action($1, $2, 5) as r', [uid(LEGACY), 'chat']))).r, true);
  await blocked(service('select public.consume_free_action($1, $2, 5) as r', [uid(EXPIRED), 'chat']));
  await blocked(service('update public.profiles set atlas_messages_this_month = atlas_messages_this_month + 1 where id = $1', [uid(EXPIRED)]));
  await blocked(service('update public.profiles set onboarding_scan_count = onboarding_scan_count + 1 where id = $1', [uid(EXPIRED)]));
  await service("update public.profiles set full_name = 'Renamed' where id = $1", [uid(EXPIRED)]);
  // A refund of an allowance and avatar validation are never refused.
  await setConfig({ enforcement_enabled: false });
  await service("insert into public.free_action_usage(user_id, action, used) values ($1, 'scan_free_lifetime', 1)", [uid(EXPIRED)]);
  await setConfig({ enforcement_enabled: true });
  await service("update public.free_action_usage set used = used - 1 where user_id = $1 and action = 'scan_free_lifetime'", [uid(EXPIRED)]);
  assert.equal((await one(owner("select used from public.free_action_usage where user_id = $1 and action = 'scan_free_lifetime'", [uid(EXPIRED)]))).used, 0);
  assert.equal((await one(service('select public.consume_free_action($1, $2, 10) as r', [uid(EXPIRED), 'validate_avatar']))).r, true);
  await service('update public.profiles set atlas_messages_this_month = atlas_messages_this_month + 1 where id = $1', [uid(LEGACY)]);
  ok('A24/P04 expired member cannot draw the legacy free quotas (free actions, Atlas counter, statement scan); refunds, avatar checks, profile edits and legacy quotas unaffected');

  // A21 settlement of an EXISTING obligation stays possible, bounded; new shared projects do not.
  const [bill] = await service("insert into public.split_bills(creator_id, title, total_amount) values ($1, 'Flat dinner', 90) returning id", [uid(LEGACY)]);
  const [part] = await service('insert into public.split_bill_participants(split_bill_id, user_id, amount_owed) values ($1, $2, 30) returning id', [bill.id, uid(EXPIRED)]);
  assert.equal(Number((await one(service('select public.apply_split_payment($1, 50) as r', [part.id]))).r), 30);
  assert.equal(Number((await one(service('select public.apply_split_payment($1, 10) as r', [part.id]))).r), 0);
  const settled = await one(owner('select amount_paid, status from public.split_bill_participants where id = $1', [part.id]));
  assert.equal(Number(settled.amount_paid), 30); assert.equal(settled.status, 'paid');
  const [ownBill] = await service("insert into public.split_bills(creator_id, title, total_amount) values ($1, 'Old trip', 60) returning id", [uid(EXPIRED)]);
  await blocked(user(EXPIRED, 'insert into public.split_bill_participants(split_bill_id, amount_owed) values ($1, 20)', [ownBill.id]));
  ok('A21 expired member: existing debt settles through the service path, clamped to what is owed; new bills and new participants refused');

  // Side effects of an admitted write are not the caller's direct action.
  await owner(`create function public.test_side_effect() returns trigger language plpgsql security definer set search_path = '' as $$
    begin insert into public.goals(user_id, name) values (new.user_id, 'side effect'); return new; end $$;
    create trigger trg_test_side_effect after insert on public.transactions for each row
      when (new.external_id = 'local:s-side') execute function public.test_side_effect();`);
  const sideAdm = await owner(`insert into public.access_admissions(user_id, kind, entitled_until, complete_by, max_uses)
    values ($1, 'scan_review', now() - interval '1 hour', now() + interval '1 hour', 1) returning id`, [uid(SCAN)]);
  await rpc(SCAN, 'register_admitted_writes', [sideAdm[0].id, ['local:s-side']]);
  await tx(SCAN, { externalId: 'local:s-side' });
  assert.equal((await one(owner("select count(*)::int n from public.goals where user_id = $1 and name = 'side effect'", [uid(SCAN)]))).n, 1);
  await owner('drop trigger trg_test_side_effect on public.transactions; drop function public.test_side_effect()');
  ok('Nested trigger inserts of an allowed statement are not refused (pg_trigger_depth guard)');

  // E12/A23 rollback: enforcement off restores writes for every member, data intact.
  const before = (await one(owner('select count(*)::int n from public.access_grants'))).n;
  await setConfig({ enforcement_enabled: false, enrollment_enabled: false });
  await tx(EXPIRED); await goal(PRE);
  assert.equal((await one(owner('select count(*)::int n from public.access_grants'))).n, before);
  assert.equal((await rpc(EXPIRED, 'access_state', [null, null])).core_enforced, false);
  ok('E12/A23 operator pause: enforcement off unlocks writes immediately; grants, members and data untouched');
  await setConfig({ enforcement_enabled: true, enrollment_enabled: true });

  // A13 cross-account and anonymous.
  await assert.rejects(user(ACTIVE, 'insert into public.transactions(user_id, amount) values ($1, 5)', [uid(LEGACY)]), /row-level security/);
  await assert.rejects(h.as('anon', null, 'insert into public.transactions(user_id, amount) values ($1, 5)', [uid(LEGACY)]), /permission denied/);
  ok('A13 cross-account and anon inserts still refused by RLS/grants');

  return passed;
}
