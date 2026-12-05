import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const IS_LOCAL_HOST =
  SUPABASE_URL.startsWith("http://127.0.0.1") ||
  SUPABASE_URL.startsWith("http://localhost") ||
  SUPABASE_URL.startsWith("http://kong");
const PAYLINK_SECRET = Deno.env.get("PAYLINK_HMAC_SECRET") ?? (IS_LOCAL_HOST ? "recoveriq-local-dev-paylink-secret" : "");

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function verifyTokenOrDemo(caseParam: string, token: string): Promise<{ ok: boolean; isDemoSlug: boolean }> {
  if (IS_LOCAL_HOST && caseParam === "demo" && (token === "" || token === "demo")) {
    return { ok: true, isDemoSlug: true };
  }
  if (!PAYLINK_SECRET) return { ok: false, isDemoSlug: false };

  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, isDemoSlug: false };
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return { ok: false, isDemoSlug: false };
  }
  const sigBytes = hexToBytes(sigHex);
  if (!sigBytes) return { ok: false, isDemoSlug: false };

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(PAYLINK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(`${caseParam}:${expStr}`));
  return { ok, isDemoSlug: false };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      const caseParam = url.searchParams.get("caseId") ?? "";
      const token = url.searchParams.get("t") ?? "";
      if (!caseParam) return jsonResponse({ error: "caseId is required" }, 400);

      const auth = await verifyTokenOrDemo(caseParam, token);
      if (!auth.ok) return jsonResponse({ error: "Invalid or expired paylink token" }, 403);

      const query = admin
        .from("cases")
        .select("id, account_masked, overdue_amount, overdue_since, missed_emis, status, borrowers(masked_name, city, state)")
        .limit(1);

      const { data: c, error } = auth.isDemoSlug
        ? await query.eq("account_masked", "XXXX9038").maybeSingle()
        : await query.eq("id", caseParam).maybeSingle();

      if (error || !c) return jsonResponse({ error: "Case not found" }, 404);
      const b = Array.isArray(c.borrowers) ? c.borrowers[0] : c.borrowers;

      return jsonResponse({
        caseId: c.id,
        accountMasked: c.account_masked,
        borrowerMaskedName: b?.masked_name ?? "Valued Borrower",
        city: b?.city ?? "",
        state: b?.state ?? "",
        overdueAmount: Number(c.overdue_amount),
        overdueSince: c.overdue_since,
        missedEmis: c.missed_emis,
        status: c.status,
      });
    }

    if (req.method === "POST") {
      const body = await req.json();
      const { caseId: caseParam, token = "", action } = body as Record<string, unknown>;
      if (typeof caseParam !== "string" || !caseParam) {
        return jsonResponse({ error: "caseId required" }, 400);
      }

      const auth = await verifyTokenOrDemo(caseParam, typeof token === "string" ? token : "");
      if (!auth.ok) return jsonResponse({ error: "Invalid or expired paylink token" }, 403);

      const baseQuery = admin
        .from("cases")
        .select("id, overdue_amount, assigned_agent_id, status")
        .limit(1);
      const { data: targetCase, error: cErr } = auth.isDemoSlug
        ? await baseQuery.eq("account_masked", "XXXX9038").maybeSingle()
        : await baseQuery.eq("id", caseParam).maybeSingle();
      if (cErr || !targetCase) return jsonResponse({ error: "Case not found" }, 404);

      const actorProfileId = targetCase.assigned_agent_id ?? "11111111-1111-4111-8111-111111111101";

      // Check existing idempotency replay before rejecting paid status
      if (action === "confirm_payment" && typeof body.idempotencyKey === "string" && body.idempotencyKey) {
        const { error: claimErr } = await admin.from("payment_events").insert({
          gateway_event_id: body.idempotencyKey,
          payload: { status: "processing", caseId: targetCase.id },
        });
        if (claimErr?.code === "23505") {
          const { data: existingEvent } = await admin
            .from("payment_events")
            .select("payload")
            .eq("gateway_event_id", body.idempotencyKey)
            .maybeSingle();
          return jsonResponse({ idempotentReplay: true, receipt: existingEvent?.payload ?? null });
        }
        if (claimErr) return jsonResponse({ error: claimErr.message }, 400);
      }

      // Guard terminal settled/closed cases against post-paid mutations
      if (targetCase.status === "paid" || targetCase.status === "closed") {
        return jsonResponse({ error: "Case is already paid or closed" }, 409);
      }

      if (action === "confirm_payment") {
        const amount = Number(body.amount);
        const method = typeof body.method === "string" ? body.method : "upi_intent";
        const idempotencyKey = typeof body.idempotencyKey === "string" && body.idempotencyKey
          ? body.idempotencyKey
          : `evt_${targetCase.id}_${crypto.randomUUID()}`;

        if (!Number.isFinite(amount) || amount <= 0 || amount > Number(targetCase.overdue_amount)) {
          return jsonResponse({ error: "Amount must be > 0 and <= overdue_amount" }, 400);
        }

        const orderId = `ord_${crypto.randomUUID().slice(0, 12)}`;
        const paymentId = `pay_${crypto.randomUUID().slice(0, 12)}`;
        const confirmedAt = new Date().toISOString();

        const { data: payRow, error: payErr } = await admin
          .from("payments")
          .insert({
            case_id: targetCase.id,
            amount,
            method,
            status: "confirmed",
            gateway_order_id: orderId,
            gateway_payment_id: paymentId,
            receipt_url: `/receipts/${paymentId}`,
            confirmed_at: confirmedAt,
          })
          .select()
          .single();
        if (payErr) return jsonResponse({ error: payErr.message }, 400);

        const nextStatus = amount >= Number(targetCase.overdue_amount) ? "paid" : "payment_pending";
        const { error: uErr } = await admin
          .from("cases")
          .update({ status: nextStatus })
          .eq("id", targetCase.id);
        if (uErr) return jsonResponse({ error: uErr.message }, 400);

        const receipt = {
          paymentId: payRow.id,
          caseId: targetCase.id,
          gatewayOrderId: orderId,
          gatewayPaymentId: paymentId,
          amount,
          method,
          confirmedAt,
          caseStatus: nextStatus,
        };

        await admin.from("payment_events").upsert({
          gateway_event_id: idempotencyKey,
          payload: receipt,
          processed_at: confirmedAt,
        });
        await admin.from("case_events").insert({
          case_id: targetCase.id,
          actor_id: actorProfileId,
          event_type: "borrower_payment_confirmed",
          payload: { actor_origin: "borrower_self_cure", amount, method, paymentId },
        });

        return jsonResponse({ idempotentReplay: false, receipt });
      }

      if (action === "schedule_ptp") {
        const promisedDate = typeof body.promisedDate === "string" ? body.promisedDate : "";
        const promisedAmount = Number(body.promisedAmount);
        if (!promisedDate || !Number.isFinite(promisedAmount) || promisedAmount <= 0) {
          return jsonResponse({ error: "promisedDate and positive promisedAmount required" }, 400);
        }
        const { error: pErr } = await admin.from("promises_to_pay").insert({
          case_id: targetCase.id,
          promised_date: promisedDate,
          promised_amount: promisedAmount,
          created_by: actorProfileId,
        });
        if (pErr) return jsonResponse({ error: pErr.message }, 400);

        await admin.from("cases").update({ status: "promise_made" }).eq("id", targetCase.id);
        await admin.from("case_events").insert({
          case_id: targetCase.id,
          actor_id: actorProfileId,
          event_type: "borrower_ptp_scheduled",
          payload: { actor_origin: "borrower_self_cure", promisedDate, promisedAmount },
        });
        return jsonResponse({ ok: true, status: "promise_made" });
      }

      if (action === "submit_hardship") {
        const reason = typeof body.reason === "string" ? body.reason.trim() : "";
        if (!reason) return jsonResponse({ error: "Hardship reason required" }, 400);
        const { error: dErr } = await admin.from("disputes").insert({
          case_id: targetCase.id,
          raised_by: actorProfileId,
          reason,
          status: "open",
        });
        if (dErr) return jsonResponse({ error: dErr.message }, 400);

        await admin.from("cases").update({ status: "dispute" }).eq("id", targetCase.id);
        await admin.from("case_events").insert({
          case_id: targetCase.id,
          actor_id: actorProfileId,
          event_type: "borrower_hardship_submitted",
          payload: { actor_origin: "borrower_self_cure", reason },
        });
        return jsonResponse({ ok: true, status: "dispute" });
      }

      return jsonResponse({ error: "Unsupported action" }, 400);
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
