// supabase/migrations/20261001120000_spend_plans.sql is STAGED, NOT APPLIED. These
// pin what it must say before anyone applies it: the table's checks and one-active-
// big-day-per-date index, own-row RLS for `authenticated` with explicit grants, anon
// locked out, the shared updated_at trigger — and nothing beyond the spec's table
// (no extra shape constraints but the comeback range CHECK, which the client and the RPC
// already validate: a CHECK the client does not know about is a silent 23514, see
// env_client_enum_value_vs_live_check_constraint).

import fs from 'fs';
import path from 'path';

const FILE = '20261001120000_spend_plans.sql';
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', FILE), 'utf8');
/** The SQL with `--` comments removed, whitespace collapsed, lower-cased. */
const code = sql.split('\n').map(l => l.replace(/--.*$/, '')).join(' ').replace(/\s+/g, ' ').toLowerCase();

describe('spend_plans migration', () => {
    it('says it is staged and not applied, and to apply by name', () => {
        expect(sql).toMatch(/STAGED, NOT APPLIED/);
        expect(sql).toMatch(/apply_migration/);
        expect(sql).toMatch(/never `supabase db push`/);
    });

    it('creates the table with the spec\'s columns, defaults and checks', () => {
        expect(code).toContain('create table if not exists public.spend_plans');
        expect(code).toContain('id uuid primary key default gen_random_uuid()');
        expect(code).toContain('user_id uuid not null default auth.uid() references auth.users(id) on delete cascade');
        expect(code).toContain("kind text not null check (kind in ('big_day', 'comeback'))");
        expect(code).toContain('day date not null');
        expect(code).toMatch(/ends_on date,/);
        // 3 decimals (OMR baisa); the CHECK is the widest per-currency cap (NGN 100,000,000).
        expect(code).toContain('amount numeric(16,3) not null check (amount >= 0 and amount <= 100000000)');
        expect(code).toMatch(/daily_amount numeric\(16,3\),/);
        expect(code).toMatch(/normal_daily numeric\(16,3\),/);
        expect(code).not.toContain('numeric(14,2)');
        expect(code).toContain('label text check (label is null or char_length(label) <= 60)');
        expect(code).toContain('currency_code text not null');
        expect(code).toContain("source text not null default 'manual' check (source in ('manual', 'atlas', 'toast', 'hero'))");
        expect(code).toContain("status text not null default 'active' check (status in ('active', 'done', 'cancelled'))");
        expect(code).toContain('created_at timestamptz not null default now()');
        expect(code).toContain('updated_at timestamptz not null default now()');
    });

    it('adds exactly one table-level constraint: a comeback must have a real range (ends_on set, not before day)', () => {
        const table = code.slice(code.indexOf('create table if not exists public.spend_plans'), code.indexOf('comment on table'));
        // The only named constraint, inside the CREATE TABLE (so the migration stays idempotent).
        expect(code.match(/\bconstraint\b/g)).toHaveLength(1);
        expect(table).toContain("constraint spend_plans_comeback_range_check check (kind <> 'comeback' or (ends_on is not null and ends_on >= day))");
        // No ALTER TABLE ... ADD CONSTRAINT: that would error on a second apply.
        expect(code).not.toMatch(/add constraint/);
        // Column checks (kind, amount, label, source, status) + the range check; nothing else the client does not know about.
        expect(table.match(/\bcheck \(/g)).toHaveLength(6);
    });

    it('allows one ACTIVE big day per user per date, via a partial unique index', () => {
        expect(code).toContain('create unique index if not exists spend_plans_one_active_big_day on public.spend_plans (user_id, day) where kind = \'big_day\' and status = \'active\'');
    });

    it('allows at most ONE active comeback per user, via a partial unique index', () => {
        expect(code).toContain('create unique index if not exists spend_plans_one_active_comeback on public.spend_plans (user_id) where kind = \'comeback\' and status = \'active\'');
    });

    it('indexes the loader\'s read', () => {
        expect(code).toContain('on public.spend_plans (user_id, status, day)');
    });

    it('stamps updated_at with the shared trigger function', () => {
        expect(code).toContain('before update on public.spend_plans');
        expect(code).toContain('execute function public._set_updated_at()');
    });

    it('RLS is on, with own-row select / insert / update / delete for authenticated', () => {
        expect(code).toContain('alter table public.spend_plans enable row level security');
        for (const op of ['select', 'insert', 'update', 'delete']) {
            expect(code).toMatch(new RegExp(`create policy "spend_plans_${op}_own" on public\\.spend_plans for ${op} to authenticated`));
        }
        expect(code.match(/user_id = auth\.uid\(\)/g)!.length).toBeGreaterThanOrEqual(5);
        // The owner test is repeated on writes so a row can never be re-homed.
        expect(code).toMatch(/for update to authenticated using \(user_id = auth\.uid\(\)\) with check \(user_id = auth\.uid\(\)\)/);
        expect(code).toMatch(/for insert to authenticated with check \(user_id = auth\.uid\(\)\)/);
    });

    it('grants explicitly to authenticated, and nothing to anon / PUBLIC', () => {
        expect(code).toContain('grant select, insert, update, delete on table public.spend_plans to authenticated');
        expect(code).toContain('revoke all on table public.spend_plans from anon');
        expect(code).toContain('revoke all on table public.spend_plans from public');
        expect(code).not.toMatch(/grant [^;]*to (anon|public)\b/);
    });

    describe('start_spend_comeback', () => {
        const fn = code.slice(code.indexOf('create or replace function public.start_spend_comeback'));
        const body = fn.slice(fn.indexOf('$$'), fn.indexOf('$$', fn.indexOf('$$') + 2) + 2);

        it('has the agreed signature and returns the row type', () => {
            expect(code).toContain('create or replace function public.start_spend_comeback( p_day date, p_ends_on date, p_amount numeric, p_daily_amount numeric, p_normal_daily numeric, p_currency_code text, p_source text ) returns public.spend_plans');
            expect(fn).toMatch(/language plpgsql security invoker set search_path = public as \$\$/);
        });

        it('is SECURITY INVOKER (RLS still applies) and never SECURITY DEFINER', () => {
            expect(code).not.toContain('security definer');
        });

        it('only ever touches the caller\'s own rows (auth.uid()), and a signed-out call raises', () => {
            expect(body).toContain('v_uid uuid := auth.uid()');
            expect(body).toContain('if v_uid is null then');
            // Every statement that reads or changes spend_plans is scoped to v_uid.
            expect(body.match(/user_id = v_uid/g)!.length).toBeGreaterThanOrEqual(3);
            expect(body).toContain('insert into public.spend_plans');
            expect(body).toMatch(/values \( v_uid, 'comeback'/);
        });

        it('returns an active comeback that already starts on p_day UNCHANGED (an idempotent retry)', () => {
            const select = body.indexOf('select * into v_row');
            const returnExisting = body.indexOf('if found then return v_row;');
            const closeOthers = body.indexOf('update public.spend_plans set status = \'done\'');
            const insert = body.indexOf('insert into public.spend_plans');
            expect(body).toMatch(/where user_id = v_uid and kind = 'comeback' and status = 'active' and day = p_day/);
            // Order: look first, return if found, only then close the others and insert.
            expect(select).toBeGreaterThan(-1);
            expect(returnExisting).toBeGreaterThan(select);
            expect(closeOthers).toBeGreaterThan(returnExisting);
            expect(insert).toBeGreaterThan(closeOthers);
        });

        it('never closes a RUNNING comeback: it returns it unchanged, derived from p_day and never the server clock', () => {
            // The offer is for TOMORROW, so p_day - 1 is the caller's local today: "running" = covers that day.
            const guard = /select \* into v_row from public\.spend_plans where user_id = v_uid and kind = 'comeback' and status = 'active' and day <> p_day and day <= p_day - 1 and ends_on >= p_day - 1 order by day desc, created_at desc limit 1; if found then return v_row; end if;/;
            expect(body).toMatch(guard);
            const sameDay = body.indexOf('and day = p_day');
            const running = body.search(guard);
            const closeOthers = body.indexOf('update public.spend_plans set status = \'done\'');
            const insert = body.indexOf('insert into public.spend_plans');
            // Order: the idempotent same-day return, then the running guard, only then close + insert.
            expect(sameDay).toBeGreaterThan(-1);
            expect(running).toBeGreaterThan(sameDay);
            expect(closeOthers).toBeGreaterThan(running);
            expect(insert).toBeGreaterThan(closeOthers);
            // The server's day is not the user's day: nothing in the function may read a clock.
            expect(body).not.toMatch(/current_date|current_timestamp|localtimestamp|clock_timestamp|statement_timestamp|transaction_timestamp|\bnow\(\)|timezone\(/);
        });

        it('closes every other active comeback of the caller, then inserts and returns the new row', () => {
            expect(body).toMatch(/update public\.spend_plans set status = 'done' where user_id = v_uid and kind = 'comeback' and status = 'active';/);
            expect(body).toContain('returning * into v_row; return v_row;');
        });

        it('is callable by signed-in users only (revoked from PUBLIC and anon)', () => {
            const sig = 'public.start_spend_comeback(date, date, numeric, numeric, numeric, text, text)';
            expect(code).toContain(`revoke all on function ${sig} from public, anon`);
            expect(code).toContain(`grant execute on function ${sig} to authenticated`);
            expect(code).not.toMatch(/grant execute on function [^;]*to (anon|public)\b/);
        });
    });

    it('is additive: nothing dropped but its own trigger and policies', () => {
        expect(code).not.toMatch(/drop table|drop column|alter table public\.(?!spend_plans)/);
        expect(code.match(/drop (trigger|policy)/g)!.length).toBe(5);
    });
});
