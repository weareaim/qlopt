// Settings → Suppliers: the setup wizard. The standard set (supplier types, document types, forms) is copied to
// the organisation; here QA makes it its own, step by step: read the purchasing procedure, supplier types,
// documents, forms, the hazard analysis, importing suppliers and articles, and positions.
import { LISTERIA_STUDY } from "@/domain/supplier-dossier";
import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ChevronDown, Pencil, Plus, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { ALWAYS_ASKED, optionKey, slug } from "@/domain/forms/engine";
import { STANDARD_FORMS } from "@/domain/forms/standard";
import type { SupplierDocumentType, SupplierType } from "@/domain/types";
import { isDemoMode } from "@/lib/mode";
import { tr, trn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { textFor } from "@/modules/forms/form-fields";
import { ReadOnlyNote, RowList, TabIntro } from "./parts";
import { ImportStep } from "./suppliers-import";
import { PositionsStep } from "./positions";

const STEPS = [
  { key: "start", label: () => tr("Start") },
  { key: "types", label: () => tr("Supplier types") },
  { key: "documents", label: () => tr("Documents") },
  { key: "forms", label: () => tr("Forms") },
  { key: "hazards", label: () => tr("Hazard analysis") },
  { key: "import", label: () => tr("Import") },
  { key: "positions", label: () => tr("Positions") },
] as const;

/** Answers that can make a document required: in the specification (specConditions) or the Listeria tree. */
export const REQUIRED_WHEN = [
  { value: "ib64_gfsi", label: () => tr("Assurance through the GFSI certificate with audit report") },
  { value: "no_gfsi", label: () => tr("Not certified for FSSC 22000, BRCGS or IFS") },
  { value: "animal_welfare", label: () => tr("Supplies products with an animal welfare mark") },
  { value: "trader_without_ab", label: () => tr("Trader without BRCGS Agents and Brokers") },
  {
    value: "listeria_study",
    label: () => tr("Listeria shelf-life study needed (step 5 of the decision tree)"),
  },
];

export function SuppliersSetupTab() {
  const { can } = useReadySession();
  const editable = can("suppliers.approve");
  const [step, setStep] = React.useState(0);
  const go = (i: number) => {
    setStep(i);
    window.scrollTo({ top: 0 });
  };
  const Current = [StartStep, TypesStep, DocumentsStep, FormsStep, HazardsStep, ImportStep, PositionsStep][
    step
  ];
  return (
    <div className="max-w-[860px]">
      <TabIntro>
        {tr(
          "Set up supplier management for your company. Start from the standard set or your own purchasing procedure; every step can be changed later.",
        )}
      </TabIntro>
      {!editable ? (
        <ReadOnlyNote>{tr("Only people who may approve suppliers change these settings.")}</ReadOnlyNote>
      ) : null}
      <ol className="mb-6 flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => go(i)}
              className={cn(
                "rounded-full border px-3 py-1 text-[13px] transition-colors",
                i === step
                  ? "border-primary bg-primary text-white"
                  : "border-line-strong text-muted hover:text-foreground",
              )}
            >
              {i + 1}. {s.label()}
            </button>
          </li>
        ))}
      </ol>
      <Current editable={editable} />
      <div className="mt-8 flex justify-between border-t border-line pt-4">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => go(step - 1)}>
            <ArrowLeft />
            {STEPS[step - 1].label()}
          </Button>
        ) : (
          <span />
        )}
        {step < STEPS.length - 1 ? (
          <Button onClick={() => go(step + 1)}>
            {STEPS[step + 1].label()}
            <ArrowRight />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

type StepProps = { editable: boolean };

// ---------------------------------------------------------------------------
// 1. Start: the standard set, or the organisation's own purchasing procedure
// ---------------------------------------------------------------------------

export function StartStep({ editable }: StepProps) {
  const types = useRows("supplier_types").data ?? [];
  const docTypes = useRows("supplier_document_types").data ?? [];
  const [busy, setBusy] = React.useState(false);
  const [proposal, setProposal] = React.useState<Proposal | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    if (isDemoMode()) return setError(tr("Reading documents with AI is not available in the demo."));
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("folder", "ai-inbox");
      form.set("file", file);
      const up = await fetch("/api/files", { method: "POST", body: form, credentials: "same-origin" });
      const stored = (await up.json()) as { path?: string; error?: string };
      if (!stored.path) throw new Error(stored.error ?? "The file could not be saved. Try again.");
      const res = await fetch("/api/procedure-read", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: stored.path }),
      });
      const body = (await res.json()) as { error?: string; matches?: boolean; proposal?: Proposal };
      if (body.error) throw new Error(body.error);
      if (!body.matches) throw new Error("This document does not look like a purchasing procedure.");
      setProposal(body.proposal ?? null);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title={tr("Standard set")}>
        <RowList>
          <li className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{tr("Qlopt standard set for food companies")}</p>
              <p className="text-[13.5px] text-muted">
                {tr(
                  "{types} supplier types and {docs} documents, with online forms for the specification, allergens and packaging.",
                  {
                    types: types.length,
                    docs: docTypes.length,
                  },
                )}
              </p>
            </div>
            <StatusPill tone={types.length ? "good" : "warn"}>
              {types.length ? tr("In use") : tr("Not installed")}
            </StatusPill>
          </li>
        </RowList>
      </Section>
      <Section title={tr("Your own purchasing procedure")}>
        <p className="mb-3 text-[14px] text-muted">
          {tr(
            "Upload your purchasing procedure (PDF or Word). The kinds of suppliers and the documents it asks are read and proposed; you choose what to add.",
          )}
        </p>
        {editable ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 py-2 text-[14px] hover:border-primary/50">
            <Sparkles className="size-4 text-primary" />
            {busy ? tr("Reading the document…") : tr("Read purchasing procedure")}
            <input
              type="file"
              className="hidden"
              accept=".pdf,.docx,.doc"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void read(f);
              }}
            />
          </label>
        ) : null}
        {error ? <p className="mt-2 text-[13.5px] text-bad">{error}</p> : null}
      </Section>
      <ProposalSheet
        proposal={proposal}
        onClose={() => setProposal(null)}
        types={types}
        docTypes={docTypes}
      />
    </>
  );
}

