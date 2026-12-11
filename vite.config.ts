import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  // allow the sandbox preview host through Vite's host check
  server: { host: true, allowedHosts: true, port: 4173 },
  preview: { host: true, allowedHosts: true, port: 4173 },
  plugins: [react(), tailwindcss()],
  build: { minify: false, sourcemap: false, chunkSizeWarningLimit: 3000 },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
