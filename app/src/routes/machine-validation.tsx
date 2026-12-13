import { createFileRoute } from "@tanstack/react-router";
import { MachineValidationPage } from "@/modules/machine-validation/machine-validation";

export const Route = createFileRoute("/machine-validation")({
  head: () => ({
    meta: [
      { title: "Machinevalidatie" },
      { name: "description", content: "Vrijgave en validatie van nieuwe en gewijzigde machines." },
      { property: "og:title", content: "Machinevalidatie" },
      { property: "og:description", content: "Vrijgave en validatie van nieuwe en gewijzigde machines." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MachineValidationPage,
});
