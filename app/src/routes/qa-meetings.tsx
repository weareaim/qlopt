import { createFileRoute } from "@tanstack/react-router";
import { QaMeetingsPage } from "@/modules/qa-meetings/qa-meetings";

export const Route = createFileRoute("/qa-meetings")({
  head: () => ({
    meta: [
      { title: "QA/MT overleg" },
      { name: "description", content: "Verslagen van de QA/MT overleggen." },
      { property: "og:title", content: "QA/MT overleg" },
      { property: "og:description", content: "Verslagen van de QA/MT overleggen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QaMeetingsPage,
});
