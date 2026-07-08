-- Supabase's ALTER DEFAULT PRIVILEGES auto-grants EXECUTE on new public functions
-- to anon/authenticated/service_role; REVOKE ALL FROM PUBLIC in 20260630000004
-- does not remove that explicit anon grant. Plan A never calls this RPC as anon
-- (the app uses the authenticated reveal edge fn; Plan B will use a service-role
-- edge fn). Explicitly drop anon so only authenticated + service_role can execute.
-- (Surfaced by Supabase security advisor: anon_security_definer_function_executable.)
REVOKE EXECUTE ON FUNCTION public.get_bill_payment_methods(text, uuid) FROM anon;
