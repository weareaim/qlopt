// Static demo build: a client-only SPA with seeded sample data and hash URLs,
// for sharing a clickable preview on any static host.
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

process.env.VITE_DEMO = "1";
process.env.VITE_HASH_ROUTER = "1";

export default defineConfig({
  base: "./",
  define: {
    "import.meta.env.VITE_DEMO": JSON.stringify("1"),
    "import.meta.env.VITE_HASH_ROUTER": JSON.stringify("1"),
  },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({ spa: { enabled: true, prerender: { outputPath: "/index.html", crawlLinks: false } } }),
    viteReact(),
  ],
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
});
