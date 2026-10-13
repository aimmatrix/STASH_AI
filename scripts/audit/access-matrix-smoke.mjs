// Behaviour suite for the access-matrix migrations (the six access-matrix migrations, 20261010151807..20261010153108).
// Real SQL roles (anon / authenticated / service_role), the real migration files, synthetic users, no network.
//   PGLITE_MODULE=/abs/path/@electric-sql/pglite/dist/index.js node scripts/audit/access-matrix-smoke.mjs
//
// Three phases in one database:
//   A  the PRE-change schema (live shape, pre-change bodies from the rollback file): each exposure is reproduced,
//      so a green phase B can only mean the migration closed it.
//   B  after the five migrations: every deny case, and the intentional anonymous scan path still works.
//   C  the rollback file runs and puts the pre-change state back.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { bootstrapPre, applyMigrations, readRepoFile, ROLLBACK, ANON_FUNCTIONS } from './lib/access-matrix-schema.mjs';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args = []) => (await q(sql, args))[0];
const claims = (n, extra = {}) => q("select set_config('request.jwt.claims', $1, false)",
  [JSON.stringify({ sub: n == null ? '' : uid(n), role: 'authenticated', ...extra })]);
const asOwner = () => db.exec('reset role');
const asService = async () => { await db.exec('reset role; set role service_role'); await claims(null, { role: 'service_role' }); };
const asAnonRole = async () => { await db.exec('reset role; set role anon'); await claims(null, { role: 'anon' }); };
const asUser = async n => { await db.exec('reset role; set role authenticated'); await claims(n, { is_anonymous: false }); };
const asAnonymousUser = async n => { await db.exec('reset role; set role authenticated'); await claims(n, { is_anonymous: true }); };
const denied = (fn, re, label) => assert.rejects(fn, re, label);
let passed = 0;
const check = label => { passed += 1; console.log(`ok ${passed} - ${label}`); };

// ── users ────────────────────────────────────────────────────────────────
const ANON = 1, REAL = 2, OWNER = 3, OTHER = 4;
const makeUser = async (n, anonymous = false) => {
  await q('insert into auth.users(id, email, is_anonymous) values ($1, $2, $3)', [uid(n), anonymous ? null : `u${n}@example.com`, anonymous]);
  await q('insert into profiles(id, referral_code, username, nickname, full_name) values ($1, $2, $3, $4, $5)',
    [uid(n), `REF${n}000`.slice(0, 8), `user_${n}`, `Nick${n}`, `Full Name${n}`]);
};
const seed = async () => {
  await asOwner();
  await makeUser(ANON, true); await makeUser(REAL); await makeUser(OWNER); await makeUser(OTHER);
  const goal = await one(`insert into goals(user_id, name, emoji, target_amount, current_amount, currency_code, invite_code, is_shared)
    values ($1, 'Trip', '🌴', 1000, 250, 'GBP', 'GOAL01', true) returning id`, [uid(OWNER)]);
  const bill = await one(`insert into split_bills(creator_id, title, total_amount, currency, invite_code, payee_contact_name,
      payee_bank_account_id, direction, claim_mode) values ($1, 'Dinner', 90, 'GBP', 'BILL01', 'Pat Payee', gen_random_uuid(), 'i_owe_them', 'creator') returning id`, [uid(OWNER)]);
  await q(`insert into split_bill_participants(split_bill_id, user_id, contact_name, amount_owed, status) values ($1, null, 'Sam', 30, 'pending')`, [bill.id]);
  const item = await one(`insert into split_line_items(split_bill_id, name, quantity, unit_price, line_total, kind) values ($1, 'Pizza', 1, 12, 12, 'item') returning id`, [bill.id]);
  await q(`insert into split_item_claims(line_item_id, claimed_qty) values ($1, 1)`, [item.id]);
  await q(`insert into bank_connections(user_id, provider, institution_name, access_token_ciphertext, refresh_token_ciphertext, last_sync_cursor)
    values ($1, 'truelayer', 'Tide', 'cipher-access-2', 'cipher-refresh-2', 'cursor-2'), ($2, 'truelayer', 'Monzo', 'cipher-access-3', 'cipher-refresh-3', 'cursor-3')`, [uid(REAL), uid(OWNER)]);
  await q(`insert into badges(slug) values ('first_scan')`);
  await q(`update profiles set manual_wallet_balance = 100, wallet_balance = 100 where id = $1`, [uid(REAL)]);
  const pot = await one(`insert into pots(user_id, amount_locked) values ($1, 50) returning id`, [uid(REAL)]);
  return { goal, bill, item, pot };
};
const clearSideEffects = async () => {
  await asOwner();
  await db.exec("update profiles set manual_wallet_balance = 100, wallet_balance = 100 where id = '" + uid(REAL) + "'; update pots set amount_locked = 50");
  await db.exec(`truncate user_points, point_events, challenges, challenge_members, goal_contributors, user_badges,
    waitlist, free_action_usage, family_invites, family_chores, family_links, friend_requests, goal_invites,
    edge_rate_limits`);
};
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const norm = sig => sig.replace(/^public\./, '').replace(/\s+/g, '');
const privs = async () => {
  await asOwner();
  const rows = await q(`select p.oid::regprocedure::text sig, has_function_privilege('anon', p.oid, 'execute') anon_exec,
      has_function_privilege('authenticated', p.oid, 'execute') auth_exec
    from pg_proc p where p.oid = any(select ('public.' || x)::regprocedure from unnest($1::text[]) x)`, [ANON_FUNCTIONS]);
  return Object.fromEntries(rows.map(r => [norm(r.sig), r]));
};
// Move to the start of a fresh one-minute window so a rate-limit loop cannot straddle a boundary.
const freshWindow = async () => {
  const { s } = await one("select (extract(epoch from now())::bigint % 60)::int s");
  if (s > 45) await sleep((61 - s) * 1000);
};

