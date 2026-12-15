import { NewRecordLink } from "@/components/record-action";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EditDialog } from "@/components/edit-dialog";
import { ActionForm } from "@/components/forms";
import { DataTable } from "@/components/table";
import { FormSection, badge, Cards, dateOnly, Field, Filters, Heading, Input, link, pageOf, pageSize, Pages, Panel, Select, text, type Query } from "@/components/view";
import { projectScope, type Actor } from "@/lib/access";
import { db, transact } from "@/lib/db";
import { billingBalance, billingStatuses, manilaToday } from "@/lib/financial-rules";
import { date, id as uuid, php, zero } from "@/lib/rules";

const statusLabel = (value: string) => value === "PARTIALLY_PAID" ? "Partially paid" : badge(value).text;
const statusOptions = billingStatuses.map(value => ({ value, label: statusLabel(value) }));

export async function BillingList({ actor, query }: { actor: Actor; query: Query }) {
  if (actor.role === "SUBCONTRACTOR") notFound();
  const q = text(query, "q");
  const project = uuid.safeParse(text(query, "project"));
  const from = date.safeParse(text(query, "from"));
  const to = date.safeParse(text(query, "to"));
  const status = text(query, "status");
  const [projects, clients, billings, billedByProject, paidByBilling] = await transact(tx => Promise.all([
    tx.project.findMany({ where: projectScope(actor), include: { client: true }, orderBy: { name: "asc" } }),
    actor.role === "ADMIN" ? tx.client.findMany({ orderBy: { name: "asc" } }) : [],
    tx.billing.findMany({
      where: { project: projectScope(actor), projectId: project.data, billedOn: { gte: from.data, lte: to.data },
        OR: q ? [
          { reference: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } },
          { client: { name: { contains: q, mode: "insensitive" } } },
        ] : undefined },
      include: { client: true, project: true, payments: { select: { amount: true } } },
      orderBy: [{ billedOn: "desc" }, { id: "asc" }],
    }),
    tx.billing.groupBy({ by: ["projectId"], where: { project: projectScope(actor), projectId: project.data }, _sum: { amount: true } }),
    tx.billing.findMany({ where: { project: projectScope(actor), projectId: project.data },
      select: { projectId: true, payments: { select: { amount: true } } } }),
  ]));
  const today = manilaToday();
  const balances = billings.map(row => ({ ...row, ...billingBalance(row.amount, row.payments, row.dueOn, today) }))
    .filter(row => !billingStatuses.some(value => status === value) || row.status === status);
  const sum = (key: "amount" | "collected" | "outstanding") => balances.reduce((total, row) => total.add(row[key]), zero);
  const page = pageOf(query);
  const contractProject = projects.find(row => row.id === project.data);
  const lifetimeBilled = new Map(billedByProject.map(row => [row.projectId, row._sum.amount ?? zero]));
  const lifetimeCollected = new Map<string, typeof zero>();
  for (const bill of paidByBilling) {
    const current = lifetimeCollected.get(bill.projectId) ?? zero;
    lifetimeCollected.set(bill.projectId, bill.payments.reduce((sum, payment) => sum.add(payment.amount), current));
  }
  const contracts = projects.filter(row => project.data ? row.id === project.data : row.clientId !== null);

  const projectOptions = projects.map(row => ({ value: row.id, label: row.name }));
  return <>
    <Heading title="Client billing and collections" subtitle="Track invoices and payments by project.">
      {actor.role === "ADMIN" && <EditDialog creation secondary title="Add client"><ActionForm operation="client" label="Add client">
        <Input label="Client name" name="name" required maxLength={180}/>
      </ActionForm></EditDialog>}
      <NewRecordLink href="/billing/new">New billing</NewRecordLink>
    </Heading>
    <Cards values={[
      { label: "Billed", value: php(sum("amount")) }, { label: "Collected", value: php(sum("collected")) },
      { label: "Outstanding receivables", value: php(sum("outstanding")) },
      ...(contractProject ? [{ label: "Project contract", value: php(contractProject.contractAmount) },
        { label: "Remaining unbilled (lifetime)", value: php(contractProject.contractAmount.sub(lifetimeBilled.get(contractProject.id) ?? zero)) }] : []),
    ]}/>
    <Panel><Filters>
      <Input label="Search" name="q" defaultValue={q}/>
      <Select label="Project" name="project" value={project.data} placeholder="All projects" options={projectOptions}/>
      <Select label="Status" name="status" value={status} placeholder="All statuses" options={statusOptions}/>
      <Input label="Billing date from" name="from" type="date" defaultValue={text(query, "from")}/>
      <Input label="Billing date through" name="to" type="date" defaultValue={text(query, "to")}/>
    </Filters>
    <DataTable columns={["Reference", "Project", "Client", "Billed", "Due", "Amount", "Collected", "Outstanding", "Status"]} rows={balances.slice((page - 1) * pageSize, page * pageSize).map(row => [
      link(row.reference, "/billing/" + row.id), row.project.name, row.client.name, dateOnly(row.billedOn), dateOnly(row.dueOn),
      php(row.amount), php(row.collected), php(row.outstanding), { ...badge(row.status), text: statusLabel(row.status) },
    ])}/>
    <Pages path="/billing" query={query} count={balances.length}/></Panel>
    <Panel title="Project contract balances · Lifetime">
      <DataTable columns={["Project", "Client", "Contract", "Total billed", "Total collected", "Outstanding", "Remaining unbilled"]}
        empty="No project contracts match this selection."
        rows={contracts.map(row => {
          const billed = lifetimeBilled.get(row.id) ?? zero;
          const collected = lifetimeCollected.get(row.id) ?? zero;
          return [link(row.name, "/billing?project=" + row.id), row.client?.name ?? "—", php(row.contractAmount),
            php(billed), php(collected), php(billed.sub(collected)), php(row.contractAmount.sub(billed))];
        })}/>
    </Panel>
    {actor.role === "ADMIN" && <div className="grid gap-4">

      {projects.length > 0 && clients.length > 0 && <Panel title="Set project client and contract">
        <ActionForm operation="project-contract" label="Save contract">
          <Select label="Project" name="projectId" options={projectOptions} value={project.data} placeholder="Select project" required/>
          <Select label="Client" name="clientId" options={clients.map(row => ({ value: row.id, label: row.name }))} value={contractProject?.clientId ?? undefined} placeholder="Select client" required/>
          <Input label="Contract amount (PHP)" name="contractAmount" required inputMode="decimal" defaultValue={contractProject?.contractAmount.toFixed(2)}/>
        </ActionForm>
      </Panel>}
    </div>}
  </>;
}

