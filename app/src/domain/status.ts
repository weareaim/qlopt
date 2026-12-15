import type { Tone } from "@/components/ui/status";
import type {
  ActionStatus,
  ComplaintStatus,
  FindingStatus,
  HoldStatus,
  LabStatus,
  MvStatus,
  Severity,
  SupplierStatus,
  TaskStatus,
  VersionStatus,
} from "./types";
import { tr } from "@/lib/i18n";

type StatusMap<K extends string> = Record<K, { label: string; tone: Tone }>;

export const ACTION_STATUS: StatusMap<ActionStatus> = {
  draft: {
    get label() {
      return tr("Draft");
    },
    tone: "neutral",
  },
  open: {
    get label() {
      return tr("Handling");
    },
    tone: "primary",
  },
  in_review: {
    get label() {
      return tr("Review (QA meeting)");
    },
    tone: "warn",
  },
  closed: {
    get label() {
      return tr("Archive");
    },
    tone: "good",
  },
};

export const COMPLAINT_STATUS: StatusMap<ComplaintStatus> = {
  new: {
    get label() {
      return tr("New");
    },
    tone: "primary",
  },
  investigating: {
    get label() {
      return tr("Investigating");
    },
    tone: "warn",
  },
  in_review: {
    get label() {
      return tr("In review");
    },
    tone: "warn",
  },
  closed: {
    get label() {
      return tr("Closed");
    },
    tone: "good",
  },
};

export const HOLD_STATUS: StatusMap<HoldStatus> = {
  on_hold: {
    get label() {
      return tr("On hold");
    },
    tone: "bad",
  },
  under_review: {
    get label() {
      return tr("Under review");
    },
    tone: "warn",
  },
  released: {
    get label() {
      return tr("Released");
    },
    tone: "good",
  },
  rejected: {
    get label() {
      return tr("Rejected");
    },
    tone: "neutral",
  },
  destroyed: {
    get label() {
      return tr("Destroyed");
    },
    tone: "neutral",
  },
};

export const LAB_STATUS: StatusMap<LabStatus> = {
  pending: {
    get label() {
      return tr("To evaluate");
    },
    tone: "warn",
  },
  within_spec: {
    get label() {
      return tr("Within spec");
    },
    tone: "good",
  },
  out_of_spec: {
    get label() {
      return tr("Out of spec");
    },
    tone: "bad",
  },
};

export const SUPPLIER_STATUS: StatusMap<SupplierStatus> = {
  approved: {
    get label() {
      return tr("Approved");
    },
    tone: "good",
  },
  conditional: {
    get label() {
      return tr("Conditional");
    },
    tone: "warn",
  },
  blocked: {
    get label() {
      return tr("Blocked");
    },
    tone: "bad",
  },
};

export const TASK_STATUS: StatusMap<TaskStatus> = {
  planned: {
    get label() {
      return tr("Planned");
    },
    tone: "primary",
  },
  done: {
    get label() {
      return tr("Done");
    },
    tone: "good",
  },
  skipped: {
    get label() {
      return tr("Skipped");
    },
    tone: "neutral",
  },
};

export const VERSION_STATUS: StatusMap<VersionStatus> = {
  draft: {
    get label() {
      return tr("Draft");
    },
    tone: "neutral",
  },
  in_review: {
    get label() {
      return tr("Awaiting approval");
    },
    tone: "warn",
  },
  approved: {
    get label() {
      return tr("Approved");
    },
    tone: "good",
  },
  superseded: {
    get label() {
      return tr("Superseded");
    },
    tone: "neutral",
  },
};

export const SEVERITY: StatusMap<Severity> = {
  critical: {
    get label() {
      return tr("Critical");
    },
    tone: "bad",
  },
  warning: {
    get label() {
      return tr("Attention");
    },
    tone: "warn",
  },
  info: {
    get label() {
      return tr("For information");
    },
    tone: "primary",
  },
};

export const FINDING_STATUS: StatusMap<FindingStatus> = {
  open: {
    get label() {
      return tr("Open");
    },
    tone: "primary",
  },
  accepted: {
    get label() {
      return tr("Accepted");
    },
    tone: "good",
  },
  resolved: {
    get label() {
      return tr("Resolved");
    },
    tone: "good",
  },
  dismissed: {
    get label() {
      return tr("Dismissed");
    },
    tone: "neutral",
  },
};

export const MV_STATUS: StatusMap<MvStatus> = {
  open: {
    get label() {
      return tr("In progress");
    },
    tone: "primary",
  },
  released: {
    get label() {
      return tr("Released for production");
    },
    tone: "good",
  },
  conditional: {
    get label() {
      return tr("Released under conditions");
    },
    tone: "warn",
  },
  rejected: {
    get label() {
      return tr("Not released");
    },
    tone: "bad",
  },
};
