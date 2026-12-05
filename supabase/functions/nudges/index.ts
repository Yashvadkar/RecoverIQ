import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireRole } from "../_shared/auth.ts";

function minutesInTimeZone(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hh * 60 + mm;
}

function parseHhMm(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

function isWithinQuietHours(nowMins: number, startStr: string, endStr: string): boolean {
  const start = parseHhMm(startStr);
  const end = parseHhMm(endStr);
  return start > end ? nowMins >= start || nowMins < end : nowMins >= start && nowMins < end;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const gate = await requireRole(req, ["agent", "l2_manager", "l1_manager", "executive"]);
  if (!gate.ok) return jsonResponse({ error: gate.message }, gate.status);

  try {
    const { caseId, channel, overrideIsoTime } = await req.json() as {
      caseId?: string;
      channel?: "sms" | "whatsapp" | "email";
      overrideIsoTime?: string;
    };
    if (!caseId || !channel) {
      return jsonResponse({ error: "caseId and channel required" }, 400);
    }

    const { data: c, error: cErr } = await gate.caller.admin
      .from("cases")
      .select("id, branch_id, region_id, assigned_agent_id, borrower_id, borrowers(nudge_consent)")
      .eq("id", caseId)
      .maybeSingle();
    if (cErr || !c) return jsonResponse({ error: "Case not found" }, 404);

    if (gate.caller.role === "agent" && c.assigned_agent_id !== gate.caller.userId) {
      return jsonResponse({ error: "Case not assigned to caller" }, 403);
    }
    if (gate.caller.role === "l2_manager" && c.branch_id !== gate.caller.branchId) {
      return jsonResponse({ error: "Case outside branch scope" }, 403);
    }

    const borrower = Array.isArray(c.borrowers) ? c.borrowers[0] : c.borrowers;
    if (borrower && borrower.nudge_consent === false) {
      const { data: blockedRow } = await gate.caller.admin
        .from("nudges")
        .insert({ case_id: caseId, channel, status: "blocked", blocked_reason: "BORROWER_OPTED_OUT" })
        .select()
        .single();
      return jsonResponse({ blocked: true, nudge: blockedRow }, 200);
    }

    const { data: cfgRows } = await gate.caller.admin
      .from("config")
      .select("key, value")
      .in("key", ["quiet_hours", "nudge_caps"]);
    const cfg = new Map((cfgRows ?? []).map((r) => [r.key, r.value as Record<string, unknown>]));

    const quiet = (cfg.get("quiet_hours") ?? { start: "19:00", end: "08:00", tz: "Asia/Kolkata" }) as {
      start: string;
      end: string;
      tz?: string;
    };
    const nowDate = overrideIsoTime ? new Date(overrideIsoTime) : new Date();
    const nowMins = minutesInTimeZone(nowDate, quiet.tz ?? "Asia/Kolkata");

    if (isWithinQuietHours(nowMins, quiet.start, quiet.end)) {
      const { data: blockedRow } = await gate.caller.admin
        .from("nudges")
        .insert({
          case_id: caseId,
          channel,
          status: "blocked",
          blocked_reason: `QUIET_HOURS_${quiet.start}_${quiet.end}`,
        })
        .select()
        .single();
      return jsonResponse({ blocked: true, nudge: blockedRow }, 200);
    }

    const caps = (cfg.get("nudge_caps") ?? { per_day: 1, per_week: 3 }) as { per_day: number; per_week: number };
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: recentNudges } = await gate.caller.admin
      .from("nudges")
      .select("id, created_at, status")
      .eq("case_id", caseId)
      .gte("created_at", weekAgo)
      .in("status", ["queued", "sent", "delivered"]);

    const weekCount = (recentNudges ?? []).length;
    const dayCount = (recentNudges ?? []).filter((n) => n.created_at >= dayAgo).length;
    if (dayCount >= caps.per_day || weekCount >= caps.per_week) {
      const { data: blockedRow } = await gate.caller.admin
        .from("nudges")
        .insert({
          case_id: caseId,
          channel,
          status: "blocked",
          blocked_reason: dayCount >= caps.per_day ? "DAILY_CAP_REACHED" : "WEEKLY_CAP_REACHED",
        })
        .select()
        .single();
      return jsonResponse({ blocked: true, nudge: blockedRow }, 200);
    }

    const sentAt = new Date().toISOString();
    const { data: sentRow, error: insErr } = await gate.caller.admin
      .from("nudges")
      .insert({
        case_id: caseId,
        channel,
        status: "sent",
        provider_message_id: `rq_msg_${crypto.randomUUID().slice(0, 10)}`,
        sent_at: sentAt,
      })
      .select()
      .single();
    if (insErr) return jsonResponse({ error: insErr.message }, 400);

    await gate.caller.admin.from("case_events").insert({
      case_id: caseId,
      actor_id: gate.caller.userId,
      event_type: "nudge_dispatched",
      payload: { channel, nudgeId: sentRow.id },
    });

    return jsonResponse({ blocked: false, nudge: sentRow });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
