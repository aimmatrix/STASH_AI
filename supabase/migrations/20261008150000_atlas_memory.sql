-- ═══════════════════════════════════════════════════════════════════════════
-- Atlas persistent memory V1
-- 2026-10-08
--
-- STAGED, NOT APPLIED. Apply BY NAME through MCP apply_migration
-- (name: atlas_memory), never `supabase db push` (221 local migrations have no
-- remote row). Order: this migration, then 20261008150100_atlas_plan_action_memory,
-- then deploy gemini-proxy, then the app OTA (docs/atlas-memory/DESIGN.md).
--
-- What it is: things the user TOLD Atlas in a private Atlas text chat ("I need
-- to pay £2,000 tuition by 15 November"), kept so a later chat can use them.
-- Stash records (balances, goals, bills, planned cashflows, transactions) stay
-- authoritative: nothing here changes any total, safe-to-spend, balance or
-- reserved money, and nothing financial is created because a memory was saved.
--
-- Design invariants:
--   • Every table has user_id → auth.users ON DELETE CASCADE, so deleting an
--     account deletes its memory (delete_user_account() is NOT redefined).
--   • RLS is ON for all four tables. `authenticated` may SELECT its own rows
--     of three of them and nothing else; the receipts table has no client
--     access at all; `anon` gets nothing. Every mutation goes through the
--     SECURITY DEFINER functions below.
--   • atlas_memory_apply_turn is called by gemini-proxy ONLY (service_role),
--     with the user id taken from the verified JWT, never from the payload.
--   • A turn_ref is processed at most once (atlas_memory_turns). A replay
--     returns the stored result and never re-inserts, so a memory the user
--     forgot cannot be recreated by retrying the message that created it. The
--     stored receipt keeps ids and revisions only, never the memory text, so a
--     forgotten memory leaves no content behind.
--   • generation is bumped on disable and on clear-all. A capture that carries
--     an older generation is rejected, so an in-flight reply cannot write after
--     the user turned memory off or cleared it.
--   • At most one ACTIVE memory per (user, subject): a later save with the same
--     subject is a correction (revision + 1), not a duplicate.
--   • At most 200 active memories per user (the function refuses past that).
--
-- Rollback (nothing else depends on these objects until the app ships):
--   drop function if exists public.atlas_memory_link_record(uuid, text, uuid);
--   drop function if exists public.atlas_memory_link_state(uuid);
--   drop function if exists public.atlas_memory_apply_turn(uuid, text, int, uuid, jsonb);
--   drop function if exists public.atlas_memory_save_from_offer(text, jsonb, uuid);
--   drop function if exists public.atlas_memory_set_enabled(boolean);
--   drop function if exists public.atlas_memory_dismiss_offer();
--   drop function if exists public.atlas_memory_forget(uuid);
--   drop function if exists public.atlas_memory_clear_all();
--   drop function if exists public.atlas_memory_dismiss_suggestion(uuid);
--   drop function if exists public.atlas_memory_pause_conversation(uuid);
--   drop function if exists public._atlas_memory_apply_ops(uuid, uuid, jsonb, text);
--   drop function if exists public._atlas_memory_is_sensitive(text);
--   drop function if exists public._atlas_memory_hydrate(uuid, jsonb);
--   drop function if exists public._atlas_memory_strip(jsonb);
--   drop function if exists public._atlas_memory_dedupe_key(text, text);
--   drop table if exists public.atlas_memory_conversation_optouts, public.atlas_memory_turns,
--       public.atlas_memories, public.atlas_memory_settings;
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Tables ──────────────────────────────────────────────────────────────

create table if not exists public.atlas_memory_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- null = the user has never decided (the opt-in card is still to be shown).
  enabled boolean,
  generation int not null default 0,
  offer_dismissed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.atlas_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('commitment', 'saving_intention', 'circumstance', 'preference')),
  fact text not null check (char_length(fact) between 3 and 200),
  subject text not null check (char_length(subject) between 1 and 60),
  dedupe_key text not null,
  amount numeric check (amount > 0 and amount <= 100000000),
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  due_date date,
  due_text text check (char_length(due_text) <= 40),
  due_precision text not null default 'none' check (due_precision in ('exact', 'month', 'approximate', 'none')),
  recurrence text check (recurrence in ('one_off', 'weekly', 'monthly', 'yearly')),
  certainty text not null default 'stated' check (certainty in ('stated', 'tentative')),
  status text not null default 'active' check (status in ('active', 'resolved')),
  resolved_at timestamptz,
  revision int not null default 1,
  source_conversation_id uuid references public.conversations(id) on delete set null,
  source_turn_ref text,
  linked_record_kind text check (linked_record_kind in ('goal', 'planned_cashflow')),
  linked_record_id uuid,
  suggestion_dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint atlas_memories_due_precision_date check (
    (due_precision = 'exact' and due_date is not null) or (due_precision <> 'exact' and due_date is null)
  ),
  constraint atlas_memories_link_pair check ((linked_record_kind is null) = (linked_record_id is null)),
  constraint atlas_memories_resolved_pair check ((status = 'resolved') = (resolved_at is not null))
);

