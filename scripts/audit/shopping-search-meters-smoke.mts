// Runs the shopping-search meters (supabase/functions/_shared/shoppingQuota.ts: admitSearch, refundFailedSearch) against the REAL
// database functions from this repo's migrations, in an isolated in-process Postgres (PGlite): rate_limit_hit, consume_free_action,
// their tables and grants, and the free-count guard trigger (run once without it and once with it). No network, no live database.
//
// PGlite is not a declared dependency (as for the other scripts/audit smokes). Install it somewhere outside the repo and run:
//   PGLITE_MODULE=/abs/path/@electric-sql/pglite/dist/index.js node scripts/audit/shopping-search-meters-smoke.mts
// (Node 22.18 or later reads the TypeScript directly.) Exit code 0 = every check passed.
//
// What it cannot tell you: whether the LIVE database's functions match these migrations. Check that by name on the live project.
import { readFileSync } from 'node:fs';
import { admitSearch, refundFailedSearch } from '../../supabase/functions/_shared/shoppingQuota.ts';

const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const mig = (name: string) => readFileSync(new URL(`../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8');
const between = (text: string, from: string, to: string) => {
  const a = text.indexOf(from);
  const b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`not found: ${from}`);
  return text.slice(a, b + to.length);
};

// A stand-in for the parts of a Supabase project the two functions touch.
const SETUP = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create schema auth; create table auth.users (id uuid primary key);
create table public.profiles (id uuid primary key references auth.users (id) on delete cascade, is_pro boolean);
`;
// Stubs for the two helpers the real guard trigger calls (20261023120000 defines the real ones from many other tables).
const TRIGGER_STUBS = `
create table public.test_enforced (user_id uuid primary key);
create function public.access_core_enforced(p_user uuid, p_now timestamptz default now()) returns boolean language sql stable as $$ select exists (select 1 from public.test_enforced where user_id = p_user) $$;
create function public.access_raise_required() returns void language plpgsql as $$ begin raise exception 'access_required'; end $$;
`;

let failures = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  (got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)})`}`);
};

