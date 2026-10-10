-- ═══════════════════════════════════════════════════════════════════════════
-- Atlas persistent memory V2
-- 2026-10-10
--
-- STAGED, NOT APPLIED. Apply BY NAME (atlas_memory_v2) through the MCP
-- apply_migration, never `supabase db push` (221 local migrations have no
-- remote row). Deploy order: this migration, then gemini-proxy, then the app
-- OTA (docs/atlas-memory/DESIGN-V2.md). It needs 20261008160000_atlas_memory
-- and 20261008160100_atlas_plan_action_memory to be live first.
--
-- What V2 is: the same private Atlas text-chat memory as V1, but a memory can
-- now say HOW SURE the user was ("thinking of a console" is not a commitment),
-- under what CONDITION, for what stated REASON, with which AMOUNT meaning and
-- TIME meaning (a month is not a day), WHICH occurrence of an entity it is (two
-- tuition instalments), WHAT happened to it (paid / fulfilled / cancelled /
-- retracted), and WHERE the user said it (content-free evidence references).
-- Memory still never changes a balance, safe-to-spend, goal, bill or any other
-- record: nothing here touches any table except the four atlas_memory* ones.
--
-- Design invariants (V1's all still hold):
--   • Additive only. Every new column is nullable or defaulted, V1 rows keep
--     schema_version 1 and NO fabricated strength/provenance (asserted_at stays
--     null: unknown). The V1 functions keep working; a BEFORE trigger fills
--     entity_key for their inserts and keeps the V2 time columns in step when a
--     V1 writer changes a V2 row's due_* mirror.
--   • atlas_memory_apply_turn_v2 is called by gemini-proxy ONLY (service_role),
--     with the user id taken from the verified JWT. Every field is re-validated
--     here; an invalid or sensitive op is SKIPPED (counted), never a raised
--     error that would roll back the other ops of the turn.
--   • context_floor_at: set when memory is turned on/off, when ONE memory is
--     forgotten and when all are cleared. Evidence older than the floor is
--     dropped and a turn that STARTED before it is rejected 'stale', so old
--     visible chat history can never resurrect a forgotten memory. A NEW
--     explicit statement after the floor can.
--   • Receipts keep ids, revisions, kinds and outcomes, never memory text.
--   • No raise message in this file echoes any memory text or JSON.
--   • The 200-active cap is unchanged and nothing is ever auto-deleted.
--
-- Rollback (the new columns are additive and may stay; nothing else depends on
-- these objects until the app ships):
--   drop function if exists public.atlas_memory_suppress_callbacks(uuid, boolean);
--   drop function if exists public.atlas_memory_save_from_offer_v2(text, jsonb, uuid);
--   drop function if exists public.atlas_memory_apply_turn_v2(uuid, text, int, uuid, jsonb, timestamptz);
--   drop function if exists public._atlas_memory_v2_save(uuid, uuid, text, jsonb, jsonb);
--   drop function if exists public._atlas_memory_v2_check_fields(jsonb);
--   drop function if exists public._atlas_memory_v2_merge_evidence(jsonb, jsonb);
--   drop function if exists public._atlas_memory_v2_evidence(jsonb, timestamptz);
--   drop function if exists public._atlas_memory_v2_str_ok(jsonb, text, int, int);
--   drop function if exists public._atlas_memory_try_timestamptz(text);
--   drop function if exists public._atlas_memory_try_uuid(text);
--   drop function if exists public._atlas_memory_try_date(text);
--   drop trigger if exists trg_atlas_memories_v2_guard on public.atlas_memories;
--   drop function if exists public._atlas_memory_v2_row_guard();
--   drop function if exists public._atlas_memory_entity_key(text);
--   -- then restore atlas_memory_set_enabled, atlas_memory_forget and
--   -- atlas_memory_clear_all from 20261008160000_atlas_memory.sql (section 5),
--   -- and (only if no V2 rows exist) re-add the V1 kind check:
--   --   alter table public.atlas_memories drop constraint atlas_memories_kind_check;
--   --   alter table public.atlas_memories add constraint atlas_memories_kind_check check
--   --     (kind in ('commitment', 'saving_intention', 'circumstance', 'preference'));
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Pure helpers ────────────────────────────────────────────────────────

-- The normalised topic of a memory: the same normalisation the dedupe key uses
-- (punctuation and runs of spaces collapse), with a fallback so a subject made
-- only of punctuation still has a key.
create or replace function public._atlas_memory_entity_key(p_text text)
returns text language sql immutable set search_path = public as $$
  select coalesce(
    nullif(lower(btrim(regexp_replace(coalesce(p_text, ''), '[[:space:][:punct:]]+', ' ', 'g'))), ''),
    nullif(lower(btrim(coalesce(p_text, ''))), ''),
    'unknown')
$$;

create or replace function public._atlas_memory_try_date(p text)
returns date language plpgsql immutable set search_path = public as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then
  return null;
end;
$$;

create or replace function public._atlas_memory_try_uuid(p text)
returns uuid language plpgsql immutable set search_path = public as $$
begin
  if p is null or p !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- Only an ISO timestamp with an explicit zone parses; anything else is null.
create or replace function public._atlas_memory_try_timestamptz(p text)
returns timestamptz language plpgsql stable set search_path = public as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)$' then return null; end if;
  return p::timestamptz;
exception when others then
  return null;
end;
$$;

-- A key that is a JSON string whose trimmed length is within [lo, hi]. Absent or JSON null = true (optional).
create or replace function public._atlas_memory_v2_str_ok(p jsonb, k text, lo int, hi int)
returns boolean language sql immutable set search_path = public as $$
  select case
    when p->k is null or jsonb_typeof(p->k) = 'null' then true
    else jsonb_typeof(p->k) = 'string' and char_length(btrim(p->>k)) between lo and hi
  end
$$;

-- ── 2. atlas_memories: new columns ─────────────────────────────────────────

