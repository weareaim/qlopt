// PDF of a machine validation: the dossier as it stands, for the audit file or the supplier.
// Loaded on demand (dynamic import), so jspdf stays out of the main bundle.
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Action, Equipment, MachineValidation, MachineValidationSignoff } from "@/domain/types";
import { applies, classOf, progressOf } from "@/domain/machine-validation";
import { ACTION_STATUS, MV_STATUS } from "@/domain/status";
import { formatDate, formatDateTime } from "@/lib/format";
import { tr } from "@/lib/i18n";

const PETROL: [number, number, number] = [14, 90, 97];
const MUTED: [number, number, number] = [96, 110, 112];
const MARGIN = 16;

export function downloadValidationPdf({
  v,
  machine,
  signoffs,
  actions,
}: {
  v: MachineValidation;
  machine: Equipment | null;
  signoffs: MachineValidationSignoff[];
  actions: Action[];
}) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const t = v.template;
  const cls = classOf(t, v.decision);
  const p = progressOf(t, v.checks, cls);
  let y = 20;

  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const heading = (text: string) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...PETROL);
    doc.text(text, MARGIN, y);
    y += 3;
  };
  const table = (head: string[] | null, body: (string | number)[][], widths?: number[]) => {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN, right: MARGIN },
      head: head ? [head] : undefined,
      body: body.map((r) => r.map(String)),
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8.5,
        cellPadding: 1.8,
        textColor: [30, 40, 42],
        lineColor: [215, 222, 222],
      },
      headStyles: { fillColor: PETROL, textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles: widths ? Object.fromEntries(widths.map((w, i) => [i, { cellWidth: w }])) : undefined,
    });
    y = lastY() + 8;
  };

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...PETROL);
  doc.text(tr("Machine validation"), MARGIN, y);
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(`${v.number}  ·  ${MV_STATUS[v.status].label}`, width - MARGIN, y, { align: "right" });
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(30, 40, 42);
  doc.text(doc.splitTextToSize(v.title, width - 2 * MARGIN), MARGIN, y);
  y += 10;

  heading(tr("Details"));
  table(
    null,
    [
      [tr("Machine"), machine ? `${machine.code} ${machine.name}` : "-"],
      [tr("Location"), machine?.location ?? "-"],
      ...t.fields.map((f) => {
        const val = v.fields[f.key] ?? "";
        // Only values from a list are translated; typed text stays as written.
        const shown =
          f.type === "date"
            ? formatDate(val)
            : f.type === "select" || f.type === "department"
              ? tr(val)
              : val;
        return [tr(f.label), shown || "-"];
      }),
      [tr("Attachments"), v.files.length ? v.files.map((f) => f.name).join(", ") : "-"],
    ],
    [60],
  );

  heading(tr("Risk class"));
  table(
    [tr("Question"), tr("Answer")],
    t.questions.map((q, i) => [
      `${i + 1}. ${tr(q.text)}`,
      v.decision[q.key] === true ? tr("Yes") : v.decision[q.key] === false ? tr("No") : "-",
    ]),
    [150],
  );
  if (cls) {
    const c = t.classes[cls];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(30, 40, 42);
    const text = doc.splitTextToSize(
      `${tr(c.label)}: ${tr(c.note)}. ${tr(c.why)} ${tr(c.cleaning)}`,
      width - 2 * MARGIN,
    );
    doc.text(text, MARGIN, y - 3);
    y += text.length * 4.2 + 4;
  }

  heading(`${tr("Checks")} (${p.answered}/${p.total}, NOK ${p.nok})`);
  t.groups.forEach((g, gi) => {
    if (!applies(g, cls)) return;
    table(
      [`${gi + 1}. ${tr(g.title)}`, tr("Result"), tr("Evidence or remark")],
      g.items.map((item, i) => {
        const c = v.checks[item.key] ?? {};
        const files = (c.files ?? []).map((f) => f.name).join(", ");
        return [
          `${gi + 1}.${i + 1} ${tr(item.text)}`,
          c.status === "ok" ? "OK" : c.status === "nok" ? "NOK" : c.status === "na" ? tr("N/A") : "-",
          [c.evidence, files].filter(Boolean).join(" | "),
        ];
      }),
      [100, 22],
    );
  });

  heading(tr("Actions"));
  table(
    [tr("Number"), tr("Action"), tr("Due"), tr("Status")],
    actions.length
      ? actions.map((a) => [a.number, a.title, formatDate(a.due_date), ACTION_STATUS[a.status].label])
      : [["-", tr("No actions for this validation."), "", ""]],
    [26, 100, 24],
  );

  heading(tr("Release"));
  table(
    null,
    [
      [tr("Decision"), MV_STATUS[v.status].label],
      [tr("Decided by"), v.decided_by ? `${v.decided_by}, ${formatDateTime(v.decided_at)}` : "-"],
      [tr("Date in use"), formatDate(v.go_live_on)],
      [tr("QA conclusion"), v.qa_conclusion || "-"],
      [tr("Conditions"), v.release_conditions || "-"],
      [tr("Valid for products or lines"), v.valid_for || "-"],
    ],
    [60],
  );

  heading(tr("Sign-offs"));
  table(
    [tr("Discipline"), tr("Signed by"), tr("Date")],
    t.signoffs
      .filter((s) => applies(s, cls) || signoffs.some((x) => x.discipline === s.key))
      .map((s) => {
        const x = signoffs.find((o) => o.discipline === s.key);
        return [tr(s.label), x?.person_name ?? tr("Not signed"), x ? formatDateTime(x.signed_at) : "-"];
      }),
    [60, 70],
  );

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `${v.number}  ·  ${tr("Printed on {date}", { date: formatDateTime(new Date().toISOString()) })}`,
      MARGIN,
      290,
    );
    doc.text(`${i}/${pages}`, width - MARGIN, 290, { align: "right" });
  }
  doc.save(`${v.number}.pdf`);
}
