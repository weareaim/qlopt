import { APP_NAME } from "@/app/brand";
import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "@/modules/documents/documents";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/documents")({
  head: () => ({
    meta: [
      { title: `${tr("Quality manual")} | ${APP_NAME}` },
      { name: "description", content: tr("Quality manual, procedures and approvals") },
      { property: "og:title", content: `${tr("Quality manual")} | ${APP_NAME}` },
      { property: "og:description", content: tr("Quality manual, procedures and approvals") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DocumentsPage,
});
