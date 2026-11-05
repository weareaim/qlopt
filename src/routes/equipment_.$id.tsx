import { createFileRoute } from "@tanstack/react-router";
import { EquipmentDetailPage } from "@/modules/equipment/equipment";

export const Route = createFileRoute("/equipment_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <EquipmentDetailPage id={id} />;
}
