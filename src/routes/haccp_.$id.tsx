import { createFileRoute } from "@tanstack/react-router";
import { ControlPointPage } from "@/modules/haccp/haccp";

export const Route = createFileRoute("/haccp_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <ControlPointPage id={id} />;
}
