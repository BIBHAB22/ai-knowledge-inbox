import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Set API_URL if the server runs on another port.
const api = process.env.API_URL ?? "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The browser sees one origin in dev and in production, so no CORS setup is needed.
    proxy: { "/ingest": api, "/items": api, "/query": api, "/health": api },
  },
});
