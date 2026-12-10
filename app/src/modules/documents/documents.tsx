import * as React from "react";
import { ChevronRight, FileUp, Plus, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import type { DocumentCategory, DocumentRow, DocumentVersion } from "@/domain/types";
import { VERSION_STATUS } from "@/domain/status";
import { nextDocumentCode } from "@/domain/document-categories";
import { usePeople, useRow, useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import {
  Page,
  PageHeader,
  Section,
  EmptyState,
  Loading,
  NotFound,
  Panel,
  PageLoading,
} from "@/components/app/page";
import { ListToolbar, RecordList, RecordRow, useFilteredRows } from "@/components/app/records";
import { AuditTrail, DetailLayout, SideBlock } from "@/components/app/detail";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { daysFromToday, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MAX_FILE_BYTES } from "@/data/repo";
import { DocumentBody } from "./body";
import { CategoryIcon } from "./category-icon";
import { ACCEPTED_FILES, FileView, formatBytes } from "./file-view";
import { tr, trn } from "@/lib/i18n";

function reviewLabel(date: string | null): string | null {
  if (!date) return null;
  const d = daysFromToday(date);
  if (d === 0) return tr("Review due today");
  if (d > 0) return trn(d, "Review due in {n} day", "Review due in {n} days");
  return trn(-d, "Review {n} day overdue", "Review {n} days overdue");
}
const reviewOverdue = (doc: DocumentRow) => !!doc.review_due_on && daysFromToday(doc.review_due_on) < 0;
const pad2 = (n: number) => String(n).padStart(2, "0");

/** Versions are text ("1", "2"...). The next one is the highest number plus one. */
function nextVersion(versions: DocumentVersion[]): string {
  const max = versions.reduce((m, v) => Math.max(m, Number.parseInt(v.version, 10) || 0), 0);
  return String(max + 1);
}

function useCategories() {
  const q = useRows("document_categories", { order: { column: "number" } });
  const all = q.data ?? [];
  return { ...q, all, active: all.filter((c) => c.active) };
}

/** Shared state of both document lists: rows, versions awaiting approval, filters. */
function useDocumentList(categoryId?: string) {
  const { nameOf } = usePeople();
  const rows = useRows("documents", { order: { column: "code" } });
  const versions = useRows("document_versions");
  const all = (rows.data ?? []).filter((d) => !categoryId || d.category_id === categoryId);
  const awaiting = new Set(
    (versions.data ?? []).filter((v) => v.status === "in_review").map((v) => v.document_id),
  );
  return { rows, all, awaiting, nameOf };
}

function DocumentRows({
  docs,
  awaiting,
  nameOf,
}: {
  docs: DocumentRow[];
  awaiting: Set<string>;
  nameOf: (id: string | null) => string;
}) {
  return (
    <RecordList>
      {docs.map((d) => (
        <RecordRow
          key={d.id}
          to="/documents/$id"
          params={{ id: d.id }}
          reference={d.code}
          title={d.title}
          meta={[
            nameOf(d.owner_id),
            d.current_version ? `v${d.current_version}` : tr("Not approved yet"),
            reviewLabel(d.review_due_on),
          ]
            .filter(Boolean)
            .join(", ")}
          status={awaiting.has(d.id) ? VERSION_STATUS.in_review : undefined}
          tone={reviewOverdue(d) ? "bad" : undefined}
        />
      ))}
    </RecordList>
  );
}

export function DocumentsPage() {
  const { can, organization } = useReadySession();
  const cats = useCategories();
  const { rows, all, awaiting, nameOf } = useDocumentList();
  const [view, setView] = React.useState("chapters");
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const groups: Record<string, (d: DocumentRow) => boolean> = {
    chapters: () => true,
    all: () => true,
    awaiting: (d) => awaiting.has(d.id),
    review: reviewOverdue,
  };
  const filtered = useFilteredRows(
    all.filter(groups[view]),
    query,
    React.useCallback(
      (d: DocumentRow) => {
        const c = cats.all.find((x) => x.id === d.category_id);
        return `${d.code} ${d.title} ${c ? `${c.name} ${tr(c.name)}` : ""} ${nameOf(d.owner_id)}`;
      },
      [nameOf, cats.all],
    ),
  );
  const showTiles = view === "chapters" && !query.trim();
  // Documents grouped by chapter; documents without one (older data) come last.
  const grouped = [
    ...cats.all.map((c) => ({
      key: c.id,
      cat: c as DocumentCategory | null,
      docs: filtered.filter((d) => d.category_id === c.id),
    })),
    { key: "none", cat: null, docs: filtered.filter((d) => !cats.all.some((c) => c.id === d.category_id)) },
  ].filter((g) => g.docs.length);

  return (
    <Page>
      <PageHeader
        eyebrow={organization.name}
        title={tr("Quality manual")}
        description={tr("Choose a chapter to open its documents, or search across all documents.")}
        actions={
          can("documents.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("New document")}
            </Button>
          ) : null
        }
      />
      <ListToolbar
        query={query}
        onQuery={setQuery}
        filter={view}
        onFilter={setView}
        filters={[
          { value: "chapters", label: tr("Chapters") },
          { value: "all", label: tr("All documents"), count: all.length },
          { value: "awaiting", label: tr("Awaiting approval"), count: all.filter(groups.awaiting).length },
          { value: "review", label: tr("Review overdue"), count: all.filter(groups.review).length },
        ]}
        placeholder={tr("Search documents")}
      />
      {rows.isLoading || cats.isLoading ? (
        <Loading />
      ) : showTiles ? (
        cats.active.length ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {cats.active.map((c) => {
              const docs = all.filter((d) => d.category_id === c.id);
              const waiting = docs.filter((d) => awaiting.has(d.id)).length;
              const overdue = docs.filter(reviewOverdue).length;
              return (
                <li key={c.id}>
                  <Link
                    to="/documents/category/$id"
                    params={{ id: c.id }}
                    className="group flex h-full gap-4 rounded-[var(--radius-panel)] border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-background/40 md:p-5"
                  >
                    <CategoryIcon name={c.icon} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-[13px] text-muted">{pad2(c.number)}</span>
                        <span className="truncate text-[16px] font-semibold tracking-tight">
                          {tr(c.name)}
                        </span>
                      </div>
                      {c.description ? (
                        <p className="mt-0.5 line-clamp-2 text-[13.5px] text-muted">{tr(c.description)}</p>
                      ) : null}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                        <span className="font-medium text-primary">
                          {trn(docs.length, "{n} document", "{n} documents")}
                        </span>
                        {waiting ? (
                          <span className="text-warn">{tr("{n} awaiting approval", { n: waiting })}</span>
                        ) : null}
                        {overdue ? (
                          <span className="text-bad">{tr("{n} review overdue", { n: overdue })}</span>
                        ) : null}
                      </div>
                    </div>
                    <ChevronRight className="mt-3 size-4 shrink-0 text-faint transition-colors group-hover:text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title={tr("No chapters yet")}
            text={tr(
              "An administrator adds the chapters of the quality manual in Settings, under Documents.",
            )}
          />
        )
      ) : grouped.length ? (
        grouped.map((g) => (
          <Section
            key={g.key}
            title={g.cat ? `${pad2(g.cat.number)}  ${tr(g.cat.name)}` : tr("Without chapter")}
            aside={g.docs.length}
          >
            <DocumentRows docs={g.docs} awaiting={awaiting} nameOf={nameOf} />
          </Section>
        ))
      ) : (
        <EmptyState
          title={tr("No documents here")}
          text={tr("Procedures, work instructions and the HACCP plan you add will appear in this list.")}
        />
      )}
      <NewDocumentSheet open={creating} onOpenChange={setCreating} categories={cats.active} />
    </Page>
  );
}

export function DocumentCategoryPage({ id }: { id: string }) {
  const { can } = useReadySession();
  const cats = useCategories();
  const { rows, all, awaiting, nameOf } = useDocumentList(id);
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const filtered = useFilteredRows(
    all,
    query,
    React.useCallback((d: DocumentRow) => `${d.code} ${d.title} ${nameOf(d.owner_id)}`, [nameOf]),
  );
  const cat = cats.all.find((c) => c.id === id);
  if (cats.isLoading) return <PageLoading />;
  if (!cat) return <NotFound what={tr("Chapter")} back={{ to: "/documents", label: tr("Quality manual") }} />;
  return (
    <Page>
      <PageHeader
        back={{ to: "/documents", label: tr("Quality manual") }}
        eyebrow={
          <span className="font-mono normal-case tracking-normal">
            {pad2(cat.number)} · {cat.prefix}
          </span>
        }
        title={tr(cat.name)}
        description={cat.description ? tr(cat.description) : undefined}
        actions={
          can("documents.edit") ? (
            <Button onClick={() => setCreating(true)}>
              <Plus />
              {tr("New document")}
            </Button>
          ) : null
        }
      />
      <ListToolbar query={query} onQuery={setQuery} placeholder={tr("Search documents")} />
      {rows.isLoading ? (
        <Loading />
      ) : filtered.length ? (
        <DocumentRows docs={filtered} awaiting={awaiting} nameOf={nameOf} />
      ) : (
        <EmptyState
          title={tr("No documents in this chapter yet")}
          text={tr("New documents get the code {prefix}-01, {prefix}-02 and so on.", { prefix: cat.prefix })}
        />
      )}
      <NewDocumentSheet
        open={creating}
        onOpenChange={setCreating}
        categories={cats.active}
        categoryId={cat.id}
      />
    </Page>
  );
}

/** A file chosen in a form, checked for size. */
function FilePicker({
  file,
  onFile,
  error,
}: {
  file: File | null;
  onFile: (f: File | null) => void;
  error?: string;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [drag, setDrag] = React.useState(false);
  const pick = (f: File | undefined | null) => {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      toast.error(tr("This file is larger than 25 MB."));
      return;
    }
    onFile(f);
  };
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept={ACCEPTED_FILES}
        className="sr-only"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {file ? (
        <div className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2.5">
          <FileUp className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate text-[14px]">{file.name}</span>
          <span className="shrink-0 text-[13px] text-muted">{formatBytes(file.size)}</span>
          <button
            type="button"
            aria-label={tr("Remove")}
            onClick={() => {
              onFile(null);
              if (ref.current) ref.current.value = "";
            }}
            className="rounded-[6px] p-1 text-muted hover:bg-foreground/[0.05] hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed px-4 py-6 text-center transition-colors",
            drag ? "border-primary bg-primary-tint" : "border-line-strong bg-surface hover:bg-background",
          )}
        >
          <Upload className="size-5 text-muted" />
          <span className="text-[14px] font-medium">{tr("Choose a file or drop it here")}</span>
          <span className="text-[12.5px] text-muted">{tr("PDF, Word, Excel or image, up to 25 MB")}</span>
        </button>
      )}
      {error ? <p className="mt-1.5 text-[13px] text-bad">{error}</p> : null}
    </div>
  );
}

/** Title from a file name: "PRP-03 Allergen_management.docx" becomes "Allergen management". */
function titleFromFile(name: string) {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/^[A-Z&]{1,8}[-\s]?\d+[a-z]?[\s_-]*/i, "")
    .replace(/[_]+/g, " ")
    .trim();
}

function NewDocumentSheet({
  open,
  onOpenChange,
  categories,
  categoryId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  categories: DocumentCategory[];
  categoryId?: string;
}) {
  const { me, repo, can } = useReadySession();
  const { options } = usePeople();
  const allDocs = useRows("documents").data ?? [];
  const docs = useTable("documents");
  const vers = useTable("document_versions");
  const navigate = useNavigate();
  const inAYear = () => new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  const blank = () => ({
    category_id: categoryId ?? "",
    title: "",
    owner_id: me.id,
    review_due_on: inAYear(),
    read_and_understood: false,
    customCode: "",
  });
  const [v, setV] = React.useState(blank);
  const [file, setFile] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [editCode, setEditCode] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setV(blank());
      setFile(null);
      setErrors({});
      setEditCode(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, categoryId]);

  const cat = categories.find((c) => c.id === v.category_id);
  const autoCode = cat
    ? nextDocumentCode(
        cat.prefix,
        allDocs.map((d) => d.code),
      )
    : "";
  const code = editCode && v.customCode.trim() ? v.customCode.trim().toUpperCase() : autoCode;
  const set = (patch: Partial<ReturnType<typeof blank>>) => setV((x) => ({ ...x, ...patch }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!cat) errs.category_id = tr("{field} is required", { field: tr("Chapter") });
    if (!v.title.trim()) errs.title = tr("{field} is required", { field: tr("Title") });
    if (code && allDocs.some((d) => d.code.toUpperCase() === code.toUpperCase()))
      errs.code = tr("{code} is already in use", { code });
    setErrors(errs);
    if (Object.keys(errs).length || !cat) return;
    setBusy(true);
    try {
      const doc = await docs.insert.mutateAsync({
        code,
        title: v.title.trim(),
        category_id: cat.id,
        owner_id: v.owner_id || null,
        review_due_on: v.review_due_on || null,
        read_and_understood: v.read_and_understood,
        current_version: null,
      });
      let storage: Partial<DocumentVersion> = {};
      if (file) {
        const path = await repo.uploadFile(doc.id, file);
        storage = {
          storage_path: path,
          file_name: file.name,
          mime_type: file.type || null,
          file_size: file.size,
        };
      }
      await vers.insert.mutateAsync({
        document_id: doc.id,
        version: "1",
        status: "draft",
        change_reason: tr("First issue"),
        body: "",
        authors: [me.full_name],
        file_name: null,
        submitted_by: null,
        submitted_at: null,
        approved_by: null,
        approved_at: null,
        ...storage,
      });
      toast.success(tr("{code} created", { code: doc.code }));
      onOpenChange(false);
      void navigate({ to: "/documents/$id", params: { id: doc.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("New document")}
      description={tr("Starts as draft version 1. It becomes current once someone else approves it.")}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={tr("Chapter")} htmlFor="doc-cat" required error={errors.category_id}>
          <NativeSelect
            id="doc-cat"
            value={v.category_id}
            onChange={(e) => set({ category_id: e.target.value })}
          >
            <option value="">{tr("Choose…")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {pad2(c.number)} {tr(c.name)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={tr("File")} hint={tr("Optional. You can also write the text in the app.")}>
          <FilePicker
            file={file}
            onFile={(f) => {
              setFile(f);
              if (f && !v.title.trim()) set({ title: titleFromFile(f.name) });
            }}
          />
        </Field>
        <Field label={tr("Title")} htmlFor="doc-title" required error={errors.title}>
          <Input id="doc-title" value={v.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field
          label={tr("Code")}
          htmlFor="doc-code"
          error={errors.code}
          hint={editCode ? tr("Only for documents that already have a code elsewhere.") : undefined}
        >
          {editCode ? (
            <Input
              id="doc-code"
              className="font-mono"
              value={v.customCode}
              placeholder={autoCode}
              onChange={(e) => set({ customCode: e.target.value })}
            />
          ) : (
            <div className="flex h-11 items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-background px-3">
              <span className={cn("font-mono text-[15px]", !autoCode && "text-faint")}>
                {autoCode || tr("Chosen automatically")}
              </span>
              {can("settings.manage") ? (
                <button
                  type="button"
                  className="text-[13px] text-primary hover:underline"
                  onClick={() => {
                    setEditCode(true);
                    set({ customCode: autoCode });
                  }}
                >
                  {tr("Use another code")}
                </button>
              ) : null}
            </div>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={tr("Owner")} htmlFor="doc-owner">
            <NativeSelect
              id="doc-owner"
              value={v.owner_id}
              onChange={(e) => set({ owner_id: e.target.value })}
            >
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={tr("Review due")} htmlFor="doc-review">
            <Input
              id="doc-review"
              type="date"
              value={v.review_due_on}
              onChange={(e) => set({ review_due_on: e.target.value })}
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="doc-rnu" className="text-[14px]">
            <span className="font-medium">{tr("Read and understood")}</span>
            <span className="block text-[13px] text-muted">
              {tr("Staff confirm they have read each approved version.")}
            </span>
          </label>
          <Switch
            id="doc-rnu"
            checked={v.read_and_understood}
            onCheckedChange={(c) => set({ read_and_understood: c })}
          />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? tr("Saving…") : code ? tr("Create {code}", { code }) : tr("Create document")}
        </Button>
      </form>
    </Sheet>
  );
}

export function DocumentDetailPage({ id }: { id: string }) {
  const { me, can, repo } = useReadySession();
  const { nameOf } = usePeople();
  const cats = useCategories();
  const q = useRow("documents", id);
  const vq = useRows("document_versions", { eq: { document_id: id } });
  const docs = useTable("documents");
  const vers = useTable("document_versions");
  const [sheet, setSheet] = React.useState<
    null | { mode: "new" } | { mode: "edit"; version: DocumentVersion }
  >(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const d = q.data;

  if (q.isLoading || vq.isLoading) return <PageLoading />;
  if (!d) return <NotFound what={tr("Document")} back={{ to: "/documents", label: tr("Quality manual") }} />;

  const versions = [...(vq.data ?? [])].sort(
    (a, b) => (Number.parseInt(b.version, 10) || 0) - (Number.parseInt(a.version, 10) || 0),
  );
  const current =
    versions.find((v) => v.status === "approved" && v.version === d.current_version) ??
    versions.find((v) => v.status === "approved");
  const pending = versions.find((v) => v.status === "draft" || v.status === "in_review");
  const category = cats.all.find((c) => c.id === d.category_id);
  const hasContent = (v: DocumentVersion) => !!v.body?.trim() || !!v.storage_path;
  const isSubmitter =
    (!!pending?.submitted_by && pending.submitted_by === me.full_name) ||
    (pending?.authors ?? []).includes(me.full_name);
  const canApprove = pending?.status === "in_review" && can("documents.approve") && !isSubmitter;

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } finally {
      setBusy(false);
    }
  };

  const approve = (v: DocumentVersion) =>
    run(
      async () => {
        await vers.update.mutateAsync({
          id: v.id,
          patch: { status: "approved", approved_by: me.full_name, approved_at: new Date().toISOString() },
        });
        for (const old of versions.filter((x) => x.status === "approved" && x.id !== v.id)) {
          await vers.update.mutateAsync({ id: old.id, patch: { status: "superseded" } });
        }
        await docs.update.mutateAsync({ id: d.id, patch: { current_version: v.version } });
        setNote("");
      },
      tr("Version {version} approved and now current", { version: v.version }),
    );

  const returnToAuthor = (v: DocumentVersion) =>
    run(async () => {
      await vers.update.mutateAsync({
        id: v.id,
        patch: {
          status: "draft",
          change_reason: `${v.change_reason}\n\n${tr("Returned by {name}", { name: me.full_name })}: ${note.trim()}`,
        },
      });
      setNote("");
    }, tr("Returned to the author"));

  return (
    <Page>
      <PageHeader
        back={
          category
            ? { to: `/documents/category/${category.id}`, label: tr(category.name) }
            : { to: "/documents", label: tr("Quality manual") }
        }
        eyebrow={<span className="font-mono normal-case tracking-normal">{d.code}</span>}
        title={d.title}
        actions={
          <>
            {can("documents.edit") && !pending ? (
              <Button onClick={() => setSheet({ mode: "new" })}>
                <Plus />
                {tr("New version")}
              </Button>
            ) : null}
          </>
        }
      />
      <DetailLayout
        main={
          <>
            {pending ? (
              <Section
                title={tr("Version {version}, {status}", {
                  version: pending.version,
                  status: VERSION_STATUS[pending.status].label.toLowerCase(),
                })}
              >
                <Panel className="p-5">
                  <p className="whitespace-pre-line text-[14.5px]">
                    <span className="text-muted">{tr("Change:")} </span>
                    {pending.change_reason}
                  </p>
                  {pending.status === "in_review" ? (
                    <p className="mt-1 text-[13.5px] text-muted">
                      {tr("Submitted by")} {pending.submitted_by ?? "-"},{" "}
                      {formatDateTime(pending.submitted_at)}
                    </p>
                  ) : null}
                  {pending.storage_path ? (
                    <div className="mt-4 border-t border-line pt-4">
                      <FileView
                        path={pending.storage_path}
                        name={pending.file_name}
                        mime={pending.mime_type}
                        size={pending.file_size}
                      />
                    </div>
                  ) : null}
                  {pending.body?.trim() || !pending.storage_path ? (
                    <details className="group mt-4 border-t border-line pt-3">
                      <summary className="cursor-pointer text-[14px] text-primary">
                        {tr("Show proposed text")}
                      </summary>
                      <div className="mt-3">
                        <DocumentBody text={pending.body} />
                      </div>
                    </details>
                  ) : null}
                  {pending.status === "draft" && can("documents.edit") ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => setSheet({ mode: "edit", version: pending })}
                      >
                        {tr("Edit draft")}
                      </Button>
                      <Button
                        disabled={busy || !hasContent(pending)}
                        onClick={() =>
                          run(
                            () =>
                              vers.update.mutateAsync({
                                id: pending.id,
                                patch: {
                                  status: "in_review",
                                  submitted_by: me.full_name,
                                  submitted_at: new Date().toISOString(),
                                },
                              }),
                            tr("Submitted for approval"),
                          )
                        }
                      >
                        {tr("Submit for approval")}
                      </Button>
                      {!hasContent(pending) ? (
                        <span className="self-center text-[13px] text-muted">
                          {tr("Add a file or text to submit.")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {pending.status === "in_review" ? (
                    <div className="mt-4 border-t border-line pt-4">
                      {canApprove ? (
                        <div className="flex flex-col gap-3">
                          <p className="text-[14px]">
                            {tr(
                              "Read the proposed text and the change. Approving makes it the current version.",
                            )}
                          </p>
                          <Textarea
                            placeholder={tr("Note (required when returning)")}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                          />
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Button disabled={busy} onClick={() => approve(pending)}>
                              {tr("Approve version")} {pending.version}
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy || !note.trim()}
                              onClick={() => returnToAuthor(pending)}
                            >
                              {tr("Return to author")}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[14px] text-muted">
                          {isSubmitter && can("documents.approve")
                            ? tr("Approval needs someone other than the author.")
                            : tr("Waiting for approval by quality.")}
                        </p>
                      )}
                    </div>
                  ) : null}
                </Panel>
              </Section>
            ) : null}

            <Section
              title={
                current
                  ? tr("Current version {version}", { version: current.version })
                  : tr("Current version")
              }
              aside={
                current
                  ? tr("Approved {date}", { date: formatDate(current.approved_at?.slice(0, 10)) })
                  : undefined
              }
            >
              {current ? (
                <Panel className="flex flex-col gap-6 px-5 py-6 md:px-8 md:py-8">
                  {current.storage_path ? (
                    <FileView
                      path={current.storage_path}
                      name={current.file_name}
                      mime={current.mime_type}
                      size={current.file_size}
                    />
                  ) : null}
                  {current.body?.trim() || !current.storage_path ? (
                    <DocumentBody text={current.body} />
                  ) : null}
                </Panel>
              ) : (
                <EmptyState
                  title={tr("No approved version yet")}
                  text={tr(
                    "The document becomes available once a version is approved by someone other than the author.",
                  )}
                />
              )}
            </Section>

            <Section title={tr("Version history")}>
              <ol className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
                {versions.map((v) => (
                  <li key={v.id} className="px-4 py-3.5 md:px-5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[15px] font-medium">
                        {tr("Version")} {v.version}
                      </span>
                      <StatusPill tone={VERSION_STATUS[v.status].tone}>
                        {VERSION_STATUS[v.status].label}
                      </StatusPill>
                    </div>
                    <p className="mt-0.5 whitespace-pre-line text-[14px]">{v.change_reason}</p>
                    {v.file_name ? (
                      <p className="mt-0.5 truncate text-[13.5px] text-muted">
                        {v.file_name}
                        {v.file_size ? `, ${formatBytes(v.file_size)}` : ""}
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-[13.5px] text-muted">
                      {[
                        v.submitted_by
                          ? tr("Submitted by {name}, {date}", {
                              name: v.submitted_by,
                              date: formatDate(v.submitted_at?.slice(0, 10)),
                            })
                          : tr("Not submitted yet"),
                        v.approved_by
                          ? tr("approved by {name}, {date}", {
                              name: v.approved_by,
                              date: formatDate(v.approved_at?.slice(0, 10)),
                            })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
          </>
        }
        side={
          <>
            <SideBlock title={tr("Review")}>
              <p className={cn("text-[15px]", reviewOverdue(d) && "text-bad")}>
                {formatDate(d.review_due_on)}
              </p>
              <p className={cn("text-[13.5px]", reviewOverdue(d) ? "text-bad" : "text-muted")}>
                {reviewLabel(d.review_due_on) ?? tr("No review date")}
              </p>
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-[13px] text-muted">{tr("Owner")}</p>
                <p className="text-[15px]">{nameOf(d.owner_id)}</p>
              </div>
              <div className="mt-3">
                <p className="text-[13px] text-muted">{tr("Chapter")}</p>
                {category ? (
                  <Link
                    to="/documents/category/$id"
                    params={{ id: category.id }}
                    className="text-[15px] text-primary hover:underline"
                  >
                    {String(category.number).padStart(2, "0")} {tr(category.name)}
                  </Link>
                ) : (
                  <p className="text-[15px]">{d.section ? tr(d.section) : "-"}</p>
                )}
              </div>
            </SideBlock>
            <SideBlock title={tr("History")}>
              <AuditTrail table="documents" id={d.id} />
            </SideBlock>
          </>
        }
      />
      <VersionSheet
        open={!!sheet}
        onOpenChange={(o) => !o && setSheet(null)}
        title={
          sheet?.mode === "edit"
            ? tr("Edit version {version}", { version: sheet.version.version })
            : tr("New version {version}", { version: nextVersion(versions) })
        }
        initial={
          sheet?.mode === "edit"
            ? { change_reason: sheet.version.change_reason, body: sheet.version.body ?? "" }
            : { change_reason: "", body: current?.body ?? "" }
        }
        currentFile={sheet?.mode === "edit" ? sheet.version.file_name : null}
        onSave={async ({ file, ...values }) => {
          const storage: Partial<DocumentVersion> = file
            ? {
                storage_path: await repo.uploadFile(d.id, file),
                file_name: file.name,
                mime_type: file.type || null,
                file_size: file.size,
              }
            : {};
          if (sheet?.mode === "edit") {
            const authors = sheet.version.authors ?? [];
            await vers.update.mutateAsync({
              id: sheet.version.id,
              patch: {
                ...values,
                ...storage,
                authors: authors.includes(me.full_name) ? authors : [...authors, me.full_name],
              },
            });
            toast.success(tr("Draft saved"));
          } else {
            const version = nextVersion(versions);
            await vers.insert.mutateAsync({
              document_id: d.id,
              version,
              status: "draft",
              ...values,
              authors: [me.full_name],
              file_name: null,
              ...storage,
              submitted_by: null,
              submitted_at: null,
              approved_by: null,
              approved_at: null,
            });
            toast.success(tr("Draft version {version} created", { version }));
          }
        }}
      />
    </Page>
  );
}

function VersionSheet({
  open,
  onOpenChange,
  title,
  initial,
  currentFile,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  initial: { change_reason: string; body: string };
  currentFile?: string | null;
  onSave: (v: { change_reason: string; body: string; file: File | null }) => Promise<void>;
}) {
  const [values, setValues] = React.useState(initial);
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setValues(initial);
      setFile(null);
      setError(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    if (!values.change_reason.trim()) return setError(tr("Change reason is required"));
    setBusy(true);
    try {
      await onSave({ change_reason: values.change_reason.trim(), body: values.body, file });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={title}
      description={tr("Saved as a draft. Submit it for approval when it is ready.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? tr("Saving…") : tr("Save draft")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={tr("What changed and why")} htmlFor="v-reason" required error={error}>
          <Input
            id="v-reason"
            value={values.change_reason}
            onChange={(e) => setValues({ ...values, change_reason: e.target.value })}
          />
        </Field>
        <Field
          label={tr("File")}
          hint={
            currentFile && !file
              ? tr("Now: {name}. Choose a file to replace it.", { name: currentFile })
              : tr("Upload the new version as PDF or Word, or write the text below.")
          }
        >
          <FilePicker file={file} onFile={setFile} />
        </Field>
        <Field
          label={tr("Text")}
          htmlFor="v-body"
          hint={tr('Leave an empty line between paragraphs. Start a line with "- " for a bullet.')}
        >
          <Textarea
            id="v-body"
            rows={file || currentFile ? 6 : 16}
            className={file || currentFile ? undefined : "min-h-72"}
            value={values.body}
            onChange={(e) => setValues({ ...values, body: e.target.value })}
          />
        </Field>
      </div>
    </Sheet>
  );
}
