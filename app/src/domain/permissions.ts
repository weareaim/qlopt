import type { Permission, RoleKey } from "./types";

/** Default role templates. Each organisation can edit these in Settings. */
export const DEFAULT_ROLES: { key: RoleKey; name: string; permissions: Permission[] }[] = [
  {
    key: "admin",
    name: "Administrator",
    permissions: [
      "records.edit",
      "actions.verify",
      "holds.decide",
      "lab.evaluate",
      "suppliers.approve",
      "equipment.release",
      "documents.edit",
      "documents.approve",
      "haccp.manage",
      "agent.configure",
      "settings.manage",
      "people.manage",
    ],
  },
  {
    key: "quality_manager",
    name: "Quality manager",
    permissions: [
      "records.edit",
      "actions.verify",
      "holds.decide",
      "lab.evaluate",
      "suppliers.approve",
      "equipment.release",
      "documents.edit",
      "documents.approve",
      "haccp.manage",
      "agent.configure",
    ],
  },
  {
    key: "quality_coordinator",
    name: "Quality coordinator",
    permissions: ["records.edit", "actions.verify", "lab.evaluate", "documents.edit"],
  },
  { key: "production", name: "Production", permissions: ["records.edit"] },
  { key: "viewer", name: "Viewer", permissions: [] },
];

export const PERMISSION_LABELS: Record<Permission, string> = {
  "records.edit": "Create and edit records",
  "actions.verify": "Verify and close actions",
  "holds.decide": "Release or reject held product",
  "lab.evaluate": "Evaluate lab results",
  "suppliers.approve": "Approve or block suppliers",
  "equipment.release": "Release machines for production",
  "documents.edit": "Draft documents",
  "documents.approve": "Approve documents",
  "haccp.manage": "Manage the HACCP register",
  "agent.configure": "Configure the quality agent",
  "settings.manage": "Manage organisation settings",
  "people.manage": "Manage people and roles",
};

export function hasPermission(permissions: Permission[], p: Permission): boolean {
  return permissions.includes(p);
}
