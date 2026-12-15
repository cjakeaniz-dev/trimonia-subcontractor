import { NewRecordLink } from "@/components/record-action";
import type { Payroll, Prisma } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms";
import { DataTable } from "@/components/table";
import { FormSection, badge, Cards, dateOnly, display, Filters, Heading, Input, link, pageOf, pageSize, Pages, Panel, Select, text, type Query } from "@/components/view";
import { assignmentScope, companyScope, projectScope, type Actor } from "@/lib/access";
import { db, transact } from "@/lib/db";
import { payrollStatuses } from "@/lib/financial-rules";
import { date, id as uuid, php, zero } from "@/lib/rules";

const options = payrollStatuses.map(value => ({ value, label: display(value) }));
const names = { project: true, subcontractor: true } as const;

export async function PayrollList({ actor, query }: { actor: Actor; query: Query }) {
  const q = text(query, "q");
  const status = text(query, "status") as Payroll["status"];
  const project = uuid.safeParse(text(query, "project"));
  const company = uuid.safeParse(text(query, "company"));
  const from = date.safeParse(text(query, "from"));
  const to = date.safeParse(text(query, "to"));
  const assignment = { AND: [assignmentScope(actor), { projectId: project.data, subcontractorId: company.data }] };
  const where: Prisma.PayrollWhereInput = {
    assignment,
    status: payrollStatuses.includes(status) ? status : undefined,
    periodEnd: { gte: from.data },
    periodStart: { lte: to.data },
    OR: q ? ["worker", "designation", "reference"].map(field => ({ [field]: { contains: q, mode: "insensitive" } })) : undefined,
  };
  const [rows, count, totals, projects, companies, totalsByAssignment, assignments] = await transact(tx => Promise.all([
    tx.payroll.findMany({ where, include: { assignment: { include: names } }, orderBy: [{ periodEnd: "desc" }, { id: "asc" }],
      skip: (pageOf(query) - 1) * pageSize, take: pageSize }),
    tx.payroll.count({ where }),
    tx.payroll.groupBy({ by: ["status"], where, _sum: { net: true } }),
    tx.project.findMany({ where: projectScope(actor), orderBy: { name: "asc" } }),
    tx.subcontractor.findMany({ where: companyScope(actor), orderBy: { companyName: "asc" } }),
    tx.payroll.groupBy({ by: ["assignmentId"], where, _sum: { net: true } }),
    tx.projectSubcontractor.findMany({ where: assignment, select: { id: true, projectId: true, subcontractorId: true } }),
  ]));
  const assignmentsById = new Map(assignments.map(row => [row.id, row]));
  const totalsByGroup = new Map<string, { project: string; company: string; total: typeof zero }>();
  const projectNames = new Map(projects.map(row => [row.id, row.name]));
  const companyNames = new Map(companies.map(row => [row.id, row.companyName]));
  for (const row of totalsByAssignment) {
    const assignment = assignmentsById.get(row.assignmentId)!;
    const key = assignment.projectId + "/" + assignment.subcontractorId;
    const group = totalsByGroup.get(key) ?? { project: projectNames.get(assignment.projectId) ?? "—",
      company: companyNames.get(assignment.subcontractorId) ?? "—", total: zero };
    group.total = group.total.add(row._sum.net ?? zero);
    totalsByGroup.set(key, group);
  }
  return <>
    <Heading title="Payroll" subtitle="Worker pay by project and subcontractor.">
      {actor.role !== "SUBCONTRACTOR" && <NewRecordLink href="/payroll/new">New payroll</NewRecordLink>}
    </Heading>
    <Cards values={payrollStatuses.map(value => ({ label: display(value) + " payroll", value: php(totals.find(row => row.status === value)?._sum.net ?? zero) }))}/>
    <Panel>
      <Filters><Input label="Search" name="q" defaultValue={q}/>
        <Select label="Project" name="project" value={project.data} placeholder="All projects" options={projects.map(row => ({ value: row.id, label: row.name }))}/>
        <Select label="Subcontractor" name="company" value={company.data} placeholder="All subcontractors" options={companies.map(row => ({ value: row.id, label: row.companyName }))}/>
        <Select label="Status" name="status" value={status} placeholder="All statuses" options={options}/>
        <Input label="Period from" name="from" type="date" defaultValue={text(query, "from")}/>
        <Input label="Period through" name="to" type="date" defaultValue={text(query, "to")}/>
      </Filters>
      <DataTable columns={["Worker", "Project", "Subcontractor", "Period", "Gross", "Net", "Status"]} rows={rows.map(row => [
        link(row.worker, "/payroll/" + row.id), row.assignment.project.name, row.assignment.subcontractor.companyName,
        dateOnly(row.periodStart) + " – " + dateOnly(row.periodEnd), php(row.gross), php(row.net), badge(row.status),
      ])}/>
      <Pages path="/payroll" query={query} count={count}/>
    </Panel>
    <Panel title="Payroll breakdown by project and subcontractor">
      <DataTable columns={["Project", "Subcontractor", "Net payroll matching filters"]}
        rows={[...totalsByGroup.values()].sort((a, b) => a.project.localeCompare(b.project) || a.company.localeCompare(b.company))
          .map(row => [row.project, row.company, php(row.total)])}/>
    </Panel>
  </>;
}

