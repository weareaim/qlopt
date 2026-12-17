// Settings, arranged per module. Each module has steps; the setup wizard walks through them and the
// "All settings" view shows them on one page. This file is data only (no components), so it can be tested:
// every setting lives in exactly one module, and a step's status follows from the data, not from a flag.
import type { ModuleKey, Permission } from "@/domain/types";
import { tr } from "@/lib/i18n";

/** Settings screens that are not a plain list or a set of agent rules. Mapped to components in modules.tsx. */
export type PanelId =
  | "org-details"
  | "org-language"
  | "org-standards"
  | "people"
  | "roles"
  | "agent-intro"
  | "agent-all"
  | "data-sources"
  | "api-keys"
  | "limit-sets"
  | "control-points"
  | "hazard-analysis"
  | "goods-in-basis"
  | "supplier-start"
  | "supplier-types"
  | "supplier-documents"
  | "supplier-forms"
  | "supplier-import"
  | "supplier-positions"
  | "supplier-reminders"
  | "mv-questions"
  | "mv-checks"
  | "mv-roles"
  | "doc-chapters";

export type StepKind =
  | { type: "list"; listKey: string }
  | { type: "rules"; ruleKeys: string[] }
  | { type: "panel"; panel: PanelId };

/** What the status checks look at. Collected once by useSetupFacts. */
export interface SetupFacts {
  org: { name: string; legal_name: string | null; sites: string[]; standards: string[] };
  /** Active items per list key. */
  lists: Record<string, number>;
  activePeople: number;
  limitSets: number;
  controlPoints: number;
  productGroups: number;
  supplierTypes: number;
  documentTypes: number;
  suppliers: number;
  chapters: number;
  openPositions: number;
}

export interface Choice {
  label: string;
  effect: string;
}

export interface StepDef {
  key: string;
  title: () => string;
  /** What this setting means, in one or two sentences. */
  what: () => string;
  /** The options and what each one does. */
  choices?: () => Choice[];
  /** What we advise for a company starting out. */
  advice?: () => string;
  kind: StepKind;
  /** Who may change it; others see it read-only. */
  permission: Permission;
  /** Done when this returns true. Steps without a check are optional: the defaults work. */
  check?: (f: SetupFacts) => boolean;
  /** Shown again in another module as context; the setting itself lives elsewhere. */
  repeat?: boolean;
}

export type SetupKey =
  | "organisation"
  | "people"
  | "agent"
  | "connections"
  | "actions"
  | "complaints"
  | "holds"
  | "lab"
  | "haccp"
  | "receiving"
  | "suppliers"
  | "equipment"
  | "machine_validation"
  | "documents"
  | "schedule"
  | "maintenance"
  | "reports";

export interface ModuleDef {
  key: SetupKey;
  group: "general" | "module";
  /** The switch that shows or hides the module in the menu. Absent: always on. */
  module?: ModuleKey;
  title: () => string;
  description: () => string;
  /** The module's own page, opened from the last wizard step. */
  open?: string;
  steps: StepDef[];
}

// ---------------------------------------------------------------------------
// Shared texts
// ---------------------------------------------------------------------------

const listChoices = (): Choice[] => [
  { label: tr("Add"), effect: tr("The new item is offered in the forms straight away.") },
  {
    label: tr("Rename"),
    effect: tr("New records get the new name. Records already made keep the name they were saved with."),
  },
  {
    label: tr("Switch off"),
    effect: tr("No longer offered for new records. Existing records keep it, so history stays readable."),
  },
  { label: tr("Change the order"), effect: tr("The order here is the order in the pick list.") },
];

const rulesChoices = (): Choice[] => [
  { label: tr("Off"), effect: tr("The agent skips this rule. Nothing is flagged.") },
  {
    label: tr("Signal"),
    effect: tr("Raises a finding with its evidence. A person decides what happens next."),
  },
  {
    label: tr("Prepare"),
    effect: tr("Raises the finding and prepares the record or message, ready for one-tap confirmation."),
  },
  {
    label: tr("Act"),
    effect: tr("Carries out the protective or administrative step itself and records what it did."),
  },
  {
    label: tr("Numbers"),
    effect: tr("Some rules have a limit, such as the number of days. The agent flags from that limit on."),
  },
];

