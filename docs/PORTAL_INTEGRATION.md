# RecoverQ portal integration

Run `npm ci` and `npm run dev` to start the paired landing page on port 5173 and the Vite staff portal on 5174. Paired mode sends staff links to the companion Next.js portal on port 3001. Start that project with `npm run dev -- --port 3001`. The Vite portal on 5174 remains available for separate testing. Use `npm run dev:landing` to work with a separate Next.js portal. Standalone and production builds read `VITE_PORTAL_URL` and `VITE_PORTAL_KIND` from the landing app environment.

## Website and portal links

The public homepage runs in `apps/landing`. The Next.js portal owns sign-in, staff dashboards and borrower links. Configure the two deployments together.

| App | Variable | Expected value |
| --- | --- | --- |
| Landing | `VITE_PORTAL_KIND` | `nextjs` |
| Landing | `VITE_PORTAL_URL` | The Next.js portal origin |
| Next.js | `NEXT_PUBLIC_LANDING_URL` | The Vite public homepage URL |
| Landing | `VITE_PILOT_REQUEST_URL` | Optional enquiry endpoint. Leave unset for demo mode. |

For local paired development, set `NEXT_PUBLIC_LANDING_URL=http://localhost:5173/` in the companion Next.js environment. Set `DEMO_MODE=true` only for local synthetic borrower previews. Restart the server after changing its environment. The demo URLs in the Products menu only appear in paired development.

Signed-out visitors to the configured portal root should reach the public site. The Next.js fallback page remains available when the destination is missing or points to the same root. Authenticated staff should still reach their role home. Test a direct borrower link separately.

## Local acceptance checks

1. Run `npm.cmd run build:all` in RecoverQ and `npm.cmd run build` in RecoverIQ-nextjs. Run `npm.cmd test -- --run tests/landing tests/portal --maxWorkers=2` in RecoverQ.
2. On mobile, expand the console, open Cases, choose a sample account and follow its link to the matching day. Check that the compact pillars show one panel at a time.
3. Adjust days past due and missed EMIs in the simulator. Check the recommended channel changes. In Compliance, move the monthly portfolio slider and check the estimates and capacity dots.
4. Open a shared gallery URL ending in `?brief=2`. Analytics should be selected. Verify arrow keys, dialog dismissal and navigation to the closing invitation.
5. In an isolated staff test environment, verify city and status filters, branch capacity previews, regional factor changes, executive ageing shares and role filters. Check that results stay within each user's permitted scope.

## Release order

1. Apply the pending migrations, including `20261221090000_portal_integrity.sql`. The regional dashboard uses the new invoker-rights view. The branch function uses the new escalation RPC. Schedule the existing `sweep_promises` job in the backend so that past-due promises are evaluated against actual payments.
2. Deploy the updated `paylink` and `branch-cases` functions before releasing the frontend. Set `PAYLINK_HMAC_SECRET` in the function environment to match the signed link issuer. Keep it out of Vite. The demo at `/pay/demo` uses local sample data.
3. Configure the companion Next.js collection service and its Razorpay webhook at `/api/webhooks/razorpay` against the same database. A signed case page can open an existing initiated checkout link for the remaining amount issued within the past 24 hours. The webhook verifies the gateway event and calls `apply_payment_event`. Refreshing the page reads the resulting balance. The browser cannot confirm a payment.
4. Review historical simulated payments against gateway records before using existing data. Check `reconciliation_exceptions` for balance differences and review historical `borrower_payment_confirmed` events. The migration leaves historical payments untouched. Use `supabase/seed.sql` only for a fresh local demo.
5. Build the apps with `npm run build:all`. For pilot registration, set `VITE_PILOT_REQUEST_URL` to an endpoint that accepts a JSON POST with an `email` field and returns a successful response containing `{"ok":true}`. Without a configured endpoint the landing page displays a demo notice and collects no email.

## Checks

`npm test` runs UI and adapter tests plus migrations and seed data in a disposable PGlite database. The in-memory suite supplies the minimum Supabase platform objects. It does not run GoTrue or the Edge Functions runtime.

`npm run test:e2e` starts both Vite servers and runs browser checks. Install Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome browser.

The optional live checks require a disposable, seeded local Supabase instance with the Edge Functions running. They can write visits and case events. Set `RUN_LOCAL_SUPABASE_TESTS=1`, `TEST_SUPABASE_URL` (a loopback HTTP URL with a port), `TEST_SUPABASE_ANON_KEY`, and `TEST_SUPABASE_SERVICE_ROLE_KEY` in the test process environment. Run `npm run test:db` and `npm run test:e2e`. No live tests read application credentials from `.env.local`.

## Connected borrower demo

Start both development servers as described above. Set `DEMO_MODE=true` in the Next.js development environment and use a staff account with demo mode enabled. Open the staff dashboard in a separate browser context. The paired Vite route `/pay/demo` redirects to `http://localhost:3001/p/demo/resolve`. The overview at `http://localhost:3001/p/demo` shares its ledger. The standalone Vite preview stays offline.

Try a promise for INR 1,200, a hardship request, a dispute and then a simulated payment of INR 1,200. The staff activity panel and borrower history should show each submission within a polling interval (1.5 seconds plus network time). Check the receipt and INR 8,000 remaining. These entries live only in the Next.js development server's `.next/borrower-demo.json`. No OTP, gateway transaction, staff KPI or real case is changed.

## Signed links and verified borrower sessions

Use the same Supabase project for the staff app, OTP portal and paylink function. Apply migrations in order, including `20261216090000_borrower_requests.sql` and `20261222090000_borrower_activity.sql` once per database. Check migration history before applying earlier versions to an existing project. Deploy the updated paylink function and Next.js routes together. Only the service role can call `record_borrower_action`. Signed links supply the verified case ID, and the OTP flow derives it from the server session. The existing gateway webhook remains responsible for payment confirmation.

The dashboard subscribes to case, payment and event updates and rechecks recent role-visible events every eight seconds. Test the assigned manager's assistance and dispute queues, the agent's promise list, and verified payments in a staging project before releasing.
