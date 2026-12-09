import { createFileRoute } from "@tanstack/react-router";
import { AgentPage } from "@/modules/agent/agent-page";

export const Route = createFileRoute("/agent")({ component: AgentPage });
