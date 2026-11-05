import { createFileRoute } from "@tanstack/react-router";
import { HoldDetailPage } from "@/modules/holds/holds";

export const Route = createFileRoute("/holds_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <HoldDetailPage id={id} />;
}
