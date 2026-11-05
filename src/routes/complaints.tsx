import { createFileRoute } from "@tanstack/react-router";
import { ComplaintsPage } from "@/modules/complaints/complaints";

export const Route = createFileRoute("/complaints")({ component: ComplaintsPage });
