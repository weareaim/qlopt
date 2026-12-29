// Read a whole dossier at once (QA on the supplier page, the supplier in the portal): a zip or several files.
// The zip is unpacked in the browser; per file the app proposes a document type and an article
// (src/domain/dossier-import.ts). Only after confirming is each file uploaded as a version waiting for review.
import * as React from "react";
import { FolderUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { MAX_FILE_BYTES } from "@/data/repo";
import {
  entryOf,
  IGNORED,
  MAX_DOSSIER_BYTES,
  MAX_DOSSIER_FILES,
  proposalProblem,
  proposeDossier,
  type DossierProposal,
} from "@/domain/dossier-import";
import type { SupplierArticle, SupplierDocumentType } from "@/domain/types";
import { formatBytes } from "@/modules/documents/file-view";
import { tr, trn } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface DossierWriter {
  upload: (file: File) => Promise<string>;
  submit: (v: {
    type_key: string;
    article_id: string | null;
    file_path: string;
    file_name: string;
    mime_type: string | null;
    size: number;
  }) => Promise<void>;
  /** QA only: add an article for a number that is not known yet; returns its id. */
  addArticle?: (number: string, name: string, typeKey: string) => Promise<string>;
}

type Row = DossierProposal & { file: File; include: boolean; useNew: boolean };

const asProposal = (r: Row) => ({ ...r, newNumber: r.useNew ? r.newNumber : null });

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  txt: "text/plain",
};
const mimeOf = (name: string) =>
  MIME[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";

/** The files of a zip or of a multiple choice, as File objects with their folder path. */
async function filesOf(chosen: File[]): Promise<{ files: { path: string; file: File }[]; skipped: number }> {
  const out: { path: string; file: File }[] = [];
  let skipped = 0;
  for (const f of chosen) {
    if (!/\.zip$/i.test(f.name)) {
      out.push({ path: f.name, file: f });
      continue;
    }
    if (f.size > MAX_DOSSIER_BYTES)
      throw new Error("The zip is larger than 200 MB. Split it into smaller zips.");
    const { default: JSZip } = await import("jszip");
    let zip;
    try {
      zip = await JSZip.loadAsync(f);
    } catch {
      throw new Error("This file is not a valid zip.");
    }
    const entries = Object.values(zip.files).filter((e) => !e.dir && !IGNORED.test(e.name));
    if (entries.length > MAX_DOSSIER_FILES)
      throw new Error("The dossier has more than 200 files. Split it into smaller zips.");
    let total = 0;
    for (const e of entries) {
      // The unpacked size is in the zip index, so a "zip bomb" is not unpacked first.
      const size = (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
      total += size;
      if (total > MAX_DOSSIER_BYTES)
        throw new Error("The dossier is larger than 200 MB unpacked. Split it into smaller zips.");
      if (size > MAX_FILE_BYTES) {
        skipped++;
        continue;
      }
      const data = await e.async("blob");
      const name = e.name.split("/").pop() ?? e.name;
      out.push({ path: e.name, file: new File([data], name, { type: mimeOf(name) }) });
    }
  }
  return { files: out.slice(0, MAX_DOSSIER_FILES), skipped };
}

export function DossierImportSheet({
  open,
  onClose,
  title,
  types,
  articles,
  otherNumbers,
  defaultArticleId = null,
  askedFor,
  writer,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** The document types asked of this supplier. */
  types: SupplierDocumentType[];
  /** This supplier's articles still delivered. */
  articles: SupplierArticle[];
  /** Article numbers of other suppliers (QA only). */
  otherNumbers: Set<string>;
  defaultArticleId?: string | null;
  askedFor: (typeKey: string, articleId: string) => boolean;
  writer: DossierWriter;
  onDone?: () => void;
}) {
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [skipped, setSkipped] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = React.useState<{ name: string; message: string }[]>([]);
  React.useEffect(() => {
    if (open) {
      setRows(null);
      setError(null);
      setFailed([]);
      setSkipped(0);
    }
  }, [open]);
  const canAdd = Boolean(writer.addArticle);

  const choose = async (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    try {
      const { files, skipped: inZip } = await filesOf([...list]);
      const tooBig = files.filter((f) => f.file.size > MAX_FILE_BYTES).length + inZip;
      const usable = files.filter((f) => f.file.size <= MAX_FILE_BYTES && f.file.size > 0);
      if (!usable.length) throw new Error("No files found to read.");
      const proposals = proposeDossier(
        usable.map((f, i) => entryOf(i, f.path, f.file.size)),
        types,
        articles,
        otherNumbers,
        defaultArticleId,
      );
      setSkipped(tooBig);
      setRows(
        proposals.map((p, i) => ({ ...p, file: usable[i].file, include: true, useNew: !!p.newNumber })),
      );
    } catch (e) {
      setError(tr(e instanceof Error ? e.message : String(e)));
    }
  };

  const set = (i: number, patch: Partial<Row>) =>
    setRows((r) => r!.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const chosen = (rows ?? []).filter((r) => r.include);
  const problems = chosen.filter((r) => proposalProblem(asProposal(r), types, canAdd, askedFor));

  const confirm = async () => {
    if (!rows || problems.length) return;
    setBusy({ done: 0, total: chosen.length });
    const bad: { name: string; message: string }[] = [];
    const added = new Map<string, string>();
    let done = 0;
    for (const r of chosen) {
      try {
        let articleId = r.articleId;
        const scope = types.find((t) => t.key === r.typeKey)?.scope;
        if (scope === "article" && !articleId && r.useNew && r.newNumber && writer.addArticle) {
          articleId =
            added.get(r.newNumber) ??
            (await writer.addArticle(r.newNumber, r.suggestedName || r.newNumber, r.typeKey!));
          added.set(r.newNumber, articleId);
        }
        const path = await writer.upload(r.file);
        await writer.submit({
          type_key: r.typeKey!,
          article_id: scope === "article" ? articleId : null,
          file_path: path,
          file_name: r.file.name,
          mime_type: r.file.type || null,
          size: r.file.size,
        });
      } catch (e) {
        bad.push({ name: r.path, message: e instanceof Error ? e.message : String(e) });
      }
      setBusy({ done: ++done, total: chosen.length });
    }
    setBusy(null);
    setFailed(bad);
    onDone?.();
    if (!bad.length) onClose();
    else setRows(null);
  };

  if (!open) return null;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={title}
      wide
      footer={
        rows ? (
          <>
            <Button variant="secondary" disabled={!!busy} onClick={() => setRows(null)}>
              {tr("Other files")}
            </Button>
            <Button disabled={!!busy || !chosen.length || problems.length > 0} onClick={() => void confirm()}>
              {busy
                ? tr("Uploading {done} of {total}…", { done: busy.done, total: busy.total })
                : trn(chosen.length, "Upload {n} document", "Upload {n} documents")}
            </Button>
          </>
        ) : undefined
      }
    >
      {failed.length ? (
        <div className="mb-4 rounded-[var(--radius-control)] bg-bad-tint/40 px-3 py-2 text-[13.5px]">
          <p className="font-medium">
            {trn(failed.length, "{n} file was not uploaded:", "{n} files were not uploaded:")}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {failed.map((f) => (
              <li key={f.name}>
                {f.name}: {tr(f.message)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {!rows ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px] text-muted">
            {tr(
              "Choose a zip with folders, or several files at once. Folder and file names tell which document and which article it is (for example a folder DoC with the file 184 Folie.pdf). You check every file before anything is uploaded.",
            )}
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 self-start rounded-[var(--radius-control)] border border-line-strong bg-surface px-3 py-2 text-[14px] hover:border-primary/50">
            <FolderUp className="size-4 text-primary" />
            {tr("Choose zip or files")}
            <input
              type="file"
              multiple
              className="hidden"
              accept=".zip,.pdf,.docx,.xlsx,.doc,.xls,.jpg,.jpeg,.png,.txt"
              onChange={(e) => {
                const l = e.target.files;
                void choose(l).finally(() => (e.target.value = ""));
              }}
            />
          </label>
          {error ? <p className="text-[13.5px] text-bad">{error}</p> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-[13.5px] text-muted">
            {trn(rows.length, "{n} file found.", "{n} files found.")}{" "}
            {skipped
              ? trn(
                  skipped,
                  "{n} file is larger than 25 MB and is skipped.",
                  "{n} files are larger than 25 MB and are skipped.",
                )
              : ""}
          </p>
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
            {rows.map((r, i) => {
              const scope = types.find((t) => t.key === r.typeKey)?.scope;
              const problem = r.include ? proposalProblem(asProposal(r), types, canAdd, askedFor) : null;
              return (
                <li
                  key={r.path}
                  className={cn("flex flex-col gap-2 px-4 py-3 md:px-5", !r.include && "opacity-60")}
                >
                  <label className="flex items-start gap-2 text-[14px]">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={r.include}
                      onChange={(e) => set(i, { include: e.target.checked })}
                    />
                    <span className="min-w-0 flex-1 break-all">
                      {r.path} <span className="text-muted">· {formatBytes(r.size)}</span>
                    </span>
                  </label>
                  {r.include ? (
                    <div className="grid grid-cols-1 gap-2 pl-6 sm:grid-cols-2">
                      <NativeSelect
                        aria-label={tr("Document type")}
                        value={r.typeKey ?? ""}
                        onChange={(e) => set(i, { typeKey: e.target.value || null })}
                      >
                        <option value="">{tr("Choose the document type")}</option>
                        {types.map((t) => (
                          <option key={t.key} value={t.key}>
                            {tr(t.name)}
                          </option>
                        ))}
                      </NativeSelect>
                      {scope === "article" ? (
                        <NativeSelect
                          aria-label={tr("Article")}
                          value={r.articleId ?? (r.useNew && r.newNumber ? `new:${r.newNumber}` : "")}
                          onChange={(e) =>
                            e.target.value.startsWith("new:")
                              ? set(i, { articleId: null, useNew: true })
                              : set(i, { articleId: e.target.value || null, useNew: false })
                          }
                        >
                          <option value="">{tr("Choose the article")}</option>
                          {r.newNumber && canAdd ? (
                            <option value={`new:${r.newNumber}`}>
                              {tr("New article {number} {name}", {
                                number: r.newNumber,
                                name: r.suggestedName,
                              })}
                            </option>
                          ) : null}
                          {articles.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.article_number} {a.name}
                            </option>
                          ))}
                        </NativeSelect>
                      ) : null}
                      {problem ? <p className="text-[13px] text-bad sm:col-span-2">{tr(problem)}</p> : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
