// "Upload document and process with AI" at the top of a form.
// Flow: upload the file (kept as evidence) -> the server checks the kind of document and reads the fields ->
// the values go into the form -> saved at once when everything is certain, otherwise a popup asks
// for what is missing, or the form stays open with the doubtful fields named.
import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, FileUp, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormFields, validate, type FieldDef, type FormValues } from "@/components/app/form";
import {
  ACCEPT_ATTR,
  canAutoSave,
  missingRequired,
  type DocumentProfile,
  type ExtractField,
  type ExtractResult,
} from "@/domain/ai-extract";
import { isDemoMode } from "@/lib/mode";
import { AI_FORMS, takePending, type AiForm } from "@/app/ai-forms";
import { useDocumentRouter } from "@/components/app/ai-inbox";
import type { ClassifyResult } from "@/domain/ai-extract";
import { getLocale, tr, trn } from "@/lib/i18n";
import { today } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Upload settings for one form. */
export interface DocumentUpload {
  /** Stable key for the form, e.g. "goods-in.delivery". */
  form: string;
  /** Table of the record the form saves, to link the document to it. */
  table: string;
  profile: DocumentProfile;
  /** A reason not to save without a person looking, e.g. a failed check. Null when there is none. */
  blockAutoSave?: (values: FormValues, read: string[]) => string | null;
}

/** Saves the form with these values. Returns the saved row (or anything with an id) when there is one. */
export type SaveWith = (values: FormValues) => Promise<unknown>;

export interface Extraction {
  result: ExtractResult;
  autoSaved: boolean;
}

function toExtractFields(fields: FieldDef[]): ExtractField[] {
  return fields.map((f) => ({
    name: f.name,
    label: f.label,
    // The reader knows these types; a country or phone number is read as text and checked when saving.
    type:
      f.type === "tel" || f.type === "url" || f.type === "country"
        ? "text"
        : f.type === "multiselect"
          ? "select"
          : f.type,
    required: "required" in f ? f.required : false,
    hint: f.hint,
    options: f.type === "select" || f.type === "multiselect" ? f.options : undefined,
  }));
}

export async function uploadToInbox(file: File): Promise<string> {
  const form = new FormData();
  form.set("folder", "ai-inbox");
  form.set("file", file);
  const res = await fetch("/api/files", { method: "POST", body: form, credentials: "same-origin" });
  const body = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
  if (!res.ok || !body.path) throw new Error(body.error ?? "The file could not be saved. Try again.");
  return body.path;
}

async function extract(path: string, upload: DocumentUpload, fields: ExtractField[]): Promise<ExtractResult> {
  const res = await fetch("/api/extract", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      path,
      form: upload.form,
      profile: upload.profile,
      fields,
      locale: getLocale(),
      today: today(),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as ExtractResult & { error?: string };
  if (!res.ok) throw new Error(body.error ?? "The document could not be read. Try again.");
  return body;
}

/** Links the read document to the record it ended up in. Never blocks saving. */
export async function linkExtraction(extraction: Extraction | null, table: string, row: unknown) {
  const id = row && typeof row === "object" && "id" in row ? String((row as { id: unknown }).id) : null;
  if (!extraction || !id) return;
  await fetch("/api/extract", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: extraction.result.id, table, rowId: id, autoSaved: extraction.autoSaved }),
  }).catch(() => undefined);
}

type State =
  | { step: "idle" }
  | { step: "busy"; label: string }
  | { step: "mismatch"; result: ExtractResult; elsewhere: ClassifyResult | null | "looking" }
  | { step: "filled"; result: ExtractResult; doubtful: string[]; blocked: string | null };

