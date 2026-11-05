import { createFileRoute } from "@tanstack/react-router";
import { DocumentDetailPage } from "@/modules/documents/documents";

export const Route = createFileRoute("/documents_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <DocumentDetailPage id={id} />;
}
