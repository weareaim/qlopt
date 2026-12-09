import { createFileRoute } from "@tanstack/react-router";
import { MaintenanceDetailPage } from "@/modules/maintenance/maintenance";

export const Route = createFileRoute("/maintenance_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <MaintenanceDetailPage id={id} />;
}
