import { createFileRoute } from "@tanstack/react-router";
import { DocumentCategoryPage } from "@/modules/documents/documents";

export const Route = createFileRoute("/documents_/category/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <DocumentCategoryPage id={id} />;
}
