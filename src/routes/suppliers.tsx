import { createFileRoute } from "@tanstack/react-router";
import { SuppliersPage } from "@/modules/suppliers/suppliers";

export const Route = createFileRoute("/suppliers")({ component: SuppliersPage });
