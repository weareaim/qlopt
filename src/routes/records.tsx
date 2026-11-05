import { createFileRoute } from "@tanstack/react-router";
import { RecordsIndexPage } from "@/modules/nav/index-pages";

export const Route = createFileRoute("/records")({ component: RecordsIndexPage });