-- At most one ACTIVE memory per subject; a resolved one frees the subject.
create unique index if not exists atlas_memories_active_dedupe
  on public.atlas_memories (user_id, dedupe_key) where status = 'active';
create index if not exists atlas_memories_user_status_updated
  on public.atlas_memories (user_id, status, updated_at desc);

-- Capture receipts: idempotency and the deletion boundary.
create table if not exists public.atlas_memory_turns (
  user_id uuid not null references auth.users(id) on delete cascade,
  turn_ref text not null check (char_length(turn_ref) between 8 and 80),
  generation int not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, turn_ref)
);

create table if not exists public.atlas_memory_conversation_optouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, conversation_id)
);

-- updated_at (public._set_updated_at lives in 20260307020000_fix_rls_gaps_2.sql).
drop trigger if exists trg_atlas_memories_set_updated_at on public.atlas_memories;
create trigger trg_atlas_memories_set_updated_at before update on public.atlas_memories
  for each row execute function public._set_updated_at();
drop trigger if exists trg_atlas_memory_settings_set_updated_at on public.atlas_memory_settings;
create trigger trg_atlas_memory_settings_set_updated_at before update on public.atlas_memory_settings
  for each row execute function public._set_updated_at();

-- ── 2. RLS and grants ──────────────────────────────────────────────────────

alter table public.atlas_memory_settings enable row level security;
alter table public.atlas_memories enable row level security;
alter table public.atlas_memory_turns enable row level security;
alter table public.atlas_memory_conversation_optouts enable row level security;

drop policy if exists atlas_memory_settings_select_own on public.atlas_memory_settings;
create policy atlas_memory_settings_select_own on public.atlas_memory_settings
  for select to authenticated using (user_id = auth.uid());
drop policy if exists atlas_memories_select_own on public.atlas_memories;
create policy atlas_memories_select_own on public.atlas_memories
  for select to authenticated using (user_id = auth.uid());
drop policy if exists atlas_memory_optouts_select_own on public.atlas_memory_conversation_optouts;
create policy atlas_memory_optouts_select_own on public.atlas_memory_conversation_optouts
  for select to authenticated using (user_id = auth.uid());
-- atlas_memory_turns: no policy at all = no client access (service_role bypasses RLS).

-- Supabase's default privileges hand every new public table to anon and
-- authenticated: take it all back, then give SELECT on the three client tables.
revoke all on public.atlas_memory_settings, public.atlas_memories,
  public.atlas_memory_turns, public.atlas_memory_conversation_optouts from public, anon, authenticated;
grant select on public.atlas_memory_settings, public.atlas_memories,
  public.atlas_memory_conversation_optouts to authenticated;

-- ── 3. Internal helpers (no client or anon access) ─────────────────────────

-- lower(kind || ':' || normalised subject). Punctuation and runs of spaces
-- collapse so "Tuition!" and "tuition" are one subject.
create or replace function public._atlas_memory_dedupe_key(p_kind text, p_subject text)
returns text language sql immutable set search_path = public as $$
  select lower(p_kind) || ':' || coalesce(
    nullif(btrim(regexp_replace(lower(p_subject), '[[:space:][:punct:]]+', ' ', 'g')), ''),
    lower(btrim(p_subject)))
$$;

