/** Detects missing Postgres RPCs (`PGRST202` / `42883`) so adapters can fall back cleanly across schema revisions. */
export function isMissingRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  return err.code === "PGRST202" || err.code === "42883" || /could not find the function/i.test(err.message ?? "")
}
