import { createFileRoute } from "@tanstack/react-router";
import { MoreIndexPage } from "@/modules/nav/index-pages";

export const Route = createFileRoute("/more")({ component: MoreIndexPage });
