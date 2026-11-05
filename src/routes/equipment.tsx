import { createFileRoute } from "@tanstack/react-router";
import { EquipmentPage } from "@/modules/equipment/equipment";

export const Route = createFileRoute("/equipment")({ component: EquipmentPage });