async function world(withTrigger: boolean) {
  const db = new PGlite();
  await db.exec(SETUP);
  await db.exec(mig('20260624000000_invite_preview_rate_limit'));
  await db.exec(mig('20260705100000_free_action_quotas'));
  // The later definition of rate_limit_hit (rows kept 31 days).
  await db.exec(between(mig('20260908010010_lifetime_pro_plan'), 'create or replace function public.rate_limit_hit', '$function$;'));
  if (withTrigger) {
    await db.exec(TRIGGER_STUBS);
    await db.exec(between(mig('20261023120100_seven_day_access_enforcement'), 'create or replace function public.enforce_free_action_usage()', 'end $$;'));
    await db.exec('create trigger trg_access_enforce_quota before insert or update on public.free_action_usage for each row execute function public.enforce_free_action_usage();');
  }
  /** Runs as `role`, the way the edge function's service client (or a signed-in app client) would. */
  const as = async (role: string, sql: string, params: unknown[] = []) => {
    await db.exec(`set role ${role}`);
    try {
      return { rows: (await db.query(sql, params)).rows as Record<string, unknown>[], error: null as null | { message: string } };
    } catch (e) {
      return { rows: [], error: { message: (e as Error).message } };
    } finally {
      await db.exec('reset role');
    }
  };
  /** The two things the meters use from a Supabase client: rpc, and from(table).select/update.eq. */
  const client = (role = 'service_role') => ({
    rpc: async (fn: string, a: Record<string, unknown>) => {
      if (fn === 'rate_limit_hit') {
        const r = await as(role, 'select public.rate_limit_hit($1, $2, $3, $4) as r', [a.p_bucket, a.p_ip, a.p_limit, a.p_window_secs]);
        return { data: r.error ? null : r.rows[0].r, error: r.error };
      }
      if (fn === 'consume_free_action') {
        const r = await as(role, 'select * from public.consume_free_action($1::uuid, $2, $3)', [a.p_user_id, a.p_action, a.p_cap]);
        return { data: r.error ? null : r.rows, error: r.error };
      }
      return { data: null, error: { message: `unknown function ${fn}` } };
    },
    from: (table: string) => {
      const where: [string, unknown][] = [];
      let update: Record<string, unknown> | null = null;
      const run = async () => {
        const offset = update ? Object.keys(update).length : 0;
        const cond = where.map(([c], i) => `${c} = $${i + 1 + offset}`).join(' and ');
        if (update) {
          const cols = Object.keys(update);
          const r = await as(role, `update public.${table} set ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} where ${cond}`, [...Object.values(update), ...where.map(([, v]) => v)]);
          return { data: null, error: r.error };
        }
        const r = await as(role, `select * from public.${table} where ${cond}`, where.map(([, v]) => v));
        return { data: r.rows[0] ?? null, error: r.error };
      };
      const q: Record<string, unknown> = {
        select: () => q,
        update: (o: Record<string, unknown>) => { update = o; return q; },
        eq: (c: string, v: unknown) => { where.push([c, v]); return q; },
        maybeSingle: () => run(),
        then: (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => run().then(ok, bad),
      };
      return q;
    },
  });
  let n = 0;
  const user = async (kind: 'free' | 'pro' | 'no-profile') => {
    const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    await db.query('insert into auth.users (id) values ($1)', [id]);
    if (kind !== 'no-profile') await db.query('insert into public.profiles (id, is_pro) values ($1, $2)', [id, kind === 'pro']);
    return id;
  };
  /** The burst window is the clock minute: clearing its rows stands for a minute passing. */
  const nextMinute = () => db.exec("delete from public.edge_rate_limits where bucket = 'shopping_search_burst'");
  const used = async (id: string) => ((await db.query("select used from public.free_action_usage where user_id = $1 and action = 'shopping_search'", [id])).rows[0] as { used?: number } | undefined)?.used ?? null;
  const hits = async (bucket: string, key: string) => ((await db.query('select coalesce(sum(hits), 0)::int as h from public.edge_rate_limits where bucket = $1 and ip = $2', [bucket, key])).rows[0] as { h: number }).h;
  return { db, as, client, user, nextMinute, used, hits };
}

for (const withTrigger of [false, true]) {
  console.log(`\n=== ${withTrigger ? 'with' : 'without'} the free-count guard trigger (migration 20261023120100) ===`);
  const w = await world(withTrigger);
  const c = w.client();
  const kinds = async (id: string, times: number, eachMinute = true) => {
    const out: string[] = [];
    for (let i = 0; i < times; i++) {
      if (eachMinute) await w.nextMinute();
      const a = await admitSearch(c, id);
      out.push(a.kind === 'rate_limited' ? `rate_limited:${a.limit}` : a.kind);
    }
    return out;
  };

  // Burst: 3 in one clock minute, and the refused one spends none of the free count.
  const a = await w.user('free');
  check('burst: 3 searches in a minute, the 4th and 5th are refused', await kinds(a, 5, false), ['admitted', 'admitted', 'admitted', 'rate_limited:burst', 'rate_limited:burst']);
  check('burst: a refused search spent none of the free count', await w.used(a), 3);

  // Free daily count.
  const b = await w.user('free');
  const day = await kinds(b, 17);
  check('free count: 15 admitted, then refused', [day.filter((k) => k === 'admitted').length, day[15], day[16]], [15, 'rate_limited:daily', 'rate_limited:daily']);
  check('free count: the stored count is 15', await w.used(b), 15);

  // The refund loop: a search that always fails after paying Parallel.
  const l = await w.user('free');
  let admitted = 0;
  const refunds: string[] = [];
  for (let i = 0; i < 40; i++) {
    await w.nextMinute();
    const adm = await admitSearch(c, l);
    if (adm.kind !== 'admitted') { refunds.push(`stop:${adm.kind === 'rate_limited' ? adm.limit : adm.kind}`); break; }
    admitted += 1;
    refunds.push(await refundFailedSearch(c, l, 14));
  }
  check('refund loop: 3 paid refunds, then none', [refunds.filter((r) => r === 'refunded').length, refunds.filter((r) => r === 'refund_limit').length], [3, 15]);
  check('refund loop: 18 searches in all (15 + 3 given back), then the free count stops it', [admitted, refunds.at(-1)], [18, 'stop:daily']);
  check('refund loop: never past the 20 a day ceiling', (await w.hits('shopping_search_user', l)) <= 20, true);

  // A failed search that sent nothing to Parallel is given back free, and not counted as a paid refund.
  const f = await w.user('free');
  await admitSearch(c, f);
  check('free refund: given back when no Parallel request was sent', [await refundFailedSearch(c, f, 0), await w.used(f), await w.hits('shopping_search_refund', f)], ['refunded', 0, 0]);

  // A free user who keeps getting free refunds still meets the never-refunded ceiling of 20.
  const g = await w.user('free');
  const loop: string[] = [];
  for (let i = 0; i < 25; i++) {
    await w.nextMinute();
    const adm = await admitSearch(c, g);
    loop.push(adm.kind === 'rate_limited' ? adm.limit : adm.kind);
    if (adm.kind === 'admitted') await refundFailedSearch(c, g, 0);
  }
  check('user ceiling: 20 a day even when every search is given back free', [loop.filter((k) => k === 'admitted').length, loop[20], await w.used(g)], [20, 'user_ceiling', 0]);

  // No profile row: consume_free_action answers "allowed" without counting. The ceiling is what stops them.
  const np = await w.user('no-profile');
  const none = await kinds(np, 23);
  check('no profile row: stops at the 20 a day ceiling', [none.filter((k) => k === 'admitted').length, none[20]], [20, 'rate_limited:user_ceiling']);

  // Pro: unmetered by the free count, 100 a day.
  const p = await w.user('pro');
  const pro = await kinds(p, 102);
  check('pro: 100 a day, then refused; no free-count row is written', [pro.filter((k) => k === 'admitted').length, pro[100], await w.used(p)], [100, 'rate_limited:user_ceiling', null]);

  // Global ceiling: the service is full; the user's free count is given back.
  const s = await w.user('free');
  await w.db.exec("insert into public.edge_rate_limits (bucket, ip, window_start, hits) values ('shopping_search_global', 'global', to_timestamp(floor(extract(epoch from now()) / 86400) * 86400), 2000) on conflict (bucket, ip, window_start) do update set hits = 2000");
  const full = await admitSearch(c, s);
  check('global ceiling: answered "service full" and the free count is given back', [full.kind, await w.used(s)], ['service_full', 0]);
  await w.db.exec("delete from public.edge_rate_limits where bucket = 'shopping_search_global'");

  // Yesterday's counts do not carry over.
  const y = await w.user('free');
  await w.db.query("insert into public.edge_rate_limits (bucket, ip, window_start, hits) values ('shopping_search_user', $1, to_timestamp(floor(extract(epoch from now()) / 86400) * 86400) - interval '1 day', 20)", [y]);
  check('a new UTC day starts the ceiling again', (await admitSearch(c, y)).kind, 'admitted');

  // A signed-in app client cannot call the meters or touch the tables.
  const app = w.client('authenticated');
  const appRate = await app.rpc('rate_limit_hit', { p_bucket: 'shopping_search_burst', p_ip: a, p_limit: 3, p_window_secs: 60 });
  const appFree = await app.rpc('consume_free_action', { p_user_id: a, p_action: 'shopping_search', p_cap: 15 });
  const appReset = await w.as('authenticated', 'update public.free_action_usage set used = 0 where user_id = $1', [a]);
  const appWipe = await w.as('authenticated', 'delete from public.edge_rate_limits where ip = $1', [a]);
  check('an app client is refused the two functions and both tables', [!!appRate.error, !!appFree.error, !!appReset.error, !!appWipe.error], [true, true, true, true]);
  check('with the app client refused, admitSearch fails closed (no search)', (await admitSearch(app, a)).kind, 'unavailable');

  if (withTrigger) {
    // An account the access pilot has ended for: the trigger refuses the consumption.
    const e = await w.user('free');
    await admitSearch(c, e);
    await w.db.query('insert into public.test_enforced (user_id) values ($1)', [e]);
    await w.nextMinute();
    const refused = await admitSearch(c, e);
    check('guard trigger: an enforced account gets no search (fails closed), count unchanged', [refused.kind, await w.used(e)], ['unavailable', 1]);
    check('guard trigger: a refund (count going down) is still allowed', [await refundFailedSearch(c, e, 0), await w.used(e)], ['refunded', 0]);
  }
  await w.db.close();
}
console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
