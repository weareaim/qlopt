// Static demo build: a client-only SPA with seeded sample data and hash URLs,
// for sharing a clickable preview on any static host. Not used by Lovable.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

process.env.VITE_DEMO = "1";
process.env.VITE_HASH_ROUTER = "1";

export default defineConfig({
  nitro: false,
  tanstackStart: {
    spa: { enabled: true, prerender: { outputPath: "/index.html", crawlLinks: false } },
  },
  vite: { base: "./" },
});
