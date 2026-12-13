// Reads the cells of an Excel workbook (.xlsx) as text, in the browser or on the server.
// Only what a hazard analysis needs: every sheet as rows of cell texts. No formulas are evaluated;
// Excel stores the last calculated value, and that is what is read.
import JSZip from "jszip";

export interface Sheet {
  name: string;
  rows: string[][];
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

/** All text runs of an element (<t> pieces, as in shared and inline rich text). */
const texts = (xml: string) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");

/** Column index from a cell reference such as "C12" (A = 0). */
function columnOf(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

export async function readXlsx(data: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("This file cannot be read as Excel (.xlsx). Save it in Excel as .xlsx.");
  }
  const read = async (p: string) => (await zip.file(p)?.async("string")) ?? null;
  const workbook = await read("xl/workbook.xml");
  if (!workbook) throw new Error("This file cannot be read as Excel (.xlsx). Save it in Excel as .xlsx.");
  const rels = (await read("xl/_rels/workbook.xml.rels")) ?? "";
  const target = new Map(
    [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
      /Id="([^"]+)"/.exec(m[0])?.[1] ?? "",
      (/Target="([^"]+)"/.exec(m[0])?.[1] ?? "").replace(/^\/?xl\//, ""),
    ]),
  );
  const shared = [...((await read("xl/sharedStrings.xml")) ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
    (m) => texts(m[1]),
  );
  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = decode(/name="([^"]*)"/.exec(m[0])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] ?? "";
    const xml = await read(`xl/${target.get(rid) ?? ""}`);
    if (!xml) continue;
    const rows: string[][] = [];
    for (const row of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const r = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? rows.length + 1) - 1;
      const cells: string[] = [];
      let next = 0;
      for (const c of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /\br="([A-Z]+\d+)"/.exec(c[1])?.[1];
        const col = ref ? columnOf(ref) : next;
        next = col + 1;
        const type = /\bt="([^"]+)"/.exec(c[1])?.[1];
        const body = c[2] ?? "";
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let text = "";
        if (type === "s") text = shared[Number(v)] ?? "";
        else if (type === "inlineStr") text = texts(body);
        else if (type === "b") text = v === "1" ? "TRUE" : "FALSE";
        else text = v !== undefined ? decode(v) : "";
        cells[col] = text.trim();
      }
      rows[r] = Array.from(cells, (x) => x ?? "");
    }
    sheets.push({ name, rows: Array.from(rows, (x) => x ?? []) });
  }
  return sheets;
}
