import * as React from "react";
import { tr } from "@/lib/i18n";

type Block = { kind: "p"; text: string } | { kind: "ul"; items: string[] };

/** Split plain text into paragraphs and "- " bullet lists. */
function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.split(/\n\s*\n/)) {
    let para: string[] = [];
    let list: string[] = [];
    const flushPara = () => {
      if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
      para = [];
    };
    const flushList = () => {
      if (list.length) blocks.push({ kind: "ul", items: list });
      list = [];
    };
    for (const raw of chunk.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("- ")) {
        flushPara();
        list.push(line.slice(2));
      } else {
        flushList();
        para.push(line);
      }
    }
    flushPara();
    flushList();
  }
  return blocks;
}

export function DocumentBody({ text }: { text: string | null }) {
  const blocks = React.useMemo(() => parse(text ?? ""), [text]);
  if (!blocks.length) return <p className="text-[14px] text-muted">{tr("No text yet.")}</p>;
  return (
    <div className="flex max-w-[70ch] flex-col gap-4 text-[15.5px] leading-[1.7] text-foreground">
      {blocks.map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>{b.text}</p>
        ) : (
          <ul key={i} className="flex flex-col gap-1.5 pl-1">
            {b.items.map((it, j) => (
              <li key={j} className="flex gap-3">
                <span aria-hidden className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-primary/60" />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
