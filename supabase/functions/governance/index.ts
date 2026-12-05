import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireRole } from "../_shared/auth.ts";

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
