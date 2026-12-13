# RecoverIQ backend contract (frontend reference)
Status: backend complete through nudges. Not built yet: dashboard KPI data, sentiment, leaderboard, learning loop (see section 10).
Product idea: One case. One trail. Full visibility.

## 1. Stack and what already exists in the repo
Next.js 16.5 (App Router, TypeScript, src/), Tailwind v4, shadcn/ui (Radix, Nova), Supabase. Cache Components are OFF. Route protection is src/proxy.ts (not middleware.ts). Windows + PowerShell, edited in Antigravity.
Existing helpers (do not rewrite): src/lib/supabase/client.ts (browser), server.ts (server, user session), admin.ts (service role: NEVER import in UI code), src/lib/auth.ts (getProfile, requireRole(...roles), HOME_BY_ROLE), src/app/login/actions.ts (signIn, signOut), src/app/page.tsx (role router), src/types/database.ts (generated, in the repo).
Role homes: agent -> /agent, l2_manager and l1_manager -> /manager, executive -> /executive. Every role page starts with requireRole(...).

## 2. Roles, visibility, demo users
Agent sees only cases assigned to them. L2 manager: their branch. L1 manager: their region. Executive: everything.
Raw borrower contact data (table borrower_pii) and loan_accounts: Agent and L2 only, for cases in their scope. L1 and Executive only get masked data (masked_name, masked_phone, account_masked). audit_log: Executive only. weight_proposals: L1 and Executive.
Demo users (all @recoveriq.demo; password given privately):
- Executive: anita.kulkarni
- L1: vikram.joshi (Maharashtra), suresh.gowda (Karnataka), hiral.shah (Gujarat)
- L2: neha.patil (Pune), sanjay.bhosale (Nagpur), kavya.rao (Bengaluru), mahesh.hegde (Mysuru), jignesh.desai (Ahmedabad), mitesh.patel (Surat)
- Agents: Pune rahul.shinde, pooja.jadhav, amit.kale; Nagpur imran.sheikh, sachin.wankhede; Bengaluru arjun.naik, divya.shetty; Mysuru kiran.murthy, latha.bhat; Ahmedabad chirag.trivedi, nirali.vyas; Surat dhruv.parmar, komal.solanki
Data: 204 demo cases across Pune, Nagpur, Bengaluru, Mysuru, Ahmedabad, Surat. About 60 are on the field track and assigned to agents; the rest are on the digital track with no agent. Amounts are in rupees, dates in IST.

## 3. Rules the UI must respect
- A case is shown paid/closed only when status is 'paid'/'closed'. The UI never sets that; only the payment webhook does. While a payment is 'initiated' show "Waiting for payment confirmation".
- Never fabricate numbers, rankings or names. Empty data gets an honest empty state.
- Never show raw PII to L1/Executive. Never log or display message text of nudges (it is not stored).
- Never use the service-role client in UI code. All reads and writes use the signed-in user's session.
- Show database error messages as-is; they are written to be human readable (e.g. "Contact is not permitted between 19:00 and 08:00 (Asia/Kolkata)").
- Error codes: 42501 = not allowed, 23514 = a business rule refused it (message explains), 23505 = duplicate.

