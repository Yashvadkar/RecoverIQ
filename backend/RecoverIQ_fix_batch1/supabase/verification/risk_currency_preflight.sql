-- RecoverIQ: READ-ONLY preflight for risk scores and loan currency.
-- Run in the Supabase SQL editor. It changes nothing.
-- Every row with status = 'MISSING' must be resolved (by applying the named
-- migration) before risk scores and loan currency can work for staff users.

WITH checks AS (
  SELECT 'table borrower_interactions exists (025)' AS item,
         to_regclass('public.borrower_interactions') IS NOT NULL AS ok
  UNION ALL
  SELECT 'column risk_assessments.input_fingerprint exists (027)',
         EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='risk_assessments'
                   AND column_name='input_fingerprint')
  UNION ALL
  SELECT 'authenticated can SELECT loan_accounts.currency (027)',
         has_column_privilege('authenticated','public.loan_accounts','currency','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT loan_accounts.outstanding_principal (027)',
         has_column_privilege('authenticated','public.loan_accounts','outstanding_principal','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT emi_records.paid_amount (027)',
         has_column_privilege('authenticated','public.emi_records','paid_amount','SELECT')
  UNION ALL
  SELECT 'policy loan_accounts_select_authorised exists (027)',
         EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
                 AND tablename='loan_accounts' AND policyname='loan_accounts_select_authorised')
  UNION ALL
  SELECT 'policy emi_records_select_authorised exists (027)',
         EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public'
                 AND tablename='emi_records' AND policyname='emi_records_select_authorised')
  UNION ALL
  SELECT 'authenticated can SELECT risk_assessments (027)',
         has_table_privilege('authenticated','public.risk_assessments','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT risk_factors (027)',
         has_table_privilege('authenticated','public.risk_factors','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT channel_decisions (027)',
         has_table_privilege('authenticated','public.channel_decisions','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT payment_promises.status (015F)',
         has_column_privilege('authenticated','public.payment_promises','status','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT contact_attempts.attempt_status (015D)',
         has_column_privilege('authenticated','public.contact_attempts','attempt_status','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT communication_preferences.preference_status (015D)',
         has_column_privilege('authenticated','public.communication_preferences','preference_status','SELECT')
  UNION ALL
  SELECT 'authenticated can SELECT contact_restrictions.revoked_at (015D)',
         has_column_privilege('authenticated','public.contact_restrictions','revoked_at','SELECT')
  UNION ALL
  SELECT 'service_role can INSERT risk_assessments (API write path)',
         has_table_privilege('service_role','public.risk_assessments','INSERT')
  UNION ALL
  SELECT 'service_role can INSERT risk_factors (API write path)',
         has_table_privilege('service_role','public.risk_factors','INSERT')
  UNION ALL
  SELECT 'service_role can INSERT channel_decisions (API write path)',
         has_table_privilege('service_role','public.channel_decisions','INSERT')
)
SELECT item, CASE WHEN ok THEN 'OK' ELSE 'MISSING' END AS status
FROM checks
ORDER BY ok, item;

-- Data checks (informational): loans whose currency is not a 3-letter code,
-- and cases whose loan row does not exist for the same organisation.
SELECT 'loans with invalid currency' AS item, count(*) AS rows_found
FROM public.loan_accounts WHERE currency !~ '^[A-Z]{3}$'
UNION ALL
SELECT 'recovery cases without a matching loan', count(*)
FROM public.recovery_cases rc
LEFT JOIN public.loan_accounts la ON la.org_id = rc.org_id AND la.id = rc.loan_id
WHERE la.id IS NULL;