export async function PayrollEditor({ actor, record, assignment }: { actor: Actor; record?: Payroll; assignment?: string }) {
  if (actor.role === "SUBCONTRACTOR") notFound();
  const assignments = record ? [] : await db.projectSubcontractor.findMany({
    where: { AND: [assignmentScope(actor), { status: "ACTIVE", project: { status: "ACTIVE" }, subcontractor: { isActive: true } }] },
    include: names, orderBy: [{ project: { name: "asc" } }, { scopeOfWork: "asc" }],
  });
  return <>
    <Panel title={record ? "Edit pending payroll" : undefined}>
      {!record && !assignments.length ? <p className="empty-state">An active assignment is required to record payroll.</p> :
        <ActionForm operation="payroll" id={record?.id} label="Save payroll">
          <FormSection title="Worker and assignment">
            {record ? <input type="hidden" name="assignmentId" value={record.assignmentId}/> :
              <Select label="Assignment" name="assignmentId" value={assignment} required placeholder="Select assignment" options={assignments.map(row => ({
                value: row.id, label: [row.project.name, row.subcontractor.companyName, row.scopeOfWork].join(" · "),
              }))}/>}
            <Input label="Worker name" name="worker" required maxLength={180} defaultValue={record?.worker}/>
            <Input label="Designation" name="designation" required maxLength={180} defaultValue={record?.designation}/>
          </FormSection>
          <FormSection title="Pay period">
            <Input label="Period start" name="periodStart" type="date" required defaultValue={record && dateOnly(record.periodStart)}/>
            <Input label="Period end" name="periodEnd" type="date" required defaultValue={record && dateOnly(record.periodEnd)}/>
          </FormSection>
          <FormSection title="Earnings and deductions">
            <Select label="Pay basis" name="basis" options={[{ value: "DAILY", label: "Daily rate" }, { value: "FIXED", label: "Fixed salary" }]} value={record?.basis ?? "DAILY"}/>
            <Input label="Daily rate or fixed salary (PHP)" name="rate" inputMode="decimal" required defaultValue={record?.rate.toFixed(2)}/>
            <Input label="Working days" name="days" inputMode="decimal" required defaultValue={record?.days.toFixed(2) ?? "0"}/>
            <Input label="Overtime (PHP)" name="overtime" inputMode="decimal" required defaultValue={record?.overtime.toFixed(2) ?? "0"}/>
            <Input label="Allowances (PHP)" name="allowances" inputMode="decimal" required defaultValue={record?.allowances.toFixed(2) ?? "0"}/>
            <Input label="Deductions (PHP)" name="deductions" inputMode="decimal" required defaultValue={record?.deductions.toFixed(2) ?? "0"}/>
          </FormSection>
          <FormSection title="Payment">
            <Select label="Status" name="status" options={options.slice(0, 2)} value="PENDING"/>
            <Input label="Payment date (required for Paid)" name="paidOn" type="date"/>
            <Input label="Payment reference (required for Paid)" name="reference" maxLength={180}/>
          </FormSection>
        </ActionForm>}
    </Panel>
  </>;
}

export async function PayrollDetail({ actor, id }: { actor: Actor; id: string }) {
  const record = await db.payroll.findFirst({ where: { id, assignment: assignmentScope(actor) }, include: { assignment: { include: names } } });
  if (!record) notFound();
  const { assignment } = record;
  return <>
    <Heading title={record.worker} subtitle={[record.designation, assignment.project.name, assignment.subcontractor.companyName].join(" · ")}>
      <Link className="button secondary" href={"/assignments/" + assignment.id}>View assignment</Link>
    </Heading>
    <Cards values={[{ label: "Gross pay", value: php(record.gross) }, { label: "Net pay", value: php(record.net) }, { label: "Status", value: display(record.status) }]}/>
    <Panel title="Payroll details"><DataTable columns={["Period", "Basis", "Rate", "Days", "Overtime", "Allowances", "Deductions", "Paid on", "Reference"]}
      rows={[[dateOnly(record.periodStart) + " – " + dateOnly(record.periodEnd), display(record.basis), php(record.rate), record.days.toFixed(2),
        php(record.overtime), php(record.allowances), php(record.deductions), record.paidOn ? dateOnly(record.paidOn) : "—", record.reference ?? "—"]]}/></Panel>
    {actor.role !== "SUBCONTRACTOR" && record.status === "PENDING" && <PayrollEditor actor={actor} record={record}/>}
    {actor.role !== "SUBCONTRACTOR" && record.status !== "CANCELLED" && <Panel title="Cancel payroll">
      <ActionForm operation="cancel-payroll" id={id} label="Cancel payroll" confirm="Cancel this payroll record?">
        <Input label="Cancellation reason" name="reason" maxLength={180} required/>
      </ActionForm>
    </Panel>}
  </>;
}
