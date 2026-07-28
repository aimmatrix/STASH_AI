-- Group challenges — "No-Spend Weekend", "£5-a-day week", "survive til loan day".
--
-- STAGED — the user applies migrations. The client degrades cleanly until then:
-- every read goes through lib/challengeStore.ts, which treats a missing-table
-- error as "no challenges" and hides the feature entirely.
--
-- DEPENDS ON 20260728140000_runways.sql. challenge_members.runway_id is a FK to
-- public.runways, so this migration ERRORS if that one has not been applied yet.
-- The timestamps order correctly, but the runways migration was itself still
-- pending at the time of writing — apply it first.
--
-- ─── The privacy boundary (the whole point of this file) ─────────────────────
--
-- Friends see ✅/❌. Friends NEVER see £. That is enforced three ways, in
-- descending order of how much I trust them:
--
--   1. COLUMN GRANTS. `authenticated` is granted SELECT on
--      (challenge_id, user_id, day, passed, self_reported) of challenge_days
--      and *deliberately never* on `spent`. There is no table-level SELECT
--      grant on that table — adding one would silently re-expose the column,
--      so don't. A hand-rolled `select=spent` from a client gets 42501, not a
--      number. This is the boundary that holds even if a policy is later
--      loosened by mistake.
--   2. A VIEW. public.challenge_day_results projects only the safe columns, so
--      the client has an ergonomic thing to query and the app code never even
--      mentions `spent`. security_invoker = true, so the base table's RLS runs
--      as the *caller* — the view adds convenience, not authority.
--      GOTCHA: CREATE OR REPLACE VIEW resets security_invoker to false, which
--      would turn this view into an RLS bypass. The ALTER below therefore runs
--      in this same migration, immediately after the CREATE — same shape as
--      20260706090000_restore_activity_feed_security_invoker.sql. If you ever
--      edit the view body, keep the ALTER attached to it.
--   3. NO CLIENT WRITE PATH TO `spent`. Only the service role (the
--      challenge-daily-eval edge function) writes challenge_days. Self-reports
--      go through challenge_self_report(), which sets passed + self_reported
--      and leaves spent NULL. A client can neither read nor write the amount.
--
-- A member's own amounts are not lost by this: they live in `transactions`,
-- which the member owns outright. The app reads spend from there.
--
-- ─── Free tier ───────────────────────────────────────────────────────────────
--
-- Challenges are a growth feature, so they are FREE. The cap is on challenges
-- you CREATE (1 active for non-Pro), never on ones you JOIN — capping joins
-- would break the invited-friend → signup loop this feature exists to drive.
-- Enforced in create_challenge() with the canonical stale-Pro-proof predicate
-- (is_pro + active-ish status + unexpired period), matching
-- 20260610000002_stale_pro_rpc_guards.sql and _shared/auth.ts::requireProUser.

-- ═══ Tables ══════════════════════════════════════════════════════════════════

create table if not exists public.challenges (
    id          uuid primary key default gen_random_uuid(),
    creator_id  uuid not null references auth.users(id) on delete cascade,
    template    text not null
                    check (template in ('no_spend', 'daily_cap', 'category_freeze', 'make_it_last')),
    name        text not null check (length(btrim(name)) between 1 and 60),
    -- daily_cap only: the per-day allowance the creator set.
    cap_amount  numeric check (cap_amount is null or cap_amount > 0),
    -- category_freeze only: one of the canonical 10 (lib/budgetCategories.ts).
    category    text,
    currency    text not null,
    start_date  date not null,
    end_date    date not null,
    invite_code text not null unique,
    status      text not null default 'active'
                    check (status in ('active', 'completed', 'cancelled')),
    created_at  timestamptz not null default now(),
    check (end_date > start_date),
    -- Template invariants, so a half-built row can never reach the evaluator.
    constraint challenges_daily_cap_needs_amount
        check (template <> 'daily_cap' or cap_amount is not null),
    constraint challenges_category_freeze_needs_category
        check (template <> 'category_freeze' or category is not null)
);

comment on table public.challenges is
    'Group spending challenges. Four templates only (v1). Math lives in lib/challenges.ts + _shared/challengeEval.ts.';
comment on column public.challenges.cap_amount is
    'daily_cap template only: per-day allowance in `currency`. Never exposed cross-user.';
comment on column public.challenges.invite_code is
    'Short shareable code. Generated server-side in create_challenge() so uniqueness is guaranteed under concurrency.';