const rulesStep = (key: string, ruleKeys: string[], what: () => string): StepDef => ({
  key,
  title: () => tr("Quality agent"),
  what,
  choices: rulesChoices,
  advice: () =>
    tr(
      "Start with Signal. Once the findings match what you would have spotted yourself, move a rule to Prepare.",
    ),
  kind: { type: "rules", ruleKeys },
  permission: "agent.configure",
});

const listStep = (
  key: string,
  listKey: string,
  title: () => string,
  what: () => string,
  advice: () => string,
  required = true,
): StepDef => ({
  key,
  title,
  what,
  choices: listChoices,
  advice,
  kind: { type: "list", listKey },
  permission: "settings.manage",
  check: required ? (f) => (f.lists[listKey] ?? 0) > 0 : undefined,
});

// ---------------------------------------------------------------------------
// Modules
// ---------------------------------------------------------------------------

export const SETUP: ModuleDef[] = [
  {
    key: "organisation",
    group: "general",
    title: () => tr("Organisation"),
    description: () => tr("Name, sites, language, standards and departments."),
    steps: [
      {
        key: "details",
        title: () => tr("Company details"),
        what: () =>
          tr(
            "The name appears in the app and in the forms and mails suppliers get. Sites are the locations your quality system covers.",
          ),
        choices: () => [
          { label: tr("Name"), effect: tr("How the company is called in Qlopt and towards suppliers.") },
          {
            label: tr("Legal name"),
            effect: tr("The legal entity, for where the trade name is not enough."),
          },
          { label: tr("Sites"), effect: tr("Separate sites with commas.") },
        ],
        advice: () => tr("Fill in every production site, also the small ones an auditor visits."),
        kind: { type: "panel", panel: "org-details" },
        permission: "settings.manage",
        check: (f) => !!f.org.name.trim() && f.org.sites.length > 0,
      },
      {
        key: "language",
        title: () => tr("Language"),
        what: () =>
          tr(
            "The quality agent writes its findings in this language, and new people start in it. Everyone can still choose their own language in the account menu.",
          ),
        choices: () => [
          { label: "Nederlands", effect: tr("Findings in Dutch; new people start in Dutch.") },
          { label: "English", effect: tr("Findings in English; new people start in English.") },
        ],
        kind: { type: "panel", panel: "org-language" },
        permission: "settings.manage",
      },
      {
        key: "standards",
        title: () => tr("Standards in scope"),
        what: () =>
          tr("The standards you are certified for or working towards: the scope of your quality system."),
        choices: () => [
          { label: tr("Select"), effect: tr("The standard counts as in scope for your organisation.") },
          {
            label: tr("Deselect"),
            effect: tr("The standard is no longer mentioned. Records stay as they are."),
          },
        ],
        advice: () =>
          tr("Select only what your certificate covers, plus the standard you are preparing for."),
        kind: { type: "panel", panel: "org-standards" },
        permission: "settings.manage",
        check: (f) => f.org.standards.length > 0,
      },
      listStep(
        "departments",
        "department",
        () => tr("Departments"),
        () =>
          tr(
            "Where people work. You pick a department when adding a person and in a machine validation dossier.",
          ),
        () => tr("Use the department names people use on the floor, such as Production, Expedition, QA."),
      ),
    ],
  },
  {
    key: "people",
    group: "general",
    title: () => tr("People and roles"),
    description: () => tr("Who works in Qlopt and what each role may do."),
    steps: [
      {
        key: "people",
        title: () => tr("People"),
        what: () =>
          tr(
            "Everyone who records, checks or approves. Only active people can sign in and appear in the pick lists.",
          ),
        choices: () => [
          {
            label: tr("Add person"),
            effect: tr("The person appears in pick lists. Create a login so they can sign in."),
          },
          { label: tr("Role"), effect: tr("Decides what the person may do; see the next step.") },
          {
            label: tr("Deactivate"),
            effect: tr("The person can no longer sign in. Their name stays on records they made."),
          },
        ],
        advice: () =>
          tr(
            "Add at least a second person with the role Quality manager, so approvals never wait on one person.",
          ),
        kind: { type: "panel", panel: "people" },
        permission: "people.manage",
        check: (f) => f.activePeople > 1,
      },
      {
        key: "roles",
        title: () => tr("Roles and permissions"),
        what: () =>
          tr(
            "A role is a set of permissions. Change a permission for a role and it changes for everyone with that role.",
          ),
        choices: () => [
          { label: tr("Tick"), effect: tr("Everyone with this role may do this from their next action on.") },
          {
            label: tr("Untick"),
            effect: tr("The button disappears for this role. Records already made stay."),
          },
        ],
        advice: () => tr("Keep the standard roles unless an auditor or your own procedure asks otherwise."),
        kind: { type: "panel", panel: "roles" },
        permission: "people.manage",
      },
    ],
  },
  {
    key: "agent",
    group: "general",
    module: "agent",
    title: () => tr("Quality agent"),
    description: () => tr("How the agent works, and all its rules together."),
    open: "/agent",
    steps: [
      {
        key: "intro",
        title: () => tr("How the agent works"),
        what: () =>
          tr(
            "Every hour the agent checks your records with a set of rules. Each rule sits with its module; here you see how far a rule may go and what the agent never does on its own.",
          ),
        choices: () => [
          {
            label: tr("Run the agent now"),
            effect: tr("Checks all records straight away instead of waiting for the next hour."),
          },
        ],
        kind: { type: "panel", panel: "agent-intro" },
        permission: "agent.configure",
      },
      {
        key: "all",
        title: () => tr("All rules"),
        what: () =>
          tr(
            "Every rule in one list. These are the same settings as in each module: a change here shows there too.",
          ),
        choices: rulesChoices,
        kind: { type: "panel", panel: "agent-all" },
        permission: "agent.configure",
        repeat: true,
      },
    ],
  },
  {
    key: "connections",
    group: "general",
    title: () => tr("Connections"),
    description: () => tr("Data storage, links with other systems and API keys."),
    steps: [
      {
        key: "sources",
        title: () => tr("Data storage and sources"),
        what: () => tr("Where your records are kept, and which systems can bring data in."),
        kind: { type: "panel", panel: "data-sources" },
        permission: "settings.manage",
      },
      {
        key: "api",
        title: () => tr("API keys"),
        what: () =>
          tr(
            "A key lets another system, such as your ERP, send articles to Qlopt or read which suppliers may deliver.",
          ),
        choices: () => [
          { label: tr("New key"), effect: tr("Shown once. Give it to the system that needs it.") },
          { label: tr("Revoke"), effect: tr("The system that uses the key loses access at once.") },
        ],
        advice: () => tr("One key per system, so you can revoke one without stopping the others."),
        kind: { type: "panel", panel: "api-keys" },
        permission: "settings.manage",
      },
    ],
  },

  // ---- Modules ------------------------------------------------------------
  {
    key: "actions",
    group: "module",
    module: "actions",
    title: () => tr("Actions"),
    description: () => tr("Corrective and preventive actions"),
    open: "/actions",
    steps: [
      rulesStep("agent", ["actions_overdue"], () =>
        tr("The agent can chase actions that pass their due date, so nothing stays open unnoticed."),
      ),
    ],
  },
  {
    key: "complaints",
    group: "module",
    module: "complaints",
    title: () => tr("Complaints"),
    description: () => tr("Customer, consumer and supplier complaints"),
    open: "/complaints",
    steps: [
      listStep(
        "categories",
        "complaint_category",
        () => tr("Complaint categories"),
        () =>
          tr(
            "Every complaint gets a category. The monthly report and the agent count complaints per category, so the categories decide what trends you see.",
          ),
        () =>
          tr(
            "Keep it to 5 to 8 categories. With more, every category has too few complaints to show a trend.",
          ),
      ),
      rulesStep("agent", ["complaint_cluster"], () =>
        tr("The agent can spot several complaints about the same product or category in a short time."),
      ),
    ],
  },
  {
    key: "holds",
    group: "module",
    module: "holds",
    title: () => tr("Holds"),
    description: () => tr("Product on hold and release decisions"),
    open: "/holds",
    steps: [
      listStep(
        "reasons",
        "hold_reason",
        () => tr("Hold reasons"),
        () => tr("Why product is placed on hold. The reason is saved on the hold record."),
        () => tr("Use the reasons from your procedure for blocked product, so a hold record matches it."),
      ),
      rulesStep("agent", ["holds_open"], () =>
        tr("The agent can flag holds that wait too long for a decision."),
      ),
    ],
  },
  {
    key: "lab",
    group: "module",
    module: "lab",
    title: () => tr("Lab results"),
    description: () => tr("Samples, results and specifications"),
    open: "/lab",
    steps: [
      listStep(
        "sample-types",
        "sample_type",
        () => tr("Sample types"),
        () =>
          tr(
            "The kinds of samples you take, such as end product, raw material or environment swab. A limit set belongs to a sample type.",
          ),
        () => tr("Set up the sample types first; the limit sets in the next step refer to them."),
      ),
      {
        key: "limit-sets",
        title: () => tr("Specifications"),
        what: () =>
          tr(
            "A limit set holds the limits per parameter, such as Listeria absent in 25 g. Lab results are checked against it automatically. Without a limit set a result cannot be judged.",
          ),
        choices: () => [
          {
            label: tr("Minimum and maximum"),
            effect: tr("A result outside the range is out of specification."),
          },
          { label: tr("Must be absent"), effect: tr("Any detection is out of specification.") },
          { label: tr("No limit"), effect: tr("The parameter is recorded but never judged.") },
        ],
        advice: () =>
          tr(
            "Start with the limits from your customer specifications and the legal criteria for your products.",
          ),
        kind: { type: "panel", panel: "limit-sets" },
        permission: "haccp.manage",
        check: (f) => f.limitSets > 0,
      },
      rulesStep("agent", ["lab_out_of_spec", "lab_trend"], () =>
        tr(
          "The agent checks every new result against its limit set and watches for results that drift towards a limit.",
        ),
      ),
    ],
  },
  {
    key: "haccp",
    group: "module",
    module: "haccp",
    title: () => tr("HACCP"),
    description: () => tr("Control points and monitoring"),
    open: "/haccp",
    steps: [
      {
        key: "control-points",
        title: () => tr("Control points"),
        what: () =>
          tr(
            "The CCPs and other control points with their critical limits and how often they are measured. You set them up in the HACCP module itself.",
          ),
        advice: () =>
          tr("Enter the control points from your current HACCP plan; you do not need to redo the analysis."),
        kind: { type: "panel", panel: "control-points" },
        permission: "haccp.manage",
        check: (f) => f.controlPoints > 0,
      },
      {
        key: "hazards",
        title: () => tr("Hazard analysis of raw materials"),
        what: () =>
          tr(
            "Product groups with their hazards and risk score. Supplier management uses it: a supplier accounts for the hazards of its product groups.",
          ),
        choices: () => [
          {
            label: tr("Import"),
            effect: tr("Read in your existing analysis from Excel, or from PDF or Word through AI."),
          },
          {
            label: tr("Method"),
            effect: tr("The scale and limits that turn a score into low, medium or high risk."),
          },
        ],
        advice: () => tr("Import your current analysis first, then check the risk method."),
        kind: { type: "panel", panel: "hazard-analysis" },
        permission: "haccp.manage",
        check: (f) => f.productGroups > 0,
      },
      rulesStep("agent", ["ccp_deviation", "ccp_missing_records"], () =>
        tr(
          "The agent flags measurements outside a critical limit and checks that every control point is measured on time.",
        ),
      ),
    ],
  },
  {
    key: "receiving",
    group: "module",
    module: "receiving",
    title: () => tr("Goods in"),
    description: () => tr("Deliveries and incoming checks"),
    open: "/goods-in",
    steps: [
      {
        key: "basis",
        title: () => tr("Suppliers as the basis"),
        what: () =>
          tr(
            "At goods in Qlopt shows per delivery whether the supplier may deliver that product group. That follows from supplier management, so set that up first.",
          ),
        kind: { type: "panel", panel: "goods-in-basis" },
        permission: "suppliers.approve",
        check: (f) => f.suppliers > 0,
      },
      rulesStep("agent", ["goods_in_supplier", "goods_in_certificate"], () =>
        tr(
          "The agent checks each delivery against the supplier status and the validity of its certificates.",
        ),
      ),
    ],
  },
  {
    key: "suppliers",
    group: "module",
    module: "suppliers",
    title: () => tr("Suppliers"),
    description: () => tr("Approval, certificates and reviews"),
    open: "/suppliers",
    steps: [
      {
        key: "start",
        title: () => tr("Starting point"),
        what: () =>
          tr(
            "Choose where you start from: the standard set of supplier types and documents, or your own purchasing procedure.",
          ),
        choices: () => [
          { label: tr("Standard set"), effect: tr("Ready to use. You adjust it in the next steps.") },
          {
            label: tr("Your own purchasing procedure"),
            effect: tr("Qlopt reads the procedure and proposes types and documents. You choose what to add."),
          },
        ],
        advice: () =>
          tr("Have a written procedure? Upload it. Otherwise the standard set covers what auditors ask."),
        kind: { type: "panel", panel: "supplier-start" },
        permission: "suppliers.approve",
      },
      {
        key: "types",
        title: () => tr("Supplier types"),
        what: () =>
          tr(
            "The type of a supplier decides which documents are asked. Product groups link a supplier to the hazard analysis.",
          ),
        advice: () => tr("Few types work best: raw materials, packaging, services, traders."),
        kind: { type: "panel", panel: "supplier-types" },
        permission: "suppliers.approve",
        check: (f) => f.supplierTypes > 0,
      },
      {
        key: "documents",
        title: () => tr("Documents"),
        what: () =>
          tr(
            "Which documents are asked of which supplier types, per supplier or per article, and how long they stay valid.",
          ),
        choices: () => [
          {
            label: tr("Per supplier or per article"),
            effect: tr("A certificate once per supplier, a specification per article."),
          },
          {
            label: tr("Validity"),
            effect: tr("After this period the document counts as expired and the agent flags it."),
          },
          {
            label: tr("Alternatives"),
            effect: tr("One of a group is enough, such as a GFSI certificate or an audit report."),
          },
        ],
        kind: { type: "panel", panel: "supplier-documents" },
        permission: "suppliers.approve",
        check: (f) => f.documentTypes > 0,
      },
      {
        key: "forms",
        title: () => tr("Forms"),
        what: () =>
          tr(
            "Suppliers fill these forms in online. Switch off the questions your company does not ask; they disappear for every supplier.",
          ),
        advice: () => tr("Switch off questions only when you are sure. Answers already given stay."),
        kind: { type: "panel", panel: "supplier-forms" },
        permission: "suppliers.approve",
      },
      {
        key: "hazards",
        title: () => tr("Hazard analysis"),
        what: () =>
          tr(
            "Suppliers account for the hazards of their product groups. The analysis itself is set up under HACCP.",
          ),
        kind: { type: "panel", panel: "hazard-analysis" },
        permission: "haccp.manage",
        check: (f) => f.productGroups > 0,
        repeat: true,
      },
      {
        key: "import",
        title: () => tr("Import"),
        what: () =>
          tr(
            "Bring in your suppliers and articles from an Excel or CSV list, for example an export from your ERP. Nothing is removed.",
          ),
        advice: () =>
          tr(
            "Import once at the start; after that suppliers keep their own details up to date in the portal.",
          ),
        kind: { type: "panel", panel: "supplier-import" },
        permission: "suppliers.approve",
        check: (f) => f.suppliers > 0,
      },
      {
        key: "reminders",
        title: () => tr("Portal reminders"),
        what: () => tr("Whether Qlopt mails suppliers about documents they still have to upload."),
        choices: () => [
          {
            label: tr("On"),
            effect: tr(
              "At most once every two weeks, contacts with documents to upload get a mail with the list.",
            ),
          },
          { label: tr("Off"), effect: tr("You request documents yourself.") },
        ],
        advice: () =>
          tr(
            "Switch it on once your document types are right, otherwise suppliers get asked for the wrong things.",
          ),
        kind: { type: "panel", panel: "supplier-reminders" },
        permission: "settings.manage",
      },
      {
        key: "positions",
        title: () => tr("Positions"),
        what: () =>
          tr(
            "Decisions QA takes along the way about supplier assurance, with the rationale. An auditor can read why.",
          ),
        kind: { type: "panel", panel: "supplier-positions" },
        permission: "suppliers.approve",
        check: (f) => f.openPositions === 0,
      },
      listStep(
        "kinds",
        "supplier_kind",
        () => tr("Own grouping"),
        () =>
          tr(
            "An extra grouping of suppliers for your own use. The supplier type decides which documents are asked, not this list.",
          ),
        () => tr("Leave this as it is unless you need a grouping the supplier types do not give."),
        false,
      ),
      rulesStep(
        "agent",
        [
          "supplier_certificates",
          "supplier_documents",
          "supplier_review_due",
          "supplier_group_assurance",
          "positions_open",
        ],
        () =>
          tr(
            "The agent watches expiring certificates and documents, supplier reviews, assurance per product group and open positions.",
          ),
      ),
    ],
  },
  {
    key: "equipment",
    group: "module",
    module: "equipment",
    title: () => tr("Equipment"),
    description: () => tr("Measuring equipment and calibration"),
    open: "/equipment",
    steps: [
      listStep(
        "types",
        "equipment_type",
        () => tr("Equipment types"),
        () => tr("The kinds of measuring equipment, such as thermometer, scale or metal detector."),
        () => tr("Name the types the way your calibration plan does."),
      ),
      rulesStep("agent", ["calibration_due"], () =>
        tr("The agent flags equipment whose calibration is due or overdue."),
      ),
    ],
  },
  {
    key: "machine_validation",
    group: "module",
    module: "machine_validation",
    title: () => tr("Machine validation"),
    description: () => tr("Release of new and changed machines"),
    open: "/machine-validation",
    steps: [
      {
        key: "questions",
        title: () => tr("Classification questions"),
        what: () =>
          tr(
            "A yes on a class A question makes the machine class A; otherwise a yes on a class B question makes it class B. The class decides which checks apply.",
          ),
        choices: () => [
          {
            label: tr("Rephrase"),
            effect: tr("The question reads the way your team talks. The meaning and class stay."),
          },
          {
            label: tr("Back to standard"),
            effect: tr("Replaces your questions and checks by the standard checklist."),
          },
        ],
        kind: { type: "panel", panel: "mv-questions" },
        permission: "equipment.release",
      },
      {
        key: "checks",
        title: () => tr("Checks"),
        what: () =>
          tr(
            "The checklist for releasing a machine. A new dossier gets a copy of it; existing dossiers keep the checklist they started with.",
          ),
        choices: () => [
          { label: tr("Group per class"), effect: tr("A group only applies to the classes you choose.") },
          { label: tr("Add or remove checks"), effect: tr("Only new dossiers get the change.") },
        ],
        advice: () => tr("Start with the standard checklist and adjust after the first two dossiers."),
        kind: { type: "panel", panel: "mv-checks" },
        permission: "equipment.release",
      },
      {
        key: "roles",
        title: () => tr("Who fills in which question"),
        what: () =>
          tr(
            "Per question the roles that fill it in, and which questions must be filled in before release. New dossiers get it; existing dossiers keep their checklist.",
          ),
        choices: () => [
          {
            label: tr("Roles per question"),
            effect: tr("People filter the dossier on their own questions."),
          },
          { label: tr("Mandatory"), effect: tr("Release waits until the question is filled in or proven.") },
        ],
        kind: { type: "panel", panel: "mv-roles" },
        permission: "equipment.release",
      },
      rulesStep("agent", ["machine_validation_open"], () =>
        tr("The agent flags dossiers that stay open without release."),
      ),
    ],
  },
  {
    key: "documents",
    group: "module",
    module: "documents",
    title: () => tr("Quality manual"),
    description: () => tr("Quality manual, procedures and approvals"),
    open: "/documents",
    steps: [
      {
        key: "chapters",
        title: () => tr("Chapters"),
        what: () =>
          tr(
            "The chapters of the quality manual. Each chapter has a prefix: new documents in it get the code PREFIX-01, PREFIX-02 and so on.",
          ),
        choices: () => [
          {
            label: tr("Prefix"),
            effect: tr("Changing the prefix keeps existing codes; only new documents get the new prefix."),
          },
          {
            label: tr("Inactive"),
            effect: tr("Inactive chapters are hidden from the overview; their documents stay findable."),
          },
        ],
        advice: () => tr("Follow the chapters of your current manual, so document codes stay the same."),
        kind: { type: "panel", panel: "doc-chapters" },
        permission: "settings.manage",
        check: (f) => f.chapters > 0,
      },
      rulesStep("agent", ["document_review", "documents_awaiting_approval"], () =>
        tr("The agent flags documents due for review and documents waiting for approval."),
      ),
    ],
  },
  {
    key: "schedule",
    group: "module",
    module: "schedule",
    title: () => tr("Schedule"),
    description: () => tr("Planned quality activities"),
    open: "/schedule",
    steps: [
      listStep(
        "activity-types",
        "activity_type",
        () => tr("Activity types"),
        () =>
          tr(
            "The kinds of planned quality activities, such as internal audit, hygiene round or mock recall.",
          ),
        () => tr("Take the activities from your annual plan or verification schedule."),
      ),
    ],
  },
  {
    key: "maintenance",
    group: "module",
    title: () => tr("System maintenance"),
    description: () => tr("Maintenance of the quality system"),
    open: "/maintenance",
    steps: [
      listStep(
        "types",
        "maintenance_type",
        () => tr("Maintenance types"),
        () =>
          tr(
            "The kinds of system maintenance, such as management review, HACCP verification or document review.",
          ),
        () => tr("Use the topics your standard asks to review each year."),
      ),
    ],
  },
  {
    key: "reports",
    group: "module",
    module: "reports",
    title: () => tr("Reports"),
    description: () => tr("Monthly quality report and KPIs"),
    open: "/reports",
    steps: [],
  },
];

