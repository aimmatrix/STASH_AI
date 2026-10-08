// Concurrency rehearsal for 20261008150000_free_access_hardening on a REAL,
// throwaway PostgreSQL server (PGlite is single-connection and cannot race).
// Synthetic identities only; the cluster lives in a temp dir and is deleted.
//   EMBEDDED_PG_MODULE=/abs/node_modules/embedded-postgres/dist/index.js \
//   PG_MODULE=/abs/node_modules/pg/lib/index.js node scripts/audit/free-access-concurrency.mjs
// Alternatively DATABASE_URL=postgres://... to an EMPTY disposable database.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrap } from './lib/free-access-schema.mjs';

const pgMod = await import(process.env.PG_MODULE || 'pg');
const { Pool } = pgMod.default ?? pgMod;
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = n => String(n).padStart(64, '0');

let server = null;
let dir = null;
let url = process.env.DATABASE_URL;
if (!url) {
  const mod = await import(process.env.EMBEDDED_PG_MODULE || 'embedded-postgres');
  const EmbeddedPostgres = mod.default ?? mod;
  dir = await mkdtemp(join(tmpdir(), 'free-access-pg-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'local-only', port, persistent: false });
  await server.initialise();
  await server.start();
  await server.createDatabase('freeaccess');
  url = `postgres://postgres:local-only@127.0.0.1:${port}/freeaccess`;
}
const pool = new Pool({ connectionString: url, max: 40 });
let passed = 0;
const check = label => { passed += 1; console.log(`ok ${passed} - ${label}`); };

async function as(role, user, sql, args = []) {
  const c = await pool.connect();
  try {
    await c.query(`set role ${role}`);
    if (user !== null) await c.query("select set_config('request.jwt.claim.sub', $1, false)", [uid(user)]);
    return (await c.query(sql, args)).rows;
  } finally {
    await c.query('reset role').catch(() => {});
    await c.query("select set_config('request.jwt.claim.sub', '', false)").catch(() => {});
    c.release();
  }
}
const owner = (sql, args) => as('postgres', null, sql, args);
const service = (sql, args) => as('service_role', null, sql, args);
const makeUsers = async (from, to) => {
  for (let n = from; n <= to; n++) {
    await owner('insert into auth.users(id, email) values ($1, $2)', [uid(n), `c${n}@example.com`]);
    await owner('insert into profiles(id, referral_code) values ($1, $2)', [uid(n), `REF${n}`]);
  }
};
const claim = (n, code, { device = n, email = n } = {}) =>
  service('select public.redeem_creator_promo_screened($1,$2,$3,$4,$5,$6,$7) r',
    [uid(n), code, 'gift', 'creator-trial-v1', hash(email), hash(device), null]).then(r => r[0].r.status);
const issue = (code, opts = {}) => service('select public.issue_creator_promo($1,$2,$3)',
  ['Race creator', code, JSON.stringify({ offer_mode: 'gift', gift_enabled: true, status: 'active', ...opts })]);
const tally = list => list.reduce((m, s) => ({ ...m, [s]: (m[s] ?? 0) + 1 }), {});

try {
  const boot = await pool.connect();
  try { await bootstrap(sql => boot.query(sql)); } finally { boot.release(); }
  await makeUsers(1, 400);

  // 1. Last seats: 30 simultaneous claims for 5 seats.
  await issue('RACEFIVE', { redemption_limit: 5 });
  let out = await Promise.all(Array.from({ length: 30 }, (_, i) => claim(1 + i, 'RACEFIVE')));
  assert.deepEqual(tally(out), { confirmed: 5, exhausted: 25 });
  assert.equal((await owner("select count(*)::int n from creator_promo_consumptions k join creator_promo_codes c on c.id = k.code_id where c.code = 'RACEFIVE'"))[0].n, 5);
  check('30 concurrent claims on a 5-seat code: exactly 5 confirmed');

  // 2. Velocity budget under contention.
  await owner("update free_access_policy set value = '3' where key = 'creator_gift_hourly_per_code'");
  await issue('RACEVELO');
  out = await Promise.all(Array.from({ length: 20 }, (_, i) => claim(50 + i, 'RACEVELO')));
  assert.deepEqual(tally(out), { confirmed: 3, throttled: 17 });
  await owner("update free_access_policy set value = '60' where key = 'creator_gift_hourly_per_code'");
  check('20 concurrent claims against an hourly budget of 3: exactly 3 confirmed, 17 throttled');

  // 3. One installation, ten fresh accounts at once: one gift.
  await issue('RACEDEVICE');
  out = await Promise.all(Array.from({ length: 10 }, (_, i) => claim(80 + i, 'RACEDEVICE', { device: 4242 })));
  assert.deepEqual(tally(out), { confirmed: 1, trial_not_eligible: 9 });
  check('10 concurrent accounts sharing one installation: exactly 1 gift');

  // 4. Retention: same store subscription restored onto 2 accounts, 10 subscriptions, all at once.
  const ev = key => JSON.stringify({ store: 'app_store', product_id: 'stash_ai_pro_monthly', period_type: 'normal', paid: true,
    active_until: new Date(Date.now() + 20 * 86400000).toISOString(), subscription_key: key });
  for (let k = 0; k < 10; k++) {
    await service('select public.record_store_subscription_evidence($1, $2)', [uid(100 + 2 * k), ev(`sub-${k}`)]);
    await service('select public.record_store_subscription_evidence($1, $2)', [uid(101 + 2 * k), ev(`sub-${k}`)]);
  }
  out = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    as('authenticated', 100 + i, 'select public.grant_retention_extension(null) r').then(r => r[0].r.status)));
  assert.deepEqual(tally(out), { granted: 10, already_granted: 10 });
  check('20 concurrent retention claims over 10 shared subscriptions: one grant per subscription');

  // 5. Same account, ten simultaneous retention calls.
  await service('select public.record_store_subscription_evidence($1, $2)', [uid(130), ev('sub-solo')]);
  out = await Promise.all(Array.from({ length: 10 }, () =>
    as('authenticated', 130, 'select public.grant_retention_extension(null) r').then(r => r[0].r.status)));
  assert.deepEqual(tally(out), { granted: 1, already_granted: 9 });
  check('10 concurrent retention calls from one account: exactly one grant');

  // 6. Referral: three referees' first expenses land together; one referee double-inserts.
  for (const n of [151, 152, 153]) {
    assert.equal((await as('authenticated', n, "select public.redeem_referral('REF150') r"))[0].r.status, 'linked');
  }
  await Promise.all([151, 152, 153, 151, 151].map(n =>
    as('authenticated', n, "insert into transactions(user_id, type, category) values ($1, 'expense', 'Lunch')", [uid(n)])));
  const days = (await owner('select referrer_reward_days d from referral_redemptions where referrer_id = $1 order by d desc', [uid(150)])).map(r => r.d);
  assert.deepEqual(days, [14, 7, 7]);
  assert.equal((await owner("select count(*)::int n from point_events where user_id = $1 and event_type = 'referral'", [uid(150)]))[0].n, 3);
  check('concurrent qualifying expenses: referrer gets 14/7/7 once each, 3 point awards, no duplicates');

  console.log(`\n${passed} concurrency checks passed`);
} catch (error) {
  console.error(`FAILED after ${passed} checks:`, error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
  if (server) await server.stop();
  if (dir) await rm(dir, { recursive: true, force: true });
}
