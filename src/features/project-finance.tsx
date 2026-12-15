import { notFound } from "next/navigation";
import { SpendingChart } from "@/components/spending-chart";
import { DataTable } from "@/components/table";
import { Cards, Filters, Heading, Input, link, Panel, Select, text, type Query } from "@/components/view";
import { projectScope, type Actor } from "@/lib/access";
import { db } from "@/lib/db";
import { financeDates, projectFinance, projectFinanceColumns, projectFinanceValues } from "@/lib/project-finance";
import { php } from "@/lib/rules";

export async function ProjectFinance({ actor, query }: { actor: Actor; query: Query }) {
  if (actor.role === "SUBCONTRACTOR") notFound();
  const filters = { project: text(query, "project"), from: text(query, "from"), to: text(query, "to") };
  let valid = true;
  try { financeDates(filters); } catch { valid = false; }
  const [projects, result] = await Promise.all([
    db.project.findMany({ where: projectScope(actor), select: { id: true, code: true, name: true }, orderBy: { code: "asc" } }),
    valid ? projectFinance(actor, filters) : null,
  ]);
  const search = new URLSearchParams(filters);
  return <>
    <Heading title="Project profitability and cash flow"/>
    <Panel>
      <Filters>
        <Select name="project" label="Project" placeholder="All accessible projects" value={filters.project}
          options={projects.map(project => ({ value: project.id, label: project.code + " · " + project.name }))}/>
        <Input name="from" label="Period start" type="date" defaultValue={filters.from}/>
        <Input name="to" label="Period end" type="date" defaultValue={filters.to}/>
      </Filters>
      {!valid && <p role="alert" className="error">Select a valid project and date range.</p>}
      {result && <div className="flex flex-wrap gap-2">
        {[["pdf", "PDF"], ["xlsx", "Excel"], ["csv", "CSV"]].map(([format, label]) =>
          <a key={format} className="button secondary" href={"/api/project-finance?" + search + "&format=" + format}>Export {label}</a>)}
      </div>}
    </Panel>
    {result && <>
      <Cards values={[
        { label: "Billed margin", value: php(result.totals.margin), detail: "Billed revenue less recognized costs" },
        { label: "Net recorded cash", value: php(result.totals.netCash) },
        { label: "Open receivables", value: php(result.totals.receivable) },
        { label: "Open payables", value: php(result.totals.payable) },
      ]}/>
      <Panel title="Billed revenue and recognized cost by project">
        <SpendingChart labels={["Billed revenue", "Recognized cost"]} rows={[...result.rows]
          .sort((a, b) => b.cost.comparedTo(a.cost)).slice(0, 10).map(row => ({
            code: row.code, approved: row.billed.toNumber(), pending: row.cost.toNumber(),
          }))}/>
      </Panel>
      <Panel title="Project financial activity">
        <p className="muted">Open balances use the period end date. The cash view includes recorded collections, paid payroll, supplier and direct expense payments, and historical cash adjustments. Legacy expenses without a payment record contribute to recognized cost.</p>
        <DataTable report columns={projectFinanceColumns} numericColumns={projectFinanceColumns.slice(1)}
          groups={[{ label: "Portfolio", span: 1 }, { label: "Profitability (PHP)", span: 3 },
            { label: "Cash activity (PHP)", span: 6 }, { label: "Open balances (PHP)", span: 2 }]} rows={result.rows.map(row => [link(row.project, "/projects/" + row.id), ...projectFinanceValues(row).slice(1)])}/>
      </Panel>
    </>}
  </>;
}
