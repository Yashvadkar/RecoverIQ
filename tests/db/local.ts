// Live checks require explicit opt-in and dedicated local test credentials.
// Never fall back to the application's .env.local or a remote project.
export const runLive = process.env.RUN_LOCAL_SUPABASE_TESTS === "1"
export const SUPABASE_URL = process.env.TEST_SUPABASE_URL ?? ""
export const ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY ?? ""
export const SERVICE_ROLE_KEY = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ?? ""

if (runLive && (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(SUPABASE_URL) || !ANON_KEY || !SERVICE_ROLE_KEY)) {
  throw new Error("Configure a disposable loopback TEST_SUPABASE_URL and both TEST_SUPABASE keys")
}