export function AiUploadBar({
  upload,
  fields,
  values,
  onApply,
  saveWith,
  onExtraction,
  complete,
}: {
  upload: DocumentUpload;
  fields: FieldDef[];
  values: FormValues;
  /** Puts the read values into the form. */
  onApply: (values: FormValues) => void;
  /** Saves the form with the given values; throws when that fails. */
  saveWith: SaveWith;
  /** The extraction behind the current form values, so the form can link it when it saves. */
  onExtraction: (e: Extraction | null) => void;
  /** Fills in fields that follow from the read ones (the form's own derive rules). Never overwrites a read field. */
  complete?: (merged: FormValues, read: string[]) => FormValues;
}) {
  const [state, setState] = React.useState<State>({ step: "idle" });
  const [dragging, setDragging] = React.useState(false);
  const [missing, setMissing] = React.useState<{
    fields: FieldDef[];
    merged: FormValues;
    result: ExtractResult;
  } | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const extractFields = React.useMemo(() => toExtractFields(fields), [fields]);
  const router = useDocumentRouter();
  // The form resets its values when it opens; read values go on top of the latest ones.
  const latest = React.useRef(values);
  latest.current = values;

  // A document sent here by the generic upload or another form: read it at once.
  React.useEffect(() => {
    const doc = takePending(upload.form);
    if (doc) void readPath(doc.path);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (isDemoMode()) return null;

  const labelOf = (name: string) => fields.find((f) => f.name === name)?.label ?? name;

  const apply = async (result: ExtractResult) => {
    const read: FormValues = {};
    for (const [k, v] of Object.entries(result.values)) {
      // The reader gives one option; a field for several options holds a list.
      const many = fields.find((f) => f.name === k)?.type === "multiselect";
      read[k] = many && v.value !== null ? [v.value] : v.value;
    }
    const base = latest.current;
    const merged = complete ? complete({ ...base, ...read }, Object.keys(read)) : { ...base, ...read };
    onApply(merged);
    onExtraction({ result, autoSaved: false });

    const doubtful = Object.entries(result.values)
      .filter(([, v]) => v.confidence !== "high")
      .map(([k]) => k);
    const blocked = upload.blockAutoSave?.(merged, Object.keys(result.values)) ?? null;
    const gaps = missingRequired(extractFields, merged);
    const certain = canAutoSave(result, extractFields, merged, upload.profile) && !blocked;

    if (gaps.length) {
      setState({ step: "filled", result, doubtful, blocked });
      setMissing({ fields: fields.filter((f) => gaps.some((g) => g.name === f.name)), merged, result });
      return;
    }
    if (certain) {
      setState({ step: "busy", label: tr("Saving…") });
      onExtraction({ result, autoSaved: true });
      try {
        await saveWith(merged);
        toast.success(tr("Saved from {file}", { file: result.fileName }));
        setState({ step: "idle" });
      } catch (e) {
        onExtraction({ result, autoSaved: false });
        toast.error(
          tr("Could not save. {reason}", { reason: e instanceof Error ? tr(e.message) : String(e) }),
        );
        setState({ step: "filled", result, doubtful, blocked });
      }
      return;
    }
    setState({ step: "filled", result, doubtful, blocked });
  };

  const handle = async (result: ExtractResult) => {
    if (!result.matches) {
      setState({ step: "mismatch", result, elsewhere: "looking" });
      // Find the form this document does belong to.
      const elsewhere = await router.classifyPath(result.path).catch(() => null);
      const fits = elsewhere?.form && elsewhere.form !== upload.form ? elsewhere : null;
      setState((s) => (s.step === "mismatch" && s.result.id === result.id ? { ...s, elsewhere: fits } : s));
      return;
    }
    if (!Object.keys(result.values).length) {
      toast.warning(tr("Nothing could be read from this document. Fill in the form yourself."));
      setState({ step: "idle" });
      return;
    }
    await apply(result);
  };

  /** Reads an uploaded file for this form. */
  const readPath = async (path: string, extraKind?: string) => {
    try {
      setState({ step: "busy", label: tr("Reading document…") });
      const profile = extraKind
        ? { ...upload.profile, accepts: [...upload.profile.accepts, extraKind.slice(0, 100)] }
        : upload.profile;
      const result = await extract(path, { ...upload, profile }, extractFields);
      // "Read it anyway": the person decided the document belongs here.
      await handle(extraKind ? { ...result, matches: true } : result);
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
      setState({ step: "idle" });
    }
  };

  const process = async (file: File) => {
    try {
      setState({ step: "busy", label: tr("Uploading…") });
      const path = await uploadToInbox(file);
      await readPath(path);
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
      setState({ step: "idle" });
    }
  };

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) void process(file);
    if (input.current) input.current.value = "";
  };

  const busy = state.step === "busy";

  return (
    <div className="mb-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) pick(e.dataTransfer.files);
        }}
        className={cn(
          "flex items-center gap-3 rounded-[var(--radius-control)] border border-dashed border-line-strong bg-background px-4 py-3",
          dragging && "border-primary bg-primary-tint/60",
        )}
      >
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium">{busy ? state.label : tr("Fill in from a document")}</p>
          <p className="text-[13px] text-muted">
            {tr("Photo, scan, PDF or Word. Qlopt reads the fields for you.")}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => input.current?.click()}
          type="button"
        >
          <FileUp />
          {tr("Upload document")}
        </Button>
        <input
          ref={input}
          type="file"
          accept={ACCEPT_ATTR}
          className="hidden"
          onChange={(e) => pick(e.target.files)}
        />
      </div>

      {state.step === "mismatch" ? (
        <div
          role="alert"
          className="mt-3 rounded-[var(--radius-control)] border border-warn/30 bg-warn-tint p-4 text-[14px]"
        >
          <p className="flex items-center gap-2 font-medium text-warn">
            <AlertTriangle className="size-4" />
            {tr("This does not look like a document for this form")}
          </p>
          <p className="mt-1">
            {tr("Recognised as: {kind}.", { kind: state.result.documentType || tr("unknown") })}{" "}
            {state.result.reason}
          </p>
          {state.elsewhere === "looking" ? (
            <p className="mt-1 flex items-center gap-2 text-muted">
              <Loader2 className="size-3.5 animate-spin" />
              {tr("Looking for the right form…")}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" type="button" onClick={() => input.current?.click()}>
              {tr("Choose another document")}
            </Button>
            {state.elsewhere && state.elsewhere !== "looking" ? (
              <Button
                size="sm"
                type="button"
                onClick={() =>
                  state.elsewhere && state.elsewhere !== "looking" && void router.route(state.elsewhere)
                }
              >
                {tr("Process as {form}", {
                  form: AI_FORMS[state.elsewhere.form as AiForm].label().toLowerCase(),
                })}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="quiet"
              type="button"
              onClick={() => void readPath(state.result.path, state.result.documentType || "document")}
            >
              {tr("Read it anyway")}
            </Button>
          </div>
        </div>
      ) : null}

      {state.step === "filled" ? (
        <div className="mt-3 rounded-[var(--radius-control)] border border-line bg-surface p-4 text-[14px]">
          <div className="flex items-start justify-between gap-3">
            <p>
              {trn(
                Object.keys(state.result.values).length,
                "{n} field filled in from {file}.",
                "{n} fields filled in from {file}.",
                { file: state.result.fileName },
              )}{" "}
              <span className="text-muted">({state.result.documentType})</span>
            </p>
            <button
              type="button"
              className="-mr-1 text-muted hover:text-foreground"
              onClick={() => setState({ step: "idle" })}
            >
              <X className="size-4" />
              <span className="sr-only">{tr("Close")}</span>
            </button>
          </div>
          {state.doubtful.length ? (
            <p className="mt-2 text-warn">
              {tr("Check these fields: {fields}.", { fields: state.doubtful.map(labelOf).join(", ") })}
            </p>
          ) : null}
          {state.blocked ? <p className="mt-2 text-warn">{state.blocked}</p> : null}
          <p className="mt-2 text-muted">
            <a
              className="text-primary underline-offset-2 hover:underline"
              href={`/api/files?path=${encodeURIComponent(state.result.path)}`}
              target="_blank"
              rel="noreferrer"
            >
              {tr("View document")}
            </a>
            {", "}
            {tr("then check the form and save.")}
          </p>
        </div>
      ) : null}

      <MissingDialog
        data={missing}
        onClose={() => setMissing(null)}
        canSave={(merged) =>
          !!missing &&
          canAutoSave(missing.result, extractFields, merged, upload.profile) &&
          !upload.blockAutoSave?.(merged, Object.keys(missing.result.values))
        }
        onDone={async (merged, save) => {
          onApply(merged);
          if (!save || !missing) return true;
          try {
            await saveWith(merged);
            toast.success(tr("Saved from {file}", { file: missing.result.fileName }));
            setState({ step: "idle" });
            return true;
          } catch (e) {
            toast.error(
              tr("Could not save. {reason}", { reason: e instanceof Error ? tr(e.message) : String(e) }),
            );
            return false;
          }
        }}
      />
    </div>
  );
}

/** Asks only for the required fields the document did not give. */
function MissingDialog({
  data,
  onClose,
  canSave,
  onDone,
}: {
  data: { fields: FieldDef[]; merged: FormValues; result: ExtractResult } | null;
  onClose: () => void;
  canSave: (merged: FormValues) => boolean;
  onDone: (merged: FormValues, save: boolean) => Promise<boolean>;
}) {
  const [values, setValues] = React.useState<FormValues>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (data) {
      setValues({});
      setErrors({});
    }
  }, [data]);

  if (!data) return null;
  const merged = { ...data.merged, ...values };
  const willSave = canSave(merged);

  const submit = async () => {
    const e = validate(data.fields, merged);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const ok = await onDone(merged, willSave);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-[#14292b]/35 dark:bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(520px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-card,16px)] bg-surface p-5 shadow-xl outline-none md:p-6">
          <Dialog.Title className="font-display text-[18px]">{tr("A few fields are missing")}</Dialog.Title>
          <Dialog.Description className="mt-1 text-[14px] text-muted">
            {tr("These were not in {file}. Fill them in to finish.", { file: data.result.fileName })}{" "}
            <a
              className="text-primary underline-offset-2 hover:underline"
              href={`/api/files?path=${encodeURIComponent(data.result.path)}`}
              target="_blank"
              rel="noreferrer"
            >
              {tr("View document")}
            </a>
          </Dialog.Description>
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <FormFields
              fields={data.fields}
              values={merged}
              onChange={(n, v) => setValues((p) => ({ ...p, [n]: v }))}
              errors={errors}
            />
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                {tr("Fill in later")}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? tr("Saving…") : willSave ? tr("Save") : tr("Continue to form")}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
