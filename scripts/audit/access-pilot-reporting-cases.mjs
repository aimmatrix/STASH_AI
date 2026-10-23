// F12 experiment-ledger cases for scripts/audit/access-pilot-smoke.mjs
// (migration 20261023120200_seven_day_access_reporting). Synthetic cohort
// with known answers: buyers and non-buyers, a refund, sandbox noise,
// duplicate webhook delivery, an immature cohort, a deleted account, a test
// account, a checkout failure after assignment, and AI token costs.
import assert from 'node:assert/strict';

export async function runReporting(h) {
  const { owner, service, makeUser, setConfig, prepare, start, uid, check } = h;
  let passed = h.passed;
  const ok = label => { check(label); passed += 1; };

  // Fresh experiment key so earlier suites' members do not mix in.
  await setConfig({ enforcement_enabled: false, experiment_enabled: true, enrollment_enabled: true,
    experiment_key: 'f12_report_v1', offer_config_version: 'f12',
    arm_products: JSON.stringify({ A: { ios: 'intro' }, B: { ios: 'regular' } }) });
  const asOf = new Date('2026-12-31T00:00:00Z');
  const matureAt = new Date('2026-10-01T09:00:00Z'); // >60 days before asOf
  const immatureAt = new Date('2026-12-20T09:00:00Z');

  // Pick ids until both arms have enough members (assignment is a hash).
  const byArm = { A: [], B: [] };
  for (let n = 700; byArm.A.length < 5 || byArm.B.length < 5; n++) {
    await makeUser(n);
    const s = await prepare(n);
    if (byArm[s.experiment.arm].length < 5) byArm[s.experiment.arm].push(n);
    // Surplus members of a full arm move to their own experiment row so they stay out of the expected figures.
    else await owner("update public.access_pilot_members set experiment_key = 'f12_surplus' where user_id = $1", [uid(n)]);
  }
  const [a1, a2, a3, a4, a5] = byArm.A;
  const [b1, b2, b3, b4, b5] = byArm.B;
  for (const n of [...byArm.A, ...byArm.B]) {
    await owner('update public.access_pilot_members set arm_assigned_at = $2, joined_at = $2 where user_id = $1', [uid(n), matureAt]);
  }
  await owner('update public.access_pilot_members set arm_assigned_at = $2, joined_at = $2 where user_id = $1', [uid(a5), immatureAt]);
  await owner('update public.access_pilot_members set is_test = true where user_id = $1', [uid(b5)]);
  for (const n of [a1, a2, a3, b1, b2]) await start(n);

  const ev = (id, n, type, price, at, env = 'PRODUCTION', currency = 'GBP') => service(
    `insert into public.revenuecat_webhook_events(event_id, event_type, user_id, environment, price_in_purchased_currency, currency, event_at)
     values ($1, $2, $3, $4, $5, $6, $7)`, [id, type, uid(n), env, price, currency, at]);
  const day = d => new Date(matureAt.getTime() + d * 864e5);
  // Arm A: a1 buys £3.99 on day 8 then renews £6.99 day 38; a2 buys day 9 and is refunded; a3 checkout failed (no events).
  await ev('a1-1', a1, 'INITIAL_PURCHASE', 3.99, day(8)); await ev('a1-2', a1, 'RENEWAL', 6.99, day(38));
  await ev('a2-1', a2, 'INITIAL_PURCHASE', 3.99, day(9)); await ev('a2-r', a2, 'CANCELLATION', -3.99, day(10));
  // Arm B: b1 buys £6.99 day 8, renews day 38, and renews again day 68 (outside the 60-day horizon).
  await ev('b1-1', b1, 'INITIAL_PURCHASE', 6.99, day(8)); await ev('b1-2', b1, 'RENEWAL', 6.99, day(38));
  await ev('b1-3', b1, 'RENEWAL', 6.99, day(68));
  // b2 buys late (day 40: within 60, not within 30).
  await ev('b2-1', b2, 'INITIAL_PURCHASE', 6.99, day(40));
  // Noise: sandbox purchase, test account purchase, duplicate delivery of a1-1.
  await ev('b3-sbx', b3, 'INITIAL_PURCHASE', 6.99, day(8), 'SANDBOX');
  await ev('b5-1', b5, 'INITIAL_PURCHASE', 6.99, day(8));
  await assert.rejects(ev('a1-1', a1, 'INITIAL_PURCHASE', 3.99, day(8)), err => err.code === '23505');
  // Immature member a5 buys; must not enter matured revenue.
  await ev('a5-1', a5, 'INITIAL_PURCHASE', 3.99, new Date(immatureAt.getTime() + 864e5));
  // AI cost: a1 1M input tokens on a priced model, b4 one unpriced call.
  await service("insert into public.ai_calls(user_id, model, input_tokens, output_tokens, created_at) values ($1, 'gemini-2.5-flash', 1000000, 0, $2)", [uid(a1), day(2)]);
  await service("insert into public.ai_calls(user_id, model, input_tokens, output_tokens, created_at) values ($1, 'mystery', 10, 10, $2)", [uid(b4), day(2)]);
  // a4 deletes their account after assignment.
  await owner('delete from auth.users where id = $1', [uid(a4)]);

  const report = (await owner(`select public.access_pilot_report($1, 60, 0.70,
    '{"gemini-2.5-flash": {"input": 0.30, "output": 2.50}}'::jsonb) as r`, [asOf]))[0].r;
  const row = arm => report.rows.find(r => r.experiment_key === 'f12_report_v1' && r.arm === arm);
  const A = row('A'), B = row('B');
  assert.equal(A.assigned, 5); assert.equal(A.assigned_matured, 4); assert.equal(A.deleted_accounts, 1);
  assert.equal(A.started, 3); assert.equal(A.assigned_matured_30d, 4); assert.equal(A.paid_within_30d, 2); assert.equal(A.paid_within_horizon_matured, 2);
  assert.equal(A.renewals_matured, 1);
  assert.deepEqual(A.revenue_matured_by_currency, { GBP: { gross: 14.97, reversed: 3.99 } });
  assert.equal(Number(A.ai_cost_matured), 0.3);
  // (14.97 - 3.99) * 0.70 - 0.30 = 7.386 over 4 matured accounts
  assert.equal(Number(A.net_contribution_per_matured_account_gbp_estimate), 1.8465);
  assert.equal(B.assigned, 4); assert.equal(B.excluded_test, 1); assert.equal(B.assigned_matured, 4);
  assert.equal(B.started, 2); assert.equal(B.paid_within_30d, 1); assert.equal(B.paid_within_horizon_matured, 2);
  assert.deepEqual(B.revenue_matured_by_currency, { GBP: { gross: 20.97, reversed: 0 } });
  assert.equal(B.unpriced_ai_calls_matured, 1);
  assert.ok(A.sandbox_events_excluded >= 1);
  ok('E03/E06/E07/E08/E10 F12 readout: ITT denominators incl. non-buyers, failed checkout and deleted account; '
    + 'dedupe, refunds, sandbox/test excluded, immature cohort apart, horizon cut, per-currency gross, unpriced cost visible');

  // E11: the readout is a pure function of the ledger: repeated reads agree.
  const again = (await owner(`select public.access_pilot_report($1, 60, 0.70,
    '{"gemini-2.5-flash": {"input": 0.30, "output": 2.50}}'::jsonb) as r`, [asOf]))[0].r;
  assert.deepEqual(again, report);
  const noTakehome = (await owner('select public.access_pilot_report($1, 60) as r', [asOf]))[0].r;
  assert.equal(noTakehome.rows.find(r => r.arm === 'A' && r.experiment_key === 'f12_report_v1').net_contribution_per_matured_account_gbp_estimate, null);
  ok('E11 repeated reads are identical; no net figure is produced without an explicit take-home assumption');
  return passed;
}
