import { createFileRoute } from "@tanstack/react-router";
import { ComplaintDetailPage } from "@/modules/complaints/complaints";

export const Route = createFileRoute("/complaints_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <ComplaintDetailPage id={id} />;
}
