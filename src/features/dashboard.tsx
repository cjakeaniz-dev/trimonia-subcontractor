import { NewRecordLink } from "@/components/record-action";
import Link from "next/link";
import { SpendingChart } from "@/components/spending-chart";
import { DataTable } from "@/components/table";
import { Cards, Heading, link, Panel } from "@/components/view";
import { assignmentScope, expenseScope, projectScope, type Actor } from "@/lib/access";
import { db, transact } from "@/lib/db";
import { budgetFor } from "@/lib/finance";
import { utilizationFor } from "@/lib/financial-rules";
import { projectFinance } from "@/lib/project-finance";
import { workflowSettings } from "@/lib/workflow-settings";
import { php, zero } from "@/lib/rules";
import { spendingByAssignment } from "@/lib/subcontractor-report";

export async function Dashboard({ actor }: { actor: Actor }) {
  const scoped = actor.role === "SUBCONTRACTOR";
  const { assignments, projects, spending, pendingCount, pending, pendingTotal, billed, collected } = await transact(async tx => {
    const project = { AND: [projectScope(actor), { status: "ACTIVE" as const }] };
    const assignment = { AND: [assignmentScope(actor), { project }] };
    const pendingWhere = { AND: [expenseScope(actor), { status: "PENDING" as const }] };
    const [assignments, projects, spending, pendingCount, pending, pendingTotal, billed, collected] = await Promise.all([
      tx.projectSubcontractor.findMany({ where: assignment, include: { project: true, subcontractor: true, adjustments: { select: { delta: true } } } }),
      tx.project.findMany({ where: project }),
      spendingByAssignment(tx, assignment),
      tx.expense.count({ where: pendingWhere }),
      tx.expense.findMany({ where: pendingWhere, take: 5, orderBy: [{ submittedAt: "asc" }, { id: "asc" }], include: { assignment: { include: { project: true } } } }),
      tx.expense.aggregate({ where: { ...pendingWhere, assignment: { AND: [assignment, { status: "ACTIVE", subcontractor: { isActive: true } }] } }, _sum: { total: true } }),
      scoped ? null : tx.billing.aggregate({ where: { project }, _sum: { amount: true } }),
      scoped ? null : tx.collection.aggregate({ where: { billing: { project } }, _sum: { amount: true } }),
    ]);
    return { assignments, projects, spending, pendingCount, pending, pendingTotal, billed, collected };
  });
  const [settings, financeReport] = await Promise.all([
    workflowSettings(db), scoped ? null : projectFinance(actor, { project: "", from: "", to: "" }, true),
  ]);
  const finance = financeReport?.totals;
  const sum = (key: "actual" | "material" | "payroll" | "other") => [...spending.values()].reduce((total, value) => total.add(value[key]), zero);
  const active = assignments.filter(row => row.status === "ACTIVE" && row.subcontractor.isActive);
  const original = scoped ? active.reduce((total, row) => total.add(row.initialBudget), zero) :
    projects.reduce((total, row) => total.add(row.originalBudget), zero);
  const revised = scoped ? active.reduce((total, row) => total.add(budgetFor(row)), zero) :
    projects.reduce((total, row) => total.add(row.budget), zero);
  const actual = sum("actual");
  const use = utilizationFor(actual, revised);
  const outstanding = (billed?._sum.amount ?? zero).sub(collected?._sum.amount ?? zero);
  const groups = new Map(projects.map(project => [project.id, { code: project.code, actual: zero, revised: scoped ? zero : project.budget }]));
  for (const row of assignments) {
    const group = groups.get(row.projectId)!;
    group.actual = group.actual.add(spending.get(row.id)?.actual ?? zero);
    if (scoped && row.status === "ACTIVE" && row.subcontractor.isActive) group.revised = group.revised.add(budgetFor(row));
  }
  const chart = [...groups.values()].sort((a, b) => b.actual.comparedTo(a.actual) || a.code.localeCompare(b.code)).slice(0, 10)
    .map(row => ({ code: row.code, approved: row.actual.toNumber(), pending: row.revised.toNumber() }));
  const warnings = active.map(row => {
    const budget = budgetFor(row);
    const spent = spending.get(row.id)?.actual ?? zero;
    return { ...row, remaining: budget.sub(spent), utilization: utilizationFor(spent, budget) };
  }).filter(row => row.remaining.lt(0) || row.utilization?.gte(settings.budgetWarningPercent))
    .sort((a, b) => a.remaining.comparedTo(b.remaining));
  const overBudget = new Set(warnings.filter(row => row.remaining.lt(0)).map(row => row.subcontractorId)).size;
  return <><Heading featured title="Dashboard" subtitle={scoped ? "Your assignment budgets and spending on active projects." : "Financial activity across your active projects."}>
    <NewRecordLink href="/expenses/new">New expense</NewRecordLink>
  </Heading>
    <Cards values={[
      { label: scoped ? "Original allocations" : "Original project budgets", icon: "budget", value: php(original) },
      { label: scoped ? "Revised allocations" : "Revised project budgets", icon: "budget", value: php(revised) },
      { label: "Total actual expenses", icon: "spending", value: php(actual) },
      { label: "Remaining budget", icon: "remaining", value: php(revised.sub(actual)) },
      { label: "Material expenses", value: php(sum("material")) },
      { label: "Paid payroll", value: php(sum("payroll")) },
      { label: "Other expenses", value: php(sum("other")) },
      { label: "Budget utilization", value: use ? use.toFixed(2) + "%" : "N/A" },
      { label: "Pending exposure", icon: "pending", value: php(pendingTotal._sum.total ?? zero) },
      ...(!scoped ? [
        { label: "Client billings", value: php(billed?._sum.amount ?? zero) },
        { label: "Client collections", value: php(collected?._sum.amount ?? zero) },
        { label: "Outstanding receivables", value: php(outstanding) },
        { label: "Outstanding payables", value: php(finance?.payable ?? zero) },
        { label: "Billed margin", value: php(finance?.margin ?? zero) },
        { label: "Net recorded cash", value: php(finance?.netCash ?? zero) },
      ] : []),
      { label: "Subcontractors over budget", value: String(overBudget) },
    ]}/>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <Panel title="Revised budget vs. actual by project"><SpendingChart comparison rows={chart}/></Panel>
      <Panel title="Budget alerts">{warnings.length ? <ul className="grid max-h-72 gap-2 overflow-auto">
        {warnings.map(row => <li key={row.id} className="rounded-md border border-[var(--border)] p-3">
          <Link className="font-semibold text-[var(--accent)]" href={"/assignments/" + row.id}>{row.scopeOfWork}</Link>
          <p className="muted text-xs">{row.project.name} · {row.subcontractor.companyName}</p>
          <p className={row.remaining.lte(0) ? "mt-2 text-[var(--danger)]" : "mt-2"}>
            {row.utilization === null ? "Utilization N/A" : row.utilization.toFixed(2) + "% utilized"}
            {row.remaining.lt(0) ? " · Over budget by " + php(row.remaining.neg()) : row.remaining.isZero() ? " · Ceiling reached" : ""}
          </p>
        </li>)}
      </ul> : <p className="empty-state">No active assignments have reached {settings.budgetWarningPercent}% utilization.</p>}</Panel>
    </div>
    <Panel title={`Pending expenses (${pendingCount})`}>
      <DataTable columns={["Supplier", "Project", "Total"]} rows={pending.map(row => [
        link(row.supplier, "/expenses/" + row.id), row.assignment.project.name, php(row.total),
      ])} empty="No expenses awaiting review."/>
      <div><Link className="button secondary" href={scoped ? "/expenses?status=PENDING" : "/approvals"}>View pending expenses</Link></div>
    </Panel>
  </>;
}