## 4. Reading data (select with the user's session; row-level security filters automatically)
View case_overview: id, account_masked, status, channel, risk_score (0-100), risk_band (low|medium|high), is_default, assigned_agent_id, branch_id, region_id, overdue_amount, missed_emis, overdue_since, contact_attempts, dpd, dpd_bucket ('0-30'|'31-60'|'61-90'|'90+'), masked_name, masked_phone, city, state, pincode, amount_recovered, amount_remaining, preferred_language ('en'|'hi'|'mr'|'kn'|'gu').
View case_worklist = case_overview + last_contact_at, open_promise_date, open_promise_amount, next_action ('resolve_dispute'|'follow_up_promise'|'first_contact'|'revisit'|'monitor'|null), contacts_today (calls+visits since midnight IST), contact_cap (currently 3; read it, never hardcode). Use for the agent worklist, sorted by risk_score desc.
View agent_workload: agent_id, full_name, branch_id, home_pincode, max_active_cases, active_cases.
Tables (read): cases (also borrower_id, account_id, version, created_at, updated_at), risk_scores (case_id, score, band, reasons = array of {factor, points, detail}, model_version, computed_at; newest row = current explanation), case_events (case_id, actor_id, event_type, payload, created_at = the case timeline), visits (id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome), call_logs (id, case_id, agent_id, called_at, duration_s, outcome), borrower_notes (id, case_id, agent_id, body, language, source 'typed'|'voice', sentiment (-1|0|1, set by the server, may be null), recorded_at, created_at), promises_to_pay (id, case_id, promised_date, promised_amount, status 'open'|'kept'|'broken', created_by, created_at, resolved_at), payments (id, case_id, amount, method, status 'initiated'|'confirmed'|'failed', short_url, receipt_no, confirmed_at, failure_reason, created_at), nudges (see section 7), disputes (id, case_id, raised_by, reason, status 'open'|'under_review'|'resolved'|'rejected', owner_id, resolution_note, created_at, resolved_at), profiles (id, full_name, role, branch_id, region_id, phone, is_active), agent_profiles (agent_id, home_pincode, dpd_buckets, max_active_cases, recovery_score), branches (id, region_id, name, city, state, pincode), regions (id, name, state), config (key, value), borrowers (masked fields, city, state, pincode, preferred_language, nudge_consent), borrower_pii and loan_accounts (Agent/L2 only: full_name, phone, email, address / account_number, product, emi_amount, outstanding_amount).

## 5. Writing data (always with the signed-in user's session; generate ids on the client with crypto.randomUUID())
Direct inserts, ONLY these columns, and agent_id / created_by / raised_by must equal the signed-in user id:
- visits: id, case_id, agent_id, checked_in_at, lat, lng, accuracy_m, outcome ('met_borrower'|'not_home'|'address_not_found'|'refused'|'promise_made'|'paid_on_spot')
- call_logs: id, case_id, agent_id, called_at, duration_s, outcome ('connected'|'no_answer'|'busy'|'switched_off'|'wrong_number'|'refused')
- borrower_notes: id, case_id, agent_id, body (1-4000 chars), language, source ('typed'|'voice'), recorded_at
- promises_to_pay: id, case_id, promised_date (today to +60 days), promised_amount (<= overdue_amount), created_by. Only one open promise per case.
- disputes: id, case_id, raised_by, reason (min 5 chars). Routed automatically to the branch L2 manager. Only one open dispute per case.
RPCs:
- sync_agent_batch(p_items): the OFFLINE QUEUE, max 200 items in recorded order. Items: {kind:'visit',id,case_id,checked_in_at,lat,lng,accuracy_m,outcome} | {kind:'call',id,case_id,called_at,duration_s,outcome} | {kind:'note',id,case_id,body,language,source,recorded_at} | {kind:'promise',id,case_id,promised_date,promised_amount}. Returns per item {id, kind, status:'accepted'|'duplicate'|'rejected', error?}. Treat accepted and duplicate as synced; keep rejected items visible with the error. Re-sending a batch is always safe.
- reassign_case(p_case_id, p_agent_id, p_reason): managers only, within their scope, agent must be in the same branch and under capacity, reason required.
- resolve_dispute(p_dispute_id, p_outcome 'resolved'|'rejected', p_note): the owning manager or a manager in scope; note required.
Server action: collectPayment(caseId, amount) in src/app/actions/payments.ts returns {ok:true, paymentId, shortUrl, amount, reused} or {ok:false, error}. Only the assigned agent or the branch L2 manager. Amount must be <= amount_remaining. Show shortUrl as a QR code plus copyable link.

## 6. Contact rules (enforced by the database; the UI should also prevent and explain)
Calls and visits are allowed only 08:00-19:00 IST, judged by when the activity HAPPENED (so offline items use their recorded time). Max contact_cap calls+visits per case per day (contacts_today shows usage). Only the assigned agent can log activity. Nothing on paid/closed cases. Activity older than 72 hours cannot sync. Disable the buttons outside the window and at the cap, with a clear reason.

