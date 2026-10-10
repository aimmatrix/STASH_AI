-- Access matrix 2026-10, part 2: a data-layer backstop against anonymous identities in social rows.
--
-- Workstream S2 (docs/security/access-matrix-2026-10.md). NOT APPLIED.
--
-- Why a trigger as well as the function guards in part 1: eleven client-callable family functions
-- (request_family_link, respond_family_link, send_family_money, request_family_money,
-- request_family_monitoring, respond_family_monitoring, set_family_chore_task,
-- set_family_spending_limit, stop_family_monitoring, submit_family_chore_proof, plus
-- reverse_split_payments) were not part of the 2026-10-10 live pull, so their bodies cannot be
-- rewritten safely from here. Every one of them needs an active family_links row, and the split-bill
-- edge functions write split_bills / split_bill_participants with the service role, where the JWT
-- carries no is_anonymous claim. A BEFORE INSERT trigger that looks the user up in auth.users closes
-- all of those paths at once, whichever role writes.
--
-- Scope, deliberately small: only rows that tie an identity to somebody else.
--   family_links          parent_id, member_id
--   split_bills           creator_id
--   split_bill_participants  user_id (NULL = an unclaimed slot, ignored)
-- Not touched: a person's own rows (goals, pots, transactions...), which an anonymous session may
-- keep writing. Today there are 0 anonymous users with any of these rows (misc.md), so no existing row
-- can violate the trigger.
--
-- Errors with SQLSTATE 42501 (PostgREST answers 403). SECURITY DEFINER so it can read auth.users;
-- pinned search_path; no client EXECUTE (trigger functions are not checked at fire time).
--
-- Apply by NAME with the Supabase MCP apply_migration after owner approval; never
-- `supabase db push`. Rollback: docs/security/rollback-access-matrix-2026-10.sql (part 2).

begin;

create or replace function public.reject_anonymous_party()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
    v_col text;
    v_id  uuid;
begin
    foreach v_col in array tg_argv loop
        v_id := nullif(to_jsonb(new) ->> v_col, '')::uuid;
        if v_id is not null
           and exists (select 1 from auth.users u where u.id = v_id and coalesce(u.is_anonymous, false)) then
            raise exception 'anonymous_not_allowed' using errcode = '42501', detail = tg_table_name || '.' || v_col;
        end if;
    end loop;
    return new;
end;
$function$;

revoke all on function public.reject_anonymous_party() from public, anon, authenticated;

drop trigger if exists trg_a_reject_anonymous_party on public.family_links;
create trigger trg_a_reject_anonymous_party
    before insert on public.family_links
    for each row execute function public.reject_anonymous_party('parent_id', 'member_id');

drop trigger if exists trg_a_reject_anonymous_party on public.split_bills;
create trigger trg_a_reject_anonymous_party
    before insert on public.split_bills
    for each row execute function public.reject_anonymous_party('creator_id');

drop trigger if exists trg_a_reject_anonymous_party on public.split_bill_participants;
create trigger trg_a_reject_anonymous_party
    before insert on public.split_bill_participants
    for each row execute function public.reject_anonymous_party('user_id');

commit;
