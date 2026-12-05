import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireRole } from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const gate = await requireRole(req, ["l2_manager", "l1_manager", "executive"]);
  if (!gate.ok) return jsonResponse({ error: gate.message }, gate.status);

  try {
    const body = await req.json();
    const { action, caseId } = body as Record<string, unknown>;
    if (typeof caseId !== "string" || !caseId) {
      return jsonResponse({ error: "caseId is required" }, 400);
    }

    const { data: targetCase, error: findErr } = await gate.caller.admin
      .from("cases")
      .select("id, branch_id, region_id, status")
      .eq("id", caseId)
      .maybeSingle();
    if (findErr || !targetCase) return jsonResponse({ error: "Case not found" }, 404);

    if (gate.caller.role === "l2_manager" && targetCase.branch_id !== gate.caller.branchId) {
      return jsonResponse({ error: "Case outside branch scope" }, 403);
    }
    if (gate.caller.role === "l1_manager" && targetCase.region_id !== gate.caller.regionId) {
      return jsonResponse({ error: "Case outside region scope" }, 403);
    }

    if (action === "assign_case") {
      const { agentId, channel } = body as { agentId?: string | null; channel?: "field" | "digital" };
      const updatePayload: Record<string, unknown> = {};
      if (agentId !== undefined) updatePayload.assigned_agent_id = agentId;
      if (channel === "field" || channel === "digital") updatePayload.channel = channel;
      if (targetCase.status === "new") updatePayload.status = "assigned";

      const { data, error } = await gate.caller.admin
        .from("cases")
        .update(updatePayload)
        .eq("id", caseId)
        .select()
        .single();
      if (error) return jsonResponse({ error: error.message }, 400);

      await gate.caller.admin.from("case_events").insert({
        case_id: caseId,
        actor_id: gate.caller.userId,
        event_type: "case_assigned",
        payload: { agentId, channel },
      });
      return jsonResponse({ case: data });
    }

    if (action === "escalate_broken_ptp") {
      const { ptpId } = body as { ptpId?: string };
      if (ptpId) {
        await gate.caller.admin
          .from("promises_to_pay")
          .update({ status: "broken", resolved_at: new Date().toISOString() })
          .eq("id", ptpId);
      }
      const { data, error } = await gate.caller.admin
        .from("cases")
        .update({ status: "escalated", channel: "field" })
        .eq("id", caseId)
        .select()
        .single();
      if (error) return jsonResponse({ error: error.message }, 400);

      await gate.caller.admin.from("case_events").insert({
        case_id: caseId,
        actor_id: gate.caller.userId,
        event_type: "broken_ptp_escalated",
        payload: { ptpId: ptpId ?? null },
      });
      return jsonResponse({ case: data });
    }

    if (action === "resolve_dispute") {
      const { disputeId, status, ownerId } = body as {
        disputeId?: string;
        status?: "under_review" | "resolved" | "rejected";
        ownerId?: string | null;
      };
      if (!disputeId || !status) return jsonResponse({ error: "disputeId and status required" }, 400);

      const { data, error } = await gate.caller.admin
        .from("disputes")
        .update({
          status,
          owner_id: ownerId ?? gate.caller.userId,
          resolved_at: status === "resolved" || status === "rejected" ? new Date().toISOString() : null,
        })
        .eq("id", disputeId)
        .select()
        .single();
      if (error) return jsonResponse({ error: error.message }, 400);

      await gate.caller.admin.from("case_events").insert({
        case_id: caseId,
        actor_id: gate.caller.userId,
        event_type: "dispute_updated",
        payload: { disputeId, status },
      });
      return jsonResponse({ dispute: data });
    }

    return jsonResponse({ error: "Unsupported branch-cases action" }, 400);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
