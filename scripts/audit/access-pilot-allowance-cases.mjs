// Free weekly allowance cases for scripts/audit/access-pilot-smoke.mjs (migration
// 20261025120000_access_expired_allowance; DECISIONS D26, ALLOWANCE-SPEC-2026-10-25).
// Same harness, same database. Runs after the enforcement cases (which leave
// enforcement and enrolment on) and leaves the allowance switched ON with
// ledger rows in place, so the re-apply check that follows proves they survive.
import assert from 'node:assert/strict';

const NORMAL_HINT = 'Subscribe to Stash Pro to add new records.';
const ALLOWANCE_USED = 'allowance_used';
const refusedWith = hint => err => err?.code === 'PT402' && err.message === 'access_required' && err.hint === hint;

export async function runAllowance(h) {
  const { owner, service, user, rpc, one, denied, makeUser, setConfig, prepare, start, uid, check } = h;
  let passed = h.passed;
  const ok = label => { check(label); passed += 1; };

  const refusedNormal = p => assert.rejects(p, refusedWith(NORMAL_HINT));
  const refusedUsedUp = p => assert.rejects(p, refusedWith(ALLOWANCE_USED));

  /** One insert into transactions by the member's own request. An expense carries a NEGATIVE amount, as the app stores it. */
  const add = (n, o = {}) => user(n, `insert into public.transactions(user_id, amount, type, source, category, external_id)
    values (auth.uid(), $1, $2, $3, 'Food', $4) returning id`,
  [o.amount ?? -10, o.type ?? 'expense', o.source ?? 'manual', o.externalId ?? null]);
  const goal = n => user(n, "insert into public.goals(user_id, name, target_amount) values (auth.uid(), 'Trip', 100) returning id");
  const ledger = async n => (await one(owner('select count(*)::int c from public.access_allowance_uses where user_id = $1', [uid(n)]))).c;
  const rows = async n => (await one(owner('select count(*)::int c from public.transactions where user_id = $1', [uid(n)]))).c;
  const state = async n => (await rpc(n, 'access_state', [null, null])).expired_allowance;
  const statusAt = async (n, at) => (await one(owner('select public.access_allowance_status($1, $2::timestamptz) as s', [uid(n), at]))).s;

  /** Move a member's ledger rows out of (or to a given age inside) the 10-minute Undo window. */
  const ageLedger = (n, interval = '11 minutes') => owner(
    `update public.access_allowance_uses set created_at = now() - interval '${interval}' where user_id = $1`, [uid(n)]);
  const ageOne = (id, interval) => owner(
    `update public.access_allowance_uses set created_at = now() - interval '${interval}' where transaction_id = $1`, [id]);
  /** What a batch of simultaneous saves came to. */
  const tallyOf = results => ({
    passed: results.filter(r => r.status === 'fulfilled').length,
    usedUp: results.filter(r => r.status === 'rejected' && refusedWith(ALLOWANCE_USED)(r.reason)).length,
    other: results.filter(r => r.status === 'rejected' && !refusedWith(ALLOWANCE_USED)(r.reason)).length,
  });
  /** The stored row, as the app would read it. */
  const rowOf = id => one(owner('select type, source, amount::float8 as amount, category, merchant from public.transactions where id = $1', [id]));

  /** Move one member's whole timeline back so that "now" is 1 h after the end (as the enforcement cases do). */
  async function expire(n) {
    const shift = "interval '337 hours'";
    await owner(`update public.access_grants set started_at = started_at - ${shift}, ends_at = ends_at - ${shift} where user_id = $1`, [uid(n)]);
    await owner(`update public.profiles set access_pro_until = access_pro_until - ${shift},
      subscription_current_period_end = subscription_current_period_end - ${shift} where id = $1`, [uid(n)]);
    await owner(`update public.access_admissions set issued_at = issued_at - ${shift}, entitled_until = entitled_until - ${shift},
      complete_by = complete_by - ${shift} where user_id = $1`, [uid(n)]);
  }
  /** A member whose 14 days started and have now ended, with no other entitlement. */
  async function expiredMember(n) {
    await makeUser(n); await prepare(n);
    assert.equal((await start(n)).status, 'started');
    await expire(n);
  }

  await setConfig({ enrollment_enabled: true, starts_enabled: true, experiment_enabled: false,
    enforcement_enabled: true, expired_allowance_enabled: false, expired_allowance_per_week: 5 });
  const [LEGACY, PRE, ACTIVE, EXPIRED, ONLY, OTHER] = [3000, 3001, 3002, 3003, 3004, 3005];
  await makeUser(LEGACY, { createdAgoDays: 40 });
  await makeUser(PRE); await prepare(PRE);
  await makeUser(ACTIVE); await prepare(ACTIVE); assert.equal((await start(ACTIVE)).status, 'started');
  for (const n of [EXPIRED, ONLY, OTHER]) await expiredMember(n);

  // ── Switch off = today's strict behaviour ─────────────────────────────
  const cfg = await one(owner('select expired_allowance_enabled, expired_allowance_per_week from public.access_pilot_config'));
  assert.deepEqual(cfg, { expired_allowance_enabled: false, expired_allowance_per_week: 5 });
  let st = await state(EXPIRED);
  assert.equal(st.enabled, false); assert.equal(st.applies, false); assert.equal(st.remaining, 0);
  assert.equal(st.per_week, 5); assert.equal(st.used_this_week, 0);
  await refusedNormal(add(EXPIRED));
  await refusedNormal(add(EXPIRED, { source: 'statement_scan' }));
  await refusedNormal(goal(EXPIRED));
  assert.equal(await ledger(EXPIRED), 0); assert.equal(await rows(EXPIRED), 0);
  // The size is limited to 1-20 by a named CHECK.
  await assert.rejects(setConfig({ expired_allowance_per_week: 0 }), /access_pilot_allowance_per_week/);
  await assert.rejects(setConfig({ expired_allowance_per_week: 21 }), /access_pilot_allowance_per_week/);
  await setConfig({ expired_allowance_per_week: 1 }); await setConfig({ expired_allowance_per_week: 20 });
  await setConfig({ expired_allowance_per_week: 5 });
  ok('D26 switch off (shipped default, 5 a week): an expired member\'s manual expense is refused exactly as before (PT402, original hint), nothing is counted, state says not enabled / not applicable; per-week size is limited to 1-20');

  // ── Switch on: per_week manual expenses pass, the next is refused ─────
  await setConfig({ expired_allowance_enabled: true });
  st = await state(EXPIRED);
  assert.equal(st.enabled, true); assert.equal(st.applies, true); assert.equal(st.remaining, 5); assert.equal(st.used_this_week, 0);
  assert.deepEqual(Object.keys(st).sort(), ['applies', 'enabled', 'per_week', 'remaining', 'resets_at', 'used_this_week', 'week_start']);
  const allowed = [];
  for (let i = 1; i <= 5; i++) {
    allowed.push((await add(EXPIRED, { amount: -i }))[0].id);
    assert.equal((await state(EXPIRED)).remaining, 5 - i);
  }
  await refusedUsedUp(add(EXPIRED));
  st = await state(EXPIRED);
  assert.equal(st.used_this_week, 5); assert.equal(st.remaining, 0); assert.equal(st.applies, true);
  assert.equal(await rows(EXPIRED), 5); assert.equal(await ledger(EXPIRED), 5);
  // The week is Monday-based and resets at the next London Monday 00:00.
  const shape = await one(owner(`select extract(isodow from $1::date)::int as dow,
      ($2::timestamptz at time zone 'Europe/London')::time::text as reset_time,
      extract(isodow from ($2::timestamptz at time zone 'Europe/London'))::int as reset_dow,
      ($2::timestamptz > now()) as future,
      (($2::timestamptz at time zone 'Europe/London')::date - $1::date) as days`, [st.week_start, st.resets_at]));
  assert.deepEqual(shape, { dow: 1, reset_time: '00:00:00', reset_dow: 1, future: true, days: 7 });
  console.log(`# example expired_allowance (used up): ${JSON.stringify(st)}`);
  ok('D26 switch on: exactly per_week (5) manual expenses pass, the 6th is refused with hint allowance_used (same PT402 / access_required), leaves no row; state counts down and resets at the next London Monday 00:00');

  // The size is live: lowering it below the use refuses; raising it gives slots back this week.
  await setConfig({ expired_allowance_per_week: 3 });
  st = await state(EXPIRED);
  assert.equal(st.per_week, 3); assert.equal(st.remaining, 0);
  await refusedUsedUp(add(EXPIRED));
  await setConfig({ expired_allowance_per_week: 6 });
  assert.equal((await state(EXPIRED)).remaining, 1);
  await add(EXPIRED, { amount: -6 });
  await refusedUsedUp(add(EXPIRED));
  await setConfig({ expired_allowance_per_week: 5 });
  assert.equal((await state(EXPIRED)).remaining, 0);
  ok('D26 the weekly size is read live from the config (lower than the use = none left, higher = the difference is available this week)');

  // ── Only manual expenses; everything else stays Pro and costs no slot ──
  assert.equal((await state(ONLY)).remaining, 5);
  await refusedNormal(add(ONLY, { type: 'income' }));
  await refusedNormal(add(ONLY, { type: 'transfer' }));
  await refusedNormal(add(ONLY, { source: 'statement_scan' }));
  await refusedNormal(add(ONLY, { source: 'statement_import' }));
  await refusedNormal(add(ONLY, { type: 'income', source: 'statement_scan' }));
  await refusedNormal(goal(ONLY));
  await refusedNormal(user(ONLY, "insert into public.obligations(user_id, name, amount, due_date) values (auth.uid(), 'Rent', 400, current_date + 3)"));
  await refusedNormal(user(ONLY, "insert into public.category_budgets(user_id, category, amount) values (auth.uid(), 'Food', 50)"));
  await refusedNormal(user(ONLY, "insert into public.weekly_plans(user_id, plan) values (auth.uid(), '{}')"));
  await refusedNormal(user(ONLY, "insert into public.split_bills(creator_id, title, total_amount) values (auth.uid(), 'Dinner', 90)"));
  assert.equal(await ledger(ONLY), 0); assert.equal(await rows(ONLY), 0);
  assert.equal((await state(ONLY)).remaining, 5);
  // A row that leaves the source to its default is a manual expense (the live column is NOT NULL DEFAULT 'manual').
  await user(ONLY, 'insert into public.transactions(user_id, amount) values (auth.uid(), -7)');
  assert.equal(await ledger(ONLY), 1);
  // Free-tier quotas are not part of the allowance either.
  await refusedNormal(service('select public.consume_free_action($1, $2, 5) as r', [uid(ONLY), 'chat']));
  // Even when the week is used up, a refusal that is not a manual expense keeps the ordinary hint.
  await refusedNormal(add(EXPIRED, { type: 'income' }));
  await refusedNormal(add(EXPIRED, { source: 'statement_scan' }));
  await refusedNormal(goal(EXPIRED));
  ok('D26 only a manual expense uses the allowance: income, transfer, statement_scan, statement_import, a core table (goals, bills, budgets, plans, split bills) and free-tier quotas stay refused with the ordinary hint and cost no slot, also when the week is used up');

  // ── Only a NEGATIVE amount is an expense: zero and positive are refused and take no slot ──
  // The app stores an expense as a negative amount (QuickExpenseModal -Math.abs(amount), the log_manual_transaction
  // RPC "expenses carry negative p_amount", log_siri_expense -p_amount), so a manual 'expense' that is zero or positive
  // is not something the app writes. The allowance does not take it: ordinary refusal, ordinary hint, no ledger row.
  const NEG = 3040;
  await expiredMember(NEG);
  for (const amount of [12.5, 0.01, 1, 1e9, 0, '0.00', '-0.00', 'NaN']) await refusedNormal(add(NEG, { amount }));
  // Type and source left to their column defaults ('expense', 'manual') behave the same.
  await refusedNormal(user(NEG, 'insert into public.transactions(user_id, amount) values (auth.uid(), 7)'));
  assert.equal(await ledger(NEG), 0); assert.equal(await rows(NEG), 0);
  st = await state(NEG);
  assert.equal(st.used_this_week, 0); assert.equal(st.remaining, 5);
  // A negative amount of any size passes, the smallest included, and counts.
  await add(NEG, { amount: -0.01 }); await add(NEG, { amount: -12.5 });
  assert.equal(await ledger(NEG), 2);
  // A batch with one non-negative row among negative ones is refused whole: no rows, no slots.
  await refusedNormal(user(NEG, `insert into public.transactions(user_id, amount, type, source)
    select auth.uid(), a, 'expense', 'manual' from unnest(array[-1, -2, 3]) a`));
  assert.equal(await ledger(NEG), 2); assert.equal(await rows(NEG), 2);
  // The app's own RPC is the same: a positive or zero expense is refused, the negative one counts.
  const viaRpc = (amount, ext) => user(NEG, 'select * from public.log_manual_transaction($1, $2, $3, $4, $5, null, $6)',
    [uid(NEG), amount, 'Corner shop', 'Food', 'expense', ext]);
  await refusedNormal(viaRpc(12.5, 'local:neg-rpc-pos'));
  await refusedNormal(viaRpc(0, 'local:neg-rpc-zero'));
  assert.equal((await viaRpc(-12.5, 'local:neg-rpc-neg'))[0].inserted, true);
  assert.equal(await ledger(NEG), 3); assert.equal(await rows(NEG), 3);
  // With the week used up a negative expense is "used up", while a positive or zero one keeps the ordinary hint.
  for (let i = 0; i < 2; i++) await add(NEG, { amount: -(i + 3) });
  assert.equal(await ledger(NEG), 5);
  await refusedUsedUp(add(NEG, { amount: -1 }));
  await refusedNormal(add(NEG, { amount: 1 }));
  await refusedNormal(add(NEG, { amount: 0 }));
  assert.equal(await ledger(NEG), 5); assert.equal(await rows(NEG), 5);
  // Members who are not enforced, and the service role, are not subject to the sign rule: nothing counted, nothing refused.
  await add(LEGACY, { amount: 25 }); await add(ACTIVE, { amount: 25 });
  assert.equal(await ledger(LEGACY), 0); assert.equal(await ledger(ACTIVE), 0);
  await service("insert into public.transactions(user_id, amount, type, source) values ($1, 3, 'expense', 'manual')", [uid(NEG)]);
  assert.equal(await ledger(NEG), 5); assert.equal(await rows(NEG), 6);
  ok('D26 only a negative amount takes a slot: a manual expense with a positive, zero or NaN amount (plain insert, column defaults, the log_manual_transaction RPC, a batch holding one such row) is refused with the ordinary hint, also with the week used up, and leaves no row and no ledger row; negative amounts of any size count; legacy and active members and the service role are unaffected');

  // ── A delete after the Undo window never gives a slot back; editing is free ──
  // Everything above was saved seconds ago, so age this member's ledger past the 10-minute window first
  // (a delete inside the window gives the slot back: see the Undo section below).
  await ageLedger(EXPIRED);
  await user(EXPIRED, 'delete from public.transactions where id = $1', [allowed[0]]);
  assert.equal(await rows(EXPIRED), 5); assert.equal(await ledger(EXPIRED), 6);
  await refusedUsedUp(add(EXPIRED));
  await user(EXPIRED, "update public.transactions set category = 'Groceries' where id = $1", [allowed[1]]);
  assert.equal(await ledger(EXPIRED), 6);
  for (const id of allowed.slice(1)) await user(EXPIRED, 'delete from public.transactions where id = $1', [id]);
  assert.equal(await rows(EXPIRED), 1);
  await refusedUsedUp(add(EXPIRED));
  assert.equal((await state(EXPIRED)).remaining, 0);
  ok('D26 deleting an allowed expense (or all of them) after the 10-minute Undo window does not free a slot; editing one is free and costs nothing');

  // ── D1: a row that took a slot stays a manual expense ─────────────────
  // The app stores an expense as a NEGATIVE amount (QuickExpenseModal: -Math.abs(amount)); rows here do the same.
  const GUARD = 3016;
  await expiredMember(GUARD);
  const g = (await add(GUARD, { amount: -12.5, externalId: 'local:g1' }))[0].id;
  await add(GUARD, { amount: -3 });
  assert.equal(await ledger(GUARD), 2);
  const edit = (n, id, set) => user(n, `update public.transactions set ${set} where id = $1`, [id]);
  for (const set of [
    "type = 'income'", "type = 'transfer'", 'type = null',
    "source = 'statement_scan'", "source = 'statement_import'",
    'amount = 12.5', 'amount = 0', 'amount = abs(amount)', 'amount = -amount',
    "type = 'income', amount = 12.5", "type = 'income', source = 'statement_scan', amount = 12.5",
    'id = gen_random_uuid()',
  ]) await refusedNormal(edit(GUARD, g, set));
  // The upsert update path is an UPDATE of the same columns.
  await refusedNormal(user(GUARD, `insert into public.transactions(user_id, amount, external_id) values (auth.uid(), -12.5, 'local:g1')
    on conflict (user_id, external_id) where external_id is not null do update set type = 'income', amount = 12.5`));
  assert.deepEqual(await rowOf(g), { type: 'expense', source: 'manual', amount: -12.5, category: 'Food', merchant: null });
  assert.equal(await ledger(GUARD), 2);
  // Ordinary edits (amount still an expense, merchant, category, date, notes) stay free; naming the guarded
  // columns with values that are still a manual expense is fine too.
  await edit(GUARD, g, 'amount = -20');
  await edit(GUARD, g, "merchant = 'Corner shop', category = 'Groceries', description = 'milk'");
  await edit(GUARD, g, "created_at = now() - interval '2 days'");
  await edit(GUARD, g, "type = 'expense', source = 'manual', amount = -21.75");
  await user(GUARD, `insert into public.transactions(user_id, amount, external_id) values (auth.uid(), -1, 'local:g1')
    on conflict (user_id, external_id) where external_id is not null do update set amount = -22`);
  assert.deepEqual(await rowOf(g), { type: 'expense', source: 'manual', amount: -22, category: 'Groceries', merchant: 'Corner shop' });
  // Only a row that took a slot is guarded: any other row of the same member stays as free to edit as before (D3).
  const [{ id: older }] = await service("insert into public.transactions(user_id, amount, type, source) values ($1, -5, 'expense', 'manual') returning id", [uid(GUARD)]);
  await edit(GUARD, older, "type = 'income', amount = 5");
  assert.equal((await rowOf(older)).type, 'income');
  assert.equal(await ledger(GUARD), 2);
  // The guard stands down for the service role, with the switch off, with enforcement off, and for a subscriber.
  const GUARD2 = 3017;
  await expiredMember(GUARD2);
  const s = [];
  for (let i = 0; i < 5; i++) s.push((await add(GUARD2, { amount: -(i + 1) }))[0].id);
  await refusedNormal(edit(GUARD2, s[0], "type = 'income'"));
  await service("update public.transactions set type = 'income', amount = 1 where id = $1", [s[0]]);
  assert.equal((await rowOf(s[0])).type, 'income');
  await setConfig({ expired_allowance_enabled: false });
  await edit(GUARD2, s[1], "source = 'statement_scan'");
  await setConfig({ expired_allowance_enabled: true });
  await refusedNormal(edit(GUARD, g, "type = 'income'"));
  await setConfig({ enforcement_enabled: false });
  await edit(GUARD2, s[2], 'amount = 3');
  await setConfig({ enforcement_enabled: true });
  await refusedNormal(edit(GUARD, g, 'amount = 22'));
  await service(`update public.profiles set is_pro = true, subscription_status = 'active', pro_plan = 'monthly',
    subscription_current_period_end = now() + interval '30 days' where id = $1`, [uid(GUARD2)]);
  await edit(GUARD2, s[3], "type = 'income', amount = 4");
  assert.equal((await rowOf(s[3])).type, 'income');
  // When the subscription lapses the row is guarded again.
  await owner("update public.profiles set subscription_current_period_end = now() - interval '1 day' where id = $1", [uid(GUARD2)]);
  await refusedNormal(edit(GUARD2, s[4], "type = 'income'"));
  assert.equal((await rowOf(s[4])).type, 'expense');
  assert.equal(await ledger(GUARD2), 5);
  ok('D26 a row that took a slot cannot be turned into income / a transfer / a scan or import row, given a zero or positive amount, or given a new id (also through an upsert): PT402 with the ordinary hint, row unchanged; amount (still negative), merchant, category, date and notes stay free; rows without a slot are as free as ever; the guard stands down for the service role, with the switch off, with enforcement off and for a subscriber');

  // ── D2: Undo within 10 minutes gives the slot back ────────────────────
  const UNDO = 3018;
  await expiredMember(UNDO);
  const del = id => user(UNDO, 'delete from public.transactions where id = $1 and user_id = auth.uid()', [id]);
  const u = [];
  for (let i = 1; i <= 5; i++) u.push((await add(UNDO, { amount: -i }))[0].id);
  await refusedUsedUp(add(UNDO, { amount: -9 }));
  assert.equal((await state(UNDO)).remaining, 0);
  await del(u[4]);                                        // Undo straight after saving
  assert.equal(await ledger(UNDO), 4); assert.equal(await rows(UNDO), 4);
  st = await state(UNDO);
  assert.equal(st.used_this_week, 4); assert.equal(st.remaining, 1);
  u[4] = (await add(UNDO, { amount: -6 }))[0].id;          // the slot is usable again, once
  await refusedUsedUp(add(UNDO));
  assert.equal(await ledger(UNDO), 5); assert.equal(await rows(UNDO), 5);
  // The edge of the window: 9 min 50 s ago still refunds, 10 min 10 s ago does not.
  await ageOne(u[3], '9 minutes 50 seconds');
  await del(u[3]);
  assert.equal(await ledger(UNDO), 4); assert.equal(await rows(UNDO), 4);
  u[3] = (await add(UNDO, { amount: -7 }))[0].id;
  await ageOne(u[3], '10 minutes 10 seconds');
  await del(u[3]);                                        // too late: the expense is gone, the slot stays used
  assert.equal(await ledger(UNDO), 5); assert.equal(await rows(UNDO), 4);
  await refusedUsedUp(add(UNDO));
  assert.equal((await state(UNDO)).remaining, 0);
  // A later delete of a row saved long ago, or of a row kept since the window closed, never refunds.
  await ageLedger(UNDO);
  await del(u[0]); await del(u[1]);
  assert.equal(await ledger(UNDO), 5); assert.equal(await rows(UNDO), 2);
  await refusedUsedUp(add(UNDO));
  // One statement that deletes fresh and stale rows together refunds exactly the fresh ones.
  await ageOne(u[2], '12 minutes');
  await ageOne(u[4], '1 minute');
  await user(UNDO, 'delete from public.transactions where user_id = auth.uid()');
  assert.equal(await rows(UNDO), 0); assert.equal(await ledger(UNDO), 4);
  assert.equal((await state(UNDO)).remaining, 1);
  ok('D26 Undo gives the slot back only inside the 10-minute window (9 min 50 s yes, 10 min 10 s no); a later delete keeps it used; a statement mixing fresh and stale rows refunds the fresh ones; the state counts down and up with it');

  // Nothing else refunds: only the allowance's own enforced, switched-on world, only a ledger row.
  const NOREFUND = 3019;
  await expiredMember(NOREFUND);
  const nr = [];
  for (let i = 0; i < 5; i++) nr.push((await add(NOREFUND, { amount: -(i + 1) }))[0].id);
  const delNR = id => user(NOREFUND, 'delete from public.transactions where id = $1', [id]);
  await setConfig({ expired_allowance_enabled: false });
  await delNR(nr[0]);                                      // switch off: no refund (the week's count is kept)
  assert.equal(await ledger(NOREFUND), 5);
  await setConfig({ expired_allowance_enabled: true });
  await refusedUsedUp(add(NOREFUND));
  await setConfig({ enforcement_enabled: false });
  await delNR(nr[1]);                                      // enforcement off: nobody is enforced, no refund
  await setConfig({ enforcement_enabled: true });
  assert.equal(await ledger(NOREFUND), 5);
  await service(`update public.profiles set is_pro = true, subscription_status = 'active', pro_plan = 'monthly',
    subscription_current_period_end = now() + interval '30 days' where id = $1`, [uid(NOREFUND)]);
  await delNR(nr[2]);                                      // a subscriber is not enforced: no refund
  assert.equal(await ledger(NOREFUND), 5);
  await owner("update public.profiles set subscription_current_period_end = now() - interval '1 day' where id = $1", [uid(NOREFUND)]);
  await refusedUsedUp(add(NOREFUND));
  // A row that never took a slot (saved by the service role, or admitted offline) frees nothing.
  const [{ id: free }] = await service("insert into public.transactions(user_id, amount, type, source) values ($1, -2, 'expense', 'manual') returning id", [uid(NOREFUND)]);
  await delNR(free);
  assert.equal(await ledger(NOREFUND), 5);
  await refusedUsedUp(add(NOREFUND));
  // The same row, deleted by the service role inside the window, is refunded (anyone's delete of a fresh row is an undo).
  await service('delete from public.transactions where id = $1', [nr[3]]);
  assert.equal(await ledger(NOREFUND), 4);
  await add(NOREFUND, { amount: -8 });
  await refusedUsedUp(add(NOREFUND));
  ok('D26 no refund with the switch off, with enforcement off, for a subscriber, or for a row that never took a slot; a fresh row deleted by the service role is refunded like any undo');

  // Save and undo over and over leaves nothing behind and never opens more than per_week kept rows.
  const CHURN = 3030, CHURN_RACE = 3031, MIXED = 3032;
  for (const n of [CHURN, CHURN_RACE, MIXED]) await expiredMember(n);
  for (let i = 0; i < 12; i++) {
    const id = (await add(CHURN, { amount: -1 }))[0].id;
    await user(CHURN, 'delete from public.transactions where id = $1', [id]);
  }
  assert.equal(await ledger(CHURN), 0); assert.equal(await rows(CHURN), 0);
  for (let i = 0; i < 5; i++) await add(CHURN, { amount: -2 });
  await refusedUsedUp(add(CHURN));
  assert.equal(await ledger(CHURN), 5); assert.equal(await rows(CHURN), 5);
  // Sixteen workers each save and undo five times at once: no error but "used up", nothing is left behind.
  const worker = async () => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      try {
        const id = (await add(CHURN_RACE, { amount: -1 }))[0].id;
        await user(CHURN_RACE, 'delete from public.transactions where id = $1', [id]);
        out.push('kept-then-undone');
      } catch (e) { out.push(refusedWith(ALLOWANCE_USED)(e) ? 'used-up' : `ERR ${e.code} ${e.message}`); }
    }
    return out;
  };
  const churned = (await Promise.all(Array.from({ length: 16 }, worker))).flat();
  assert.deepEqual(churned.filter(x => x.startsWith('ERR')), []);
  assert.equal(await ledger(CHURN_RACE), 0); assert.equal(await rows(CHURN_RACE), 0);
  // Full week, then three undos and twelve new saves all at once: rows and ledger always agree and never pass 5,
  // and the member can top up to exactly 5 afterwards, no more.
  const m = [];
  for (let i = 1; i <= 5; i++) m.push((await add(MIXED, { amount: -i }))[0].id);
  const mixed = await Promise.allSettled([
    ...m.slice(0, 3).map(id => user(MIXED, 'delete from public.transactions where id = $1', [id])),
    ...Array.from({ length: 12 }, (_, i) => add(MIXED, { amount: -(i + 10) })),
  ]);
  assert.deepEqual(mixed.slice(0, 3).map(r => r.status), ['fulfilled', 'fulfilled', 'fulfilled']);
  assert.ok(mixed.slice(3).every(r => r.status === 'fulfilled' || refusedWith(ALLOWANCE_USED)(r.reason)));
  const kept = await rows(MIXED);
  assert.ok(kept >= 2 && kept <= 5, `kept ${kept}`);
  assert.equal(await ledger(MIXED), kept);
  for (let i = kept; i < 5; i++) await add(MIXED, { amount: -50 });
  await refusedUsedUp(add(MIXED));
  assert.equal(await rows(MIXED), 5); assert.equal(await ledger(MIXED), 5);
  // One slot left after an undo, twelve saves at once: exactly one passes.
  const ONE_LEFT = 3033;
  await expiredMember(ONE_LEFT);
  const ol = [];
  for (let i = 0; i < 5; i++) ol.push((await add(ONE_LEFT, { amount: -1 }))[0].id);
  await user(ONE_LEFT, 'delete from public.transactions where id = $1', [ol[0]]);
  assert.deepEqual(tallyOf(await Promise.allSettled(Array.from({ length: 12 }, (_, i) => add(ONE_LEFT, { amount: -(i + 2) })))), { passed: 1, usedUp: 11, other: 0 });
  assert.equal(await rows(ONE_LEFT), 5); assert.equal(await ledger(ONE_LEFT), 5);
  ok('D26 save-and-undo churn (also 16 workers at once) leaves nothing behind and no error but "used up"; undos racing new saves keep rows and ledger equal and never above per_week; after an undo twelve simultaneous saves let exactly one through');

  // ── Retries and upserts do not double-count ───────────────────────────
  const RETRY = 3006;
  await expiredMember(RETRY);
  await add(RETRY, { externalId: 'local:r1' });
  assert.equal(await ledger(RETRY), 1);
  await assert.rejects(add(RETRY, { externalId: 'local:r1' }), err => err.code === '23505');
  await user(RETRY, `insert into public.transactions(user_id, amount, external_id) values (auth.uid(), -10, 'local:r1')
    on conflict (user_id, external_id) where external_id is not null do nothing`);
  await user(RETRY, `insert into public.transactions(user_id, amount, category, external_id) values (auth.uid(), -10, 'Edited', 'local:r1')
    on conflict (user_id, external_id) where external_id is not null do update set category = excluded.category`);
  assert.equal(await ledger(RETRY), 1); assert.equal(await rows(RETRY), 1);
  assert.equal((await one(owner('select category from public.transactions where user_id = $1', [uid(RETRY)]))).category, 'Edited');
  ok('D26 a replayed idempotency key (unique violation, ON CONFLICT DO NOTHING, an upsert that only updates) costs no extra slot');

  // ── The app's own path: the log_manual_transaction RPC (SECURITY DEFINER, caller's JWT) ──
  const VIA_RPC = 3015;
  await expiredMember(VIA_RPC);
  const log = (n, type, ext) => user(n, 'select * from public.log_manual_transaction($1, -12.5, $2, $3, $4, null, $5)',
    [uid(n), 'Corner shop', 'Food', type, ext]);
  for (let i = 1; i <= 5; i++) assert.equal((await log(VIA_RPC, 'expense', `local:rpc-${i}`))[0].inserted, true);
  assert.equal((await log(VIA_RPC, 'expense', 'local:rpc-3'))[0].inserted, false); // lost-response retry
  await refusedUsedUp(log(VIA_RPC, 'expense', 'local:rpc-6'));
  await refusedNormal(log(VIA_RPC, 'income', 'local:rpc-income'));
  await refusedNormal(log(VIA_RPC, 'transfer', 'local:rpc-transfer'));
  assert.equal(await ledger(VIA_RPC), 5); assert.equal(await rows(VIA_RPC), 5);
  ok('D26 through the app\'s log_manual_transaction RPC: expenses count, a retried key costs nothing, the used-up refusal and its hint come through the nested call, income and transfers keep the ordinary hint, nothing is left behind');

  // ── One statement with several rows is all-or-nothing ─────────────────
  const BATCH = 3007;
  await expiredMember(BATCH);
  const many = k => user(BATCH, `insert into public.transactions(user_id, amount, type, source)
    select auth.uid(), -g, 'expense', 'manual' from generate_series(1, ${k}) g`);
  await refusedUsedUp(many(6));
  assert.equal(await rows(BATCH), 0); assert.equal(await ledger(BATCH), 0);
  await many(4);
  await refusedUsedUp(many(2));
  assert.equal(await rows(BATCH), 4); assert.equal(await ledger(BATCH), 4);
  await many(1);
  assert.equal(await ledger(BATCH), 5);
  ok('D26 a multi-row insert that would pass the limit is refused whole (no rows, no ledger rows); the allowed remainder still fits');

  // ── Others are never counted ──────────────────────────────────────────
  for (let i = 0; i < 7; i++) { await add(LEGACY); await add(ACTIVE); }
  assert.equal(await ledger(LEGACY), 0); assert.equal(await ledger(ACTIVE), 0);
  assert.equal((await state(ACTIVE)).applies, false); assert.equal((await state(ACTIVE)).remaining, 0);
  assert.equal((await state(LEGACY)).applies, false);
  await refusedNormal(add(PRE)); // not started: asked to start, no allowance (no grant)
  assert.equal((await state(PRE)).applies, false); assert.equal(await ledger(PRE), 0);
  const PAID = 3008;
  await expiredMember(PAID);
  await add(PAID); await add(PAID);
  assert.equal(await ledger(PAID), 2);
  await service(`update public.profiles set is_pro = true, subscription_status = 'active', pro_plan = 'monthly',
    subscription_current_period_end = now() + interval '30 days' where id = $1`, [uid(PAID)]);
  for (let i = 0; i < 7; i++) await add(PAID);
  await goal(PAID);
  assert.equal(await ledger(PAID), 2);
  st = await state(PAID);
  assert.equal(st.applies, false); assert.equal(st.remaining, 0); assert.equal(st.used_this_week, 2);
  // When the subscription lapses the week's earlier use is still there.
  await owner("update public.profiles set subscription_current_period_end = now() - interval '1 day' where id = $1", [uid(PAID)]);
  st = await state(PAID);
  assert.equal(st.applies, true); assert.equal(st.used_this_week, 2); assert.equal(st.remaining, 3);
  // Other accounts' use does not touch mine.
  assert.equal((await state(OTHER)).remaining, 5);
  await add(OTHER);
  assert.equal((await state(OTHER)).remaining, 4); assert.equal(await ledger(EXPIRED), 6);
  // The service role (edge functions, crons) is not the caller's own request: not counted, not refused.
  const before = await ledger(EXPIRED);
  await service("insert into public.transactions(user_id, amount, type, source) values ($1, -3, 'expense', 'manual')", [uid(EXPIRED)]);
  assert.equal(await ledger(EXPIRED), before);
  ok('D26 legacy, active, not-started and subscribed accounts are never counted (a subscriber keeps this week\'s earlier use if the subscription lapses); one member\'s use never touches another\'s; service-role inserts are neither counted nor refused');

  // ── Enforcement off / on, the switch mid-week ─────────────────────────
  const TOGGLE = 3009;
  await expiredMember(TOGGLE);
  await add(TOGGLE); await add(TOGGLE); await add(TOGGLE);
  await setConfig({ expired_allowance_enabled: false });
  st = await state(TOGGLE);
  assert.equal(st.enabled, false); assert.equal(st.applies, false); assert.equal(st.remaining, 0); assert.equal(st.used_this_week, 3);
  await refusedNormal(add(TOGGLE));
  await setConfig({ expired_allowance_enabled: true });
  assert.equal((await state(TOGGLE)).remaining, 2);
  await add(TOGGLE); await add(TOGGLE);
  await refusedUsedUp(add(TOGGLE));
  await setConfig({ enforcement_enabled: false });
  st = await state(TOGGLE);
  assert.equal(st.applies, false); assert.equal(st.remaining, 0);
  await add(TOGGLE); await add(TOGGLE);
  assert.equal(await ledger(TOGGLE), 5);
  await setConfig({ enforcement_enabled: true });
  await refusedUsedUp(add(TOGGLE));
  ok('D26 switching the allowance off refuses at once (ordinary hint) and keeps the week\'s count; on again resumes it; with enforcement off nothing is refused or counted');

  // ── Offline admissions pass first and use no slot ─────────────────────
  const OFFLINE = 3010;
  await makeUser(OFFLINE); await prepare(OFFLINE);
  assert.equal((await start(OFFLINE)).status, 'started');
  const lease = (await rpc(OFFLINE, 'request_access_admission', ['offline_lease', null])).admission;
  assert.equal((await rpc(OFFLINE, 'register_admitted_writes', [lease.id, ['local:o1', 'local:o2', 'local:o3']])).status, 'ok');
  await expire(OFFLINE);
  await add(OFFLINE, { externalId: 'local:o1' });
  assert.equal(await ledger(OFFLINE), 0);
  assert.equal((await state(OFFLINE)).remaining, 5);
  for (let i = 0; i < 5; i++) await add(OFFLINE);
  await refusedUsedUp(add(OFFLINE, { externalId: 'local:never-admitted' }));
  await add(OFFLINE, { externalId: 'local:o2' }); await add(OFFLINE, { externalId: 'local:o3' });
  assert.equal(await ledger(OFFLINE), 5); assert.equal(await rows(OFFLINE), 8);
  ok('D26 a row bound to an open admission passes first and consumes no allowance (also with the week used up); an unadmitted key is counted like any manual expense');

  // ── A new London week resets (clock changes included) ─────────────────
  const weekOf = async iso => (await one(owner('select public.access_allowance_week_start($1::timestamptz)::text as w', [iso]))).w;
  assert.equal(await weekOf('2026-10-18T22:59:59Z'), '2026-10-12'); // Sun 23:59:59 BST
  assert.equal(await weekOf('2026-10-18T23:00:00Z'), '2026-10-19'); // Mon 00:00 BST
  assert.equal(await weekOf('2026-10-25T23:00:00Z'), '2026-10-19'); // clocks went back at 02:00 BST: still Sunday 23:00 GMT
  assert.equal(await weekOf('2026-10-25T23:59:59Z'), '2026-10-19'); // Sun 23:59:59 GMT
  assert.equal(await weekOf('2026-10-26T00:00:00Z'), '2026-10-26'); // Mon 00:00 GMT
  assert.equal(await weekOf('2027-03-28T22:59:59Z'), '2027-03-22'); // Sun 23:59:59 BST (clocks went forward that morning)
  assert.equal(await weekOf('2027-03-28T23:00:00Z'), '2027-03-29'); // Mon 00:00 BST
  assert.equal(await weekOf('2027-03-22T00:00:00Z'), '2027-03-22'); // Mon 00:00 GMT
  assert.equal(await weekOf('2026-12-31T12:00:00Z'), '2026-12-28'); // across the year end
  assert.equal(await weekOf('2027-01-03T23:59:59Z'), '2026-12-28');
  assert.equal(await weekOf('2027-01-04T00:00:00Z'), '2027-01-04');
  // The reset instant the state reports follows the zone (169 h and 167 h weeks), not 7 x 24 h.
  const resetsFor = async iso => (await one(owner("select to_char(((public.access_allowance_status($1, $2::timestamptz) ->> 'resets_at')::timestamptz) at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as r",
    [uid(EXPIRED), iso]))).r;
  assert.equal(await resetsFor('2026-10-21T12:00:00Z'), '2026-10-26T00:00:00Z');
  assert.equal(await resetsFor('2026-10-14T12:00:00Z'), '2026-10-18T23:00:00Z');
  assert.equal(await resetsFor('2027-03-24T12:00:00Z'), '2027-03-28T23:00:00Z');
  assert.equal(await resetsFor('2027-03-31T12:00:00Z'), '2027-04-04T23:00:00Z');
  // A used-up member gets the full allowance back at the reset instant, not a microsecond before.
  const WEEK = (await state(EXPIRED));
  assert.equal(WEEK.remaining, 0);
  const justBefore = await statusAt(EXPIRED, new Date(new Date(WEEK.resets_at).getTime() - 1));
  const atReset = await statusAt(EXPIRED, WEEK.resets_at);
  assert.equal(justBefore.used_this_week, 6); assert.equal(justBefore.remaining, 0);
  assert.equal(atReset.used_this_week, 0); assert.equal(atReset.remaining, 5);
  assert.equal(atReset.week_start, (await one(owner("select ($1::date + 7)::text as w", [WEEK.week_start]))).w);
  // The trigger counts the ledger's week: rows of an earlier week do not count.
  await owner('update public.access_allowance_uses set week_start = week_start - 7 where user_id = $1', [uid(EXPIRED)]);
  assert.equal((await state(EXPIRED)).remaining, 5);
  for (let i = 0; i < 5; i++) await add(EXPIRED);
  await refusedUsedUp(add(EXPIRED));
  assert.equal(await ledger(EXPIRED), 11);
  ok('D26 the week is the London Monday 00:00 week: Sunday 23:59:59 to Monday 00:00:00 resets, also across the 25 Oct (169 h week) and 28 Mar (167 h week) clock changes; earlier weeks\' ledger rows do not count');

  // ── Two simultaneous saves can never both take the last slot ──────────
  const RACE_TWO = 3011, RACE_MANY = 3012, RACE_FROM_EMPTY = 3013;
  for (const n of [RACE_TWO, RACE_MANY, RACE_FROM_EMPTY]) await expiredMember(n);
  const race = (n, count) => Promise.allSettled(Array.from({ length: count }, (_, i) => add(n, { amount: -(i + 1) })));
  const tally = tallyOf;
  for (let i = 0; i < 4; i++) await add(RACE_TWO);
  assert.deepEqual(tally(await race(RACE_TWO, 2)), { passed: 1, usedUp: 1, other: 0 });
  assert.equal(await ledger(RACE_TWO), 5); assert.equal(await rows(RACE_TWO), 5);
  for (let i = 0; i < 4; i++) await add(RACE_MANY);
  assert.deepEqual(tally(await race(RACE_MANY, 12)), { passed: 1, usedUp: 11, other: 0 });
  assert.equal(await ledger(RACE_MANY), 5); assert.equal(await rows(RACE_MANY), 5);
  assert.deepEqual(tally(await race(RACE_FROM_EMPTY, 20)), { passed: 5, usedUp: 15, other: 0 });
  assert.equal(await ledger(RACE_FROM_EMPTY), 5); assert.equal(await rows(RACE_FROM_EMPTY), 5);
  ok('D26 concurrency: two (and twelve) simultaneous saves at per_week-1 used let exactly one through; twenty from empty let exactly five through; ledger and rows agree');

  // ── Who can see or touch the ledger and the switch ────────────────────
  await denied(user(EXPIRED, 'select * from public.access_allowance_uses'));
  await denied(user(EXPIRED, 'delete from public.access_allowance_uses'));
  await denied(user(EXPIRED, 'update public.access_allowance_uses set week_start = week_start - 7'));
  await denied(user(EXPIRED, "insert into public.access_allowance_uses(user_id, week_start, transaction_id) values (auth.uid(), current_date, gen_random_uuid())"));
  await denied(user(EXPIRED, 'update public.access_pilot_config set expired_allowance_per_week = 20'));
  await denied(user(EXPIRED, 'update public.access_pilot_config set expired_allowance_enabled = true'));
  await denied(h.as('anon', null, 'select * from public.access_allowance_uses'));
  await denied(user(EXPIRED, "select public.access_allowance_status('00000000-0000-4000-8000-000000003003')"));
  await denied(user(EXPIRED, "select public.access_allowance_applies('00000000-0000-4000-8000-000000003003')"));
  await denied(user(EXPIRED, "select public.access_allowance_week_start(now())"));
  await denied(user(EXPIRED, 'select public.access_raise_allowance_used()'));
  await denied(user(EXPIRED, 'select public.guard_allowance_row_update()'));
  await denied(user(EXPIRED, 'select public.release_allowance_slot_on_delete()'));
  await denied(h.as('anon', null, 'select public.release_allowance_slot_on_delete()'));
  await denied(h.as('anon', null, "select public.access_allowance_status('00000000-0000-4000-8000-000000003003')"));
  // The state is the only way in, and it is the caller's own; an unauthenticated read has none.
  const noSession = await one(h.as('authenticated', null, 'select public.access_state(null, null) as s'));
  assert.equal(noSession.s.eligibility, 'unauthenticated'); assert.equal(noSession.s.expired_allowance, undefined);
  const legacy = await state(LEGACY);
  assert.deepEqual({ ...legacy, resets_at: undefined, week_start: undefined },
    { enabled: true, per_week: 5, applies: false, used_this_week: 0, remaining: 0, resets_at: undefined, week_start: undefined });
  assert.equal((await rpc(EXPIRED, 'access_state', [null, null])).core_enforced, true);
  ok('D26 the ledger, the switch and the status helpers are service-role only (clients and anon: permission denied); the allowance reaches an app only inside its own access_state, for any signed-in account');

  // ── Account deletion takes the ledger with it ─────────────────────────
  const GONE = 3014;
  await expiredMember(GONE);
  await add(GONE); await add(GONE);
  assert.equal(await ledger(GONE), 2);
  await owner('delete from auth.users where id = $1', [uid(GONE)]);
  assert.equal(await ledger(GONE), 0);
  ok('D26 deleting an account removes its allowance ledger rows with it');

  // ── Readout: allowance_expenses per arm ───────────────────────────────
  // Two isolated arms of a throwaway experiment: A has 5 + 3 ledger rows, B has 2; an is_test member's rows
  // and a not-yet-matured read are excluded.
  const [RA1, RA2, RB1, RT1] = [3020, 3021, 3022, 3023];
  for (const n of [RA1, RA2, RB1, RT1]) await expiredMember(n);
  for (let i = 0; i < 5; i++) await add(RA1);
  for (let i = 0; i < 3; i++) await add(RA2);
  for (let i = 0; i < 2; i++) await add(RB1);
  for (let i = 0; i < 4; i++) await add(RT1);
  for (const [n, arm] of [[RA1, 'A'], [RA2, 'A'], [RB1, 'B'], [RT1, 'A']]) {
    await owner(`update public.access_pilot_members set experiment_key = 'allowance_report_v1', arm = $2,
      arm_assigned_at = joined_at, offer_config_version = 'allowance' where user_id = $1`, [uid(n), arm]);
  }
  await owner('update public.access_pilot_members set is_test = true where user_id = $1', [uid(RT1)]);
  const readout = async (asOf) => (await one(owner('select public.access_pilot_report($1::timestamptz, 60) as r', [asOf]))).r;
  const arm = (r, a) => r.rows.find(x => x.experiment_key === 'allowance_report_v1' && x.arm === a);
  const matured = await readout(new Date(Date.now() + 90 * 864e5));
  assert.equal(arm(matured, 'A').allowance_expenses, 8);
  assert.equal(arm(matured, 'B').allowance_expenses, 2);
  assert.equal(arm(matured, 'A').excluded_test, 1);
  const immature = await readout(new Date(Date.now() + 10 * 864e5));
  assert.equal(arm(immature, 'A').allowance_expenses, 0);
  assert.ok(matured.notes.some(t => /allowance_expenses/.test(t)));
  // Every other readout figure keeps its meaning (the shared helpers above are read, not re-derived).
  assert.equal(arm(matured, 'A').assigned, 2); assert.equal(arm(matured, 'A').started, 2);
  ok('D26 readout: allowance_expenses = ledger rows of matured, non-test members inside the horizon, per arm; immature cohorts and test members add nothing; other figures unchanged');

  // Leave the allowance ON with its ledger in place for the re-apply and rollback checks that follow.
  await setConfig({ expired_allowance_enabled: true, expired_allowance_per_week: 5, enforcement_enabled: true });
  return passed;
}
