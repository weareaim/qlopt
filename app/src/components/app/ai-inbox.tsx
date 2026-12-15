// The generic upload: one button for any document. The AI picks the form, Qlopt opens it,
// and that form's upload bar reads the fields. Also used by a form that gets the wrong document.
import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AI_FORMS, candidates, sendToForm, type AiForm } from "@/app/ai-forms";
import { useReadySession } from "@/app/session";
import { ACCEPT_ATTR, matchReference, type ClassifyResult } from "@/domain/ai-extract";
import { uploadToInbox } from "@/components/app/ai-upload";
import { isDemoMode } from "@/lib/mode";
import { getLocale, tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

async function classify(path: string, modules: Record<string, boolean>): Promise<ClassifyResult> {
  const res = await fetch("/api/extract", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mode: "classify", path, candidates: candidates(modules), locale: getLocale() }),
  });
  const body = (await res.json().catch(() => ({}))) as ClassifyResult & { error?: string };
  if (!res.ok) throw new Error(body.error ?? "The document could not be read. Try again.");
  return body;
}

/** Classifies an uploaded document and sends it to the form it belongs to. */
export function useDocumentRouter() {
  const { repo, organization, can } = useReadySession();
  const navigate = useNavigate();

  /** The parent record a form needs, found from the reference on the document. */
  const findParent = async (form: AiForm, reference: string | null): Promise<string | null> => {
    const parent = AI_FORMS[form].parent;
    if (!parent) return null;
    if (parent === "equipment") {
      const rows = await repo.list("equipment", {});
      return matchReference(reference, rows, (r) => [r.code, r.name])?.id ?? null;
    }
    const rows = await repo.list("suppliers", {});
    return matchReference(reference, rows, (r) => [r.name])?.id ?? null;
  };

  const classifyPath = (path: string) => classify(path, organization.modules);

  /** Opens the form for this classified document. Returns false, with a message, when it cannot. */
  const route = async (result: ClassifyResult): Promise<boolean> => {
    if (!result.form) {
      toast.warning(
        tr("Qlopt does not recognise this document as one of its forms ({kind}).", {
          kind: result.documentType || tr("unknown"),
        }),
      );
      return false;
    }
    const form = result.form as AiForm;
    const entry = AI_FORMS[form];
    if (!can("records.edit")) {
      toast.error(tr("You may not register records."));
      return false;
    }
    let params: Record<string, string> | undefined;
    if (entry.parent) {
      const id = await findParent(form, result.reference);
      if (!id) {
        toast.warning(
          entry.parent === "equipment"
            ? tr(
                "This is a calibration, but no equipment matches {ref}. Open the equipment and upload it there.",
                {
                  ref: result.reference ?? tr("unknown"),
                },
              )
            : tr(
                "This is a supplier certificate, but no supplier matches {ref}. Open the supplier and upload it there.",
                {
                  ref: result.reference ?? tr("unknown"),
                },
              ),
        );
        return false;
      }
      params = { id };
    }
    sendToForm({ form, path: result.path, fileName: result.fileName });
    void navigate({ to: entry.to as never, params: params as never });
    return true;
  };

  return { classifyPath, route };
}

/** "Upload document" in the sidebar and the phone's top bar. */
export function InboxUploadButton({ compact = false }: { compact?: boolean }) {
  const { can } = useReadySession();
  const { classifyPath, route } = useDocumentRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);

  if (isDemoMode() || !can("records.edit")) return null;

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    try {
      setBusy(tr("Uploading…"));
      const path = await uploadToInbox(file);
      setBusy(tr("Recognising document…"));
      const result = await classifyPath(path);
      if (result.form) toast.message(tr("Recognised as: {kind}.", { kind: result.documentType }));
      await route(result);
    } catch (e) {
      toast.error(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => input.current?.click()}
        title={tr("Upload a document. Qlopt recognises it and opens the right form.")}
        className={cn(
          "flex items-center gap-2 rounded-[var(--radius-control)] font-medium text-primary transition-colors hover:bg-primary-tint disabled:opacity-70",
          compact
            ? "h-8 px-2 text-[13px]"
            : "h-[38px] w-full border border-dashed border-line-strong px-3 text-[14px]",
        )}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
        <span className="truncate">{busy ?? tr("Upload document")}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
    </>
  );
}
