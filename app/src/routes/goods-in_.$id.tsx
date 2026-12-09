import { createFileRoute } from "@tanstack/react-router";
import { DeliveryDetailPage } from "@/modules/goods-in/goods-in";

export const Route = createFileRoute("/goods-in_/$id")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return <DeliveryDetailPage id={id} />;
}
