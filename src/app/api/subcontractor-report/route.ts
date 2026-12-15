import { currentActor } from "@/lib/session";
import { excelReport, pdfReport } from "@/lib/report-export";
import { reportRow, subcontractorReport } from "@/lib/subcontractor-report";
import { csvRow } from "@/lib/report";
import { reportColumns } from "@/lib/subcontractor-report";
import { date } from "@/lib/rules";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const actor = await currentActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  const params = new URL(request.url).searchParams;
  const format = params.get("format");
  if (format !== "pdf" && format !== "xlsx" && format !== "csv") return new Response("Invalid export format", { status: 400 });
  const filters = Object.fromEntries(["project", "company", "status", "from", "to"].map(key => [key, (params.get(key) ?? "").slice(0, 180)]));
  const { rows, totals } = await subcontractorReport(actor, filters);
  const period = [filters.from, filters.to].map(value => date.safeParse(value).success ? value : "open");
  const description = "Expense period " + period.join(" to ") + ". Remaining budget, utilization and status use lifetime spending.";
  const values = [...rows.map(reportRow), reportRow(totals)];
  if (format === "csv") return new Response(csvRow(reportColumns) + values.map(row => csvRow(row, index => index >= 2 && index <= 11)).join(""), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="subcontractor-financial-summary.csv"',
      "Cache-Control": "private, no-store" },
  });
  const body = format === "pdf" ? await pdfReport(values, description) : await excelReport(values, description);
  return new Response(Buffer.from(body), { headers: {
    "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="subcontractor-financial-summary.' + format + '"',
    "Cache-Control": "private, no-store",
  } });
}
