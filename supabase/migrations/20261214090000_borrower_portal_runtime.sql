create or replace function public.portal_pay_context(p_session_hash text)
returns jsonb language plpgsql security definer set search_path = public, portal, pg_temp as $$
declare ctx record;
begin
  select * into ctx from portal.auth_session(p_session_hash);
  return jsonb_build_object('case_id', ctx.o_case, 'case_open', ctx.o_open);
end $$;
revoke all on function public.portal_pay_context(text) from public, anon, authenticated;
grant execute on function public.portal_pay_context(text) to service_role;