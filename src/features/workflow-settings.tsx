import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms";
import { dateTime, Heading, Input, pageOf, Pages, pageSize, Panel, type Query } from "@/components/view";
import type { Actor } from "@/lib/access";
import { db } from "@/lib/db";
import { workflowSettings } from "@/lib/workflow-settings";

export async function Settings({ actor }: { actor: Actor }) {
  if (actor.role !== "ADMIN") notFound();
  const settings = await workflowSettings(db);
  return <>
    <Heading title="System settings"/>
    <Panel title="Budgets and expense review">
      <ActionForm operation="workflow-settings" label="Save settings">
        <Input name="budgetWarningPercent" label="Budget warning threshold (%)" type="number" min="1" max="100" step="1"
          defaultValue={settings.budgetWarningPercent} required/>
        <Input name="managerApprovalLimit" label="Manager expense review limit (PHP)" inputMode="decimal"
          defaultValue={settings.managerApprovalLimit?.toFixed(2) ?? ""}/>
        <p className="muted">Leave the limit blank to allow assigned managers to review expenses of any amount. Expenses above the limit require an administrator.</p>
      </ActionForm>
    </Panel>
  </>;
}

export async function Notifications({ actor, query }: { actor: Actor; query: Query }) {
  const where = { userId: actor.id };
  const [rows, count, unread] = await Promise.all([
    db.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pageOf(query) - 1) * pageSize, take: pageSize }),
    db.notification.count({ where }),
    db.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return <>
    <Heading title="Notifications" subtitle={unread + " unread"}/>
    <Panel>
      {rows.length ? <ul className="grid gap-3">{rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--border)] p-3">
        <div>
          {row.href.startsWith("/project-controls/") ? <p className="font-semibold">{row.title}</p>
            : <Link href={row.href} className="font-semibold text-[var(--accent)]">{row.title}</Link>}
          <p className="muted text-sm">{dateTime(row.createdAt)}{row.readAt ? "" : " · Unread"}</p>
        </div>
        {!row.readAt && <ActionForm operation="notification-read" id={row.id} label="Mark as read" variant="secondary"/>}
      </li>)}</ul> : <p className="empty-state">No notifications yet.</p>}
      <Pages path="/notifications" query={query} count={count}/>
    </Panel>
  </>;
}
