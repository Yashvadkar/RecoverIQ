import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireRole } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const gate = await requireRole(req, ["l2_manager", "l1_manager", "executive"]);
  if (!gate.ok) return jsonResponse({ error: gate.message }, gate.status);

  try {
    const { rows } = await req.json() as { rows?: unknown[] };
    if (!Array.isArray(rows) || rows.length === 0) {
      return jsonResponse({ error: "rows JSON array is required" }, 400);
    }
    const { data, error } = await gate.caller.admin.rpc("intake_overdue_accounts", {
      p_rows: rows,
      p_actor: gate.caller.userId,
    });
    if (error) return jsonResponse({ error: error.message }, 400);
    return jsonResponse(data);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
