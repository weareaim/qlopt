// Reads the cells of an Excel workbook (.xlsx) as text, in the browser or on the server.
// Only what a hazard analysis needs: every sheet as rows of cell texts. No formulas are evaluated;
// Excel stores the last calculated value, and that is what is read.
import JSZip from "jszip";

export interface Sheet {
  name: string;
  rows: string[][];
  /** Per cell: background colour as RRGGBB, or null (no fill). */
  fills?: (string | null)[][];
  /** Per cell: text colour as RRGGBB, or null (automatic). */
  fonts?: (string | null)[][];
}

/** Classic Excel palette for indexed colours (0 to 63). */
const INDEXED = (
  "000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF" +
  "800000008000000080808000800080008080C0C0C0808080" +
  "9999FF993366FFFFCCCCFFFF660066FF8080" +
  "0066CCCCCCFF000080FF00FFFFFF0000FFFF800080800000008080" +
  "0000FF00CCFFCCFFFFCCFFCCFFFF99" +
  "99CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF6600666699969696003366339966003300333300993300993366333399333333"
).match(/.{6}/g)!;

/** A colour element (<fgColor>, <color>) as RRGGBB, with theme colours and tints resolved. */
function colourOf(el: string | undefined, theme: string[]): string | null {
  if (!el) return null;
  const attr = (n: string) => new RegExp(`\\b${n}="([^"]+)"`).exec(el)?.[1];
  let hex: string | null = null;
  const rgb = attr("rgb");
  if (rgb) hex = rgb.slice(-6).toUpperCase();
  else if (attr("theme") !== undefined) hex = theme[Number(attr("theme"))] ?? null;
  else if (attr("indexed") !== undefined) {
    const i = Number(attr("indexed"));
    hex = i === 64 || i === 65 ? null : (INDEXED[i] ?? null);
  }
  if (!hex) return null;
  const tint = Number(attr("tint") ?? 0);
  if (!tint) return hex;
  const ch = [0, 2, 4].map((i) => parseInt(hex!.slice(i, i + 2), 16));
  return ch
    .map((c) => Math.round(tint < 0 ? c * (1 + tint) : c + (255 - c) * tint))
    .map((c) => c.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/** Fill and font colour per cell style index (cellXfs) from styles.xml. */
function stylesOf(styles: string, themeXml: string): { fill: (string | null)[]; font: (string | null)[] } {
  // Theme order in the file is dk1, lt1, dk2, lt2, accent1-6; Excel numbers them lt1, dk1, lt2, dk2, ...
  const scheme = [
    ...(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/.exec(themeXml)?.[0] ?? "").matchAll(
      /<a:(dk1|lt1|dk2|lt2|accent\d|hlink|folHlink)>([\s\S]*?)<\/a:\1>/g,
    ),
  ].map((m) => (/(?:srgbClr val|lastClr)="([0-9A-Fa-f]{6})"/.exec(m[2])?.[1] ?? "000000").toUpperCase());
  const theme =
    scheme.length >= 4 ? [scheme[1], scheme[0], scheme[3], scheme[2], ...scheme.slice(4)] : scheme;
  const section = (tag: string) =>
    new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\/${tag}>`).exec(styles)?.[1] ?? "";
  const fills = [...section("fills").matchAll(/<fill>([\s\S]*?)<\/fill>/g)].map((m) => {
    const pattern = /patternType="([^"]+)"/.exec(m[1])?.[1];
    if (!pattern || pattern === "none" || pattern === "gray125") return null;
    return colourOf(/<fgColor\b[^>]*\/?>/.exec(m[1])?.[0] ?? /<bgColor\b[^>]*\/?>/.exec(m[1])?.[0], theme);
  });
  const fonts = [...section("fonts").matchAll(/<font\b[^>]*>([\s\S]*?)<\/font>/g)].map((m) =>
    colourOf(/<color\b[^>]*\/?>/.exec(m[1])?.[0], theme),
  );
  const xfs = [...section("cellXfs").matchAll(/<xf\b[^>]*?(?:\/>|>)/g)].map((m) => m[0]);
  return {
    fill: xfs.map((x) => fills[Number(/fillId="(\d+)"/.exec(x)?.[1] ?? 0)] ?? null),
    font: xfs.map((x) => fonts[Number(/fontId="(\d+)"/.exec(x)?.[1] ?? 0)] ?? null),
  };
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
  const style = stylesOf((await read("xl/styles.xml")) ?? "", (await read("xl/theme/theme1.xml")) ?? "");
  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = decode(/name="([^"]*)"/.exec(m[0])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] ?? "";
    const xml = await read(`xl/${target.get(rid) ?? ""}`);
    if (!xml) continue;
    const rows: string[][] = [];
    const fills: (string | null)[][] = [];
    const fonts: (string | null)[][] = [];
    for (const row of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const r = Number(/\br="(\d+)"/.exec(row[1])?.[1] ?? rows.length + 1) - 1;
      const cells: string[] = [];
      const fill: (string | null)[] = [];
      const font: (string | null)[] = [];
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
        const xf = Number(/\bs="(\d+)"/.exec(c[1])?.[1] ?? 0);
        fill[col] = style.fill[xf] ?? null;
        font[col] = style.font[xf] ?? null;
      }
      rows[r] = Array.from(cells, (x) => x ?? "");
      fills[r] = Array.from(fill, (x) => x ?? null);
      fonts[r] = Array.from(font, (x) => x ?? null);
    }
    const dense = <T>(a: T[][]) => Array.from(a, (x) => x ?? []);
    sheets.push({ name, rows: dense(rows), fills: dense(fills), fonts: dense(fonts) });
  }
  return sheets;
}
