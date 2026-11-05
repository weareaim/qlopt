import { createFileRoute } from "@tanstack/react-router";
import { TodayPage } from "@/modules/today/today-page";

export const Route = createFileRoute("/")({ component: TodayPage });