export function moduleByKey(key: string): ModuleDef | undefined {
  return SETUP.find((m) => m.key === key);
}

/** Old ?tab= values, so links and bookmarks keep working. */
export const OLD_TABS: Record<string, { module?: SetupKey; step?: string }> = {
  organisation: { module: "organisation" },
  people: { module: "people" },
  lists: {},
  documents: { module: "documents" },
  suppliers: { module: "suppliers" },
  "machine-validation": { module: "machine_validation" },
  specifications: { module: "lab", step: "limit-sets" },
  agent: { module: "agent" },
  connections: { module: "connections" },
};

export type StepStatus = "done" | "open" | "optional";

export function stepStatus(step: StepDef, facts: SetupFacts | null): StepStatus {
  if (!step.check) return "optional";
  if (!facts) return "open";
  return step.check(facts) ? "done" : "open";
}

export interface ModuleProgress {
  done: number;
  total: number;
  /** First step that is not done yet. */
  next?: StepDef;
}

/** Progress counts the steps with a check; repeated steps count where the setting lives. */
export function moduleProgress(m: ModuleDef, facts: SetupFacts | null): ModuleProgress {
  const counted = m.steps.filter((s) => s.check && !s.repeat);
  const open = counted.filter((s) => stepStatus(s, facts) !== "done");
  return { done: counted.length - open.length, total: counted.length, next: open[0] };
}

export function isModuleOn(m: ModuleDef, modules: Partial<Record<string, boolean>>): boolean {
  return !m.module || modules[m.module] !== false;
}

/** Where to go next: the first open step in a module that is on, general settings first. */
export function nextStep(
  facts: SetupFacts | null,
  modules: Partial<Record<string, boolean>>,
): { module: ModuleDef; step: StepDef } | null {
  if (!facts) return null;
  for (const m of SETUP) {
    if (!isModuleOn(m, modules)) continue;
    const p = moduleProgress(m, facts);
    if (p.next) return { module: m, step: p.next };
  }
  return null;
}