create table if not exists public.challenge_members (
    challenge_id uuid not null references public.challenges(id) on delete cascade,
    user_id      uuid not null references auth.users(id) on delete cascade,
    joined_at    timestamptz not null default now(),
    status       text not null default 'active'
                     check (status in ('active', 'left', 'completed', 'failed')),
    -- make_it_last only: the member's own runway (each person sets their own
    -- stretch, so mixed-wealth groups compete on % not £).
    runway_id    uuid references public.runways(id) on delete set null,
    -- make_it_last only: percent of the member's own starting amount still
    -- unspent, written by challenge-daily-eval. A percentage is privacy-safe
    -- to show cross-user in a way an amount never is — that is the reason the
    -- winner is "highest % remaining" and not "most money left".
    pct_remaining numeric,
    primary key (challenge_id, user_id)
);

comment on column public.challenge_members.pct_remaining is
    'make_it_last only: 0-100, written by challenge-daily-eval. Percent, never amount — this is what makes cross-user ranking safe.';

create table if not exists public.challenge_days (
    challenge_id  uuid not null references public.challenges(id) on delete cascade,
    user_id       uuid not null references auth.users(id) on delete cascade,
    day           date not null,
    -- Service-role-only column. See the privacy note at the top of this file:
    -- `authenticated` has NO grant on this column, by design.
    spent         numeric,
    passed        boolean not null,
    -- True when the member told us themselves (no linked bank). Rendered as a
    -- subtle dot, not a warning: we do not police self-reports.
    self_reported boolean not null default false,
    evaluated_at  timestamptz not null default now(),
    primary key (challenge_id, user_id, day)
);

comment on column public.challenge_days.spent is
    'NEVER granted to authenticated. Written only by challenge-daily-eval (service role). Cross-user amount exposure is the one thing this feature must never do.';

create table if not exists public.challenge_messages (
    id           uuid primary key default gen_random_uuid(),
    challenge_id uuid not null references public.challenges(id) on delete cascade,
    -- NULL for system messages ("Sam survived Day 3 🫡").
    sender_id    uuid references auth.users(id) on delete cascade,
    kind         text not null default 'user' check (kind in ('user', 'system')),
    body         text not null check (length(body) between 1 and 2000),
    created_at   timestamptz not null default now(),
    constraint challenge_messages_sender_matches_kind
        check ((kind = 'system' and sender_id is null) or (kind = 'user' and sender_id is not null))
);

comment on table public.challenge_messages is
    'Lightweight per-challenge thread, same shape as goal_chat_messages. System rows (sender_id null) are written by challenge-daily-eval on day results.';

-- ═══ Indexes ═════════════════════════════════════════════════════════════════

create index if not exists challenge_members_user_idx
    on public.challenge_members (user_id, status);
create index if not exists challenges_creator_status_idx
    on public.challenges (creator_id, status);
-- The evaluator's hot path: "every active challenge whose window covers today".
create index if not exists challenges_active_window_idx
    on public.challenges (start_date, end_date)
    where status = 'active';
create index if not exists challenge_days_challenge_day_idx
    on public.challenge_days (challenge_id, day);
create index if not exists challenge_messages_challenge_created_idx
    on public.challenge_messages (challenge_id, created_at desc);

-- ═══ Membership helper ═══════════════════════════════════════════════════════
--
-- SECURITY DEFINER so the RLS policies on challenge_members can ask "is the
-- caller in this roster?" without recursing into their own policy. Same trick
-- as the existing is_member_of_goal(). Returns a bare boolean about the
-- caller's own membership — it leaks nothing a member cannot already see.

