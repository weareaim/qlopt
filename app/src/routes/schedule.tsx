import { createFileRoute } from "@tanstack/react-router";
import { SchedulePage } from "@/modules/schedule/schedule";

export const Route = createFileRoute("/schedule")({ component: SchedulePage });
