// CSV downloads made in the browser (works in demo mode too). Semicolon and a BOM, so Excel in Dutch reads it.
import { toCsv } from "@/domain/supplier-assurance";

export function downloadCsv(
  fileName: string,
  header: string[],
  rows: (string | number | boolean | null)[][],
) {
  const blob = new Blob([toCsv(header, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
