import { createFileRoute } from "@tanstack/react-router";
import { HoldsPage } from "@/modules/holds/holds";

export const Route = createFileRoute("/holds")({ component: HoldsPage });
