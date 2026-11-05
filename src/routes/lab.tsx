import { createFileRoute } from "@tanstack/react-router";
import { LabPage } from "@/modules/lab/lab";

export const Route = createFileRoute("/lab")({ component: LabPage });
