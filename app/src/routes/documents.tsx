import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "@/modules/documents/documents";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: `${tr("Quality manual")} | Verity` },
      { name: "description", content: tr("Quality manual, procedures and approvals") },
      { property: "og:title", content: `${tr("Quality manual")} | Verity` },
      { property: "og:description", content: tr("Quality manual, procedures and approvals") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocumentsPage,
});
