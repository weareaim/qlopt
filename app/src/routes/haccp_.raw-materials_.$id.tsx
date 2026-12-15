import { createFileRoute } from "@tanstack/react-router";
import { ProductGroupPage } from "@/modules/haccp/raw-materials";

export const Route = createFileRoute("/haccp_/raw-materials_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <ProductGroupPage id={id} />;
}