## 7. Flows
Statuses (cases.status): new, assigned, in_progress, promise_made, digital_nudged, dispute, escalated, paid, closed. Channels: unrouted, field, digital.
'escalated' = a broken promise needs a manager (cleared by reassign_case, which sets it back to 'assigned').
case_events.event_type values: case_created, risk_scored, allocated, reassigned, visit_logged, call_logged, note_added, promise_created, promise_kept, promise_broken (payload.next_action = follow_up_visit | manager_escalation), dispute_raised, dispute_resolved, dispute_rejected, payment_confirmed, payment_failed, payment_amount_mismatch, nudge_sent, nudge_blocked, nudge_failed.
Payments: agent calls collectPayment, borrower pays via the link, the webhook confirms, the case becomes 'paid' only when confirmed payments cover overdue_amount (partial payments are possible: use amount_recovered / amount_remaining). Subscribe to Supabase Realtime on public.cases and public.payments so open screens update. Receipt view: built from a confirmed payments row (receipt_no like RIQ-20261206-000001, amount, method, confirmed_at, account_masked).
Voice notes: voice-to-text happens on the SERVER. POST /api/notes/transcribe, multipart/form-data, signed-in agents only. Fields: audio (file) and language ('hi'|'mr'|'kn'|'gu'|'en', BCP-47 forms also work, or 'unknown'). Record with MediaRecorder and send the blob as-is (WebM/Opus and MP4/AAC are accepted). HARD LIMITS: 30 seconds and 2 MB per clip (auto-stop at 29 s; several clips can be appended). Success 200: {text, language:'mr-IN', provider:'sarvam'|'mock'}; use `language` when saving the note. Errors (JSON {error}): 401, 403, 400 audio_required|audio_empty|unsupported_language|audio_rejected, 413 audio_too_large, 415 unsupported_type, 422 no_speech, 429 rate_limited (30 per 10 min), 503 busy, 502/503 unavailable -> offer "Type instead". Flow: record -> upload -> show an EDITABLE transcript -> agent reviews -> save as note with source 'voice' and recorded_at = when recorded. Never auto-save an unreviewed transcript. Offline: store the clip in IndexedDB with its recorded_at, show "Transcription pending", transcribe on reconnect, then ask the agent to review. Show a "demo transcript" badge when provider === 'mock'.
Nudges (SMS/email with payment link, receipts): sent by the server on a schedule; there is no send button. Read public.nudges per case: id, case_id, channel ('sms'|'email'|'whatsapp'), kind ('payment_link'|'receipt'), status ('queued'|'sent'|'delivered'|'failed'|'blocked'), blocked_reason, attempts, sent_at, created_at. It holds NO phone numbers, emails or message text. Labels for blocked_reason: quiet_hours "Outside contact hours (08:00-19:00)", daily_cap "Daily limit reached", weekly_cap "Weekly limit reached", no_consent "Borrower opted out", dispute_open "Paused: open dispute", case_closed "Case already paid or closed", no_contact_channel "No contact details", channel_unavailable "Channel not available yet" (WhatsApp is roadmap), demo_not_allowlisted "Demo mode: not sent", fake_number "Demo number: not sent", no_payment_link or link_unavailable "Payment link not available".

## 8. Realtime
public.cases, public.payments and public.visits are in the Realtime publication (row-level security applies). Use it for live status and "live field activity".

## 9. Formatting
Rupees: Intl.NumberFormat('en-IN') with the rupee sign (for example ₹1,23,456). Dates and times in IST. Masked data is shown exactly as given.

## 10. Not available yet (ask the backend chat; do not invent)
CSV import screen, user administration. Until they exist, build the screens with honest empty states or clearly labelled sample data that I approve.

