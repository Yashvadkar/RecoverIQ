import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "")
  const proxyTarget = env.VITE_PROXY_TARGET || "http://localhost:4000"

  return {
    server: {
      port: 5173,
      strictPort: false,
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
          configure: (proxy) => {
            proxy.on("error", (_err, _req, res) => {
              if ("writeHead" in res && !res.headersSent) {
                res.writeHead(503, { "Content-Type": "application/json" })
                res.end(
                  JSON.stringify({
                    success: false,
                    error: {
                      code: "BACKEND_OFFLINE",
                      message: `Express API is not running at ${proxyTarget}`,
                    },
                  })
                )
              }
            })
          },
        },
      },
    },
  }
})
