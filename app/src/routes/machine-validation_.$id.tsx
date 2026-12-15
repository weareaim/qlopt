import { createFileRoute } from "@tanstack/react-router";
import { MachineValidationDetailPage } from "@/modules/machine-validation/machine-validation";

export const Route = createFileRoute("/machine-validation_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <MachineValidationDetailPage id={id} />;
}
