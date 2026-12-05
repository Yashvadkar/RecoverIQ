-- The server-side admin role needs explicit table privileges (RLS bypass is not enough).
grant usage on schema public to service_role;

grant all on all tables in schema public to service_role;

grant all on all sequences in schema public to service_role;

grant execute on all functions in schema public to service_role;

-- Same for tables created by future migrations.
alter default privileges for role postgres in schema public grant all on tables to service_role;

alter default privileges for role postgres in schema public grant all on sequences to service_role;

-- Defence in depth: even the admin role can only read and append to the audit log.
revoke update, delete, truncate on public.audit_log from service_role;
