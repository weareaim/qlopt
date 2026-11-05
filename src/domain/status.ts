import type { Tone } from "@/components/ui/status";
import type {
  ActionStatus,
  ComplaintStatus,
  FindingStatus,
  HoldStatus,
  LabStatus,
  Severity,
  SupplierStatus,
  TaskStatus,
  VersionStatus,
} from "./types";

type StatusMap<K extends string> = Record<K, { label: string; tone: Tone }>;

export const ACTION_STATUS: StatusMap<ActionStatus> = {
  draft: { label: "Draft", tone: "neutral" },
  open: { label: "Open", tone: "primary" },
  in_review: { label: "In review", tone: "warn" },
  closed: { label: "Closed", tone: "good" },
};

export const COMPLAINT_STATUS: StatusMap<ComplaintStatus> = {
  new: { label: "New", tone: "primary" },
  investigating: { label: "Investigating", tone: "warn" },
  in_review: { label: "In review", tone: "warn" },
  closed: { label: "Closed", tone: "good" },
};

export const HOLD_STATUS: StatusMap<HoldStatus> = {
  on_hold: { label: "On hold", tone: "bad" },
  under_review: { label: "Under review", tone: "warn" },
  released: { label: "Released", tone: "good" },
  rejected: { label: "Rejected", tone: "neutral" },
  destroyed: { label: "Destroyed", tone: "neutral" },
};

export const LAB_STATUS: StatusMap<LabStatus> = {
  pending: { label: "To evaluate", tone: "warn" },
  within_spec: { label: "Within spec", tone: "good" },
  out_of_spec: { label: "Out of spec", tone: "bad" },
};

export const SUPPLIER_STATUS: StatusMap<SupplierStatus> = {
  approved: { label: "Approved", tone: "good" },
  conditional: { label: "Conditional", tone: "warn" },
  blocked: { label: "Blocked", tone: "bad" },
};

export const TASK_STATUS: StatusMap<TaskStatus> = {
  planned: { label: "Planned", tone: "primary" },
  done: { label: "Done", tone: "good" },
  skipped: { label: "Skipped", tone: "neutral" },
};

export const VERSION_STATUS: StatusMap<VersionStatus> = {
  draft: { label: "Draft", tone: "neutral" },
  in_review: { label: "Awaiting approval", tone: "warn" },
  approved: { label: "Approved", tone: "good" },
  superseded: { label: "Superseded", tone: "neutral" },
};

export const SEVERITY: StatusMap<Severity> = {
  critical: { label: "Critical", tone: "bad" },
  warning: { label: "Attention", tone: "warn" },
  info: { label: "For information", tone: "primary" },
};

export const FINDING_STATUS: StatusMap<FindingStatus> = {
  open: { label: "Open", tone: "primary" },
  accepted: { label: "Accepted", tone: "good" },
  resolved: { label: "Resolved", tone: "good" },
  dismissed: { label: "Dismissed", tone: "neutral" },
};