-- A receipt keeps ids and revisions, never the memory text.
create or replace function public._atlas_memory_strip(p_result jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select p_result
    || jsonb_build_object(
      'saved', coalesce((select jsonb_agg(e - 'fact') from jsonb_array_elements(coalesce(p_result->'saved', '[]'::jsonb)) e), '[]'::jsonb),
      'updated', coalesce((select jsonb_agg(e - 'fact') from jsonb_array_elements(coalesce(p_result->'updated', '[]'::jsonb)) e), '[]'::jsonb),
      'resolved', coalesce((select jsonb_agg(e - 'fact') from jsonb_array_elements(coalesce(p_result->'resolved', '[]'::jsonb)) e), '[]'::jsonb))
$$;

-- Puts the current fact back on a stored receipt; a forgotten memory simply has none.
create or replace function public._atlas_memory_hydrate(p_user_id uuid, p_result jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select p_result
    || jsonb_build_object(
      'saved', coalesce((select jsonb_agg(e || jsonb_build_object('fact', coalesce((
          select m.fact from public.atlas_memories m where m.id = (e->>'id')::uuid and m.user_id = p_user_id), '')))
        from jsonb_array_elements(coalesce(p_result->'saved', '[]'::jsonb)) e), '[]'::jsonb),
      'updated', coalesce((select jsonb_agg(e || jsonb_build_object('fact', coalesce((
          select m.fact from public.atlas_memories m where m.id = (e->>'id')::uuid and m.user_id = p_user_id), '')))
        from jsonb_array_elements(coalesce(p_result->'updated', '[]'::jsonb)) e), '[]'::jsonb),
      'resolved', coalesce((select jsonb_agg(e || jsonb_build_object('fact', coalesce((
          select m.fact from public.atlas_memories m where m.id = (e->>'id')::uuid and m.user_id = p_user_id), '')))
        from jsonb_array_elements(coalesce(p_result->'resolved', '[]'::jsonb)) e), '[]'::jsonb))
$$;

-- Card-like digit runs, sort codes, IBANs and secrets (password, PIN, CVV, OTP, verification code...).
-- The same families as looksSensitive() in _shared/atlasMemory.ts: a memory is never allowed to hold them.
create or replace function public._atlas_memory_is_sensitive(p_text text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(
    p_text ~ '(\d[ -]?){12,}'
    or p_text ~ '\y\d{2}-\d{2}-\d{2}\y'
    or p_text ~ '\y[A-Z]{2}\d{2}( ?[A-Z0-9]{4}){3,7}( ?[A-Z0-9]{1,3})?\y'
    or p_text ~* '\y(cvv2?|cvc2?|pin|password|passcode|passphrase|otp|2fa|sort ?code|iban|routing number|card number|secret key|api key)\y'
    or p_text ~* '\y(one[- ]time (code|password|passcode)|verification code|security code)\y'
    or p_text ~* '\ycode\y[^.\n]{0,15}\y\d{4,8}\y'
    or p_text ~* '\y\d{4,8}\y[^.\n]{0,15}\ycode\y',
    false)
$$;

-- Applies already-validated ops for one user. Callers hold the settings-row lock.
create or replace function public._atlas_memory_apply_ops(
  p_user_id uuid, p_conversation_id uuid, p_ops jsonb, p_turn_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  op jsonb;
  op_kind text;
  f jsonb;
  existing public.atlas_memories%rowtype;
  new_row public.atlas_memories%rowtype;
  v_key text;
  active_count int;
  res_saved jsonb := '[]'::jsonb;
  res_updated jsonb := '[]'::jsonb;
  res_resolved jsonb := '[]'::jsonb;
  res_conflicts jsonb := '[]'::jsonb;
  res_paused boolean := false;
  res_full boolean := false;
  has_due boolean;
begin
  for op in select value from jsonb_array_elements(p_ops) loop
    op_kind := op->>'op';
    if op_kind = 'save' and public._atlas_memory_is_sensitive(
        coalesce(op->>'fact', '') || ' ' || coalesce(op->>'subject', '') || ' ' || coalesce(op->>'due_text', '')) then
      null; -- defence in depth: the proxy already refuses these
    elsif op_kind = 'save' then
      v_key := public._atlas_memory_dedupe_key(op->>'kind', op->>'subject');
      has_due := coalesce(op->>'due_precision', 'none') <> 'none';
      select * into existing from public.atlas_memories
        where user_id = p_user_id and dedupe_key = v_key and status = 'active' for update;
      if found then
        -- Same subject again = a correction. A field the user did not restate keeps its value.
        update public.atlas_memories set
          fact = op->>'fact',
          amount = coalesce((op->>'amount')::numeric, amount),
          currency_code = coalesce(op->>'currency_code', currency_code),
          due_date = case when has_due then nullif(op->>'due_date', '')::date else due_date end,
          due_text = case when has_due then op->>'due_text' else due_text end,
          due_precision = case when has_due then op->>'due_precision' else due_precision end,
          recurrence = coalesce(op->>'recurrence', recurrence),
          certainty = coalesce(op->>'certainty', certainty),
          revision = revision + 1,
          source_conversation_id = coalesce(p_conversation_id, source_conversation_id),
          source_turn_ref = p_turn_ref
        where id = existing.id returning * into new_row;
        res_updated := res_updated || jsonb_build_array(
          jsonb_build_object('id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision));
      else
        select count(*) into active_count from public.atlas_memories where user_id = p_user_id and status = 'active';
        if active_count >= 200 then
          res_full := true;
        else
          insert into public.atlas_memories(user_id, kind, fact, subject, dedupe_key, amount, currency_code,
              due_date, due_text, due_precision, recurrence, certainty, source_conversation_id, source_turn_ref)
            values (p_user_id, op->>'kind', op->>'fact', op->>'subject', v_key,
              (op->>'amount')::numeric, op->>'currency_code',
              case when has_due then nullif(op->>'due_date', '')::date else null end,
              case when has_due then op->>'due_text' else null end,
              coalesce(op->>'due_precision', 'none'),
              op->>'recurrence', coalesce(op->>'certainty', 'stated'), p_conversation_id, p_turn_ref)
            returning * into new_row;
          res_saved := res_saved || jsonb_build_array(
            jsonb_build_object('id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision));
        end if;
      end if;
    elsif op_kind = 'update' then
      f := coalesce(op->'fields', '{}'::jsonb);
      select * into existing from public.atlas_memories
        where id = (op->>'memory_id')::uuid and user_id = p_user_id and status = 'active' for update;
      if not found or existing.revision is distinct from (op->>'expected_revision')::int then
        res_conflicts := res_conflicts || jsonb_build_array(op->>'memory_id');
      else
        has_due := f ? 'due_precision';
        update public.atlas_memories set
          fact = coalesce(f->>'fact', fact),
          -- A null (or an absent key) means "unchanged", exactly as in the save-correction path.
          amount = coalesce((f->>'amount')::numeric, amount),
          currency_code = coalesce(f->>'currency_code', currency_code),
          due_date = case when has_due then nullif(f->>'due_date', '')::date else due_date end,
          due_text = case when has_due then f->>'due_text' else due_text end,
          due_precision = case when has_due then f->>'due_precision' else due_precision end,
          recurrence = coalesce(f->>'recurrence', recurrence),
          certainty = coalesce(f->>'certainty', certainty),
          revision = revision + 1
        where id = existing.id returning * into new_row;
        res_updated := res_updated || jsonb_build_array(
          jsonb_build_object('id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision));
      end if;
    elsif op_kind = 'resolve' then
      update public.atlas_memories set status = 'resolved', resolved_at = now(), revision = revision + 1
        where id = (op->>'memory_id')::uuid and user_id = p_user_id and status = 'active'
        returning * into new_row;
      if found then
        res_resolved := res_resolved || jsonb_build_array(
          jsonb_build_object('id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision));
      else
        res_conflicts := res_conflicts || jsonb_build_array(op->>'memory_id');
      end if;
    elsif op_kind = 'pause_conversation' then
      if p_conversation_id is not null then
        insert into public.atlas_memory_conversation_optouts(user_id, conversation_id)
          values (p_user_id, p_conversation_id) on conflict do nothing;
        res_paused := true;
      end if;
    end if;
  end loop;
  return jsonb_build_object('saved', res_saved, 'updated', res_updated, 'resolved', res_resolved,
    'conflicts', res_conflicts, 'paused', res_paused, 'full', res_full);
end;
$$;

-- ── 4. Service-only: capture for one chat turn (gemini-proxy) ──────────────

create or replace function public.atlas_memory_apply_turn(
  p_user_id uuid, p_turn_ref text, p_generation int, p_conversation_id uuid, p_ops jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.atlas_memory_settings%rowtype;
  receipt jsonb;
  conv uuid := p_conversation_id;
  res jsonb;
  reject text;
  was_paused boolean := false;
  empty_result constant jsonb := jsonb_build_object('saved', '[]'::jsonb, 'updated', '[]'::jsonb,
    'resolved', '[]'::jsonb, 'conflicts', '[]'::jsonb, 'paused', false, 'full', false);
begin
  if p_user_id is null then raise exception 'User required'; end if;
  if p_turn_ref is null or char_length(p_turn_ref) not between 8 and 80 then raise exception 'Invalid turn reference'; end if;
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 3 then raise exception 'Invalid operations'; end if;
  -- Serialise this user's captures (and any enable/disable) on the settings row.
  insert into public.atlas_memory_settings(user_id) values (p_user_id) on conflict (user_id) do nothing;
  select * into s from public.atlas_memory_settings where user_id = p_user_id for update;
  select result into receipt from public.atlas_memory_turns where user_id = p_user_id and turn_ref = p_turn_ref;
  if found then
    return public._atlas_memory_hydrate(p_user_id, receipt) || jsonb_build_object('replayed', true);
  end if;
  -- A conversation that is not this user's is treated as no conversation.
  if conv is not null and not exists (select 1 from public.conversations c where c.id = conv and c.user_id = p_user_id) then
    conv := null;
  end if;
  if s.enabled is distinct from true then
    reject := 'disabled';
  elsif s.generation <> p_generation then
    reject := 'stale';
  end if;
  -- A paused conversation blocks CAPTURE only: saves and a second pause are dropped,
  -- while updates, resolves of existing memories still apply.
  if reject is null and conv is not null and exists (
      select 1 from public.atlas_memory_conversation_optouts o where o.user_id = p_user_id and o.conversation_id = conv) then
    p_ops := coalesce((select jsonb_agg(e) from jsonb_array_elements(p_ops) e
      where e->>'op' not in ('save', 'pause_conversation')), '[]'::jsonb);
    was_paused := true;
  end if;
  if reject is not null then
    res := empty_result || jsonb_build_object('rejected', reject);
  else
    res := public._atlas_memory_apply_ops(p_user_id, conv, p_ops, p_turn_ref);
    if was_paused then res := res || jsonb_build_object('paused', true); end if;
  end if;
  insert into public.atlas_memory_turns(user_id, turn_ref, generation, result)
    values (p_user_id, p_turn_ref, p_generation, public._atlas_memory_strip(res));
  return res;
end;
$$;

-- ── 5. Client-callable functions (own rows only) ───────────────────────────

create or replace function public.atlas_memory_set_enabled(p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.atlas_memory_settings%rowtype;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_enabled is null then raise exception 'Invalid value'; end if;
  insert into public.atlas_memory_settings(user_id, enabled, generation)
    values (uid, p_enabled, case when p_enabled then 0 else 1 end)
    on conflict (user_id) do update set
      enabled = excluded.enabled,
      -- Turning it OFF invalidates every capture already in flight.
      generation = public.atlas_memory_settings.generation + case when excluded.enabled then 0 else 1 end
    returning * into s;
  return jsonb_build_object('enabled', s.enabled, 'generation', s.generation);
end;
$$;

create or replace function public.atlas_memory_dismiss_offer()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  insert into public.atlas_memory_settings(user_id, offer_dismissed_at) values (uid, now())
    on conflict (user_id) do update set offer_dismissed_at = now();
end;
$$;

-- "Turn on and save" on the opt-in card: only when memory is already on (the
-- client calls atlas_memory_set_enabled(true) first). Idempotent on turn_ref.
create or replace function public.atlas_memory_save_from_offer(p_turn_ref text, p_candidate jsonb, p_conversation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.atlas_memory_settings%rowtype;
  receipt jsonb;
  res jsonb;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_turn_ref is null or char_length(p_turn_ref) not between 8 and 80 then raise exception 'Invalid turn reference'; end if;
  if p_candidate is null or jsonb_typeof(p_candidate) <> 'object' or char_length(p_candidate::text) > 4000 then
    raise exception 'Invalid memory';
  end if;
  -- The candidate comes from the client: check it as hard as the proxy checks the model.
  if coalesce(p_candidate->>'kind', '') not in ('commitment', 'saving_intention', 'circumstance', 'preference')
     or char_length(coalesce(p_candidate->>'fact', '')) not between 3 and 200
     or char_length(coalesce(p_candidate->>'subject', '')) not between 1 and 60
     or coalesce(p_candidate->>'due_precision', 'none') not in ('exact', 'month', 'approximate', 'none')
     or coalesce(p_candidate->>'recurrence', 'one_off') not in ('one_off', 'weekly', 'monthly', 'yearly')
     or coalesce(p_candidate->>'certainty', 'stated') not in ('stated', 'tentative')
     or char_length(coalesce(p_candidate->>'due_text', '')) > 40
     or (p_candidate->>'currency_code' is not null and p_candidate->>'currency_code' !~ '^[A-Z]{3}$')
     or (p_candidate->>'amount' is not null and (p_candidate->>'amount' !~ '^\d{1,9}(\.\d{1,4})?$' or (p_candidate->>'amount')::numeric not between 0.0001 and 100000000))
     or public._atlas_memory_is_sensitive(coalesce(p_candidate->>'fact', '') || ' ' || coalesce(p_candidate->>'subject', '')
        || ' ' || coalesce(p_candidate->>'due_text', '')) then
    raise exception 'Invalid memory';
  end if;
  -- Amounts and dates live in their own fields: a fact that repeats them goes stale.
  if coalesce(p_candidate->>'fact', '') ~ '[£$€₦₺]\s?\d'
     or coalesce(p_candidate->>'fact', '') ~ '\d{4}-\d{2}-\d{2}'
     or coalesce(p_candidate->>'fact', '') ~* '\y\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\y'
     or coalesce(p_candidate->>'fact', '') ~* '\y(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\y' then
    raise exception 'Invalid memory';
  end if;
  if coalesce(p_candidate->>'due_precision', 'none') = 'exact'
     and (p_candidate->>'due_date' is null or p_candidate->>'due_date' !~ '^\d{4}-\d{2}-\d{2}$') then
    raise exception 'Invalid memory';
  end if;
  insert into public.atlas_memory_settings(user_id) values (uid) on conflict (user_id) do nothing;
  select * into s from public.atlas_memory_settings where user_id = uid for update;
  select result into receipt from public.atlas_memory_turns where user_id = uid and turn_ref = p_turn_ref;
  if found then
    return public._atlas_memory_hydrate(uid, receipt) || jsonb_build_object('replayed', true);
  end if;
  if s.enabled is distinct from true then raise exception 'Memory is off'; end if;
  -- The conversation the offer came from, only when it is the caller's own.
  if p_conversation_id is not null and not exists (
      select 1 from public.conversations c where c.id = p_conversation_id and c.user_id = uid) then
    p_conversation_id := null;
  end if;
  res := public._atlas_memory_apply_ops(uid, p_conversation_id,
    jsonb_build_array(p_candidate || jsonb_build_object('op', 'save')), p_turn_ref);
  insert into public.atlas_memory_turns(user_id, turn_ref, generation, result)
    values (uid, p_turn_ref, s.generation, public._atlas_memory_strip(res));
  return res;
end;
$$;

create or replace function public.atlas_memory_forget(p_memory_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  delete from public.atlas_memories where id = p_memory_id and user_id = uid;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

create or replace function public.atlas_memory_clear_all()
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  delete from public.atlas_memories where user_id = uid;
  get diagnostics n = row_count;
  -- In-flight captures from before this moment are now stale.
  insert into public.atlas_memory_settings(user_id, generation) values (uid, 1)
    on conflict (user_id) do update set generation = public.atlas_memory_settings.generation + 1;
  return n;
end;
$$;

create or replace function public.atlas_memory_dismiss_suggestion(p_memory_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  update public.atlas_memories set suggestion_dismissed_at = now() where id = p_memory_id and user_id = uid;
end;
$$;

create or replace function public.atlas_memory_pause_conversation(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.conversations c where c.id = p_conversation_id and c.user_id = uid) then
    raise exception 'Conversation not found';
  end if;
  insert into public.atlas_memory_conversation_optouts(user_id, conversation_id)
    values (uid, p_conversation_id) on conflict do nothing;
end;
$$;

-- Links a memory to the record a CONFIRMED action just created (called from
-- atlas_apply_plan_action, which runs as the user). The record must be the
-- caller's own, the memory the caller's own active one, and a memory is linked
-- at most once: a second attempt raises, which rolls the new record back too.
create or replace function public.atlas_memory_link_record(p_memory_id uuid, p_kind text, p_record_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.atlas_memories%rowtype;
  owned boolean;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_kind not in ('goal', 'planned_cashflow') then raise exception 'Invalid record kind'; end if;
  select * into m from public.atlas_memories where id = p_memory_id and user_id = uid and status = 'active' for update;
  if not found then raise exception 'Memory not found'; end if;
  if m.linked_record_id is not null then raise exception 'Already recorded'; end if;
  if p_kind = 'goal' then
    select exists (select 1 from public.goals g where g.id = p_record_id and g.user_id = uid) into owned;
  else
    select exists (select 1 from public.planned_cashflows c where c.id = p_record_id and c.user_id = uid) into owned;
  end if;
  if not owned then raise exception 'Record not found'; end if;
  update public.atlas_memories set linked_record_kind = p_kind, linked_record_id = p_record_id where id = m.id;
end;
$$;

-- What a confirmed card should do about its memory: 'linkable' (the caller's own active, unlinked
-- memory; the row is locked until the transaction ends), 'linked' (already recorded) or 'missing'
-- (forgotten, resolved, or not the caller's). SECURITY DEFINER because the caller may not lock
-- rows of a table it can only SELECT.
create or replace function public.atlas_memory_link_state(p_memory_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.atlas_memories%rowtype;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  select * into m from public.atlas_memories where id = p_memory_id and user_id = uid and status = 'active' for update;
  if not found then return 'missing'; end if;
  if m.linked_record_id is not null then return 'linked'; end if;
  return 'linkable';
end;
$$;

-- Service-only bookkeeping: an unlinked memory that exactly matches a record the user already has
-- (label, amount and date) is linked to it, so the next suggestion is not a duplicate. The record is
-- never touched. Returns whether a link was made.
create or replace function public.atlas_memory_auto_link(p_user_id uuid, p_memory_id uuid, p_kind text, p_record_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare owned boolean;
begin
  if p_user_id is null or p_kind not in ('goal', 'planned_cashflow') then return false; end if;
  if p_kind = 'goal' then
    select exists (select 1 from public.goals g where g.id = p_record_id and g.user_id = p_user_id) into owned;
  else
    select exists (select 1 from public.planned_cashflows c where c.id = p_record_id and c.user_id = p_user_id) into owned;
  end if;
  if not owned then return false; end if;
  update public.atlas_memories set linked_record_kind = p_kind, linked_record_id = p_record_id
    where id = p_memory_id and user_id = p_user_id and status = 'active' and linked_record_id is null;
  return found;
end;
$$;

-- ── 6. Function grants ─────────────────────────────────────────────────────

revoke all on function public._atlas_memory_dedupe_key(text, text) from public, anon, authenticated;
revoke all on function public._atlas_memory_strip(jsonb) from public, anon, authenticated;
revoke all on function public._atlas_memory_hydrate(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._atlas_memory_apply_ops(uuid, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public._atlas_memory_is_sensitive(text) from public, anon, authenticated;
revoke all on function public.atlas_memory_apply_turn(uuid, text, int, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.atlas_memory_auto_link(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.atlas_memory_auto_link(uuid, uuid, text, uuid) to service_role;
grant execute on function public.atlas_memory_apply_turn(uuid, text, int, uuid, jsonb) to service_role;

revoke all on function public.atlas_memory_set_enabled(boolean) from public, anon;
revoke all on function public.atlas_memory_dismiss_offer() from public, anon;
revoke all on function public.atlas_memory_save_from_offer(text, jsonb, uuid) from public, anon;
revoke all on function public.atlas_memory_forget(uuid) from public, anon;
revoke all on function public.atlas_memory_clear_all() from public, anon;
revoke all on function public.atlas_memory_dismiss_suggestion(uuid) from public, anon;
revoke all on function public.atlas_memory_pause_conversation(uuid) from public, anon;
revoke all on function public.atlas_memory_link_record(uuid, text, uuid) from public, anon;
revoke all on function public.atlas_memory_link_state(uuid) from public, anon;
grant execute on function public.atlas_memory_set_enabled(boolean) to authenticated;
grant execute on function public.atlas_memory_dismiss_offer() to authenticated;
grant execute on function public.atlas_memory_save_from_offer(text, jsonb, uuid) to authenticated;
grant execute on function public.atlas_memory_forget(uuid) to authenticated;
grant execute on function public.atlas_memory_clear_all() to authenticated;
grant execute on function public.atlas_memory_dismiss_suggestion(uuid) to authenticated;
grant execute on function public.atlas_memory_pause_conversation(uuid) to authenticated;
grant execute on function public.atlas_memory_link_record(uuid, text, uuid) to authenticated;
grant execute on function public.atlas_memory_link_state(uuid) to authenticated;

comment on table public.atlas_memories is 'Things the user told Atlas. Not records: Stash balances, goals and bills stay authoritative.';
notify pgrst, 'reload schema';
