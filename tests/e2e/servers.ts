import { createServer, type ViteDevServer } from "vite"
import { runLive, SUPABASE_URL, ANON_KEY } from "../db/local"

// Own both servers in the runner so teardown never leaves an npm child running.
export default async function startServers() {
  const servers: ViteDevServer[] = []
  const close = async () => { await Promise.all(servers.map((server) => server.close())) }
  try {
    for (const app of ["landing", "portal"]) {
      const server = await createServer({
        configFile: "apps/" + app + "/vite.config.ts",
        mode: "paired",
        server: { host: "localhost" },
        define: app === "portal" ? {
          "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(runLive ? SUPABASE_URL : "http://127.0.0.1:54321"),
          "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(runLive ? ANON_KEY : "offline"),
          "import.meta.env.VITE_ENABLE_DEMO_SWITCHER": JSON.stringify(String(runLive)),
        } : undefined,
      })
      servers.push(server)
      await server.listen()
    }
    return close
  } catch (err) {
    await close()
    throw err
  }
}