create or replace function public.is_challenge_member(p_challenge_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
    select exists (
        select 1 from challenge_members m
        where m.challenge_id = p_challenge_id
          and m.user_id = p_user_id
          and m.status <> 'left'
    );
$$;

revoke all on function public.is_challenge_member(uuid, uuid) from public;
grant execute on function public.is_challenge_member(uuid, uuid) to authenticated;

-- ═══ RLS ═════════════════════════════════════════════════════════════════════

alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;
alter table public.challenge_days enable row level security;
alter table public.challenge_messages enable row level security;

-- ── challenges ───────────────────────────────────────────────────────────────
-- Invitees cannot SELECT a challenge they have not joined: the join screen goes
-- through get_challenge_preview(code) instead, same as split bills.

drop policy if exists challenges_select on public.challenges;
create policy challenges_select on public.challenges
    for select to authenticated
    using (
        creator_id = (select auth.uid())
        or public.is_challenge_member(id, (select auth.uid()))
    );

-- INSERT is RPC-only (create_challenge enforces the free-tier cap and mints the
-- invite code), so there is deliberately no INSERT policy here.

drop policy if exists challenges_update on public.challenges;
create policy challenges_update on public.challenges
    for update to authenticated
    using (creator_id = (select auth.uid()))
    with check (creator_id = (select auth.uid()));

-- No DELETE policy: a finished challenge is a record of something the group
-- lived through, and the badge + "run it back" CTA both read it back.

-- ── challenge_members ────────────────────────────────────────────────────────

drop policy if exists challenge_members_select on public.challenge_members;
create policy challenge_members_select on public.challenge_members
    for select to authenticated
    using (public.is_challenge_member(challenge_id, (select auth.uid())));

-- The creator seeds their own row at create time; everyone else arrives via
-- join_challenge_by_code(), which validates the code, the window and the cap.
drop policy if exists challenge_members_insert on public.challenge_members;
create policy challenge_members_insert on public.challenge_members
    for insert to authenticated
    with check (
        user_id = (select auth.uid())
        and exists (
            select 1 from public.challenges c
            where c.id = challenge_id and c.creator_id = (select auth.uid())
        )
    );

-- Leaving is one tap and unceremonious: the member flips their own status.
-- Nobody can edit anyone else's row — there is no "kick" in v1 on purpose.
drop policy if exists challenge_members_update on public.challenge_members;
create policy challenge_members_update on public.challenge_members
    for update to authenticated
    using (user_id = (select auth.uid()))
    with check (user_id = (select auth.uid()));

-- ── challenge_days ───────────────────────────────────────────────────────────
-- Row visibility is group-wide (that IS the roster). Column visibility is what
-- protects the amount, via the grants below — not this policy.

drop policy if exists challenge_days_select on public.challenge_days;
create policy challenge_days_select on public.challenge_days
    for select to authenticated
    using (public.is_challenge_member(challenge_id, (select auth.uid())));

-- No INSERT/UPDATE/DELETE policies for authenticated: the evaluator (service
-- role) and challenge_self_report() are the only writers.

-- ── challenge_messages ───────────────────────────────────────────────────────

drop policy if exists challenge_messages_select on public.challenge_messages;
create policy challenge_messages_select on public.challenge_messages
    for select to authenticated
    using (public.is_challenge_member(challenge_id, (select auth.uid())));

drop policy if exists challenge_messages_insert on public.challenge_messages;
create policy challenge_messages_insert on public.challenge_messages
    for insert to authenticated
    with check (
        kind = 'user'
        and sender_id = (select auth.uid())
        and public.is_challenge_member(challenge_id, (select auth.uid()))
    );

-- Lightweight unsend, same 5-minute window as goal_chat_messages.
drop policy if exists challenge_messages_delete on public.challenge_messages;
create policy challenge_messages_delete on public.challenge_messages
    for delete to authenticated
    using (sender_id = (select auth.uid()) and created_at > now() - interval '5 minutes');

-- ═══ Grants ══════════════════════════════════════════════════════════════════

grant select, update on public.challenges to authenticated;
grant select, insert, update on public.challenge_members to authenticated;
grant select, insert, delete on public.challenge_messages to authenticated;

-- The load-bearing one. Column-list SELECT and NOTHING else. Do not add
-- `grant select on public.challenge_days` — a table-level grant covers every
-- column, including `spent`, and would quietly undo the privacy rule.
revoke all on public.challenge_days from authenticated;
grant select (challenge_id, user_id, day, passed, self_reported, evaluated_at)
    on public.challenge_days to authenticated;

grant all on public.challenges to service_role;
grant all on public.challenge_members to service_role;
grant all on public.challenge_days to service_role;
grant all on public.challenge_messages to service_role;

-- ═══ The safe projection ═════════════════════════════════════════════════════
--
-- Convenience only — see privacy note #2 at the top. security_invoker = true
-- keeps the caller's RLS in force; the ALTER must stay glued to the CREATE OR
-- REPLACE because the latter resets the flag to false (= RLS bypass).

create or replace view public.challenge_day_results as
select
    d.challenge_id,
    d.user_id,
    d.day,
    d.passed,
    d.self_reported
from public.challenge_days d;

alter view public.challenge_day_results set (security_invoker = true);

comment on view public.challenge_day_results is
    'Pass/fail strip for a challenge roster. Deliberately omits challenge_days.spent. security_invoker=true — re-ALTER after any CREATE OR REPLACE or this becomes an RLS bypass.';

grant select on public.challenge_day_results to authenticated;

-- ═══ RPCs ════════════════════════════════════════════════════════════════════

-- Unambiguous alphabet: no 0/O/1/I, so a code read aloud or off a screenshot
-- survives the trip.
create or replace function public.gen_challenge_code()
returns text
language sql
volatile
as $$
    select string_agg(
        substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 32)::int, 1),
        ''
    )
    from generate_series(1, 6);
