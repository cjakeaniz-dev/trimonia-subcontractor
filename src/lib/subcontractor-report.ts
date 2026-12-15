import type { Prisma } from "@prisma/client";
import { assignmentScope, type Actor } from "./access";
import { transact } from "./db";
import { budgetFor } from "./finance";
import { utilizationFor } from "./financial-rules";
import { date, id, zero } from "./rules";

export const financialStatuses = ["Over budget", "At ceiling", "Within budget", "No budget"];
export const financeKeys = ["original", "adjustments", "revised", "material", "payroll", "other", "actual", "lifetime", "remaining"] as const;
type Totals = Record<typeof financeKeys[number], Prisma.Decimal>;
type Spend = Pick<Totals, "material" | "payroll" | "other" | "actual">;
export type FinancialRow = Totals & { projectId: string; companyId: string; project: string; company: string;
  utilization: Prisma.Decimal | null; status: string };
type Range = { gte?: Date; lte?: Date };

const blank = (): Totals => ({ original: zero, adjustments: zero, revised: zero, material: zero, payroll: zero,
  other: zero, actual: zero, lifetime: zero, remaining: zero });

export function reportScope(actor: Actor, filters: Record<string, string>): Prisma.ProjectSubcontractorWhereInput {
  return { AND: [assignmentScope(actor), {
    projectId: id.safeParse(filters.project).data,
    subcontractorId: id.safeParse(filters.company).data,
  }] };
}

export function reportRange(filters: Record<string, string>): Range {
  return { gte: date.safeParse(filters.from).data, lte: date.safeParse(filters.to).data };
}

export async function spendingByAssignment(tx: Prisma.TransactionClient, where: Prisma.ProjectSubcontractorWhereInput, range: Range = {}) {
  const [expenses, payroll, categories] = await Promise.all([
    tx.expense.groupBy({ by: ["assignmentId", "categoryId"], where: { assignment: where, status: "APPROVED", transactionDate: range }, _sum: { total: true } }),
    tx.payroll.groupBy({ by: ["assignmentId"], where: { assignment: where, status: "PAID", paidOn: range }, _sum: { net: true } }),
    tx.expenseCategory.findMany({ where: { isMaterial: true }, select: { id: true } }),
  ]);
  const materials = new Set(categories.map(row => row.id));
  const map = new Map<string, Spend>();
  for (const row of expenses) {
    const totals = map.get(row.assignmentId) ?? blank();
    const category = materials.has(row.categoryId) ? "material" : "other";
    const total = row._sum.total ?? zero;
    totals[category] = totals[category].add(total);
    totals.actual = totals.actual.add(total);
    map.set(row.assignmentId, totals);
  }
  for (const row of payroll) {
    const totals = map.get(row.assignmentId) ?? blank();
    totals.payroll = row._sum.net ?? zero;
    totals.actual = totals.actual.add(totals.payroll);
    map.set(row.assignmentId, totals);
  }
  return map;
}

function financialStatus(revised: Prisma.Decimal, remaining: Prisma.Decimal) {
  if (remaining.lt(0)) return "Over budget";
  if (revised.isZero()) return "No budget";
  return remaining.isZero() ? "At ceiling" : "Within budget";
}

export function financialTotals(rows: Totals[]) {
  const totals = blank();
  for (const row of rows) for (const key of financeKeys) totals[key] = totals[key].add(row[key]);
  return { ...totals, utilization: utilizationFor(totals.lifetime, totals.revised) };
}

export async function subcontractorReport(actor: Actor, filters: Record<string, string>) {
  return transact(async tx => {
    const where = reportScope(actor, filters);
    const range = reportRange(filters);
    const lifetime = spendingByAssignment(tx, where);
    const [assignments, allTime, period] = await Promise.all([
      tx.projectSubcontractor.findMany({ where, include: {
        project: { select: { name: true } }, subcontractor: { select: { companyName: true } }, adjustments: { select: { delta: true } },
      }, orderBy: [{ subcontractor: { companyName: "asc" } }, { project: { name: "asc" } }, { id: "asc" }] }),
      lifetime,
      range.gte || range.lte ? spendingByAssignment(tx, where, range) : lifetime,
    ]);
    const groups = new Map<string, FinancialRow>();
    for (const assignment of assignments) {
      const key = assignment.projectId + "/" + assignment.subcontractorId;
      const row = groups.get(key) ?? {
        ...blank(), projectId: assignment.projectId, companyId: assignment.subcontractorId,
        project: assignment.project.name, company: assignment.subcontractor.companyName, utilization: null, status: "",
      };
      row.original = row.original.add(assignment.initialBudget);
      row.revised = row.revised.add(budgetFor(assignment));
      row.lifetime = row.lifetime.add(allTime.get(assignment.id)?.actual ?? zero);
      for (const type of ["material", "payroll", "other", "actual"] as const) row[type] = row[type].add(period.get(assignment.id)?.[type] ?? zero);
      row.adjustments = row.revised.sub(row.original);
      row.remaining = row.revised.sub(row.lifetime);
      row.utilization = utilizationFor(row.lifetime, row.revised);
      row.status = financialStatus(row.revised, row.remaining);
      groups.set(key, row);
    }
    const rows = [...groups.values()].filter(row => !financialStatuses.includes(filters.status) || row.status === filters.status);
    return { rows, totals: financialTotals(rows) };
  });
}

export const reportColumns = ["Subcontractor", "Project", "Original budget", "Net adjustments", "Revised budget",
  "Material expenses", "Payroll expenses", "Other expenses", "Period actual", "Lifetime actual", "Remaining budget", "Utilization (%)", "Financial status"];

export function reportRow(row: ReturnType<typeof financialTotals> & { company?: string; project?: string; status?: string }) {
  return [row.company ?? "Grand total", row.project ?? "", ...financeKeys.map(key => row[key].toFixed(2)),
    row.utilization?.toFixed(2) ?? "N/A", row.status ?? ""];
}