export async function NewBilling({ actor }: { actor: Actor }) {
  if (actor.role === "SUBCONTRACTOR") notFound();
  const projects = await db.project.findMany({
    where: { AND: [projectScope(actor), { status: "ACTIVE", clientId: { not: null } }] },
    include: { client: true }, orderBy: { name: "asc" },
  });
  return <Panel>
    {projects.length ? <ActionForm operation="billing" label="Issue billing" confirm="Issue this billing record?">
      <input type="hidden" name="requestId" value={randomUUID()}/>
      <FormSection title="Billing details">
        <Select label="Project and client" name="projectId" placeholder="Select project" required options={projects.map(row => ({ value: row.id, label: row.name + " · " + row.client?.name }))}/>
        <Input label="Description" name="description" required maxLength={180}/>
        <Input label="Amount (PHP)" name="amount" inputMode="decimal" required/>
      </FormSection>
      <FormSection title="Billing schedule">
        <Input label="Billing date" name="billedOn" type="date" required/>
        <Input label="Due date" name="dueOn" type="date" required/>
      </FormSection>
    </ActionForm> : <p className="empty-state">An administrator must assign a client to an active project before billing.</p>}
  </Panel>;
}

export async function BillingDetail({ actor, id }: { actor: Actor; id: string }) {
  if (actor.role === "SUBCONTRACTOR") notFound();
  const bill = await db.billing.findFirst({ where: { id, project: projectScope(actor) },
    include: { project: true, client: true, payments: { orderBy: [{ paidOn: "desc" }, { id: "asc" }] } },
  });
  if (!bill) notFound();
  const balance = billingBalance(bill.amount, bill.payments, bill.dueOn);
  return <>
    <Heading title={bill.reference} subtitle={bill.project.name + " · " + bill.client.name}>
      <Link href={"/billing?project=" + bill.projectId} className="button secondary">Project billing</Link>
    </Heading>
    <Cards values={[{ label: "Billed", value: php(bill.amount) }, { label: "Collected", value: php(balance.collected) },
      { label: "Outstanding", value: php(balance.outstanding) }, { label: "Status", value: statusLabel(balance.status) }]}/>
    <Panel title={bill.description}><p>Billed {dateOnly(bill.billedOn)} · Due {dateOnly(bill.dueOn)}</p></Panel>
    <Panel title="Payment history"><DataTable columns={["Payment date", "Amount", "Method", "Reference", "Remarks"]}
      rows={bill.payments.map(row => [dateOnly(row.paidOn), php(row.amount), row.method, row.reference, row.remarks])}/></Panel>
    {balance.outstanding.gt(0) && <Panel title="Record payment">
      <ActionForm operation="collection" id={id} label="Record payment" confirm="Record this client payment?">
        <input type="hidden" name="requestId" value={randomUUID()}/>
        <div className="fields">
          <Input label="Payment date" name="paidOn" type="date" required/>
          <Input label="Amount (PHP)" name="amount" inputMode="decimal" required/>
          <Input label="Payment method" name="method" required maxLength={180}/>
          <Input label="Payment reference" name="reference" required maxLength={180}/>
        </div>
        <Field label="Remarks"><textarea name="remarks" maxLength={3000}/></Field>
      </ActionForm>
    </Panel>}
  </>;
}