alter table public.atlas_memories
  add column if not exists schema_version smallint not null default 1,
  add column if not exists entity_key text,
  add column if not exists aliases text[] not null default '{}',
  add column if not exists occurrence_key text,
  add column if not exists intent_strength text,
  add column if not exists condition_text text,
  add column if not exists reason_text text,
  add column if not exists amount_basis text,
  add column if not exists time_precision text,
  add column if not exists window_start date,
  add column if not exists window_end date,
  add column if not exists time_anchor_date date,
  add column if not exists time_zone text,
  add column if not exists outcome text,
  add column if not exists asserted_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists review_after date,
  add column if not exists evidence jsonb not null default '[]'::jsonb,
  add column if not exists reason_codes text[] not null default '{}',
  add column if not exists callback_suppressed_at timestamptz,
  add column if not exists last_callback_at timestamptz;

-- Backfill entity_key from the V1 subject. The updated_at trigger is switched
-- off so the backfill does not reorder every user's memories by "last changed".
alter table public.atlas_memories disable trigger trg_atlas_memories_set_updated_at;
update public.atlas_memories set entity_key = left(public._atlas_memory_entity_key(subject), 60) where entity_key is null;
alter table public.atlas_memories enable trigger trg_atlas_memories_set_updated_at;
alter table public.atlas_memories alter column entity_key set not null;

