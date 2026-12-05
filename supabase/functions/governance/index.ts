import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireRole } from "../_shared/auth.ts";

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateConfigValue(key: string, value: unknown): string | null {
  if (key === "default_missed_emis") {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 24) {
      return "default_missed_emis must be an integer between 1 and 24";
    }
    return null;
  }
  if (key === "field_risk_threshold") {
    if (typeof value !== "number" || value < 0 || value > 100) {
      return "field_risk_threshold must be between 0 and 100";
    }
    return null;
  }
  if (key === "quiet_hours") {
    if (typeof value !== "object" || value === null) return "quiet_hours must be an object";
    const { start, end, tz } = value as { start?: unknown; end?: unknown; tz?: unknown };
    if (typeof start !== "string" || !HHMM_RE.test(start) || typeof end !== "string" || !HHMM_RE.test(end)) {
      return "quiet_hours start/end must use 24-hour HH:MM format";
    }
    if (tz !== undefined && (typeof tz !== "string" || !tz.trim())) {
      return "quiet_hours tz must be a valid timezone string";
    }
    return null;
  }
  if (key === "nudge_caps") {
    if (typeof value !== "object" || value === null) return "nudge_caps must be an object";
    const { per_day, per_week } = value as { per_day?: unknown; per_week?: unknown };
    if (typeof per_day !== "number" || typeof per_week !== "number" || per_day < 1 || per_week < per_day) {
      return "nudge_caps require numeric per_day >= 1 and per_week >= per_day";
    }
    return null;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const { action } = body as Record<string, unknown>;

    if (action === "update_config") {
      const gate = await requireRole(req, ["executive"]);
      if (!gate.ok) return jsonResponse({ error: gate.message }, gate.status);

      const { key, value } = body as { key?: string; value?: unknown };
      if (!key || value === undefined) {
        return jsonResponse({ error: "key and value required" }, 400);
      }
      const validationError = validateConfigValue(key, value);
      if (validationError) return jsonResponse({ error: validationError }, 400);

      const { data, error } = await gate.caller.admin
        .from("config")
        .update({ value, updated_by: gate.caller.userId, updated_at: new Date().toISOString() })
        .eq("key", key)
        .select()
        .single();
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ config: data });
    }

    if (action === "review_weight_proposal") {
      const gate = await requireRole(req, ["l1_manager", "executive"]);
      if (!gate.ok) return jsonResponse({ error: gate.message }, gate.status);

      const { proposalId, decision } = body as { proposalId?: string; decision?: "approved" | "rejected" };
      if (!proposalId || (decision !== "approved" && decision !== "rejected")) {
        return jsonResponse({ error: "proposalId and valid decision required" }, 400);
      }

      const { data, error } = await gate.caller.admin
        .from("weight_proposals")
        .update({
          status: decision,
          reviewed_by: gate.caller.userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", proposalId)
        .eq("status", "pending")
        .select()
        .single();
      if (error) return jsonResponse({ error: error.message }, 400);
      return jsonResponse({ proposal: data });
    }

    return jsonResponse({ error: "Unsupported governance action" }, 400);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
