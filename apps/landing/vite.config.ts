import path from "node:path"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => ({
  // Keep paired development on the configured Next.js staff portal.
  define: mode === "paired" ? {
    "import.meta.env.VITE_PORTAL_URL": JSON.stringify("http://localhost:3001"),
    "import.meta.env.VITE_PORTAL_KIND": JSON.stringify("nextjs"),
  } : undefined,
  root: __dirname,
  envDir: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "../../shared"),
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
}))
