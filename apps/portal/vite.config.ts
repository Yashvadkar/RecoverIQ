import path from "node:path"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: __dirname,
  envDir: __dirname,
  plugins: [react(), {
    name: "connected-demo",
    configureServer(server) {
      if (server.config.mode !== "paired") return
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== "/pay/demo") return next()
        res.writeHead(302, { Location: "http://localhost:3001/p/demo/resolve" })
        res.end()
      })
    },
  }],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "../../shared"),
    },
  },
  server: {
    host: true,
    port: 5174,
    strictPort: true,
  },
  preview: {
    port: 4174,
    strictPort: true,
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@supabase/")) return "supabase"
        },
      },
    },
  },
})
