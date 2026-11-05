import { createFileRoute } from "@tanstack/react-router";
import { ActionsPage } from "@/modules/actions/actions";

export const Route = createFileRoute("/actions")({ component: ActionsPage });
