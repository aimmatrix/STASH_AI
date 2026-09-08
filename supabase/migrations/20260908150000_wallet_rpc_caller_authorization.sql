begin;
-- Preserve live bodies/grants, replacing only the incorrect definer-identity guard.
do $$
declare r record; v_sql text; v_old text := 'current_user IN (''service_role'', ''supabase_admin'', ''postgres'')';
begin
 for r in select oid,proname from pg_proc where pronamespace='public'::regnamespace
 and proname in ('adjust_wallet_balance','log_manual_transaction','transfer_to_pot','withdraw_from_pot') loop
  v_sql := pg_get_functiondef(r.oid);
  if position(v_old in v_sql)=0 then raise exception 'Unexpected authorization body: %',r.proname; end if;
  v_sql := replace(v_sql,v_old,
   '(coalesce(auth.role(),'''') = ''service_role'' OR (session_user IN (''postgres'',''supabase_admin'') AND current_setting(''role'',true) IN (''none'',''postgres'',''supabase_admin'')))');
  -- SQL NULL must deny; an unauthenticated request must not skip IF NOT NULL.
  v_sql := replace(v_sql,'(SELECT auth.uid()) = p_user_id','coalesce((SELECT auth.uid()) = p_user_id,false)');
  execute v_sql;
 end loop;
end $$;
commit;
notify pgrst,'reload schema';
