import { createFileRoute } from "@tanstack/react-router";
import { HaccpPage } from "@/modules/haccp/haccp";

export const Route = createFileRoute("/haccp")({ component: HaccpPage });
