import * as React from "react";
import { Download, FileText } from "lucide-react";
import { useReadySession } from "@/app/session";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/i18n";

export const ACCEPTED_FILES = ".pdf,.docx,.doc,.xlsx,.xls,.pptx,.png,.jpg,.jpeg,.txt,application/pdf,image/*";

type Kind = "pdf" | "word" | "image" | "other";
function kindOf(name: string | null | undefined, mime: string | null | undefined): Kind {
  const n = (name ?? "").toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (n.endsWith(".docx")) return "word";
  if ((mime ?? "").startsWith("image/") || /\.(png|jpe?g|gif|webp)$/.test(n)) return "image";
  return "other";
}

export function formatBytes(n: number | null | undefined): string {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".0", "")} MB`;
}

/** Fetches a short-lived URL for a stored file. */
function useFileUrl(path: string | null | undefined) {
  const { repo } = useReadySession();
  const [state, setState] = React.useState<{ url: string | null; error: string | null }>({
    url: null,
    error: null,
  });
  React.useEffect(() => {
    if (!path) return;
    let alive = true;
    repo
      .fileUrl(path)
      .then((url) => alive && setState({ url, error: null }))
      .catch(
        (e: unknown) => alive && setState({ url: null, error: e instanceof Error ? e.message : String(e) }),
      );
    return () => {
      alive = false;
    };
  }, [path, repo]);
  return state;
}

/** Shows an uploaded file: PDF and images inline, Word as readable text, anything else as a download. */
export function FileView({
  path,
  name,
  mime,
  size,
}: {
  path: string;
  name: string | null;
  mime?: string | null;
  size?: number | null;
}) {
  const { url, error } = useFileUrl(path);
  const kind = kindOf(name, mime);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-[14px]">
          <FileText className="size-4 shrink-0 text-muted" />
          <span className="truncate font-medium">{name ?? tr("File")}</span>
          {size ? <span className="shrink-0 text-muted">{formatBytes(size)}</span> : null}
        </div>
        <Button asChild variant="secondary" size="sm" disabled={!url}>
          <a href={url ?? undefined} download={name ?? undefined} target="_blank" rel="noreferrer">
            <Download />
            {tr("Download")}
          </a>
        </Button>
      </div>
      {error ? (
        <p className="text-[14px] text-bad">{tr("The file could not be opened.")}</p>
      ) : !url ? (
        <p className="text-[14px] text-muted">{tr("Loading…")}</p>
      ) : kind === "pdf" ? (
        <iframe
          title={name ?? "PDF"}
          src={url}
          className="h-[75vh] min-h-[480px] w-full rounded-[var(--radius-control)] border border-line bg-white"
        />
      ) : kind === "image" ? (
        <img
          src={url}
          alt={name ?? ""}
          className="max-h-[75vh] w-auto rounded-[var(--radius-control)] border border-line"
        />
      ) : kind === "word" ? (
        <WordView url={url} />
      ) : (
        <p className="text-[14px] text-muted">
          {tr("This file type cannot be shown here. Download it to open it.")}
        </p>
      )}
    </div>
  );
}

/** A Word document rendered as HTML in the browser (layout is simplified; the download is the original). */
function WordView({ url }: { url: string }) {
  const [html, setHtml] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const buf = await (await fetch(url)).arrayBuffer();
        const mammoth = await import("mammoth");
        const res = await mammoth.convertToHtml({ arrayBuffer: buf });
        if (alive) setHtml(res.value);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [url]);
  if (failed)
    return (
      <p className="text-[14px] text-muted">
        {tr("This Word file cannot be shown here. Download it to open it.")}
      </p>
    );
  if (html === null) return <p className="text-[14px] text-muted">{tr("Loading…")}</p>;
  return (
    <div
      className="paper word-view max-w-[78ch] rounded-[var(--radius-control)] border border-line bg-white px-6 py-6 text-[15px] leading-[1.65] md:px-10 md:py-8"
      // mammoth escapes document text and produces only basic markup.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
