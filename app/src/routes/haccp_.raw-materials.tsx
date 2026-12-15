import { createFileRoute } from "@tanstack/react-router";
import { RawMaterialsPage } from "@/modules/haccp/raw-materials";

export const Route = createFileRoute("/haccp_/raw-materials")({
  head: () => ({ meta: [{ title: "Gevarenanalyse grondstoffen" }] }),
  component: RawMaterialsPage,
});