$$;

revoke all on function public.gen_challenge_code() from public;

-- ── create_challenge ─────────────────────────────────────────────────────────

create or replace function public.create_challenge(
    p_template   text,
    p_name       text,
    p_currency   text,
    p_start_date date,
    p_end_date   date,
    p_cap_amount numeric default null,
    p_category   text default null,
    p_runway_id  uuid default null
)
returns public.challenges
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_caller  uuid := auth.uid();
    v_is_pro  boolean;
    v_active  int;
    v_code    text;
    v_row     challenges;
    v_name    text := btrim(coalesce(p_name, ''));
    v_tries   int := 0;
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if v_name = '' then
        raise exception 'validation_failed: name required' using errcode = 'P0001';
    end if;
    if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
        raise exception 'validation_failed: end_date must be after start_date' using errcode = 'P0001';
    end if;
    -- A challenge that started before you created it cannot be evaluated
    -- honestly, and a year-long one is not a challenge.
    if p_start_date < current_date - 1 then
        raise exception 'validation_failed: start_date is in the past' using errcode = 'P0001';
    end if;
    if p_end_date > p_start_date + 90 then
        raise exception 'validation_failed: challenge is too long' using errcode = 'P0001';
    end if;

    -- Free-tier cap: 1 challenge you CREATED that is still active. Joining is
    -- always unlimited (see the header).
    select (
        coalesce(is_pro, false)
        and (subscription_status is null or subscription_status in ('active', 'trialing', 'past_due'))
        and (subscription_current_period_end is null or subscription_current_period_end > now())
    ) into v_is_pro from profiles where id = v_caller;

    if not coalesce(v_is_pro, false) then
        select count(*) into v_active
        from challenges
        where creator_id = v_caller and status = 'active';
        if v_active >= 1 then
            raise exception 'free_challenge_limit' using errcode = 'P0001';
        end if;
    end if;

    -- Retry on the (astronomically unlikely) code collision rather than
    -- surfacing a unique-violation the client would have to interpret.
    loop
        v_tries := v_tries + 1;
        v_code := gen_challenge_code();
        begin
            insert into challenges (
                creator_id, template, name, cap_amount, category,
                currency, start_date, end_date, invite_code
            ) values (
                v_caller, p_template, v_name, p_cap_amount, p_category,
                upper(coalesce(p_currency, 'GBP')), p_start_date, p_end_date, v_code
            )
            returning * into v_row;
            exit;
        exception when unique_violation then
            if v_tries >= 5 then raise; end if;
        end;
    end loop;

    insert into challenge_members (challenge_id, user_id, runway_id)
    values (v_row.id, v_caller, p_runway_id)
    on conflict do nothing;

    return v_row;
end;
$function$;

revoke all on function public.create_challenge(text, text, text, date, date, numeric, text, uuid) from public;
grant execute on function public.create_challenge(text, text, text, date, date, numeric, text, uuid) to authenticated;

-- ── get_challenge_preview ────────────────────────────────────────────────────
--
-- What an invitee sees before joining. Deliberately thin: enough to decide
-- ("what is this, who is in it, when does it run"), and no amounts belonging to
-- anyone. cap_amount IS included — it is the creator's own rule for the
-- challenge, the same number that will be printed on the invite, not a
-- disclosure of what anybody spent.