type Proposal = {
  supplier_types: { name: string; kind: "goods" | "service"; description: string | null }[];
  document_types: {
    name: string;
    scope: "supplier" | "article";
    supplier_types: string[];
    validity_months: number | null;
    required: boolean;
    is_certificate: boolean;
    description: string | null;
  }[];
};

const keyFrom = (name: string, taken: string[]) => {
  const base = slug(name).replace(/-/g, "_").slice(0, 40) || "item";
  let k = base;
  for (let i = 2; taken.includes(k); i++) k = `${base}_${i}`;
  return k;
};

/** The proposal from the procedure: tick what to add; names already in the set are recognised and skipped. */
function ProposalSheet({
  proposal,
  onClose,
  types,
  docTypes,
}: {
  proposal: Proposal | null;
  onClose: () => void;
  types: SupplierType[];
  docTypes: SupplierDocumentType[];
}) {
  const insertType = useTable("supplier_types").insert;
  const insertDoc = useTable("supplier_document_types").insert;
  const [pickTypes, setPickTypes] = React.useState<Set<number>>(new Set());
  const [pickDocs, setPickDocs] = React.useState<Set<number>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const known = (name: string, list: { name: string }[]) =>
    list.some((x) => slug(tr(x.name)) === slug(name) || slug(x.name) === slug(name));
  React.useEffect(() => {
    if (!proposal) return;
    setPickTypes(
      new Set(proposal.supplier_types.map((t, i) => (known(t.name, types) ? -1 : i)).filter((i) => i >= 0)),
    );
    setPickDocs(
      new Set(
        proposal.document_types.map((d, i) => (known(d.name, docTypes) ? -1 : i)).filter((i) => i >= 0),
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposal]);
  if (!proposal) return null;

  const apply = async () => {
    setBusy(true);
    try {
      const takenTypes = types.map((t) => t.key);
      const keyOfName = new Map<string, string>();
      for (const t of types) {
        keyOfName.set(slug(t.name), t.key);
        keyOfName.set(slug(tr(t.name)), t.key);
      }
      let sort = Math.max(0, ...types.map((t) => t.sort)) + 10;
      for (const [i, t] of proposal.supplier_types.entries()) {
        if (!pickTypes.has(i)) continue;
        const key = keyFrom(t.name, takenTypes);
        takenTypes.push(key);
        keyOfName.set(slug(t.name), key);
        await insertType.mutateAsync({
          key,
          name: t.name,
          kind: t.kind,
          description: t.description,
          uses_product_groups: false,
          active: true,
          sort: (sort += 10),
        });
      }
      const takenDocs = docTypes.map((d) => d.key);
      sort = Math.max(0, ...docTypes.map((d) => d.sort)) + 10;
      for (const [i, d] of proposal.document_types.entries()) {
        if (!pickDocs.has(i)) continue;
        const key = keyFrom(d.name, takenDocs);
        takenDocs.push(key);
        await insertDoc.mutateAsync({
          key,
          name: d.name,
          scope: d.scope,
          supplier_types: d.supplier_types
            .map((n) => keyOfName.get(slug(n)))
            .filter((x): x is string => Boolean(x)),
          validity_months: d.validity_months,
          required: d.required,
          is_certificate: d.is_certificate,
          description: d.description,
          alt_group: null,
          required_when: null,
          section: null,
          form: null,
          active: true,
          sort: (sort += 10),
        });
      }
      toast.success(tr("Added to your set"));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const row = (checked: boolean, toggle: () => void, title: string, sub: string, isKnown: boolean) => (
    <li className="flex items-start gap-2.5 px-3 py-2">
      <input type="checkbox" className="mt-1" checked={checked} onChange={toggle} aria-label={title} />
      <div className="min-w-0 text-[14px]">
        <p className="font-medium">
          {title}{" "}
          {isKnown ? (
            <span className="text-[12.5px] font-normal text-muted">({tr("already in your set")})</span>
          ) : null}
        </p>
        {sub ? <p className="text-[13px] text-muted">{sub}</p> : null}
      </div>
    </li>
  );
  const flip = (set: Set<number>, i: number) => {
    const n = new Set(set);
    if (n.has(i)) n.delete(i);
    else n.add(i);
    return n;
  };

  return (
    <Sheet
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title={tr("Proposal from your purchasing procedure")}
      description={tr("Tick what to add. Existing supplier types and documents stay as they are.")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button disabled={busy || (!pickTypes.size && !pickDocs.size)} onClick={() => void apply()}>
            {tr("Add chosen")}
          </Button>
        </>
      }
    >
      <h3 className="mb-2 text-[15px] font-semibold">{tr("Supplier types")}</h3>
      <ul className="mb-6 divide-y divide-line rounded-[var(--radius-control)] border border-line">
        {proposal.supplier_types.map((t, i) =>
          row(
            pickTypes.has(i),
            () => setPickTypes(flip(pickTypes, i)),
            t.name,
            [t.kind === "service" ? tr("Service") : tr("Goods"), t.description].filter(Boolean).join(" · "),
            known(t.name, types),
          ),
        )}
      </ul>
      <h3 className="mb-2 text-[15px] font-semibold">{tr("Documents")}</h3>
      <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
        {proposal.document_types.map((d, i) =>
          row(
            pickDocs.has(i),
            () => setPickDocs(flip(pickDocs, i)),
            d.name,
            [
              d.scope === "article" ? tr("Per article") : tr("Per supplier"),
              d.validity_months ? tr("{n} months valid", { n: d.validity_months }) : null,
              d.required ? null : tr("Optional"),
              d.supplier_types.join(", "),
            ]
              .filter(Boolean)
              .join(" · "),
            known(d.name, docTypes),
          ),
        )}
      </ul>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// 2. Supplier types
// ---------------------------------------------------------------------------

export function TypesStep({ editable }: StepProps) {
  const types = (useRows("supplier_types", { order: { column: "sort" } }).data ?? []) as SupplierType[];
  const docTypes = useRows("supplier_document_types").data ?? [];
  const [open, setOpen] = React.useState<SupplierType | "new" | null>(null);
  return (
    <Section
      title={tr("Supplier types")}
      aside={
        editable ? (
          <Button variant="quiet" size="sm" onClick={() => setOpen("new")}>
            <Plus />
            {tr("Add supplier type")}
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-[14px] text-muted">
        {tr(
          "The type of a supplier decides which documents are asked. Product groups link a supplier to the hazard analysis.",
        )}
      </p>
      <RowList>
        {types.map((t) => {
          const n = docTypes.filter((d) => d.active && d.supplier_types.includes(t.key)).length;
          return (
            <li
              key={t.id}
              className={cn(
                "flex flex-wrap items-center gap-3 px-4 py-2.5 md:px-5",
                !t.active && "opacity-60",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">{tr(t.name)}</p>
                <p className="text-[13px] text-muted">
                  {[
                    t.kind === "service" ? tr("Service") : tr("Goods"),
                    trn(n, "{n} document", "{n} documents"),
                    t.uses_product_groups ? tr("With product groups") : null,
                    t.active ? null : tr("Not in use"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {editable ? (
                <Button variant="quiet" size="sm" onClick={() => setOpen(t)} aria-label={tr("Edit")}>
                  <Pencil />
                </Button>
              ) : null}
            </li>
          );
        })}
      </RowList>
      <TypeSheet value={open} onClose={() => setOpen(null)} types={types} />
    </Section>
  );
}

function TypeSheet({
  value,
  onClose,
  types,
}: {
  value: SupplierType | "new" | null;
  onClose: () => void;
  types: SupplierType[];
}) {
  const { insert, update } = useTable("supplier_types");
  const [v, setV] = React.useState({
    name: "",
    kind: "goods" as "goods" | "service",
    description: "",
    uses_product_groups: false,
    active: true,
  });
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!value) return;
    setError(null);
    setV(
      value === "new"
        ? { name: "", kind: "goods", description: "", uses_product_groups: false, active: true }
        : {
            name: tr(value.name),
            kind: value.kind,
            description: value.description ? tr(value.description) : "",
            uses_product_groups: value.uses_product_groups,
            active: value.active,
          },
    );
  }, [value]);
  if (!value) return null;
  const save = async () => {
    if (!v.name.trim()) return setError(tr("Fill in the name of the document."));
    try {
      // A name left as shown keeps the standard (translated) text.
      const name = value !== "new" && v.name === tr(value.name) ? value.name : v.name.trim();
      const description =
        value !== "new" && value.description && v.description === tr(value.description)
          ? value.description
          : v.description.trim() || null;
      if (value === "new")
        await insert.mutateAsync({
          key: keyFrom(
            v.name,
            types.map((t) => t.key),
          ),
          name,
          kind: v.kind,
          description,
          uses_product_groups: v.uses_product_groups,
          active: true,
          sort: Math.max(0, ...types.map((t) => t.sort)) + 10,
        });
      else
        await update.mutateAsync({
          id: value.id,
          patch: {
            name,
            kind: v.kind,
            description,
            uses_product_groups: v.uses_product_groups,
            active: v.active,
          },
        });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={value === "new" ? tr("Add supplier type") : tr("Edit supplier type")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button onClick={() => void save()}>
            {value === "new" ? tr("Add supplier type") : tr("Save changes")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("Name")} htmlFor="st-name" required>
          <Input id="st-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("Kind")} htmlFor="st-kind">
          <NativeSelect
            id="st-kind"
            value={v.kind}
            onChange={(e) => setV({ ...v, kind: e.target.value as "goods" | "service" })}
          >
            <option value="goods">{tr("Goods")}</option>
            <option value="service">{tr("Service")}</option>
          </NativeSelect>
        </Field>
        <Field label={tr("Description")} htmlFor="st-desc">
          <Textarea
            id="st-desc"
            rows={2}
            value={v.description}
            onChange={(e) => setV({ ...v, description: e.target.value })}
          />
        </Field>
        <SwitchRow
          id="st-groups"
          label={tr("Linked to product groups")}
          hint={tr("Suppliers of this type are linked to product groups of the hazard analysis.")}
          checked={v.uses_product_groups}
          onChange={(c) => setV({ ...v, uses_product_groups: c })}
        />
        {value !== "new" ? (
          <SwitchRow
            id="st-active"
            label={tr("In use")}
            hint={tr("A type not in use is not offered for new suppliers; existing suppliers keep it.")}
            checked={v.active}
            onChange={(c) => setV({ ...v, active: c })}
          />
        ) : null}
        {error ? <p className="text-[13.5px] text-bad">{error}</p> : null}
      </div>
    </Sheet>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (c: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-[14px] font-semibold">{label}</span>
        {hint ? <span className="block text-[13px] text-muted">{hint}</span> : null}
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Documents
// ---------------------------------------------------------------------------

export function DocumentsStep({ editable }: StepProps) {
  const docTypes = (useRows("supplier_document_types", { order: { column: "sort" } }).data ??
    []) as SupplierDocumentType[];
  const types = (useRows("supplier_types", { order: { column: "sort" } }).data ?? []) as SupplierType[];
  const [filter, setFilter] = React.useState("");
  const [open, setOpen] = React.useState<SupplierDocumentType | "new" | null>(null);
  const shown = docTypes.filter((d) => !filter || d.supplier_types.includes(filter));
  const typeName = (k: string) => {
    const t = types.find((x) => x.key === k);
    return t ? tr(t.name) : k;
  };
  return (
    <Section
      title={tr("Documents")}
      aside={
        editable ? (
          <Button variant="quiet" size="sm" onClick={() => setOpen("new")}>
            <Plus />
            {tr("Add document")}
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-[14px] text-muted">
        {tr(
          "Which documents are asked of which supplier types, per supplier or per article, and how long they stay valid.",
        )}
      </p>
      <NativeSelect
        className="mb-3 max-w-80"
        aria-label={tr("Supplier type")}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      >
        <option value="">{tr("All supplier types")}</option>
        {types.map((t) => (
          <option key={t.key} value={t.key}>
            {tr(t.name)}
          </option>
        ))}
      </NativeSelect>
      <RowList>
        {shown.map((d) => (
          <li
            key={d.id}
            className={cn("flex flex-wrap items-center gap-3 px-4 py-2.5 md:px-5", !d.active && "opacity-60")}
          >
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{tr(d.name)}</p>
              <p className="text-[13px] text-muted">
                {[
                  d.scope === "article" ? tr("Per article") : tr("Per supplier"),
                  d.validity_months
                    ? tr("{n} months valid", { n: d.validity_months })
                    : d.is_certificate
                      ? tr("Date on the certificate")
                      : tr("No expiry date"),
                  d.required
                    ? null
                    : d.required_when
                      ? d.required_when === LISTERIA_STUDY
                        ? tr("Required when a Listeria study is needed")
                        : tr("Required by an answer in the specification")
                      : tr("Optional"),
                  d.alt_group ? tr("One of: {group}", { group: tr(d.alt_group) }) : null,
                  d.form ? tr("Online form") : null,
                  d.active ? null : tr("Not in use"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-[12.5px] text-faint">
                {d.supplier_types.map(typeName).join(", ") || tr("No supplier types")}
              </p>
            </div>
            {editable ? (
              <Button variant="quiet" size="sm" onClick={() => setOpen(d)} aria-label={tr("Edit")}>
                <Pencil />
              </Button>
            ) : null}
          </li>
        ))}
      </RowList>
      <DocTypeSheet value={open} onClose={() => setOpen(null)} docTypes={docTypes} types={types} />
    </Section>
  );
}

type DocDraft = {
  name: string;
  description: string;
  scope: "supplier" | "article";
  supplier_types: string[];
  validity_months: string;
  required: boolean;
  is_certificate: boolean;
  alt_group: string;
  section: string;
  required_when: string;
  form: string;
  active: boolean;
};

function DocTypeSheet({
  value,
  onClose,
  docTypes,
  types,
}: {
  value: SupplierDocumentType | "new" | null;
  onClose: () => void;
  docTypes: SupplierDocumentType[];
  types: SupplierType[];
}) {
  const { insert, update } = useTable("supplier_document_types");
  const empty: DocDraft = {
    name: "",
    description: "",
    scope: "supplier",
    supplier_types: [],
    validity_months: "36",
    required: true,
    is_certificate: false,
    alt_group: "",
    section: "",
    required_when: "",
    form: "",
    active: true,
  };
  const [v, setV] = React.useState<DocDraft>(empty);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!value) return;
    setError(null);
    setV(
      value === "new"
        ? empty
        : {
            name: tr(value.name),
            description: value.description ? tr(value.description) : "",
            scope: value.scope,
            supplier_types: value.supplier_types,
            validity_months: value.validity_months ? String(value.validity_months) : "",
            required: value.required,
            is_certificate: value.is_certificate,
            alt_group: value.alt_group ?? "",
            section: value.section ?? "",
            required_when: value.required_when ?? "",
            form: value.form ?? "",
            active: value.active,
          },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  if (!value) return null;
  const groups = [...new Set(docTypes.map((d) => d.alt_group).filter(Boolean))] as string[];
  const sections = [...new Set(docTypes.map((d) => d.section).filter(Boolean))] as string[];
  const keep = (shown: string, stored: string | null | undefined) =>
    stored && shown === tr(stored) ? stored : shown.trim() || null;

  const save = async () => {
    if (!v.name.trim()) return setError(tr("Fill in the name of the document."));
    const months = v.validity_months.trim() ? Number(v.validity_months) : null;
    if (months !== null && !(Number.isInteger(months) && months >= 1 && months <= 120))
      return setError(tr("Validity is a whole number of months, 1 to 120, or empty."));
    const old = value === "new" ? null : value;
    const patch = {
      name: keep(v.name, old?.name) ?? v.name.trim(),
      description: keep(v.description, old?.description),
      scope: v.scope,
      supplier_types: v.supplier_types,
      validity_months: months,
      required: v.required_when ? false : v.required,
      is_certificate: v.is_certificate,
      alt_group: keep(v.alt_group, old?.alt_group),
      section: keep(v.section, old?.section),
      required_when: v.required_when || null,
      form: v.form || null,
      active: v.active,
    };
    try {
      if (!old)
        await insert.mutateAsync({
          ...patch,
          key: keyFrom(
            v.name,
            docTypes.map((d) => d.key),
          ),
          sort: Math.max(0, ...docTypes.map((d) => d.sort)) + 10,
        });
      else await update.mutateAsync({ id: old.id, patch });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Sheet
      open
      wide
      onOpenChange={(o) => !o && onClose()}
      title={value === "new" ? tr("Add document") : tr("Edit document")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button onClick={() => void save()}>
            {value === "new" ? tr("Add document") : tr("Save changes")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("Name")} htmlFor="dt-name" required>
          <Input id="dt-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label={tr("Explanation for the supplier")} htmlFor="dt-desc">
          <Textarea
            id="dt-desc"
            rows={3}
            value={v.description}
            onChange={(e) => setV({ ...v, description: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={tr("Asked")} htmlFor="dt-scope">
            <NativeSelect
              id="dt-scope"
              value={v.scope}
              onChange={(e) => setV({ ...v, scope: e.target.value as "supplier" | "article" })}
            >
              <option value="supplier">{tr("Per supplier")}</option>
              <option value="article">{tr("Per article")}</option>
            </NativeSelect>
          </Field>
          <Field
            label={tr("Valid for (months)")}
            htmlFor="dt-months"
            hint={tr("Empty: no expiry, or the date on the certificate.")}
          >
            <Input
              id="dt-months"
              inputMode="numeric"
              value={v.validity_months}
              onChange={(e) => setV({ ...v, validity_months: e.target.value })}
            />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-[13.5px] font-semibold">{tr("Asked of")}</p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {types.map((t) => (
              <label key={t.key} className="flex items-center gap-2 text-[14px]">
                <input
                  type="checkbox"
                  checked={v.supplier_types.includes(t.key)}
                  onChange={(e) =>
                    setV({
                      ...v,
                      supplier_types: e.target.checked
                        ? [...v.supplier_types, t.key]
                        : v.supplier_types.filter((x) => x !== t.key),
                    })
                  }
                />
                {tr(t.name)}
              </label>
            ))}
          </div>
        </div>
        <SwitchRow
          id="dt-required"
          label={tr("Required")}
          hint={tr("A required document that is missing or expired stops deliveries.")}
          checked={v.required && !v.required_when}
          disabled={Boolean(v.required_when)}
          onChange={(c) => setV({ ...v, required: c })}
        />
        <Field label={tr("Required only when the specification says")} htmlFor="dt-when">
          <NativeSelect
            id="dt-when"
            value={v.required_when}
            onChange={(e) => setV({ ...v, required_when: e.target.value })}
          >
            <option value="">{tr("Not dependent on an answer")}</option>
            {REQUIRED_WHEN.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label()}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <SwitchRow
          id="dt-cert"
          label={tr("Certificate")}
          hint={tr("Approving asks for the expiry date; goods in and the agent treat it as a certificate.")}
          checked={v.is_certificate}
          onChange={(c) => setV({ ...v, is_certificate: c })}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label={tr("Alternative group")}
            htmlFor="dt-alt"
            hint={tr("Documents with the same group: one of them is enough.")}
          >
            <Input
              id="dt-alt"
              list="dt-alt-list"
              value={v.alt_group}
              onChange={(e) => setV({ ...v, alt_group: e.target.value })}
            />
            <datalist id="dt-alt-list">
              {groups.map((g) => (
                <option key={g} value={tr(g)} />
              ))}
            </datalist>
          </Field>
          <Field label={tr("Heading in the portal")} htmlFor="dt-section">
            <Input
              id="dt-section"
              list="dt-section-list"
              value={v.section}
              onChange={(e) => setV({ ...v, section: e.target.value })}
            />
            <datalist id="dt-section-list">
              {sections.map((g) => (
                <option key={g} value={tr(g)} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field
          label={tr("Online form")}
          htmlFor="dt-form"
          hint={tr("The supplier can fill this document in online instead of uploading it.")}
        >
          <NativeSelect id="dt-form" value={v.form} onChange={(e) => setV({ ...v, form: e.target.value })}>
            <option value="">{tr("No online form")}</option>
            {Object.values(STANDARD_FORMS).map((f) => (
              <option key={f.key} value={f.key}>
                {textFor({ org: "", locale: undefined })(f.title)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {value !== "new" ? (
          <SwitchRow
            id="dt-active"
            label={tr("In use")}
            hint={tr(
              "A document not in use is no longer asked; versions already received stay in the dossier.",
            )}
            checked={v.active}
            onChange={(c) => setV({ ...v, active: c })}
          />
        ) : null}
        {error ? <p className="text-[13.5px] text-bad">{error}</p> : null}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// 4. Forms: which questions this organisation asks
// ---------------------------------------------------------------------------

/** The answer options of a question; an organisation can stop offering some, never the last one. */
function OptionList({
  options,
  hidden,
  field,
  t,
  editable,
  onToggle,
}: {
  options: string[];
  hidden: string[];
  field: string;
  t: (s: string | undefined) => string;
  editable: boolean;
  onToggle: (option: string, offered: boolean) => void;
}) {
  const offered = options.filter((o) => !hidden.includes(optionKey(field, o)));
  return (
    <ul className="mb-1 flex w-full flex-col gap-1 border-l border-line pl-4">
      {options.map((o) => {
        const on = offered.includes(o);
        return (
          <li key={o} className="flex items-start justify-between gap-4">
            <span className={cn("text-[13.5px] text-muted", !on && "text-faint line-through")}>{t(o)}</span>
            <Switch
              aria-label={t(o)}
              checked={on}
              disabled={!editable || (on && offered.length === 1)}
              onCheckedChange={(c) => onToggle(o, c)}
            />
          </li>
        );
      })}
    </ul>
  );
}

export function FormsStep({ editable }: StepProps) {
  const { organization, locale } = useReadySession();
  const settings = useRows("form_settings").data ?? [];
  const docTypes = useRows("supplier_document_types").data ?? [];
  const { insert, update } = useTable("form_settings");
  const [open, setOpen] = React.useState<string | null>(null);
  const t = textFor({ org: organization.name, locale });

  const toggle = async (formKey: string, field: string, asked: boolean) => {
    const row = settings.find((s) => s.form_key === formKey);
    const hidden = new Set(row?.hidden ?? []);
    if (asked) hidden.delete(field);
    else hidden.add(field);
    try {
      if (row) await update.mutateAsync({ id: row.id, patch: { hidden: [...hidden] } });
      else await insert.mutateAsync({ form_key: formKey, hidden: [...hidden] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    // The explanation above already says what this step does; here only the forms, so nothing is said twice.
    <Section title={trn(Object.keys(STANDARD_FORMS).length, "1 form", "{n} forms")}>
      <p className="mb-3 text-[14px] text-muted">
        {tr("Open a form to see its questions. Switch a question off to stop asking it.")}
      </p>
      <div className="flex flex-col gap-3">
        {Object.values(STANDARD_FORMS).map((f) => {
          const hidden = settings.find((s) => s.form_key === f.key)?.hidden ?? [];
          const usedBy = docTypes.filter((d) => d.form === f.key && d.active);
          const isOpen = open === f.key;
          const questions = f.steps.flatMap((st) => st.fields).filter((x) => x.type !== "info").length;
          return (
            <div key={f.key} className="rounded-[var(--radius-panel)] border border-line bg-surface">
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left md:px-5"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : f.key)}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium">{t(f.title)}</p>
                  <p className="text-[13px] text-muted">
                    {[
                      trn(questions, "1 question", "{n} questions"),
                      usedBy.length
                        ? tr("asked with {docs}", { docs: usedBy.map((d) => tr(d.name)).join(", ") })
                        : tr("not linked to a document yet, so not asked"),
                      hidden.some((h) => !h.includes("::"))
                        ? trn(
                            hidden.filter((h) => !h.includes("::")).length,
                            "{n} question switched off",
                            "{n} questions switched off",
                          )
                        : null,
                      hidden.some((h) => h.includes("::"))
                        ? trn(
                            hidden.filter((h) => h.includes("::")).length,
                            "{n} answer not offered",
                            "{n} answers not offered",
                          )
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ChevronDown
                  className={cn("size-4 text-muted transition-transform", isOpen && "rotate-180")}
                />
              </button>
              {isOpen ? (
                <div className="border-t border-line px-4 py-3 md:px-5">
                  {f.steps.map((s) => (
                    <div key={s.key} className="mb-4 last:mb-0">
                      <p className="mb-1.5 text-[13px] font-semibold uppercase tracking-wide text-muted">
                        {t(s.title)}
                      </p>
                      <ul className="flex flex-col gap-1.5">
                        {s.fields
                          .filter((x) => x.type !== "info")
                          .map((x) => {
                            const fixed = ALWAYS_ASKED.includes(x.key);
                            return (
                              <li
                                key={x.key}
                                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5"
                              >
                                <span
                                  className={cn(
                                    "text-[14px]",
                                    hidden.includes(x.key) && "text-faint line-through",
                                  )}
                                >
                                  {t(x.label)}
                                  {fixed ? (
                                    <span className="ml-2 text-[12.5px] text-muted">
                                      {tr("always asked")}
                                    </span>
                                  ) : null}
                                </span>
                                <Switch
                                  aria-label={t(x.label)}
                                  checked={!hidden.includes(x.key)}
                                  disabled={!editable || fixed}
                                  onCheckedChange={(c) => void toggle(f.key, x.key, c)}
                                />
                                {(x.type === "radio" || x.type === "checks") &&
                                !x.optionsFrom &&
                                x.options.length > 2 &&
                                !hidden.includes(x.key) ? (
                                  <OptionList
                                    options={x.options}
                                    hidden={hidden}
                                    field={x.key}
                                    t={t}
                                    editable={editable}
                                    onToggle={(o, c) => void toggle(f.key, optionKey(x.key, o), c)}
                                  />
                                ) : null}
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 5. Hazard analysis: lives in HACCP; here only where it stands
// ---------------------------------------------------------------------------

export function HazardsStep(_: Partial<StepProps>) {
  const groups = (useRows("product_groups").data ?? []).filter((g) => !g.archived_at);
  const hazards = (useRows("hazards").data ?? []).filter((h) => !h.archived_at);
  const method = useRows("hazard_methods").data?.[0];
  return (
    <Section title={tr("Hazard analysis of raw materials")}>
      <p className="mb-3 text-[14px] text-muted">
        {tr(
          "Product groups and their hazards come from your hazard analysis of raw materials (HACCP). Suppliers account for the hazards of their product groups in the specification.",
        )}
      </p>
      <RowList>
        <li className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">
              {tr("{groups} product groups, {hazards} hazards", {
                groups: groups.length,
                hazards: hazards.length,
              })}
            </p>
            <p className="text-[13px] text-muted">
              {method
                ? tr("Method: scale 1 to {scale}, medium from {medium}, high from {high}", {
                    scale: method.scale,
                    medium: method.medium_from,
                    high: method.high_from,
                  })
                : tr("Standard method")}
            </p>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link to="/haccp/raw-materials">
              <Upload />
              {groups.length ? tr("Open hazard analysis") : tr("Import hazard analysis")}
            </Link>
          </Button>
        </li>
      </RowList>
    </Section>
  );
}