-- The kind check: whatever Postgres named the V1 one, replace it.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.atlas_memories'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%kind%' and pg_get_constraintdef(oid) ilike '%saving_intention%'
      and pg_get_constraintdef(oid) not ilike '%linked_record_kind%'
  loop
    execute format('alter table public.atlas_memories drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.atlas_memories drop constraint if exists atlas_memories_kind_check;
alter table public.atlas_memories add constraint atlas_memories_kind_check
  check (kind in ('commitment', 'saving_intention', 'intention', 'circumstance', 'preference', 'pattern'));

alter table public.atlas_memories drop constraint if exists atlas_memories_v2_schema_version;
alter table public.atlas_memories add constraint atlas_memories_v2_schema_version check (schema_version in (1, 2));
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_entity_key;
alter table public.atlas_memories add constraint atlas_memories_v2_entity_key check (char_length(entity_key) between 1 and 60);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_aliases;
alter table public.atlas_memories add constraint atlas_memories_v2_aliases check (cardinality(aliases) <= 8);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_occurrence_key;
alter table public.atlas_memories add constraint atlas_memories_v2_occurrence_key check (char_length(occurrence_key) between 1 and 40);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_intent_strength;
alter table public.atlas_memories add constraint atlas_memories_v2_intent_strength
  check (intent_strength in ('considering', 'planning', 'committed'));
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_condition_text;
alter table public.atlas_memories add constraint atlas_memories_v2_condition_text check (char_length(condition_text) between 3 and 120);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_reason_text;
alter table public.atlas_memories add constraint atlas_memories_v2_reason_text check (char_length(reason_text) between 3 and 160);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_amount_basis;
alter table public.atlas_memories add constraint atlas_memories_v2_amount_basis check (amount_basis in ('stated', 'approximate', 'budget'));
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_time_precision;
alter table public.atlas_memories add constraint atlas_memories_v2_time_precision
  check (time_precision in ('exact', 'month', 'interval', 'approximate', 'none'));
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_window_order;
alter table public.atlas_memories add constraint atlas_memories_v2_window_order
  check (window_start is null or window_end is null or window_end >= window_start);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_time_zone;
alter table public.atlas_memories add constraint atlas_memories_v2_time_zone check (char_length(time_zone) <= 64);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_outcome;
alter table public.atlas_memories add constraint atlas_memories_v2_outcome
  check (outcome in ('paid', 'fulfilled', 'cancelled', 'retracted'));
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_outcome_resolved;
alter table public.atlas_memories add constraint atlas_memories_v2_outcome_resolved
  check (outcome is null or status = 'resolved');
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_evidence;
alter table public.atlas_memories add constraint atlas_memories_v2_evidence
  check (jsonb_typeof(evidence) = 'array' and jsonb_array_length(evidence) <= 8);
alter table public.atlas_memories drop constraint if exists atlas_memories_v2_reason_codes;
alter table public.atlas_memories add constraint atlas_memories_v2_reason_codes check (cardinality(reason_codes) <= 4);

-- ── 3. atlas_memory_settings: the context floor ────────────────────────────

alter table public.atlas_memory_settings
  add column if not exists context_floor_at timestamptz,
  add column if not exists enabled_at timestamptz;

-- ── 4. Row guard for V1 writers ────────────────────────────────────────────
-- (a) A V1 insert knows nothing of entity_key: derive it from the subject.
-- (b) A V1 writer that changes the due_* mirror of a row that already has V2
--     time columns would leave the two disagreeing (a "month" window next to an
--     "exact" date). The V2 functions mark their own writes with the
--     transaction-local setting atlas.v2_write; anything else re-derives the V2
--     columns from the mirror and drops the now-meaningless window.
create or replace function public._atlas_memory_v2_row_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.entity_key is null then
      new.entity_key := left(public._atlas_memory_entity_key(new.subject), 60);
    end if;
    return new;
  end if;
  if coalesce(current_setting('atlas.v2_write', true), '') <> 'on'
     and old.time_precision is not null
     and (new.due_precision, new.due_date, new.due_text) is distinct from (old.due_precision, old.due_date, old.due_text) then
    new.time_precision := new.due_precision;
    new.window_start := null;
    new.window_end := null;
    new.time_anchor_date := null;
    new.time_zone := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_atlas_memories_v2_guard on public.atlas_memories;
create trigger trg_atlas_memories_v2_guard before insert or update on public.atlas_memories
  for each row execute function public._atlas_memory_v2_row_guard();

-- ── 5. Evidence and field validation (internal) ────────────────────────────

-- Keeps only well-formed, in-window evidence entries (source turn|message, ref
-- 1..80, `at` not before the context floor and not in the future), dedupes by
-- ref, caps at 8, and re-serialises `at` in one fixed UTC format.
create or replace function public._atlas_memory_v2_evidence(p_evidence jsonb, p_floor timestamptz)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  e jsonb;
  r text;
  t timestamptz;
  out jsonb := '[]'::jsonb;
  seen text[] := '{}';
begin
  if p_evidence is null or jsonb_typeof(p_evidence) <> 'array' then return out; end if;
  for e in select value from jsonb_array_elements(p_evidence) loop
    if jsonb_typeof(e) <> 'object' then continue; end if;
    if jsonb_typeof(e->'source') is distinct from 'string' or (e->>'source') not in ('turn', 'message') then continue; end if;
    if jsonb_typeof(e->'ref') is distinct from 'string' or char_length(e->>'ref') not between 1 and 80 then continue; end if;
    if jsonb_typeof(e->'at') is distinct from 'string' then continue; end if;
    r := e->>'ref';
    t := public._atlas_memory_try_timestamptz(e->>'at');
    if t is null or t < coalesce(p_floor, '-infinity'::timestamptz) or t > now() + interval '1 minute' then continue; end if;
    if r = any(seen) then continue; end if;
    seen := seen || r;
    out := out || jsonb_build_array(jsonb_build_object('source', e->>'source', 'ref', r,
      'at', to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
    if jsonb_array_length(out) >= 8 then exit; end if;
  end loop;
  return out;
end;
$$;

-- existing ++ new, one entry per ref (the newest), the newest 8, oldest first.
create or replace function public._atlas_memory_v2_merge_evidence(p_old jsonb, p_new jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(z.e order by z.e->>'at', z.ord), '[]'::jsonb)
  from (
    select y.e, y.ord from (
      select x.e, x.ord,
        row_number() over (partition by x.e->>'ref' order by x.e->>'at' desc, x.ord desc) rn
      from jsonb_array_elements(
        (case when jsonb_typeof(p_old) = 'array' then p_old else '[]'::jsonb end)
        || (case when jsonb_typeof(p_new) = 'array' then p_new else '[]'::jsonb end)
      ) with ordinality as x(e, ord)
    ) y
    where y.rn = 1
    order by y.e->>'at' desc, y.ord desc
    limit 8
  ) z
$$;

-- True when every PRESENT field of a save/update-set object is well formed and
-- none of its text is sensitive. Absent or JSON-null keys are not checked here
-- (callers check what is required). Shapes follow SaveOpV2 in
-- supabase/functions/_shared/atlasMemoryV2Types.ts.
create or replace function public._atlas_memory_v2_check_fields(p jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare
  t jsonb;
  a jsonb;
  prec text;
  d_exact date;
  w_start date;
  w_end date;
  all_text text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  if not (public._atlas_memory_v2_str_ok(p, 'fact', 3, 200)
      and public._atlas_memory_v2_str_ok(p, 'subject', 1, 60)
      and public._atlas_memory_v2_str_ok(p, 'entity_key', 1, 60)
      and public._atlas_memory_v2_str_ok(p, 'occurrence_key', 1, 40)
      and public._atlas_memory_v2_str_ok(p, 'condition_text', 3, 120)
      and public._atlas_memory_v2_str_ok(p, 'reason_text', 3, 160)) then
    return false;
  end if;
  if p->>'kind' is not null and (p->>'kind') not in ('commitment', 'saving_intention', 'intention', 'circumstance', 'preference', 'pattern') then return false; end if;
  if p->>'intent_strength' is not null and (p->>'intent_strength') not in ('considering', 'planning', 'committed') then return false; end if;
  if p->>'amount_basis' is not null and (p->>'amount_basis') not in ('stated', 'approximate', 'budget') then return false; end if;
  if p->>'recurrence' is not null and (p->>'recurrence') not in ('one_off', 'weekly', 'monthly', 'yearly') then return false; end if;
  if p->>'certainty' is not null and (p->>'certainty') not in ('stated', 'tentative') then return false; end if;
  if p->>'currency_code' is not null and (p->>'currency_code') !~ '^[A-Z]{3}$' then return false; end if;
  if p->>'amount' is not null and ((p->>'amount') !~ '^\d{1,9}(\.\d{1,4})?$' or (p->>'amount')::numeric not between 0.0001 and 100000000) then return false; end if;
  if p->>'review_after' is not null and public._atlas_memory_try_date(p->>'review_after') is null then return false; end if;

  a := p->'aliases';
  if a is not null and jsonb_typeof(a) <> 'null' then
    if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 8 then return false; end if;
    if exists (select 1 from jsonb_array_elements(a) e
        where jsonb_typeof(e) <> 'string' or char_length(btrim(e #>> '{}')) not between 2 and 30) then
      return false;
    end if;
  end if;

  t := p->'time';
  if t is not null and jsonb_typeof(t) <> 'null' then
    if jsonb_typeof(t) <> 'object' then return false; end if;
    prec := coalesce(t->>'precision', 'none');
    if prec not in ('exact', 'month', 'interval', 'approximate', 'none') then return false; end if;
    if not (public._atlas_memory_v2_str_ok(t, 'text', 1, 40) and public._atlas_memory_v2_str_ok(t, 'time_zone', 1, 64)) then return false; end if;
    if t->>'due_date' is not null then
      d_exact := public._atlas_memory_try_date(t->>'due_date');
      if d_exact is null then return false; end if;
    end if;
    if t->>'window_start' is not null then
      w_start := public._atlas_memory_try_date(t->>'window_start');
      if w_start is null then return false; end if;
    end if;
    if t->>'window_end' is not null then
      w_end := public._atlas_memory_try_date(t->>'window_end');
      if w_end is null then return false; end if;
    end if;
    if t->>'anchor_date' is not null and public._atlas_memory_try_date(t->>'anchor_date') is null then return false; end if;
    if prec = 'exact' and d_exact is null then return false; end if;
    if w_start is not null and w_end is not null and w_end < w_start then return false; end if;
  end if;

  -- Nothing sensitive in any text the memory would hold.
  all_text := concat_ws(' ', p->>'fact', p->>'subject', p->>'entity_key', p->>'occurrence_key',
    p->>'condition_text', p->>'reason_text', t->>'text');
  if public._atlas_memory_is_sensitive(all_text) then return false; end if;
  if a is not null and jsonb_typeof(a) = 'array' and exists (
      select 1 from jsonb_array_elements_text(a) e where public._atlas_memory_is_sensitive(e)) then
    return false;
  end if;
  return true;
end;
$$;

-- ── 6. The shared save path (apply_turn_v2 and save_from_offer_v2) ─────────
-- One insert/patch implementation so the two entry points cannot drift. The
-- caller holds the settings-row lock and has already validated p_op with
-- _atlas_memory_v2_check_fields and filtered p_evidence. Returns
--   {"action": "saved"|"updated"|"full", "ref": {id, fact, revision, kind, outcome}}.
create or replace function public._atlas_memory_v2_save(
  p_user_id uuid, p_conversation_id uuid, p_turn_ref text, p_op jsonb, p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_kind text := p_op->>'kind';
  v_entity text := left(public._atlas_memory_entity_key(p_op->>'entity_key'), 60);
  v_occ text := nullif(btrim(p_op->>'occurrence_key'), '');
  v_key text;
  t jsonb := case when jsonb_typeof(p_op->'time') = 'object' then p_op->'time' else null end;
  v_prec text := coalesce(t->>'precision', 'none');
  v_has_time boolean := t is not null and coalesce(t->>'precision', 'none') <> 'none';
  v_mirror text;
  v_due_date date;
  v_w_start date;
  v_w_end date;
  v_aliases text[];
  v_codes text[];
  v_amount numeric := (p_op->>'amount')::numeric;
  v_strength text;
  v_cond text;
  v_certainty text;
  existing public.atlas_memories%rowtype;
  new_row public.atlas_memories%rowtype;
  active_count int;
begin
  perform set_config('atlas.v2_write', 'on', true);
  v_key := public._atlas_memory_dedupe_key(v_kind, v_entity || coalesce('#' || v_occ, ''));
  v_mirror := case v_prec when 'interval' then 'approximate' else v_prec end;
  v_due_date := case when v_prec = 'exact' then public._atlas_memory_try_date(t->>'due_date') else null end;
  v_w_start := case when v_prec = 'exact' then null else public._atlas_memory_try_date(t->>'window_start') end;
  v_w_end := case when v_prec = 'exact' then null else public._atlas_memory_try_date(t->>'window_end') end;
  select coalesce(array_agg(a order by first_ord), '{}'::text[]) into v_aliases from (
    select lower(btrim(value)) a, min(ordinality) first_ord
    from jsonb_array_elements_text(case when jsonb_typeof(p_op->'aliases') = 'array' then p_op->'aliases' else '[]'::jsonb end)
      with ordinality group by 1) s;
  v_aliases := v_aliases[1:8];
  select coalesce(array_agg(c order by first_ord), '{}'::text[]) into v_codes from (
    select value c, min(ordinality) first_ord
    from jsonb_array_elements_text(case when jsonb_typeof(p_op->'reason_codes') = 'array' then p_op->'reason_codes' else '[]'::jsonb end)
      with ordinality where value ~ '^[a-z_]{2,40}$' group by 1) s;
  v_codes := v_codes[1:4];

  select * into existing from public.atlas_memories
    where user_id = p_user_id and dedupe_key = v_key and status = 'active' for update;
  if found then
    -- The same entity (and occurrence) again = a correction or restatement. A
    -- field the user did not restate keeps its value; identity fields never move.
    v_strength := coalesce(p_op->>'intent_strength', existing.intent_strength);
    v_cond := coalesce(nullif(btrim(p_op->>'condition_text'), ''), existing.condition_text);
    v_certainty := case
      when v_strength = 'considering' or v_cond is not null then 'tentative'
      when p_op->>'certainty' is not null then p_op->>'certainty'
      when existing.intent_strength = 'considering' or existing.condition_text is not null then 'stated'
      else existing.certainty end;
    update public.atlas_memories set
      fact = coalesce(nullif(btrim(p_op->>'fact'), ''), fact),
      aliases = (select coalesce(array_agg(a order by ord), '{}'::text[]) from (
        select a, min(ord) ord from unnest(existing.aliases || v_aliases) with ordinality u(a, ord) group by a order by min(ord) limit 8) q),
      intent_strength = v_strength,
      condition_text = v_cond,
      reason_text = coalesce(nullif(btrim(p_op->>'reason_text'), ''), reason_text),
      amount = coalesce(v_amount, amount),
      currency_code = coalesce(p_op->>'currency_code', currency_code),
      amount_basis = coalesce(p_op->>'amount_basis', amount_basis),
      time_precision = case when v_has_time then v_prec else time_precision end,
      due_precision = case when v_has_time then v_mirror else due_precision end,
      due_date = case when v_has_time then v_due_date else due_date end,
      due_text = case when v_has_time then nullif(btrim(t->>'text'), '') else due_text end,
      window_start = case when v_has_time then v_w_start else window_start end,
      window_end = case when v_has_time then v_w_end else window_end end,
      time_anchor_date = case when v_has_time then public._atlas_memory_try_date(t->>'anchor_date') else time_anchor_date end,
      time_zone = case when v_has_time then nullif(btrim(t->>'time_zone'), '') else time_zone end,
      recurrence = coalesce(p_op->>'recurrence', recurrence),
      certainty = v_certainty,
      review_after = coalesce(public._atlas_memory_try_date(p_op->>'review_after'), review_after),
      evidence = public._atlas_memory_v2_merge_evidence(evidence, p_evidence),
      reason_codes = case when cardinality(v_codes) > 0 then v_codes else reason_codes end,
      confirmed_at = now(),
      schema_version = 2,
      revision = revision + 1,
      source_conversation_id = coalesce(p_conversation_id, source_conversation_id),
      source_turn_ref = p_turn_ref
    where id = existing.id returning * into new_row;
    return jsonb_build_object('action', 'updated', 'ref', jsonb_build_object(
      'id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision, 'kind', new_row.kind, 'outcome', new_row.outcome));
  end if;

  select count(*) into active_count from public.atlas_memories where user_id = p_user_id and status = 'active';
  if active_count >= 200 then
    return jsonb_build_object('action', 'full');
  end if;
  v_strength := p_op->>'intent_strength';
  v_cond := nullif(btrim(p_op->>'condition_text'), '');
  v_certainty := case when v_strength = 'considering' or v_cond is not null then 'tentative'
    else coalesce(p_op->>'certainty', 'stated') end;
  insert into public.atlas_memories(user_id, schema_version, kind, fact, subject, dedupe_key, entity_key, aliases, occurrence_key,
      intent_strength, condition_text, reason_text, amount, currency_code, amount_basis,
      due_date, due_text, due_precision, time_precision, window_start, window_end, time_anchor_date, time_zone,
      recurrence, certainty, review_after, evidence, reason_codes, asserted_at, source_conversation_id, source_turn_ref)
    values (p_user_id, 2, v_kind, btrim(p_op->>'fact'), btrim(p_op->>'subject'), v_key, v_entity, v_aliases, v_occ,
      v_strength, v_cond, nullif(btrim(p_op->>'reason_text'), ''), v_amount, p_op->>'currency_code', p_op->>'amount_basis',
      v_due_date, nullif(btrim(t->>'text'), ''), v_mirror, v_prec, v_w_start, v_w_end,
      public._atlas_memory_try_date(t->>'anchor_date'), nullif(btrim(t->>'time_zone'), ''),
      p_op->>'recurrence', v_certainty, public._atlas_memory_try_date(p_op->>'review_after'), p_evidence, v_codes, now(),
      p_conversation_id, p_turn_ref)
    returning * into new_row;
  return jsonb_build_object('action', 'saved', 'ref', jsonb_build_object(
    'id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision, 'kind', new_row.kind, 'outcome', new_row.outcome));
end;
$$;

-- ── 7. Service-only: capture for one chat turn (gemini-proxy) ──────────────

create or replace function public.atlas_memory_apply_turn_v2(
  p_user_id uuid, p_turn_ref text, p_generation int, p_conversation_id uuid, p_ops jsonb, p_turn_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.atlas_memory_settings%rowtype;
  receipt jsonb;
  conv uuid := p_conversation_id;
  res jsonb;
  reject text;
  was_paused boolean := false;
  op jsonb;
  op_kind text;
  ev jsonb;
  step jsonb;
  existing public.atlas_memories%rowtype;
  new_row public.atlas_memories%rowtype;
  v_id uuid;
  v_rev int;
  f jsonb;
  clr text[];
  v_reaffirm boolean;
  v_kind text;
  v_occ text;
  v_key text;
  t jsonb;
  v_has_time boolean;
  v_prec text;
  v_strength text;
  v_cond text;
  v_certainty text;
  v_codes text[];
  v_bad boolean;
  res_saved jsonb := '[]'::jsonb;
  res_updated jsonb := '[]'::jsonb;
  res_resolved jsonb := '[]'::jsonb;
  res_conflicts jsonb := '[]'::jsonb;
  res_suppressed jsonb := '[]'::jsonb;
  res_skipped int := 0;
  res_paused boolean := false;
  res_full boolean := false;
  content_ops int;
begin
  if p_user_id is null then raise exception 'User required'; end if;
  if p_turn_ref is null or char_length(p_turn_ref) not between 8 and 80 then raise exception 'Invalid turn reference'; end if;
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 6 then raise exception 'Invalid operations'; end if;
  select count(*) into content_ops from jsonb_array_elements(p_ops) e where e->>'op' is distinct from 'note_callback';
  if content_ops > 5 then raise exception 'Invalid operations'; end if;
  if p_turn_started_at is null then raise exception 'Turn start required'; end if;
  perform set_config('atlas.v2_write', 'on', true);
  -- Serialise this user's captures (and any enable/disable/forget) on the settings row.
  insert into public.atlas_memory_settings(user_id) values (p_user_id) on conflict (user_id) do nothing;
  select * into s from public.atlas_memory_settings where user_id = p_user_id for update;
  select result into receipt from public.atlas_memory_turns where user_id = p_user_id and turn_ref = p_turn_ref;
  if found then
    return public._atlas_memory_hydrate(p_user_id, receipt) || jsonb_build_object('replayed', true);
  end if;
  -- A conversation that is not this user's is treated as no conversation.
  if conv is not null and not exists (select 1 from public.conversations c2 where c2.id = conv and c2.user_id = p_user_id) then
    conv := null;
  end if;
  if s.enabled is distinct from true then
    reject := 'disabled';
  elsif s.generation <> p_generation or s.context_floor_at > p_turn_started_at then
    reject := 'stale';
  end if;

  if reject is not null then
    res := jsonb_build_object('saved', res_saved, 'updated', res_updated, 'resolved', res_resolved,
      'conflicts', res_conflicts, 'suppressed', res_suppressed, 'skipped', 0, 'paused', false, 'full', false,
      'rejected', reject);
    insert into public.atlas_memory_turns(user_id, turn_ref, generation, result)
      values (p_user_id, p_turn_ref, p_generation, public._atlas_memory_strip(res));
    return res;
  end if;

  -- A paused conversation blocks CAPTURE only: saves and a second pause are
  -- dropped, while updates, resolves and suppressions of existing memories apply.
  if conv is not null and exists (
      select 1 from public.atlas_memory_conversation_optouts o where o.user_id = p_user_id and o.conversation_id = conv) then
    p_ops := coalesce((select jsonb_agg(e) from jsonb_array_elements(p_ops) e
      where e->>'op' is distinct from 'save' and e->>'op' is distinct from 'pause_conversation'), '[]'::jsonb);
    was_paused := true;
  end if;

  for op in select value from jsonb_array_elements(p_ops) loop
    op_kind := case when jsonb_typeof(op) = 'object' then op->>'op' else null end;

    if op_kind = 'save' then
      ev := public._atlas_memory_v2_evidence(op->'evidence', s.context_floor_at);
      if jsonb_array_length(ev) = 0
         or coalesce(op->>'kind', '') = '' or op->>'fact' is null or op->>'subject' is null or op->>'entity_key' is null
         or not public._atlas_memory_v2_check_fields(op) then
        res_skipped := res_skipped + 1;
      else
        step := public._atlas_memory_v2_save(p_user_id, conv, p_turn_ref, op, ev);
        if step->>'action' = 'saved' then res_saved := res_saved || jsonb_build_array(step->'ref');
        elsif step->>'action' = 'updated' then res_updated := res_updated || jsonb_build_array(step->'ref');
        else res_full := true; end if;
      end if;

    elsif op_kind = 'update' then
      v_id := public._atlas_memory_try_uuid(op->>'memory_id');
      v_rev := case when op->>'expected_revision' ~ '^\d{1,9}$' then (op->>'expected_revision')::int else null end;
      ev := public._atlas_memory_v2_evidence(op->'evidence', s.context_floor_at);
      f := case when op->'set' is null or jsonb_typeof(op->'set') = 'null' then '{}'::jsonb else op->'set' end;
      v_bad := v_id is null or v_rev is null or jsonb_array_length(ev) = 0
        or jsonb_typeof(f) <> 'object' or not public._atlas_memory_v2_check_fields(f)
        or (op->'clear' is not null and jsonb_typeof(op->'clear') not in ('array', 'null'));
      clr := '{}';
      if not v_bad and jsonb_typeof(op->'clear') = 'array' then
        if exists (select 1 from jsonb_array_elements(op->'clear') e
            where jsonb_typeof(e) <> 'string' or (e #>> '{}') not in ('amount', 'time', 'condition_text', 'reason_text', 'recurrence')) then
          v_bad := true;
        else
          select coalesce(array_agg(distinct e #>> '{}'), '{}') into clr from jsonb_array_elements(op->'clear') e;
        end if;
      end if;
      -- Setting a field and clearing it in one op is ambiguous: do neither.
      if not v_bad and (
          ('amount' = any(clr) and (f->>'amount' is not null or f->>'currency_code' is not null or f->>'amount_basis' is not null))
          or ('time' = any(clr) and f->'time' is not null and jsonb_typeof(f->'time') <> 'null')
          or ('condition_text' = any(clr) and f->>'condition_text' is not null)
          or ('reason_text' = any(clr) and f->>'reason_text' is not null)
          or ('recurrence' = any(clr) and f->>'recurrence' is not null)) then
        v_bad := true;
      end if;
      if v_bad then
        res_skipped := res_skipped + 1;
      else
        select * into existing from public.atlas_memories
          where id = v_id and user_id = p_user_id and status = 'active' for update;
        if not found or existing.revision is distinct from v_rev then
          res_conflicts := res_conflicts || jsonb_build_array(v_id::text);
        else
          v_kind := coalesce(f->>'kind', existing.kind);
          v_occ := coalesce(nullif(btrim(f->>'occurrence_key'), ''), existing.occurrence_key);
          v_key := existing.dedupe_key;
          if v_kind is distinct from existing.kind or v_occ is distinct from existing.occurrence_key then
            v_key := public._atlas_memory_dedupe_key(v_kind, existing.entity_key || coalesce('#' || v_occ, ''));
          end if;
          if v_key <> existing.dedupe_key and exists (
              select 1 from public.atlas_memories m
              where m.user_id = p_user_id and m.status = 'active' and m.dedupe_key = v_key and m.id <> existing.id) then
            res_conflicts := res_conflicts || jsonb_build_array(v_id::text);
          else
            t := case when jsonb_typeof(f->'time') = 'object' then f->'time' else null end;
            v_has_time := t is not null;
            v_prec := coalesce(t->>'precision', 'none');
            v_strength := coalesce(f->>'intent_strength', existing.intent_strength);
            v_cond := case when 'condition_text' = any(clr) then null
              else coalesce(nullif(btrim(f->>'condition_text'), ''), existing.condition_text) end;
            v_certainty := case
              when v_strength = 'considering' or v_cond is not null then 'tentative'
              when f->>'certainty' is not null then f->>'certainty'
              when existing.intent_strength = 'considering' or existing.condition_text is not null then 'stated'
              else existing.certainty end;
            select coalesce(array_agg(x order by o), '{}'::text[]) into v_codes from (
              select value x, min(ordinality) o
              from jsonb_array_elements_text(case when jsonb_typeof(op->'reason_codes') = 'array' then op->'reason_codes' else '[]'::jsonb end)
                with ordinality where value ~ '^[a-z_]{2,40}$' group by 1) q;
            v_codes := v_codes[1:4];
            v_reaffirm := coalesce(op->>'reaffirm', 'false') = 'true';
            update public.atlas_memories m set
              kind = v_kind,
              dedupe_key = v_key,
              occurrence_key = v_occ,
              fact = coalesce(nullif(btrim(f->>'fact'), ''), m.fact),
              aliases = case when jsonb_typeof(f->'aliases') = 'array' then (
                  select coalesce(array_agg(a order by ord), '{}'::text[]) from (
                    select lower(btrim(value)) a, min(ordinality) ord
                    from jsonb_array_elements_text(f->'aliases') with ordinality group by 1 order by min(ordinality) limit 8) q2)
                else m.aliases end,
              intent_strength = v_strength,
              condition_text = v_cond,
              reason_text = case when 'reason_text' = any(clr) then null
                else coalesce(nullif(btrim(f->>'reason_text'), ''), m.reason_text) end,
              amount = case when 'amount' = any(clr) then null else coalesce((f->>'amount')::numeric, m.amount) end,
              currency_code = case when 'amount' = any(clr) then null else coalesce(f->>'currency_code', m.currency_code) end,
              amount_basis = case when 'amount' = any(clr) then null else coalesce(f->>'amount_basis', m.amount_basis) end,
              time_precision = case when 'time' = any(clr) then 'none' when v_has_time then v_prec else m.time_precision end,
              due_precision = case when 'time' = any(clr) then 'none'
                when v_has_time then (case v_prec when 'interval' then 'approximate' else v_prec end) else m.due_precision end,
              due_date = case when 'time' = any(clr) then null
                when v_has_time then (case when v_prec = 'exact' then public._atlas_memory_try_date(t->>'due_date') else null end)
                else m.due_date end,
              due_text = case when 'time' = any(clr) then null
                when v_has_time then nullif(btrim(t->>'text'), '') else m.due_text end,
              window_start = case when 'time' = any(clr) then null
                when v_has_time then (case when v_prec = 'exact' then null else public._atlas_memory_try_date(t->>'window_start') end)
                else m.window_start end,
              window_end = case when 'time' = any(clr) then null
                when v_has_time then (case when v_prec = 'exact' then null else public._atlas_memory_try_date(t->>'window_end') end)
                else m.window_end end,
              time_anchor_date = case when v_has_time and not ('time' = any(clr)) then public._atlas_memory_try_date(t->>'anchor_date')
                else m.time_anchor_date end,
              time_zone = case when v_has_time and not ('time' = any(clr)) then nullif(btrim(t->>'time_zone'), '')
                else m.time_zone end,
              recurrence = case when 'recurrence' = any(clr) then null else coalesce(f->>'recurrence', m.recurrence) end,
              certainty = v_certainty,
              review_after = coalesce(public._atlas_memory_try_date(f->>'review_after'), m.review_after),
              evidence = public._atlas_memory_v2_merge_evidence(m.evidence, ev),
              reason_codes = case when cardinality(v_codes) > 0 then v_codes else m.reason_codes end,
              confirmed_at = case when v_reaffirm then now() else m.confirmed_at end,
              schema_version = 2,
              revision = m.revision + 1,
              source_conversation_id = coalesce(conv, m.source_conversation_id),
              source_turn_ref = p_turn_ref
            where m.id = existing.id returning * into new_row;
            res_updated := res_updated || jsonb_build_array(jsonb_build_object(
              'id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision, 'kind', new_row.kind, 'outcome', new_row.outcome));
          end if;
        end if;
      end if;

    elsif op_kind = 'resolve' then
      v_id := public._atlas_memory_try_uuid(op->>'memory_id');
      v_rev := case when op->>'expected_revision' ~ '^\d{1,9}$' then (op->>'expected_revision')::int else null end;
      ev := public._atlas_memory_v2_evidence(op->'evidence', s.context_floor_at);
      if v_id is null or v_rev is null or jsonb_array_length(ev) = 0
         or coalesce(op->>'outcome', '') not in ('paid', 'fulfilled', 'cancelled', 'retracted') then
        res_skipped := res_skipped + 1;
      else
        select * into existing from public.atlas_memories
          where id = v_id and user_id = p_user_id and status = 'active' for update;
        if not found or existing.revision is distinct from v_rev then
          res_conflicts := res_conflicts || jsonb_build_array(v_id::text);
        else
          select coalesce(array_agg(x order by o), '{}'::text[]) into v_codes from (
            select value x, min(ordinality) o
            from jsonb_array_elements_text(case when jsonb_typeof(op->'reason_codes') = 'array' then op->'reason_codes' else '[]'::jsonb end)
              with ordinality where value ~ '^[a-z_]{2,40}$' group by 1) q;
          v_codes := v_codes[1:4];
          update public.atlas_memories m set
            status = 'resolved', resolved_at = now(), outcome = op->>'outcome',
            evidence = public._atlas_memory_v2_merge_evidence(m.evidence, ev),
            reason_codes = case when cardinality(v_codes) > 0 then v_codes else m.reason_codes end,
            schema_version = 2, revision = m.revision + 1, source_turn_ref = p_turn_ref
          where m.id = existing.id returning * into new_row;
          res_resolved := res_resolved || jsonb_build_array(jsonb_build_object(
            'id', new_row.id, 'fact', new_row.fact, 'revision', new_row.revision, 'kind', new_row.kind, 'outcome', new_row.outcome));
        end if;
      end if;

    elsif op_kind = 'suppress_callbacks' then
      v_id := public._atlas_memory_try_uuid(op->>'memory_id');
      update public.atlas_memories set callback_suppressed_at = coalesce(callback_suppressed_at, now())
        where id = v_id and user_id = p_user_id
        returning * into new_row;
      if found then
        res_suppressed := res_suppressed || jsonb_build_array(new_row.id::text);
      else
        res_skipped := res_skipped + 1;
      end if;

    elsif op_kind = 'note_callback' then
      -- Bookkeeping for the unsolicited-callback cooldown only: no revision, no
      -- evidence, no confirmed_at. Mentioning a memory never refreshes it.
      v_id := public._atlas_memory_try_uuid(op->>'memory_id');
      update public.atlas_memories set last_callback_at = now()
        where id = v_id and user_id = p_user_id and status = 'active';
      if not found then res_skipped := res_skipped + 1; end if;

    elsif op_kind = 'pause_conversation' then
      if conv is not null then
        insert into public.atlas_memory_conversation_optouts(user_id, conversation_id)
          values (p_user_id, conv) on conflict do nothing;
        res_paused := true;
      end if;

    else
      res_skipped := res_skipped + 1;
    end if;
  end loop;

  res := jsonb_build_object('saved', res_saved, 'updated', res_updated, 'resolved', res_resolved,
    'conflicts', res_conflicts, 'suppressed', res_suppressed, 'skipped', res_skipped,
    'paused', res_paused or was_paused, 'full', res_full);
  insert into public.atlas_memory_turns(user_id, turn_ref, generation, result)
    values (p_user_id, p_turn_ref, p_generation, public._atlas_memory_strip(res));
  return res;
end;
$$;

-- ── 8. Client-callable functions (own rows only) ───────────────────────────

-- "Turn on and save" on the opt-in card for a V2-shaped candidate: only when
-- memory is already on (the client calls atlas_memory_set_enabled(true) first).
-- Idempotent on turn_ref. The candidate is SaveOpV2 without op/evidence/
-- reason_codes, plus "v": 2. It comes from the client, so every field is
-- checked here; any client-supplied evidence or reason_codes is ignored.
create or replace function public.atlas_memory_save_from_offer_v2(p_turn_ref text, p_candidate jsonb, p_conversation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.atlas_memory_settings%rowtype;
  receipt jsonb;
  step jsonb;
  res jsonb;
  fact_text text;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_turn_ref is null or char_length(p_turn_ref) not between 8 and 80 then raise exception 'Invalid turn reference'; end if;
  if p_candidate is null or jsonb_typeof(p_candidate) <> 'object' or char_length(p_candidate::text) > 6000 then
    raise exception 'Invalid memory';
  end if;
  if p_candidate->>'v' is distinct from '2'
     or p_candidate->>'kind' is null or p_candidate->>'fact' is null
     or p_candidate->>'subject' is null or p_candidate->>'entity_key' is null
     or not public._atlas_memory_v2_check_fields(p_candidate) then
    raise exception 'Invalid memory';
  end if;
  -- Amounts and dates live in their own fields: a fact that repeats them goes stale.
  fact_text := p_candidate->>'fact';
  if fact_text ~ '[£$€₦₺]\s?\d'
     or fact_text ~ '\d{4}-\d{2}-\d{2}'
     or fact_text ~* '\y\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\y'
     or fact_text ~* '\y(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\y' then
    raise exception 'Invalid memory';
  end if;
  perform set_config('atlas.v2_write', 'on', true);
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
  step := public._atlas_memory_v2_save(uid, p_conversation_id, p_turn_ref,
    p_candidate - 'evidence' - 'reason_codes',
    jsonb_build_array(jsonb_build_object('source', 'turn', 'ref', p_turn_ref,
      'at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))));
  res := jsonb_build_object(
    'saved', case when step->>'action' = 'saved' then jsonb_build_array(step->'ref') else '[]'::jsonb end,
    'updated', case when step->>'action' = 'updated' then jsonb_build_array(step->'ref') else '[]'::jsonb end,
    'resolved', '[]'::jsonb, 'conflicts', '[]'::jsonb, 'suppressed', '[]'::jsonb, 'skipped', 0,
    'paused', false, 'full', step->>'action' = 'full');
  insert into public.atlas_memory_turns(user_id, turn_ref, generation, result)
    values (uid, p_turn_ref, s.generation, public._atlas_memory_strip(res));
  return res;
end;
$$;

-- "Don't bring this up": stops unsolicited callbacks and keeps the memory.
-- Returns whether the caller's row changed.
create or replace function public.atlas_memory_suppress_callbacks(p_memory_id uuid, p_suppressed boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_suppressed is null then raise exception 'Invalid value'; end if;
  update public.atlas_memories
    set callback_suppressed_at = case when p_suppressed then now() else null end
    where id = p_memory_id and user_id = uid and (callback_suppressed_at is not null) is distinct from p_suppressed;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ── 9. Redefined V1 functions: the context floor ───────────────────────────
-- Bodies are 20261008160000_atlas_memory.sql section 5 verbatim, plus the floor.

create or replace function public.atlas_memory_set_enabled(p_enabled boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  s public.atlas_memory_settings%rowtype;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_enabled is null then raise exception 'Invalid value'; end if;
  insert into public.atlas_memory_settings(user_id, enabled, generation, context_floor_at, enabled_at)
    values (uid, p_enabled, case when p_enabled then 0 else 1 end, now(), case when p_enabled then now() else null end)
    on conflict (user_id) do update set
      enabled = excluded.enabled,
      -- Turning it OFF invalidates every capture already in flight.
      generation = public.atlas_memory_settings.generation + case when excluded.enabled then 0 else 1 end,
      -- Earlier chat can never be evidence once memory was switched on or off.
      context_floor_at = case when public.atlas_memory_settings.enabled is distinct from excluded.enabled
        then now() else public.atlas_memory_settings.context_floor_at end,
      enabled_at = case when excluded.enabled and public.atlas_memory_settings.enabled is distinct from true
        then now() else public.atlas_memory_settings.enabled_at end
    returning * into s;
  return jsonb_build_object('enabled', s.enabled, 'generation', s.generation);
end;
$$;

create or replace function public.atlas_memory_forget(p_memory_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  delete from public.atlas_memories where id = p_memory_id and user_id = uid;
  get diagnostics n = row_count;
  if n > 0 then
    -- Chat from before this moment can never bring the memory back.
    update public.atlas_memory_settings set context_floor_at = now() where user_id = uid;
  end if;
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
  insert into public.atlas_memory_settings(user_id, generation, context_floor_at) values (uid, 1, now())
    on conflict (user_id) do update set
      generation = public.atlas_memory_settings.generation + 1,
      context_floor_at = now();
  return n;
end;
$$;

-- ── 10. Function grants ────────────────────────────────────────────────────

revoke all on function public._atlas_memory_entity_key(text) from public, anon, authenticated;
revoke all on function public._atlas_memory_try_date(text) from public, anon, authenticated;
revoke all on function public._atlas_memory_try_uuid(text) from public, anon, authenticated;
revoke all on function public._atlas_memory_try_timestamptz(text) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_str_ok(jsonb, text, int, int) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_evidence(jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_merge_evidence(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_check_fields(jsonb) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_save(uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._atlas_memory_v2_row_guard() from public, anon, authenticated;

revoke all on function public.atlas_memory_apply_turn_v2(uuid, text, int, uuid, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.atlas_memory_apply_turn_v2(uuid, text, int, uuid, jsonb, timestamptz) to service_role;

revoke all on function public.atlas_memory_save_from_offer_v2(text, jsonb, uuid) from public, anon;
revoke all on function public.atlas_memory_suppress_callbacks(uuid, boolean) from public, anon;
grant execute on function public.atlas_memory_save_from_offer_v2(text, jsonb, uuid) to authenticated;
grant execute on function public.atlas_memory_suppress_callbacks(uuid, boolean) to authenticated;

-- The redefined V1 functions keep their client grants, stated again so this file is self-contained.
revoke all on function public.atlas_memory_set_enabled(boolean) from public, anon;
revoke all on function public.atlas_memory_forget(uuid) from public, anon;
revoke all on function public.atlas_memory_clear_all() from public, anon;
grant execute on function public.atlas_memory_set_enabled(boolean) to authenticated;
grant execute on function public.atlas_memory_forget(uuid) to authenticated;
grant execute on function public.atlas_memory_clear_all() to authenticated;

comment on column public.atlas_memories.entity_key is 'Normalised topic the memory is about; with occurrence_key it forms dedupe_key for V2 rows.';
comment on column public.atlas_memories.asserted_at is 'When the user said it. NULL on V1 rows: unknown, never fabricated.';
notify pgrst, 'reload schema';
