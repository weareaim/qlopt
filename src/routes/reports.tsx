import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/modules/reports/reports";

export const Route = createFileRoute("/reports")({ component: ReportsPage });
