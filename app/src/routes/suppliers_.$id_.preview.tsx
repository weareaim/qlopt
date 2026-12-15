import { createFileRoute } from "@tanstack/react-router";
import { Page, PageHeader } from "@/components/app/page";
import { SupplierPortalPreview } from "@/modules/portal/portal";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/suppliers_/$id_/preview")({ component: RouteComponent });

function RouteComponent() {
  const { id } = Route.useParams();
  return (
    <Page>
      <PageHeader back={{ to: `/suppliers/${id}`, label: tr("Supplier") }} title={tr("Supplier portal")} />
      <SupplierPortalPreview supplierId={id} />
    </Page>
  );
}
