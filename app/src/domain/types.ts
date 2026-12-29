// Domain model. Field names match the database columns (snake_case) one to one,
// so the same rows flow through the demo store and Postgres unchanged.

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;

export interface BaseRow {
  id: ID;
  organization_id: ID;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface Organization extends BaseRow {
  name: string;
  legal_name: string | null;
  sites: string[];
  standards: string[]; // e.g. ["IFS Food 8", "BRCGS 9"]
  language: "en" | "nl";
  /** Modules (on unless false) and switches such as supplier_reminders (off unless true). */
  modules: Record<ModuleKey, boolean> & { supplier_reminders?: boolean };
  timezone: string;
}

export type ModuleKey =
  | "actions"
  | "complaints"
  | "holds"
  | "lab"
  | "haccp"
  | "suppliers"
  | "receiving"
  | "equipment"
  | "machine_validation"
  | "schedule"
  | "documents"
  | "reports"
  | "agent";

export type RoleKey = "admin" | "quality_manager" | "quality_coordinator" | "production" | "viewer";

export interface Role extends BaseRow {
  key: RoleKey | string;
  name: string;
  permissions: Permission[];
}

export type Permission =
  | "records.edit"
  | "actions.verify"
  | "holds.decide"
  | "lab.evaluate"
  | "suppliers.approve"
  | "equipment.release"
  | "documents.edit"
  | "documents.approve"
  | "haccp.manage"
  | "agent.configure"
  | "settings.manage"
  | "people.manage";

export interface Person extends BaseRow {
  user_id: ID | null;
  full_name: string;
  email: string;
  role_key: string;
  department: string | null;
  active: boolean;
  /** The person's own UI language; null follows the organisation. */
  locale?: "en" | "nl" | null;
}

export interface ListItem extends BaseRow {
  list_key: string; // complaint_category, hold_reason, equipment_type, sample_type, department, activity_type
  value: string;
  label: string;
  sort: number;
  active: boolean;
}

// HACCP register
export type ControlType = "CCP" | "OPRP" | "PRP";
export interface ControlPoint extends BaseRow {
  code: string;
  name: string;
  type: ControlType;
  process_step: string;
  hazard: string;
  limit_min: number | null;
  limit_max: number | null;
  unit: string | null;
  monitoring: string;
  frequency_per_day: number | null;
  corrective_action: string;
  responsible_role: string | null;
  active: boolean;
}

export interface Measurement extends BaseRow {
  control_point_id: ID;
  batch: string;
  product: string | null;
  value: number | null;
  passed: boolean | null; // for pass/fail checks such as metal detection
  measured_at: ISODateTime;
  measured_by: string;
  note: string | null;
}

// Lab
export interface LimitSet extends BaseRow {
  name: string;
  sample_type: string;
  parameters: LimitParameter[];
}
export interface LimitParameter {
  parameter: string;
  unit: string;
  max: number | null;
  min: number | null;
  absent: boolean; // "absent in 25 g" style criterion
}
export interface LabResultValue {
  parameter: string;
  value: string; // as reported, e.g. "<10", "1.2x10^3", "not detected"
}
export type LabStatus = "pending" | "within_spec" | "out_of_spec";
export interface LabResult extends BaseRow {
  number: string;
  sample_type: string;
  product: string;
  batch: string | null;
  supplier_id: ID | null;
  sampled_on: ISODate;
  received_on: ISODate | null;
  laboratory: string | null;
  limit_set_id: ID | null;
  results: LabResultValue[];
  status: LabStatus;
  evaluated_by: string | null;
  note: string | null;
}

// CAPA
export type ActionStatus = "draft" | "open" | "in_review" | "closed";
export interface Action extends BaseRow {
  number: string;
  title: string;
  description: string | null;
  source_type: string | null; // complaint, hold, lab, audit, finding, ...
  source_id: ID | null;
  source_label: string | null;
  owner_id: ID | null;
  due_date: ISODate | null;
  food_safety: boolean;
  root_cause_required: boolean;
  related_to: "quality" | "food_safety" | "other" | null;
  control_point_id: ID | null;
  review_note: string | null;
  root_cause: string | null;
  action_taken: string | null;
  preventive_action: string | null;
  status: ActionStatus;
  verified_by: string | null;
  closed_at: ISODateTime | null;
  created_by_agent: boolean;
  submitted_by?: string | null; // who submitted for verification; may not verify
}

// Complaints
export type ComplaintStatus = "new" | "investigating" | "in_review" | "closed";
export interface Complaint extends BaseRow {
  number: string;
  received_on: ISODate;
  kind: "customer" | "supplier" | "internal" | "consumer";
  category: string;
  product: string;
  batch: string | null;
  party: string | null;
  description: string;
  food_safety: boolean;
  handler_id: ID | null;
  root_cause: string | null;
  action_taken: string | null;
  status: ComplaintStatus;
  submitted_by?: string | null; // who submitted for review; may not close
}

// Non-conforming product
export type HoldStatus = "on_hold" | "under_review" | "released" | "rejected" | "destroyed";
export interface Hold extends BaseRow {
  number: string;
  item: string;
  item_kind: "finished" | "raw_material" | "packaging" | "other";
  batch: string;
  quantity: number | null;
  unit: string | null;
  location: string | null;
  reason: string;
  source_type: string | null;
  source_id: ID | null;
  source_label: string | null;
  status: HoldStatus;
  decision_note: string | null;
  decided_by: string | null;
  decided_at: ISODateTime | null;
  created_by_agent: boolean;
}

// Suppliers
export type SupplierStatus = "approved" | "conditional" | "blocked";
export interface Certificate {
  scheme: string;
  valid_until: ISODate;
}
export interface Supplier extends BaseRow {
  name: string;
  kind: string;
  materials: string[];
  country: string | null;
  status: SupplierStatus;
  risk: "low" | "medium" | "high";
  certificates: Certificate[];
  specification_valid_until: ISODate | null;
  last_assessed_on: ISODate | null;
  next_review_on: ISODate | null;
  score: number | null; // 0-40
  contact_email: string | null;
  status_note?: string | null; // reason for the latest status change
  /** Keys of the supplier types: together they decide which documents are asked. */
  supplier_types?: string[];
  /** Supplier number in the ERP. */
  external_ref?: string | null;
  /** Allowed provisionally without full approval (customer-prescribed, through an agent, scarcity). */
  exception_reason?: "customer" | "agent" | "scarcity" | null;
  exception_note?: string | null;
  exception_by?: string | null;
  exception_at?: ISODateTime | null;
  inactive?: boolean;
  profile?: Record<string, string | string[]>;
}

// Goods in
export interface Delivery extends BaseRow {
  number: string;
  received_on: ISODate;
  supplier_id: ID;
  material: string;
  batch: string;
  quantity: number | null;
  unit: string | null;
  temperature: number | null;
  certificate_received: boolean;
  status: "accepted" | "on_hold" | "rejected";
  received_by: string | null;
  status_note?: string | null;
}

// Equipment & calibration
export interface Equipment extends BaseRow {
  code: string;
  name: string;
  kind: string;
  location: string | null;
  tolerance: string | null;
  interval_months: number;
  last_calibrated_on: ISODate | null;
  next_due_on: ISODate | null;
  active: boolean;
  last_calibration_passed?: boolean | null;
  last_certificate_ref?: string | null;
}

// Schedule
export type TaskStatus = "planned" | "done" | "skipped";
export interface Task extends BaseRow {
  title: string;
  kind: string;
  due_date: ISODate;
  assignee_id: ID | null;
  status: TaskStatus;
  completed_at: ISODateTime | null;
  note: string | null;
  recurrence: string | null; // "monthly", "weekly", "quarterly", "yearly" or null
  created_by_agent: boolean;
}

// Documents
export type VersionStatus = "draft" | "in_review" | "approved" | "superseded";
/** A chapter of the quality manual. Codes of new documents are its prefix plus a number (PRP-03). */
export interface DocumentCategory extends BaseRow {
  number: number;
  prefix: string;
  name: string;
  description: string | null;
  icon: string;
  active: boolean;
}
export interface DocumentRow extends BaseRow {
  code: string;
  title: string;
  category_id: ID | null;
  /** Older free-text grouping, only on documents from before categories. */
  section?: string | null;
  owner_id: ID | null;
  review_due_on: ISODate | null;
  current_version: string | null;
  read_and_understood: boolean;
}
export interface DocumentVersion extends BaseRow {
  document_id: ID;
  version: string;
  status: VersionStatus;
  change_reason: string;
  body: string | null;
  file_name: string | null;
  /** Uploaded file (PDF, Word, ...) in storage; a version has text, a file, or both. */
  storage_path?: string | null;
  mime_type?: string | null;
  file_size?: number | null;
  submitted_by: string | null;
  submitted_at: ISODateTime | null;
  approved_by: string | null;
  approved_at: ISODateTime | null;
  authors?: string[]; // everyone who wrote or edited this version; none of them may approve it
}

// Agent
export type Severity = "info" | "warning" | "critical";
export type Autonomy = "signal" | "prepare" | "act";
export type FindingStatus = "open" | "accepted" | "resolved" | "dismissed";
export interface Evidence {
  label: string;
  value: string;
}
export interface Proposal {
  kind: "action" | "hold" | "task" | "message";
  title: string;
  fields: Record<string, unknown>;
}
export interface Finding extends BaseRow {
  rule_key: string;
  fingerprint: string; // stable key so the agent never raises the same finding twice
  severity: Severity;
  title: string;
  detail: string;
  source_type: string;
  source_id: ID | null;
  source_label: string;
  evidence: Evidence[];
  autonomy: Autonomy;
  proposal: Proposal | null;
  outcome: string | null; // what the agent did on its own (act level)
  status: FindingStatus;
  handled_by: string | null;
  handled_at: ISODateTime | null;
}
export interface AgentRuleSetting extends BaseRow {
  rule_key: string;
  enabled: boolean;
  autonomy: Autonomy;
  params: Record<string, number>;
}
export interface AgentRun extends BaseRow {
  started_at: ISODateTime;
  finished_at: ISODateTime | null;
  checked: number;
  new_findings: number;
  actions_taken: number;
  trigger: "schedule" | "manual";
}

// Audit trail
export interface AuditEntry {
  id: ID;
  organization_id: ID;
  table_name: string;
  row_id: ID;
  action: "insert" | "update" | "delete";
  changes: Record<string, unknown> | null;
  actor_id: ID | null;
  actor_name: string;
  actor_kind: "user" | "agent";
  at: ISODateTime;
}

// System maintenance
export interface SystemMaintenance extends BaseRow {
  number: string;
  performed_on: ISODate;
  maintenance_type: string;
  note: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
}

// QA/MT meeting
export interface QaMeeting extends BaseRow {
  number: string;
  meeting_date: ISODate;
  attendees: string | null;
  opening: string | null;
  action_items: string | null;
  complaints: string | null;
  maintenance: string | null;
  analyses: string | null;
  development: string | null;
  ccp: string | null;
  other: string | null;
  status: "draft" | "archived";
  archived_at: ISODateTime | null;
  archived_by: string | null;
}

// Machine validation (release dossier for a new, replaced, changed or moved machine)
export type MvClass = "A" | "B" | "C";
export type MvStatus = "open" | "released" | "conditional" | "rejected";
export type MvCheckStatus = "ok" | "nok" | "na";

export interface MvFile {
  path: string;
  name: string;
  size: number;
  mime: string | null;
}

export interface MvCheck {
  status?: MvCheckStatus;
  evidence?: string;
  files?: MvFile[];
}

/** Who fills in a field, question or check (keys of the sign-off disciplines), and whether it must be
 *  filled before release. Roles are a guide and a filter; "required" is enforced by the database (0023). */
export interface MvAssignment {
  roles?: string[];
  required?: boolean;
}

export interface MvTemplateField extends MvAssignment {
  key: string;
  label: string;
  group: string;
  type: "text" | "date" | "textarea" | "select" | "department";
  options?: string[];
  placeholder?: string;
}

/** The checklist as copied into a dossier. Texts are English source texts, shown through tr(). Keys never change. */
export interface MvTemplate {
  version: string;
  fields: MvTemplateField[];
  questions: ({ key: string; text: string; class: MvClass } & MvAssignment)[];
  groups: {
    key: string;
    title: string;
    notice?: string;
    /** No list: the group applies to every class. */
    classes?: MvClass[];
    items: ({ key: string; text: string } & MvAssignment)[];
  }[];
  classes: Record<MvClass, { label: string; note: string; why: string; cleaning: string }>;
  signoffs: { key: string; label: string; classes?: MvClass[] }[];
}

export interface MachineValidation extends BaseRow {
  number: string;
  title: string;
  equipment_id: ID | null;
  template: MvTemplate;
  fields: Record<string, string>;
  /** Question key to answer; null or missing is not answered yet. */
  decision: Record<string, boolean | null>;
  /** Set by the database from the decision. */
  risk_class: MvClass | null;
  checks: Record<string, MvCheck>;
  /** General attachments of the dossier: quotation, manual, CE declaration. */
  files: MvFile[];
  status: MvStatus;
  go_live_on: ISODate | null;
  qa_conclusion: string | null;
  release_conditions: string | null;
  valid_for: string | null;
  decided_by: string | null;
  decided_at: ISODateTime | null;
}

export interface MachineValidationSignoff extends BaseRow {
  validation_id: ID;
  discipline: string;
  person_id: ID | null;
  person_name: string;
  note: string | null;
  signed_at: ISODateTime;
}

// Hazard analysis of raw materials (risk register per product group, NVWA Informatieblad 64)
export type HazardCategory = "microbiological" | "chemical" | "physical" | "allergen";
export type RiskLevel = "low" | "medium" | "high";
export type HazardControl = "supplier" | "own_process" | "both";

export interface HazardMethod extends BaseRow {
  scale: number;
  medium_from: number;
  high_from: number;
  secure_levels: RiskLevel[];
}

export interface ProductGroup extends BaseRow {
  code: string;
  name: string;
  description: string | null;
  external_ref: string | null;
  archived_at: ISODateTime | null;
  archived_by: string | null;
}

export interface Hazard extends BaseRow {
  product_group_id: ID;
  name: string;
  category: HazardCategory;
  likelihood: number | null;
  severity: number | null;
  /** Set by the database from likelihood x severity, unless risk_source is outcome or manual. */
  risk_level: RiskLevel | null;
  risk_source: "score" | "outcome" | "manual" | null;
  /** "2 x 3 = 6", the class from the source ("Hoog"), or the reason for a hand-set outcome. */
  risk_raw: string | null;
  /** To be secured through the supplier: follows from the outcome and the method. */
  relevant: boolean;
  control: HazardControl;
  rationale: string | null;
  source: "manual" | "import";
  external_ref: string | null;
  archived_at: ISODateTime | null;
  archived_by: string | null;
}

export interface HazardImport extends BaseRow {
  version: number;
  file_path: string | null;
  file_name: string;
  summary: Record<string, number>;
  imported_by: string | null;
}

// Supplier management: types, document types, documents with versions, articles
export interface SupplierType extends BaseRow {
  key: string;
  name: string;
  kind: "goods" | "service";
  description: string | null;
  uses_product_groups: boolean;
  active: boolean;
  sort: number;
}

export interface SupplierDocumentType extends BaseRow {
  key: string;
  name: string;
  scope: "supplier" | "article";
  supplier_types: string[];
  validity_months: number | null;
  required: boolean;
  alt_group: string | null;
  required_when: string | null;
  section: string | null;
  is_certificate: boolean;
  /** Can be filled in online with this form (a key of src/domain/forms). */
  form?: string | null;
  active: boolean;
  description: string | null;
  sort: number;
}

/** Per standard form: the questions this organisation does not ask. */
export interface FormSettings extends BaseRow {
  form_key: string;
  hidden: string[];
  updated_by: string | null;
}

/** The organisation's own checklist for machine validation (new dossiers copy it). */
export interface MachineValidationTemplateRow extends BaseRow {
  template: MvTemplate;
  updated_by: string | null;
}

/** A form being filled in: one per supplier, document type and article. */
export interface FormDraft extends BaseRow {
  supplier_id: ID;
  type_key: string;
  article_id: ID | null;
  data: Record<string, string | string[]>;
  step: number;
  updated_by: string | null;
}

export type SupplierDocumentStatus = "submitted" | "approved" | "rejected";

export interface SupplierDocument extends BaseRow {
  supplier_id: ID;
  article_id: ID | null;
  type_key: string;
  version: number;
  file_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  size: number | null;
  scheme: string | null;
  issuer: string | null;
  valid_until: ISODate | null;
  status: SupplierDocumentStatus;
  note: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: ISODateTime | null;
  uploaded_by: string | null;
  uploaded_via: "qa" | "supplier" | "import" | "conversion";
  form_data: Record<string, unknown> | null;
}

/** A contact person of a supplier who signs in to the supplier portal (never a member of the organisation). */
export interface SupplierContact extends BaseRow {
  supplier_id: ID;
  full_name: string;
  email: string;
  locale: "nl" | "en";
  active: boolean;
  /** Set by the server when the contact is invited. */
  user_id?: ID | null;
  invited_at?: ISODateTime | null;
  invited_by?: string | null;
  accepted_at?: ISODateTime | null;
  last_reminded_at?: ISODateTime | null;
}

export interface SupplierArticle extends BaseRow {
  supplier_id: ID;
  article_number: string;
  name: string;
  /** Which of the supplier's types this article belongs to; null follows from the supplier (articleTypeOf). */
  supplier_type?: string | null;
  product_group_id: ID | null;
  product_type: "trade" | "private_label" | "processing" | null;
  category: "chilled" | "ambient" | "packaging" | "cleaning" | null;
  discontinued: boolean;
  ean: string | null;
  packaging_level: "primary" | "secondary" | "tertiary" | null;
  shelf_life_days: number | null;
  ph: number | null;
  aw: number | null;
  /** False: no Listeria assessment (listeriaApplies). Null: not known yet, step 1 of the tree asks. */
  ready_to_eat?: boolean | null;
  /** Set by QA, checked by the database (listeria_evaluate); void when answers or product data change. */
  listeria_outcome?: ListeriaOutcome | null;
  listeria_decided_by?: string | null;
  listeria_decided_at?: ISODateTime | null;
}

export type ListeriaOutcome =
  "not_rte" | "footnote4" | "category_1_1" | "no_growth" | "study_ok" | "not_assured";
export type ListeriaQuestion = "reduction" | "heat" | "infant" | "frozen" | "no_growth" | "study";

export interface ListeriaAnswer extends BaseRow {
  article_id: ID;
  question_key: ListeriaQuestion;
  value: boolean;
  source: "qa" | "supplier";
  answered_by: string | null;
  answered_at: ISODateTime;
}

export interface SupplierProductGroup extends BaseRow {
  supplier_id: ID;
  product_group_id: ID;
  analysis_frequency: "monthly" | "bimonthly" | "quarterly" | "half_yearly" | "yearly" | null;
  frequency_rationale: string | null;
  product_type?: "trade" | "private_label" | "processing" | null;
  audit_on?: ISODate | null;
  audit_result?: "approved" | "rejected" | null;
  audit_includes_analyses?: boolean;
  auditor?: string | null;
  audit_notes?: string | null;
  frequency_decided_by?: string | null;
  frequency_decided_at?: ISODateTime | null;
}

/** A decision QA takes along the way, with its rationale (open ones are still to decide). */
export interface Position extends BaseRow {
  key: string;
  title: string;
  question: string | null;
  status: "open" | "decided";
  value: string | null;
  rationale: string | null;
  decided_by: string | null;
  decided_at: ISODateTime | null;
  sort: number;
}

/** A key for the ERP link; only the hash is stored. */
export interface ApiKey extends BaseRow {
  name: string;
  prefix: string;
  hash?: string;
  created_by: string | null;
  last_used_at: ISODateTime | null;
  revoked_at: ISODateTime | null;
}

export interface Tables {
  organizations: Organization;
  roles: Role;
  people: Person;
  list_items: ListItem;
  control_points: ControlPoint;
  measurements: Measurement;
  limit_sets: LimitSet;
  lab_results: LabResult;
  actions: Action;
  complaints: Complaint;
  holds: Hold;
  suppliers: Supplier;
  deliveries: Delivery;
  equipment: Equipment;
  system_maintenance: SystemMaintenance;
  qa_meetings: QaMeeting;
  machine_validations: MachineValidation;
  machine_validation_signoffs: MachineValidationSignoff;
  hazard_methods: HazardMethod;
  product_groups: ProductGroup;
  hazards: Hazard;
  hazard_imports: HazardImport;
  supplier_types: SupplierType;
  supplier_document_types: SupplierDocumentType;
  supplier_articles: SupplierArticle;
  supplier_contacts: SupplierContact;
  form_drafts: FormDraft;
  form_settings: FormSettings;
  machine_validation_templates: MachineValidationTemplateRow;
  listeria_answers: ListeriaAnswer;
  positions: Position;
  api_keys: ApiKey;
  supplier_product_groups: SupplierProductGroup;
  supplier_documents: SupplierDocument;
  tasks: Task;
  document_categories: DocumentCategory;
  documents: DocumentRow;
  document_versions: DocumentVersion;
  findings: Finding;
  agent_rules: AgentRuleSetting;
  agent_runs: AgentRun;
}
export type TableName = keyof Tables;
