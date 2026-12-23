import { checkoutLink, remainingAmount } from "./balance.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "http://127.0.0.1:54321";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PAYLINK_SECRET = Deno.env.get("PAYLINK_HMAC_SECRET") ?? "";

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function verifyToken(caseParam: string, token: string): Promise<boolean> {
  if (!PAYLINK_SECRET || caseParam === "demo") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const sigBytes = hexToBytes(sigHex);
  if (!sigBytes) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(PAYLINK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(`${caseParam}:${expStr}`));
  return ok;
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

      const valid = await verifyToken(caseParam, token);
      if (!valid) return jsonResponse({ error: "Invalid or expired paylink token" }, 403);

      const query = admin
        .from("cases")
        .select("id, account_masked, overdue_amount, amount_recovered, overdue_since, missed_emis, status, borrowers(masked_name, city, state)")
        .limit(1);

      const { data: c, error } = await query.eq("id", caseParam).maybeSingle();
      if (error || !c) return jsonResponse({ error: "Case not found" }, 404);
      // Legacy simulated confirmations may disagree with the stored balance.
      // Do not present a checkout amount or settlement until staff reconcile it.
      const { data: issue, error: issueError } = await admin.from("reconciliation_exceptions")
        .select("kind").eq("case_id", c.id).in("kind", ["recovered_drift", "paid_without_payment"])
        .limit(1).maybeSingle();
      if (issueError || issue) {
        return jsonResponse({ error: "Balance unavailable. Contact your branch for reconciliation." }, 409);
      }
      const b = Array.isArray(c.borrowers) ? c.borrowers[0] : c.borrowers;

      const remaining = remainingAmount(c.overdue_amount, c.amount_recovered);
      let checkoutUrl: string | null = null;
      if (remaining > 0 && c.status !== "paid" && c.status !== "closed") {
        // Reuse a link initiated by the collection service. Only its verified
        // gateway webhook may call apply_payment_event and reconcile the case.
        const { data: link, error: linkError } = await admin.from("payments")
          .select("short_url").eq("case_id", c.id).eq("status", "initiated")
          .eq("amount", remaining).not("short_url", "is", null)
          .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (linkError) return jsonResponse({ error: "Unable to load checkout" }, 503);
        checkoutUrl = checkoutLink(link?.short_url);
      }

      return jsonResponse({
        caseId: c.id,
        checkoutUrl,
        accountMasked: c.account_masked,
        borrowerMaskedName: b?.masked_name ?? "Valued Borrower",
        city: b?.city ?? "",
        state: b?.state ?? "",
        overdueAmount: remaining,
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

      const valid = await verifyToken(caseParam, typeof token === "string" ? token : "");
      if (!valid) return jsonResponse({ error: "Invalid or expired paylink token" }, 403);

      if (action !== "schedule_ptp" && action !== "submit_hardship" && action !== "submit_dispute") {
        return jsonResponse({ error: "Unsupported action" }, 400);
      }
      const baseQuery = admin
        .from("cases")
        .select("id, overdue_amount, amount_recovered, assigned_agent_id, status")
        .limit(1);
      const { data: targetCase, error: cErr } = await baseQuery.eq("id", caseParam).maybeSingle();
      if (cErr || !targetCase) return jsonResponse({ error: "Case not found" }, 404);

      if (targetCase.status === "paid" || targetCase.status === "closed") {
        return jsonResponse({ error: "Case is already paid or closed" }, 409);
      }

      const promise = action === "schedule_ptp";
      const amount = Number(body.promisedAmount);
      const date = typeof body.promisedDate === "string" ? body.promisedDate : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (promise && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) ||
          amount <= 0 || amount > remainingAmount(targetCase.overdue_amount, targetCase.amount_recovered))) {
        return jsonResponse({ error: "Check the date and remaining balance." }, 400);
      }
      if (!promise && (reason.length < (action === "submit_dispute" ? 5 : 1) ||
          reason.length > (action === "submit_dispute" ? 500 : 300))) {
        return jsonResponse({ error: "Please check the reason." }, 400);
      }
      const { error } = await admin.rpc("record_borrower_action", {
        p_case: targetCase.id, p_action: action,
        ...(promise ? { p_date: date, p_amount: amount } : { p_reason: reason }),
      });
      if (error) return jsonResponse({ error: "Unable to record this action. Check for an existing request or contact your branch." }, 409);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
