import { createFileRoute } from "@tanstack/react-router";
import { LabDetailPage } from "@/modules/lab/lab";

export const Route = createFileRoute("/lab_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <LabDetailPage id={id} />;
}
