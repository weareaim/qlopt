import { createFileRoute } from "@tanstack/react-router";
import { ActionDetailPage } from "@/modules/actions/actions";

export const Route = createFileRoute("/actions_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <ActionDetailPage id={id} />;
}