create or replace function public.get_challenge_preview(p_code text)
returns table (
    id           uuid,
    template     text,
    name         text,
    cap_amount   numeric,
    category     text,
    currency     text,
    start_date   date,
    end_date     date,
    status       text,
    member_count int,
    creator_name text,
    already_in   boolean
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;

    return query
    select
        c.id, c.template, c.name, c.cap_amount, c.category, c.currency,
        c.start_date, c.end_date, c.status,
        (select count(*)::int from challenge_members m
          where m.challenge_id = c.id and m.status <> 'left'),
        coalesce(p.nickname, p.username, p.full_name),
        exists (select 1 from challenge_members m2
                 where m2.challenge_id = c.id and m2.user_id = v_caller and m2.status <> 'left')
    from challenges c
    left join profiles p on p.id = c.creator_id
    where c.invite_code = upper(btrim(p_code));
end;
$function$;

revoke all on function public.get_challenge_preview(text) from public;
grant execute on function public.get_challenge_preview(text) to authenticated;

-- ── join_challenge_by_code ───────────────────────────────────────────────────

create or replace function public.join_challenge_by_code(
    p_code      text,
    p_runway_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
    v_ch     challenges;
    v_count  int;
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;

    select * into v_ch from challenges where invite_code = upper(btrim(coalesce(p_code, '')));
    if v_ch.id is null then
        raise exception 'challenge_not_found' using errcode = 'P0001';
    end if;
    if v_ch.status <> 'active' then
        raise exception 'challenge_closed' using errcode = 'P0001';
    end if;
    -- Joining mid-challenge is fine (you just carry the days you missed);
    -- joining one that is over is not.
    if v_ch.end_date < current_date then
        raise exception 'challenge_closed' using errcode = 'P0001';
    end if;

    -- Small groups only. No public leaderboards, no scale — this is a feature
    -- for people who actually know each other.
    select count(*) into v_count
    from challenge_members where challenge_id = v_ch.id and status <> 'left';
    if v_count >= 20 then
        raise exception 'challenge_full' using errcode = 'P0001';
    end if;

    -- Re-joining after a leave restores the row rather than duplicating it.
    insert into challenge_members (challenge_id, user_id, runway_id)
    values (v_ch.id, v_caller, p_runway_id)
    on conflict (challenge_id, user_id) do update
        set status = 'active',
            joined_at = now(),
            runway_id = coalesce(excluded.runway_id, challenge_members.runway_id);

    return v_ch.id;
end;
$function$;

revoke all on function public.join_challenge_by_code(text, uuid) from public;
grant execute on function public.join_challenge_by_code(text, uuid) to authenticated;

-- ── challenge_self_report ────────────────────────────────────────────────────
--
-- The path for members with no linked bank. Writes `passed` and marks the day
-- self_reported; leaves `spent` NULL, so this cannot become a back door to the
-- amount column. We do not verify it — social pressure does that work, and
-- policing a teenager's self-report is not a product we want to build.

create or replace function public.challenge_self_report(
    p_challenge_id uuid,
    p_day          date,
    p_passed       boolean
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_caller uuid := auth.uid();
    v_ch     challenges;
begin
    if v_caller is null then
        raise exception 'auth_required' using errcode = 'P0001';
    end if;
    if p_passed is null then
        raise exception 'validation_failed: passed required' using errcode = 'P0001';
    end if;
    if not is_challenge_member(p_challenge_id, v_caller) then
        raise exception 'forbidden' using errcode = 'P0001';
    end if;

    select * into v_ch from challenges where id = p_challenge_id;
    if p_day is null or p_day < v_ch.start_date or p_day > v_ch.end_date then
        raise exception 'validation_failed: day outside challenge window' using errcode = 'P0001';
    end if;
    if p_day > current_date then
        raise exception 'validation_failed: cannot report a future day' using errcode = 'P0001';
    end if;

    insert into challenge_days (challenge_id, user_id, day, spent, passed, self_reported)
    values (p_challenge_id, v_caller, p_day, null, p_passed, true)
    on conflict (challenge_id, user_id, day) do update
        set passed = excluded.passed,
            self_reported = true,
            spent = null,
            evaluated_at = now();
end;
$function$;

revoke all on function public.challenge_self_report(uuid, date, boolean) from public;
grant execute on function public.challenge_self_report(uuid, date, boolean) to authenticated;

-- ═══ Badge ═══════════════════════════════════════════════════════════════════
--
-- Seeded here (same ON CONFLICT shape as seed_v1_badges_and_policy.sql) because
-- hooks/useAchievements.ts resolves slug → uuid from this table: without the
-- row the badge simply never appears rather than erroring.

insert into badges (slug, name, description, icon_url, criteria) values
(
    'in-it-together',
    'In It Together',
    'Finished a group challenge with your friends.',
    null,
    '{"type": "challenge_completed"}'::jsonb
)
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
