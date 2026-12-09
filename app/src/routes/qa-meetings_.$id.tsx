import { createFileRoute } from "@tanstack/react-router";
import { QaMeetingDetailPage } from "@/modules/qa-meetings/qa-meetings";

export const Route = createFileRoute("/qa-meetings_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <QaMeetingDetailPage id={id} />;
}
