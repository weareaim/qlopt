import { createFileRoute } from "@tanstack/react-router";
import { MaintenancePage } from "@/modules/maintenance/maintenance";

export const Route = createFileRoute("/maintenance")({
  head: () => ({
    meta: [
      { title: "Systeemonderhoud" },
      { name: "description", content: "Registraties van onderhoud aan het kwaliteitssysteem." },
      { property: "og:title", content: "Systeemonderhoud" },
      { property: "og:description", content: "Registraties van onderhoud aan het kwaliteitssysteem." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MaintenancePage,
});
