import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "http://127.0.0.1:54321";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export interface VerifiedCaller {
  admin: SupabaseClient;
  userId: string;
  role: "agent" | "l2_manager" | "l1_manager" | "executive";
  branchId: string | null;
  regionId: string | null;
}

export async function requireRole(
  req: Request,
  allowedRoles: Array<VerifiedCaller["role"]>,
): Promise<{ ok: true; caller: VerifiedCaller } | { ok: false; status: number; message: string }> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, message: "Missing bearer token" };
  }

  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return { ok: false, status: 401, message: "Invalid session token" };
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .select("id, role, branch_id, region_id, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profErr || !profile || !profile.is_active) {
    return { ok: false, status: 403, message: "Active staff profile required" };
  }
  if (!allowedRoles.includes(profile.role)) {
    return { ok: false, status: 403, message: `Role '${profile.role}' is not permitted` };
  }

  return {
    ok: true,
    caller: {
      admin,
      userId: profile.id,
      role: profile.role,
      branchId: profile.branch_id,
      regionId: profile.region_id,
    },
  };
}
