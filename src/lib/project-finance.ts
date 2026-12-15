import { Prisma } from "@prisma/client";
import { projectScope, type Actor } from "./access";
import { transact } from "./db";
import { date, id, requireRule, zero } from "./rules";

export type FinanceFilters = { project: string; from: string; to: string };
const metrics = [
  "billed", "cost", "margin", "collections", "payroll", "vendorPayments", "expensePayments", "historicalCashAdjustment",
  "netCash", "receivable", "payable",
] as const;
type Metric = typeof metrics[number];
type Figures = Record<Metric, Prisma.Decimal>;
export type ProjectFinanceRow = Figures & { id: string; code: string; project: string };
type Source = Exclude<Metric, "margin" | "netCash">;
const blank = () => Object.fromEntries(metrics.map(key => [key, zero])) as Figures;
export const projectFinanceColumns = [
  "Project", "Billed revenue", "Recognized cost", "Billed margin", "Client collections", "Paid payroll",
  "Supplier payments", "Direct expense payments", "Historical cash adjustments", "Net recorded cash", "Open receivables", "Open payables",
];
export const projectFinanceValues = (row: ProjectFinanceRow) => [row.project, ...metrics.map(key => row[key].toFixed(2))];

export function financeDates(filters: FinanceFilters) {
  const project = filters.project ? id.parse(filters.project) : undefined;
  const from = filters.from ? date.parse(filters.from) : undefined;
  const to = filters.to ? date.parse(filters.to) : undefined;
  requireRule(!from || !to || from <= to, "The end date must be on or after the start date.");
  return { project, from, to };
}

export async function projectFinance(actor: Actor, filters: FinanceFilters, activeOnly = false) {
  requireRule(actor.role !== "SUBCONTRACTOR", "Project staff access is required.");
  const range = financeDates(filters);
  return transact(async tx => {
    const projects = await tx.project.findMany({
      where: { AND: [projectScope(actor), { id: range.project, status: activeOnly ? "ACTIVE" : undefined }] },
      select: { id: true, code: true, name: true }, orderBy: [{ code: "asc" }, { id: "asc" }],
    });
    const totals = { ...blank(), id: "", code: "", project: "Total" };
    if (!projects.length) return { rows: [], totals };
    // Scope every ledger through the same, authorized PostgreSQL project set.
    const sources = await tx.$queryRaw<{ projectId: string; metric: Source; total: Prisma.Decimal }[]>(Prisma.sql`
      WITH projects AS (
        SELECT "id" FROM "Project" WHERE "id" IN (${Prisma.join(projects.map(row => Prisma.sql`${row.id}::uuid`))})
      ), assignments AS (
        SELECT "id", "projectId" FROM "ProjectSubcontractor" WHERE "projectId" IN (SELECT "id" FROM projects)
      ), invoices AS (
        SELECT b.* FROM "Billing" b JOIN projects p ON p."id" = b."projectId"
      ), vendor_receipts AS (
        SELECT r."id", r."receivedOn", e."total", a."projectId"
        FROM "PurchaseReceipt" r JOIN "Expense" e ON e."id" = r."expenseId"
        JOIN assignments a ON a."id" = e."assignmentId"
      ), events AS (
        SELECT b."projectId", b."billedOn" AS day, b.amount, 'billed' AS metric FROM invoices b
        UNION ALL SELECT b."projectId", c."paidOn", c.amount, 'collections'
          FROM "Collection" c JOIN invoices b ON b."id" = c."billingId"
        UNION ALL SELECT a."projectId", e."transactionDate", e.total, 'cost'
          FROM "Expense" e JOIN assignments a ON a."id" = e."assignmentId" WHERE e.status = 'APPROVED'
        UNION ALL SELECT a."projectId", p."paidOn", p.net, 'payroll'
          FROM "Payroll" p JOIN assignments a ON a."id" = p."assignmentId" WHERE p.status = 'PAID'
        UNION ALL SELECT r."projectId", r."receivedOn", r.total, 'payable' FROM vendor_receipts r
        UNION ALL SELECT r."projectId", p."paidOn", p.amount, 'vendorPayments'
          FROM "VendorPayment" p JOIN vendor_receipts r ON r."id" = p."receiptId"
        UNION ALL SELECT a."projectId", d."paidOn", d.amount, 'expensePayments'
          FROM "ExpenseDisbursement" d JOIN "Expense" e ON e."id" = d."expenseId"
          JOIN assignments a ON a."id" = e."assignmentId"
        UNION ALL SELECT a."projectId", r."releasedOn", -r.amount, 'historicalCashAdjustment'
          FROM "CashAdvance" r JOIN assignments a ON a."id" = r."assignmentId"
        UNION ALL SELECT a."projectId", s."settledOn", s.amount, 'historicalCashAdjustment'
          FROM "AdvanceSettlement" s JOIN "CashAdvance" r ON s."advanceId" = r."id"
          JOIN assignments a ON a."id" = r."assignmentId" WHERE s."expenseId" IS NULL
      )
      SELECT "projectId", metric, SUM(amount) AS total FROM events
        WHERE day >= COALESCE(${filters.from || null}::date, '-infinity'::date)
          AND day <= COALESCE(${filters.to || null}::date, 'infinity'::date)
          AND metric <> 'payable'
        GROUP BY "projectId", metric
      UNION ALL
      SELECT "projectId", 'receivable', SUM(CASE WHEN metric = 'billed' THEN amount ELSE -amount END)
        FROM events WHERE metric IN ('billed', 'collections') AND day <= COALESCE(${filters.to || null}::date, 'infinity'::date)
        GROUP BY "projectId"
      UNION ALL
      SELECT "projectId", 'payable', SUM(CASE WHEN metric = 'payable' THEN amount ELSE -amount END)
        FROM events WHERE metric IN ('payable', 'vendorPayments') AND day <= COALESCE(${filters.to || null}::date, 'infinity'::date)
        GROUP BY "projectId"
    `);
    const byProject = new Map(projects.map(row => [row.id, { ...blank(), id: row.id, code: row.code, project: row.code + " · " + row.name }]));
    for (const source of sources) byProject.get(source.projectId)![source.metric] = source.total;
    const rows = [...byProject.values()];
    for (const row of rows) {
      row.cost = row.cost.add(row.payroll);
      row.margin = row.billed.sub(row.cost);
      row.netCash = row.collections.add(row.historicalCashAdjustment).sub(row.payroll).sub(row.vendorPayments).sub(row.expensePayments);
      for (const metric of metrics) totals[metric] = totals[metric].add(row[metric]);
    }
    return { rows, totals };
  });
}
