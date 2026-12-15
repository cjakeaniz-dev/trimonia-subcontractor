import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/table";
import { Cards, dateOnly, Filters, Heading, Input, link, pageOf, pageSize, Pages, Panel, queryString, Select, text, type Query } from "@/components/view";
import { companyScope, projectScope, type Actor } from "@/lib/access";
import { db } from "@/lib/db";
import { financialTotals, financialStatuses, reportColumns, reportRange, reportRow, reportScope, subcontractorReport, type FinancialRow } from "@/lib/subcontractor-report";
import { php } from "@/lib/rules";
import { PrintReport } from "./print-report";

const summaryTable = {
  report: true,
  columns: reportColumns,
  numericColumns: reportColumns.slice(2, -1),
  groups: [
    { label: "Assignment", span: 2 }, { label: "Budget (PHP)", span: 3 },
    { label: "Period expenses (PHP)", span: 4 }, { label: "Lifetime position", span: 4 },
  ],
};

export function ComparisonChart({ rows, by }: { rows: FinancialRow[]; by: "project" | "company" }) {
  const groups = new Map<string, FinancialRow[]>();
  for (const row of rows) {
    const id = by === "project" ? row.projectId : row.companyId;
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  const values = [...groups.values()].map(group => ({ id: by === "project" ? group[0].projectId : group[0].companyId, name: group[0][by], ...financialTotals(group) }))
    .sort((a, b) => b.lifetime.comparedTo(a.lifetime)).slice(0, 10);
  if (!values.length) return <p className="empty-state">No financial records to chart.</p>;
  const maximum = Math.max(1, ...values.flatMap(row => [row.lifetime.toNumber(), row.revised.toNumber()]));
  return <ul className="grid content-start gap-4">
    {values.map(row => <li key={row.id} className="grid min-w-0 gap-2">
      <p className="break-words font-semibold">{row.name}</p>
      {([["Lifetime actual", row.lifetime, "var(--chart-approved)"], ["Revised budget", row.revised, "var(--chart-pending)"]] as const)
        .map(([label, value, color]) => <div key={label}>
          <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs">
            <span className="muted">{label}</span><span className="tabular-nums">{php(value)}</span>
          </div>
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[var(--subtle)]">
            <div className="h-full rounded-full" style={{ width: value.toNumber() / maximum * 100 + "%", background: color }}/>
          </div>
        </div>)}
    </li>)}
  </ul>;
}

export async function SubcontractorReport({ actor, query }: { actor: Actor; query: Query }) {
  const filters = Object.fromEntries(["project", "company", "status", "from", "to"].map(key => [key, text(query, key)]));
  const [{ rows, totals }, projects, companies] = await Promise.all([
    subcontractorReport(actor, filters),
    db.project.findMany({ where: projectScope(actor), orderBy: { name: "asc" } }),
    db.subcontractor.findMany({ where: companyScope(actor), orderBy: { companyName: "asc" } }),
  ]);
  const search = queryString(filters);
  const range = reportRange(filters);
  const detail = text(query, "detail") === "1";
  const company = companies.find(row => row.id === filters.company);
  const project = projects.find(row => row.id === filters.project);
  if (detail && (!company || !project)) notFound();
  const page = pageOf(query);
  return <>
    <Heading title={detail ? company!.companyName + " · " + project!.name : "Subcontractor financial summary"}
      subtitle="Date filters apply to expense and payment dates. Ceilings, remaining budget, utilization, and financial status reflect lifetime balances.">
      <div className="flex flex-wrap gap-2 print:hidden">
        <a className="button secondary" href={"/api/subcontractor-report?" + search + "&format=pdf"}>Export PDF</a>
        <a className="button secondary" href={"/api/subcontractor-report?" + search + "&format=xlsx"}>Export Excel</a>
        <a className="button secondary" href={"/api/subcontractor-report?" + search + "&format=csv"}>Export CSV</a>
        <PrintReport/>
        <Link className="button secondary" href="/reports">Expense reports</Link>
      </div>
    </Heading>
    <div className="print:hidden"><Panel><Filters>
      <Select label="Project" name="project" value={filters.project} placeholder="All projects" options={projects.map(row => ({ value: row.id, label: row.name }))}/>
      <Select label="Subcontractor" name="company" value={filters.company} placeholder="All subcontractors" options={companies.map(row => ({ value: row.id, label: row.companyName }))}/>
      <Select label="Financial status" name="status" value={filters.status} placeholder="All statuses" options={financialStatuses.map(value => ({ value, label: value }))}/>
      <Input label="From" name="from" type="date" defaultValue={filters.from}/>
      <Input label="Through" name="to" type="date" defaultValue={filters.to}/>
      {detail && <input type="hidden" name="detail" value="1"/>}
    </Filters></Panel></div>
    {(range.gte || range.lte) && <p className="muted">Expense period {range.gte ? dateOnly(range.gte) : "All prior dates"} through {range.lte ? dateOnly(range.lte) : "latest"}</p>}
    <Cards values={[
      { label: "Original allocations", value: php(totals.original), icon: "budget" },
      { label: "Revised ceiling", value: php(totals.revised), icon: "budget" },
      { label: "Actual expenses in period", value: php(totals.actual), icon: "spending" },
      { label: "Lifetime remaining", value: php(totals.remaining), icon: "remaining", detail: totals.utilization ? totals.utilization.toFixed(2) + "% utilized" : "Utilization N/A" },
    ]}/>
    <div className="grid gap-4 xl:grid-cols-2 print:hidden">
      <Panel title="Budget vs. lifetime actual by project · Top 10"><ComparisonChart rows={rows} by="project"/></Panel>
      <Panel title="Budget vs. lifetime actual by subcontractor · Top 10"><ComparisonChart rows={rows} by="company"/></Panel>
    </div>
    <Panel title="Period expense breakdown">
      <DataTable report numericColumns={["Materials", "Payroll", "Other", "Total"]} columns={["Materials", "Payroll", "Other", "Total"]} rows={[[php(totals.material), php(totals.payroll), php(totals.other), php(totals.actual)]]}/>
    </Panel>
    <Panel title="Financial summary (PHP)">
      <div className="min-w-0 print:hidden"><DataTable {...summaryTable} totalRow={reportRow(totals)} rows={rows.slice((page - 1) * pageSize, page * pageSize).map(row => [
        { ...link(row.company, "/subcontractor-report?" + queryString(filters, { project: row.projectId, company: row.companyId, detail: "1" })), fullNavigation: true },
        ...reportRow(row).slice(1),
      ])}/></div>
      <div className="hidden print:block"><DataTable {...summaryTable} rows={rows.map(reportRow)} totalRow={reportRow(totals)}/></div>
      {!rows.length && <p className="empty-state">No subcontractor finances match the filters.</p>}
      <div className="print:hidden"><Pages path="/subcontractor-report" query={query} count={rows.length}/></div>
    </Panel>
    {detail && rows.length > 0 && <Transactions actor={actor} filters={filters} query={query}/>}
  </>;
}

async function Transactions({ actor, filters, query }: { actor: Actor; filters: Record<string, string>; query: Query }) {
  const assignment = reportScope(actor, filters);
  const range = reportRange(filters);
  const transactionQuery = { ...query, page: text(query, "transactionPage") };
  const page = pageOf(transactionQuery);
  const expenseWhere = { assignment, status: "APPROVED" as const, transactionDate: range };
  const payrollWhere = { assignment, status: "PAID" as const, paidOn: range };
  const offset = (page - 1) * pageSize;
  const [expenses, payroll, expenseCount, payrollCount, assignments] = await Promise.all([
    db.expense.findMany({ where: expenseWhere, include: { category: true }, orderBy: [{ transactionDate: "desc" }, { id: "asc" }], skip: offset, take: pageSize }),
    db.payroll.findMany({ where: payrollWhere, orderBy: [{ paidOn: "desc" }, { id: "asc" }], skip: offset, take: pageSize }),
    db.expense.count({ where: expenseWhere }), db.payroll.count({ where: payrollWhere }),
    db.projectSubcontractor.findMany({ where: assignment, select: { id: true, scopeOfWork: true } }),
  ]);
  return <Panel title="Transaction detail">
    <DataTable report columns={["Assignment"]} rows={assignments.map(row => [link(row.scopeOfWork, "/assignments/" + row.id)])}/>
    <DataTable report numericColumns={["Amount"]} columns={["Approved expense", "Category", "Date", "Amount"]} rows={expenses.map(row => [
      link(row.supplier, "/expenses/" + row.id), row.category.name, dateOnly(row.transactionDate), php(row.total),
    ])}/>
    <DataTable report numericColumns={["Net amount"]} columns={["Paid payroll", "Designation", "Payment date", "Net amount"]} rows={payroll.map(row => [
      link(row.worker, "/payroll/" + row.id), row.designation, row.paidOn ? dateOnly(row.paidOn) : "—", php(row.net),
    ])}/>
    <nav className="flex items-center gap-3 print:hidden" aria-label="Transaction pagination">
      <span className="muted">Transaction page {page}</span>
      {page > 1 && <a className="button secondary" href={"?" + queryString(query, { transactionPage: String(page - 1) })}>Previous transactions</a>}
      {page * pageSize < Math.max(expenseCount, payrollCount) && <a className="button secondary" href={"?" + queryString(query, { transactionPage: String(page + 1) })}>Next transactions</a>}
    </nav>
  </Panel>;
}
