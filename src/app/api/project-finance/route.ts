import { financeDates, projectFinance, projectFinanceColumns, projectFinanceValues } from "@/lib/project-finance";
import { excelReport, pdfReport } from "@/lib/report-export";
import { csvRow } from "@/lib/report";
import { currentActor } from "@/lib/session";

export const runtime = "nodejs";
const numeric = (index: number) => index > 0;

export async function GET(request: Request) {
  const actor = await currentActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  if (actor.role === "SUBCONTRACTOR") return new Response("Forbidden", { status: 403 });
  const params = new URL(request.url).searchParams;
  const format = params.get("format");
  if (format !== "pdf" && format !== "xlsx" && format !== "csv") return new Response("Invalid export format", { status: 400 });
  const filters = { project: params.get("project") ?? "", from: params.get("from") ?? "", to: params.get("to") ?? "" };
  try { financeDates(filters); } catch { return new Response("Invalid project or date filters", { status: 400 }); }
  const { rows, totals } = await projectFinance(actor, filters);
  const values = [...rows, totals].map(projectFinanceValues);
  const description = "Period " + (filters.from || "all history") + " to " + (filters.to || "latest recorded") +
    ". Open balances are as of the end date. Cash includes recorded payments and historical cash adjustments.";
  const layout = { title: "Project profitability and cash flow (PHP)", sheet: "Project finances", columns: projectFinanceColumns, numeric };
  const body = format === "csv" ? csvRow(layout.columns) + values.map(row => csvRow(row, numeric)).join("")
    : Buffer.from(await (format === "pdf" ? pdfReport(values, description, layout) : excelReport(values, description, layout)));
  const contentType = { csv: "text/csv; charset=utf-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" };
  return new Response(body, { headers: {
    "Content-Type": contentType[format], "Content-Disposition": 'attachment; filename="project-finance.' + format + '"', "Cache-Control": "private, no-store",
  } });
}