## 11. Dashboards, sentiment, leaderboard, learning loop (all read with the user's session; scoped by role automatically)
Views (one row unless noted):
- dashboard_kpis: total_cases, open_cases, paid_cases, escalated_cases, dispute_cases, default_cases, overdue_total, recovered_total, collection_rate_pct, estimated_cost, cost_per_100_recovered, cost_per_recovered_case, open_promises, broken_promises_30d, visits_total, calls_total. Cost uses ASSUMED unit costs from config.cost_model: label it "estimated, based on assumed unit costs".
- dashboard_ageing (rows per dpd_bucket): open_cases, overdue_amount, amount_remaining.
- collections_by_day (rows): day (IST date), payments, amount. Filter the window you need.
- dashboard_by_branch (rows): branch_id, branch_name, city, state, region_name, total_cases, open_cases, overdue_total, recovered_total, collection_rate_pct. Only branches with visible cases appear.
- agent_performance (rows): agent_id, full_name, branch_id, active_cases, paid_cases, recovered_amount, assigned_overdue, recovery_rate_pct, visits_30d, calls_30d, promises_kept_30d, promises_broken_30d. An agent sees only themselves (use it for their progress view); managers see their agents.
- live_field_activity (rows, last 24 h): id, agent_id, agent_name, case_id, account_masked, city, checked_in_at, lat, lng, accuracy_m, outcome. Subscribe to Realtime on visits for live updates.
- case_sentiment (per case): case_id, city, state, masked_name, notes_count, avg_sentiment (-1..1, last 5 notes), last_note_at, label. city_sentiment: state, city, borrowers_with_notes, notes_count, avg_sentiment, label. state_sentiment: state, cities, borrowers_with_notes, notes_count, avg_sentiment, label. label is 'positive'|'neutral'|'negative'|'insufficient_data' (city/state need min_borrowers, currently 3). Show insufficient_data honestly, never a color or guess.
- borrower_notes now has sentiment (-1|0|1), sentiment_score and sentiment_terms (the matched words) computed by the server; show terms as the explanation. Sentiment is keyword-based (draft lexicon in 5 languages): label it "keyword-based".
RPC branch_leaderboard(p_days default 30): rows {rank, agent_id, full_name, recovered_amount, cases_paid, visits, promises_kept, is_me}. Agent and L2 get their branch, L1 their region, Executive all agents. Tied scores share a rank; if everyone has 0 recovered, show "No recoveries in this period yet" instead of a ranking.
Learning loop (L1 manager and Executive only): RPC propose_risk_weights() returns {result:'created'|'pending_exists'|'insufficient_data'|'no_change', proposal_id?, recovered_cases?, unrecovered_cases?}. Table weight_proposals (select): id, current_weights, proposed_weights, metrics ({recovered_cases, unrecovered_cases, method, factors:{<factor>:{mean_recovered, mean_unrecovered, effect, delta_points}}}), status ('pending'|'approved'|'rejected'), reviewed_by, review_note, created_at, reviewed_at. RPC review_weight_proposal(p_id, p_decision 'approved'|'rejected', p_note): note required; approval changes config.risk_weights and rescores every open case. Show current vs proposed weights per factor with the evidence, and an Approve/Reject form with a required note. Needs at least 10 recovered and 10 unrecovered cases, otherwise show "Not enough outcomes yet".
Demo data: config key demo_data = true means seeded demo activity exists; show a small "Demo data" badge.
```[cite: 1]
## 12. Hardening changes
- case_events visit_logged payload is now {outcome, at}. Coordinates live only in visits (lat, lng); read them from there.
- Retention: after the retention period, closed cases show borrower_pii.full_name = 'Anonymised' with phone/email/address null; render "Anonymised (retention policy)" instead of an error. Note text of such cases reads "[removed by retention policy]".
- Executive audit page: select from audit_log (id, created_at, actor_id, actor_role, action, entity, entity_id, old_data, new_data, row_hash, chain_v) ordered by id desc with pagination. Free text (note bodies, dispute text, coordinates, case event payloads) appears as "[redacted]" in old_data/new_data by design.
- RPC verify_audit_chain() (Executive only) returns {ok, rows_total, legacy_rows, chain_rows, content_mismatches, broken_links, forks, genesis_rows, head, tail_matches_head}. Add a "Verify audit trail" button: green "Audit trail intact" when ok is true, otherwise a red summary of the counts. Show the head hash (first 12 chars) and the numbers.
- The app sends a Content-Security-Policy (report-only until switched to enforce). Do not load third-party scripts, fonts or CDNs; self-host everything. Allowed outside origins: Supabase (API and realtime) and OpenStreetMap tiles for images. Any other origin needs a request to the backend chat.