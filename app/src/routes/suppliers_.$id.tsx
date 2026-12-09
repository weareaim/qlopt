import { createFileRoute } from "@tanstack/react-router";
import { SupplierDetailPage } from "@/modules/suppliers/suppliers";

export const Route = createFileRoute("/suppliers_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <SupplierDetailPage id={id} />;
}