try {
  await bootstrapPre(sql => db.exec(sql));
  const { goal, bill, pot } = await seed();

  // ═══ Phase A: the pre-change exposures are real ═════════════════════════
  const pre = await privs();
  for (const sig of ANON_FUNCTIONS.map(norm)) assert.equal(pre[sig]?.anon_exec, true, `pre: anon can execute ${sig}`);
  check('A: 17 functions are executable with only the anon key');

  await asAnonRole();
  const leak = await one("select * from get_split_bill_preview('BILL01')");
  assert.equal(leak.creator_id, uid(OWNER));
  assert.equal(leak.payee_contact_name, 'Pat Payee');
  assert.ok(leak.payee_bank_account_id);
  assert.ok((await one("select get_goal_preview_by_code('GOAL01') r")).r.goal_id);
  assert.equal((await one("select get_user_id_by_referral_code('REF2000') r")).r, uid(REAL));
  check('A: anon key leaks creator_id, payee name, bank account id, goal_id and the referral-code-to-user map');

  await asAnonymousUser(ANON);
  assert.equal((await one('select points_daily_checkin() r')).r.status, 'awarded');
  assert.ok((await one("select create_challenge('streak', 'Pre', 'GBP', $1, $2) r", [today(), plusDays(7)])).r);
  assert.equal((await one("select join_shared_goal('GOAL01') r")).r.success, true);
  await q('insert into user_badges(user_id, badge_id) select $1, id from badges', [uid(ANON)]);
  assert.equal((await one('select count(*)::int n from user_points')).n, 1);
  check('A: an anonymous session earns points, creates a challenge, joins a shared goal and self-awards a badge');

  await asAnonRole();
  await q('insert into waitlist(user_id, email, feature) values ($1, $2, $3)', [uid(REAL), 'squat@example.com', 'pro']);
  await asUser(REAL);
  assert.equal((await one('select access_token_ciphertext c from bank_connections')).c, 'cipher-access-2');
  assert.equal((await one('select is_challenge_member(c.id, $1) r from challenges c limit 1', [uid(ANON)])).r, true);
  check('A: anon can squat a waitlist slot; a client reads its token ciphertext; is_challenge_member answers for anyone');

  await asService();
  assert.equal((await one('select allowed from consume_free_try($1, $2)', [uid(ANON), 'audit_free_lifetime'])).allowed, true);
  check('A: an anonymous identity can spend a free Pro try');

  await asAnonymousUser(ANON);
  assert.ok((await one("select search_users_by_prefix('user_') r")).r.results.length > 0);
  assert.equal((await one('select find_user_by_username($1) r', ['user_2'])).r.found, true);
  assert.equal((await q('select * from get_member_profiles($1::uuid[])', [[uid(REAL)]])).length, 1);
  assert.equal((await one("select request_family_link($1::uuid, 'parent', 'other', false, false) r", [uid(REAL)])).r.error, 'not_friends');
  await asUser(REAL);
  assert.equal((await one('select is_member_of_goal($1, $2) r', [goal.id, uid(OWNER)])).r, true);
  await q('select * from transfer_to_pot($1, $2, -10)', [uid(REAL), pot.id]);
  assert.equal(Number((await one('select wallet_balance w from profiles where id = $1', [uid(REAL)])).w), 110);
  check('A: an anonymous session reads the user directory and passes the family guard; any user probes goal membership; a negative pot transfer pays the wallet');

  await clearSideEffects();

  // ═══ Phase B: apply the migrations ══════════════════════════════════════
  await asOwner();
  await applyMigrations(sql => db.exec(sql));
  check('B: all six migration files apply cleanly');

  const post = await privs();
  for (const sig of ANON_FUNCTIONS.map(norm)) assert.equal(post[sig].anon_exec, false, `anon cannot execute ${sig}`);
  for (const sig of ANON_FUNCTIONS.map(norm).filter(s => !s.startsWith('lifecycle_messages_classify'))) {
    assert.equal(post[sig].auth_exec, true, `authenticated keeps ${sig}`);
  }
  await asAnonRole();
  await denied(() => q("select * from get_split_bill_preview('BILL01')"), /permission denied for function/, 'anon preview');
  await denied(() => q("select get_goal_preview_by_code('GOAL01')"), /permission denied for function/, 'anon goal preview');
  await denied(() => q("select get_user_id_by_referral_code('REF2000')"), /permission denied for function/, 'anon referral');
  await denied(() => q('select waitlist_feature_count($1)', ['pro']), /permission denied for function/, 'anon waitlist count');
  await denied(() => q('select is_challenge_member($1, $2)', [uid(OWNER), uid(OWNER)]), /permission denied for function/, 'anon helper');
  check('B: the anon role can execute none of the 17 functions; signed-in roles keep the 16 they need');

  // Every SECURITY DEFINER function the migrations (re)create pins its search_path.
  await asOwner();
  const unpinned = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.proname = any($1) and not coalesce(p.proconfig::text, '') like '%search_path%'`,
    [['points_daily_checkin', 'points_first_statement_import', 'create_challenge', 'join_challenge_by_code', 'create_family_invite',
      'join_family', 'send_friend_request', 'respond_to_friend_request', 'send_goal_invite', 'respond_to_goal_invite',
      'join_shared_goal', 'consume_free_try', 'is_challenge_member', 'reject_anonymous_party', 'get_split_bill_preview',
      'get_split_bill_open_slots', 'get_split_bill_items', 'get_goal_preview_by_code', 'get_user_id_by_referral_code',
      'get_challenge_preview', 'get_family_invite_preview', 'request_family_link', 'respond_family_link', 'request_family_money',
      'send_family_money', 'request_family_monitoring', 'respond_family_monitoring', 'set_family_chore_task',
      'set_family_spending_limit', 'stop_family_monitoring', 'submit_family_chore_proof', 'search_users_by_prefix',
      'find_user_by_username', 'get_member_profiles', 'is_member_of_goal', 'transfer_to_pot']]);
  assert.deepEqual(unpinned, []);
  const student = await q(`select proname, 'search_path=""' = any(proconfig) pinned from pg_proc
    where proname in ('student_email_key', 'student_min_graduation_year')`);
  assert.equal(student.length, 2);
  for (const r of student) assert.equal(r.pinned, true, `${r.proname} pinned`);
  check('B: every function the migrations touch has a pinned search_path (including the two the advisor flagged)');

  // ── anonymous identity: every value / social capability is refused ─────
  await asAnonymousUser(ANON);
  assert.equal((await one('select points_daily_checkin() r')).r.status, 'verification_required');
  assert.equal((await one('select points_first_statement_import() r')).r.status, 'verification_required');
  await denied(() => q("select create_challenge('streak', 'X', 'GBP', $1, $2)", [today(), plusDays(7)]), /auth_required/, 'create_challenge');
  await denied(() => q("select join_challenge_by_code('ABCDEF')"), /auth_required/, 'join_challenge_by_code');
  assert.equal((await one("select create_family_invite('parent') r")).r.error, 'not_authenticated');
  assert.equal((await one("select join_family('ABCDEFGH') r")).r.error, 'not_authenticated');
  assert.equal((await one("select send_friend_request('user_2') r")).r.code, 'unauthenticated');
  assert.equal((await one('select respond_to_friend_request($1, true) r', [uid(9)])).r.code, 'unauthenticated');
  assert.equal((await one('select send_goal_invite($1, $2) r', [goal.id, uid(REAL)])).r.code, 'unauthenticated');
  assert.equal((await one('select respond_to_goal_invite($1, true) r', [uid(9)])).r.code, 'unauthenticated');
  assert.equal((await one("select join_shared_goal('GOAL01') r")).r.error, 'not_authenticated');
  await asOwner();
  for (const t of ['user_points', 'point_events', 'challenges', 'challenge_members', 'family_invites', 'friend_requests', 'goal_contributors', 'goal_invites']) {
    assert.equal((await one(`select count(*)::int n from ${t}`)).n, 0, `${t} stays empty`);
  }
  check('B: an anonymous session is refused by every guarded RPC and nothing is written');

  await asAnonymousUser(ANON);
  await denied(() => q('insert into user_badges(user_id, badge_id) select $1, id from badges', [uid(ANON)]), /row-level security/, 'badge self-award');
  await denied(() => q("select * from get_split_bill_preview('BILL01')"), /auth_required/, 'preview');
  await denied(() => q("select * from get_split_bill_open_slots('BILL01')"), /auth_required/, 'slots');
  await denied(() => q("select * from get_split_bill_items('BILL01')"), /auth_required/, 'items');
  assert.equal((await one("select get_goal_preview_by_code('GOAL01') r")).r.error, 'auth_required');
  assert.equal((await one("select get_family_invite_preview('ABCDEFGH') r")).r.error, 'auth_required');
  await denied(() => q("select * from get_challenge_preview('ABCDEF')"), /auth_required/, 'challenge preview');
  await denied(() => q("select get_user_id_by_referral_code('REF2000')"), /auth_required/, 'referral lookup');
  check('B: an anonymous session cannot self-award a badge or open any code preview');

  await asService();
  assert.equal((await one('select allowed from consume_free_try($1, $2)', [uid(ANON), 'audit_free_lifetime'])).allowed, false);
  assert.equal((await one('select allowed from consume_free_try($1, $2)', [uid(REAL), 'audit_free_lifetime'])).allowed, true);
  assert.equal((await one('select allowed from consume_free_try($1, $2)', [uid(REAL), 'audit_free_lifetime'])).allowed, false);
  check('B: a free Pro-action try is refused to an anonymous identity; a real account still gets exactly one');

  // ── the INTENTIONAL anonymous scan path keeps working, with a bounded quota ──
  await asService();
  const first = await one('select * from consume_free_scan($1)', [uid(ANON)]);
  assert.deepEqual([first.allowed, first.used_count, first.cap_count], [true, 1, 1]);
  const second = await one('select * from consume_free_scan($1)', [uid(ANON)]);
  assert.deepEqual([second.allowed, second.used_count, second.cap_count], [false, 1, 1]);
  await clearSideEffects();
  await asAnonymousUser(ANON);
  assert.deepEqual(await one('select * from get_free_scan_allowance()'), { used_count: 0, cap_count: 1, remaining: 1 });
  const tries = await one('select * from get_free_tries()');
  assert.equal(tries.statement_scan_remaining, 1);
  await asService();
  await q('select * from consume_free_scan($1)', [uid(ANON)]);
  await asAnonymousUser(ANON);
  assert.equal((await one('select remaining from get_free_scan_allowance()')).remaining, 0);
  check('B: the anonymous scan still works: one lifetime free scan per identity, allowance readable by the anonymous session');

  // ── real accounts are unaffected ────────────────────────────────────────
  await clearSideEffects();
  await asUser(REAL);
  assert.equal((await one('select points_daily_checkin() r')).r.status, 'awarded');
  await q("select create_challenge('streak', 'Week', 'GBP', $1, $2)", [today(), plusDays(7)]);
  assert.equal((await one('select count(*)::int n from challenges')).n, 1);
  const code = (await one('select invite_code from challenges limit 1')).invite_code;
  assert.equal((await one('select * from get_challenge_preview($1)', [code])).member_count, 1);
  await asUser(OTHER);
  assert.ok((await one('select join_challenge_by_code($1) r', [code])).r);
  assert.equal((await one("select create_family_invite('parent') r")).r.success, true);
  assert.equal((await one("select send_friend_request('user_3') r")).r.result, 'sent');
  assert.equal((await one("select join_shared_goal('GOAL01') r")).r.success, true);
  await q('insert into user_badges(user_id, badge_id) select $1, id from badges', [uid(OTHER)]);
  await asOwner();
  const famCode = (await one('select invite_code from family_invites limit 1')).invite_code;
  await asUser(REAL);
  assert.equal((await one('select get_family_invite_preview($1) r', [famCode])).r.inviter_role, 'parent');
  assert.equal((await one('select join_family($1) r', [famCode])).r.success, true);
  check('B: a real account can still check in, create and join a challenge, invite family, friend, join a goal and earn a badge');

  // ── previews: shape and rate limit ──────────────────────────────────────
  await asUser(REAL);
  const prev = await one("select * from get_split_bill_preview('bill01')");
  assert.equal(prev.title, 'Dinner');
  assert.equal(Number(prev.total_amount), 90);
  assert.equal(prev.creator_id, null);
  assert.equal(prev.payee_contact_name, null);
  assert.equal(prev.payee_bank_account_id, null);
  assert.equal(prev.id, bill.id);
  await asUser(OWNER);
  const own = await one("select * from get_split_bill_preview('BILL01')");
  assert.equal(own.creator_id, uid(OWNER));
  assert.equal(own.payee_contact_name, 'Pat Payee');
  assert.ok(own.payee_bank_account_id);
  await asUser(REAL);
  assert.equal((await q("select * from get_split_bill_open_slots('BILL01')")).length, 1);
  assert.equal((await q("select * from get_split_bill_items('BILL01')"))[0].claimed_qty, '1');
  const gp = (await one("select get_goal_preview_by_code('GOAL01') r")).r;
  assert.equal('goal_id' in gp, false);
  assert.equal(gp.name, 'Trip');
  assert.equal(gp.percent_complete, 25);
  assert.ok(Array.isArray(gp.members) && gp.members.length >= 1);
  assert.equal((await one("select get_goal_preview_by_code('NOPE00') r")).r.error, 'not_found');
  assert.equal((await one("select get_user_id_by_referral_code('ref3000') r")).r, uid(OWNER));
  check('B: previews keep the shape the screens render; sensitive columns are NULL for non-creators; goal_id is gone');

  await freshWindow();
  await asOwner();
  await q("delete from edge_rate_limits");
  await asUser(REAL);
  for (let i = 0; i < 30; i++) await q("select * from get_split_bill_preview('BILL01')");
  await denied(() => q("select * from get_split_bill_preview('BILL01')"), /rate_limited/, 'preview limit');
  assert.equal((await one("select get_goal_preview_by_code('GOAL01') r")).r.error, undefined, 'buckets are per function');
  for (let i = 1; i < 30; i++) await q("select get_goal_preview_by_code('GOAL01')");
  assert.equal((await one("select get_goal_preview_by_code('GOAL01') r")).r.error, 'rate_limited');
  assert.equal((await one("select get_goal_preview_by_code('NOPE00') r")).r.error, 'rate_limited', 'a miss is not an answer while limited');
  await asUser(OTHER);
  assert.ok((await one("select * from get_split_bill_preview('BILL01')")).id, 'another user has their own bucket');
  check('B: 30 previews a minute per user per function; over the limit is an error, never an empty result');

  // ── trigger backstop: anonymous identities never land in family / split rows ──
  await asService();
  await denied(() => q('insert into family_links(parent_id, member_id, status) values ($1, $2, $3)', [uid(OWNER), uid(ANON), 'pending']), /anonymous_not_allowed/, 'family member');
  await denied(() => q('insert into family_links(parent_id, member_id, status) values ($1, $2, $3)', [uid(ANON), uid(OWNER), 'pending']), /anonymous_not_allowed/, 'family parent');
  await denied(() => q("insert into split_bills(creator_id, title, total_amount, invite_code) values ($1, 'x', 1, 'ANON01')", [uid(ANON)]), /anonymous_not_allowed/, 'split creator');
  await denied(() => q('insert into split_bill_participants(split_bill_id, user_id, contact_name, amount_owed) values ($1, $2, $3, 1)', [bill.id, uid(ANON), 'a']), /anonymous_not_allowed/, 'split participant');
  await q('insert into family_links(parent_id, member_id, status) values ($1, $2, $3)', [uid(OWNER), uid(OTHER), 'pending']);
  await q("insert into split_bills(creator_id, title, total_amount, invite_code) values ($1, 'ok', 1, 'REAL01')", [uid(REAL)]);
  await q('insert into split_bill_participants(split_bill_id, user_id, contact_name, amount_owed) values ($1, null, $2, 1)', [bill.id, 'unclaimed slot']);
  await q('insert into split_bill_participants(split_bill_id, user_id, contact_name, amount_owed) values ($1, $2, $3, 1)', [bill.id, uid(REAL), 'r']);
  check('B: family and split rows reject an anonymous party even when the service role writes them; real and unclaimed rows insert');

  // ── is_challenge_member oracle ──────────────────────────────────────────
  await asOwner();
  const chId = (await one('select id from challenges limit 1')).id;
  await asUser(OTHER);
  assert.equal((await one('select is_challenge_member($1, $2) r', [chId, uid(OTHER)])).r, true);
  assert.equal((await one('select is_challenge_member($1, $2) r', [chId, uid(REAL)])).r, false, 'asking about someone else is false');
  await asService();
  assert.equal((await one('select is_challenge_member($1, $2) r', [chId, uid(REAL)])).r, true, 'no JWT subject keeps the old answer');
  check('B: is_challenge_member no longer answers for other people; RLS and service callers are unchanged');

  // ── bank_connections ────────────────────────────────────────────────────
  await asUser(REAL);
  const cols = 'id, user_id, provider, institution_id, institution_name, institution_logo_url, status, last_error, last_error_at, consent_expires_at, last_synced_at, sync_in_progress, created_at, updated_at';
  const rows = await q(`select ${cols} from bank_connections`);
  assert.equal(rows.length, 1, 'RLS still limits rows to the owner');
  assert.equal(rows[0].institution_name, 'Tide');
  for (const c of ['access_token_ciphertext', 'refresh_token_ciphertext', 'token_expires_at', 'last_sync_cursor', 'provider_connection_id']) {
    await denied(() => q(`select ${c} from bank_connections`), /permission denied for table bank_connections/, c);
  }
  await denied(() => q('select * from bank_connections'), /permission denied/, 'select *');
  assert.equal((await one('select institution_name from bank_connections where id = (select id from bank_connections)')).institution_name, 'Tide');
  await asAnonRole();
  await denied(() => q('select id from bank_connections'), /permission denied/, 'anon');
  await asService();
  assert.equal((await q('select access_token_ciphertext, refresh_token_ciphertext, last_sync_cursor from bank_connections')).length, 2, 'service role still reads tokens');
  await asOwner();
  const pubCols = (await one(`select array_to_string(attnames, ',') c from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bank_connections'`)).c;
  assert.equal(pubCols.split(',').sort().join(','), cols.split(', ').sort().join(','));
  assert.equal(/ciphertext|cursor|token_expires|provider_connection/.test(pubCols), false, 'realtime payload has no secrets');
  check('B: clients read only the 14 columns they use; token ciphertext is unreadable and absent from the realtime payload');

  // ── helper predicates without anon; split policies still work for signed-in users ──
  await asAnonRole();
  assert.equal((await q('select id from split_line_items')).length, 0, 'anon sees no rows and gets no error');
  assert.equal((await q('select id from split_item_claims')).length, 0);
  await asUser(OWNER);
  assert.equal((await q('select id from split_line_items')).length, 1, 'creator still sees the line items through the helper');
  assert.equal((await q('select id from split_item_claims')).length, 1);
  await asUser(OTHER);
  assert.equal((await q('select id from split_line_items')).length, 0, 'a stranger still sees none');
  await asOwner();
  const policyRoles = await q(`select tablename, policyname, roles::text r from pg_policies
    where tablename in ('split_line_items', 'split_item_claims')`);
  assert.equal(policyRoles.length, 8);
  for (const p of policyRoles) assert.equal(p.r, '{authenticated}', p.policyname);
  check('B: the eight split policies are authenticated-only and the RLS helpers still decide access for signed-in users');

  // ── waitlist ────────────────────────────────────────────────────────────
  await asAnonRole();
  await denied(() => q('insert into waitlist(user_id, email, feature) values ($1, $2, $3)', [uid(OTHER), 'squat@example.com', 'pro']), /permission denied|row-level security/, 'anon waitlist insert');
  await asUser(OTHER);
  await q('insert into waitlist(user_id, email, feature) values ($1, $2, $3)', [uid(OTHER), 'o@example.com', 'pro']);
  assert.equal((await one('select waitlist_feature_count($1) n', ['pro'])).n, 1);
  await asOwner();
  assert.equal((await q(`select 1 from pg_policies where tablename = 'waitlist' and policyname = 'Allow public insert'`)).length, 0);
  check('B: no anonymous waitlist insert; a signed-in user still joins and reads the count');

  // ── follow-up (part 6): family functions, user directory, goal-membership oracle, pot amount ──
  const U = '00000000-0000-4000-8000-0000000000aa';
  const familyCalls = [
    `request_family_link('${U}', 'parent', 'other', false, false)`, `respond_family_link('${U}', true)`,
    `request_family_money('${U}', 5, 'GBP', 'wallet', null, null)`, `send_family_money('${U}', 5, 'GBP', 'wallet', null, null, null, null, null)`,
    `request_family_monitoring('${U}')`, `respond_family_monitoring('${U}', true)`, `set_family_chore_task('${U}', 't', null, 1)`,
    `set_family_spending_limit('${U}', 'food', 'week', 5)`, `stop_family_monitoring('${U}')`, `submit_family_chore_proof('${U}', 'p')`,
  ];
  await asAnonymousUser(ANON);
  for (const call of familyCalls) {
    assert.equal((await one(`select ${call} r`)).r.error, 'not_authenticated', call);
  }
  assert.deepEqual((await one("select search_users_by_prefix('user_') r")).r.results, []);
  const found = (await one('select find_user_by_username($1) r', ['user_2'])).r;
  assert.deepEqual([found.found, found.reason], [false, 'unauthenticated']);
  assert.equal((await q('select * from get_member_profiles($1::uuid[])', [[uid(REAL)]])).length, 0);
  await asUser(OTHER);
  for (const call of familyCalls) {
    const r = (await one(`select ${call} r`)).r;
    assert.notEqual(r.error, 'not_authenticated', `a real account is not refused by ${call}`);
  }
  assert.ok((await one("select search_users_by_prefix('user_') r")).r.results.length >= 3);
  assert.equal((await one('select find_user_by_username($1) r', ['user_2'])).r.found, true);
  assert.equal((await q('select * from get_member_profiles($1::uuid[])', [[uid(REAL), uid(OWNER)]])).length, 2);
  await asUser(REAL);
  assert.equal((await one('select is_member_of_goal($1, $2) r', [goal.id, uid(OWNER)])).r, false, 'not an oracle for other users');
  await asUser(OWNER);
  assert.equal((await one('select is_member_of_goal($1, $2) r', [goal.id, uid(OWNER)])).r, true);
  await asService();
  assert.equal((await one('select is_member_of_goal($1, $2) r', [goal.id, uid(OWNER)])).r, true, 'no JWT subject keeps the old answer');
  await asUser(REAL);
  await denied(() => q('select * from transfer_to_pot($1, $2, -10)', [uid(REAL), pot.id]), /Invalid amount/, 'negative');
  await denied(() => q('select * from transfer_to_pot($1, $2, null)', [uid(REAL), pot.id]), /Invalid amount/, 'null');
  const moved = await one('select * from transfer_to_pot($1, $2, 10)', [uid(REAL), pot.id]);
  assert.deepEqual([Number(moved.new_wallet_balance), Number(moved.new_pot_amount)], [90, 60]);
  await q('select * from transfer_to_pot($1, $2, 0)', [uid(REAL), pot.id]);
  await denied(() => q('select * from transfer_to_pot($1, $2, 5)', [uid(OWNER), pot.id]), /Not authorized/, 'someone else\'s wallet');
  check('B: family functions, directory lookups and profile reads refuse anonymous sessions; real accounts are unaffected; goal membership is not an oracle; a pot transfer cannot run backwards');

  // ── the read-only verification script the owner runs after applying (statement 1 is portable) ──
  await asOwner();
  const verifySql = (await readRepoFile('docs/security/verify-after-apply-2026-10.sql'))
    .split('-- @live-only')[0].split('-- ===== Statement 1')[1];
  const verdicts = await q(verifySql.slice(verifySql.indexOf('with checks')).replace(/;\s*$/, ''));
  assert.equal(verdicts.length, 17);
  assert.deepEqual(verdicts.filter(v => v.ok !== true).map(v => `${v.check_name}: ${v.detail}`), []);
  check('B: docs/security/verify-after-apply-2026-10.sql statement 1 reports 17 of 17 green on the migrated schema');

  // ═══ Phase C: the rollback file restores the pre-change state ═══════════
  await asOwner();
  await db.exec(await readRepoFile(ROLLBACK));
  const rolled = await privs();
  for (const sig of ['get_split_bill_preview(text)', 'get_goal_preview_by_code(text)', 'get_user_id_by_referral_code(text)',
    'is_challenge_member(uuid,uuid)', 'waitlist_feature_count(text)', 'student_email_key(text)']) {
    assert.equal(rolled[sig].anon_exec, true, `rollback restores anon on ${sig}`);
  }
  await asAnonRole();
  assert.ok((await one("select * from get_split_bill_preview('BILL01')")).creator_id, 'rollback restores the old preview');
  await asAnonymousUser(ANON);
  assert.equal((await one('select points_daily_checkin() r')).r.status, 'awarded', 'rollback restores the old points function');
  assert.ok((await one("select search_users_by_prefix('user_') r")).r.results.length > 0, 'rollback restores the old directory lookup');
  await asUser(REAL);
  assert.equal((await one('select access_token_ciphertext c from bank_connections')).c, 'cipher-access-2', 'rollback restores table SELECT');
  await asOwner();
  const rolledPub = (await one(`select array_length(attnames, 1) n from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'bank_connections'`)).n;
  assert.equal(rolledPub, 19, 'rollback restores the full realtime column set');
  assert.equal((await q(`select 1 from pg_trigger where tgname = 'trg_a_reject_anonymous_party'`)).length, 0);
  check('C: the rollback file runs and restores functions (all six parts), grants, policies, table access and the realtime column set');

  console.log(`${passed} checks passed`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
}
