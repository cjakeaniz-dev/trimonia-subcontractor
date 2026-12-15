import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { EditDialog } from "@/components/edit-dialog";
import { type Query } from "@/components/view";
import { Notifications, Settings } from "@/features/workflow-settings";
import { ProjectFinance } from "@/features/project-finance";
import { AuditLogs, Users } from "@/features/admin";
import { AssignmentDetail } from "@/features/assignments";
import { BillingDetail, BillingList, NewBilling } from "@/features/billing";
import { PayrollDetail, PayrollEditor, PayrollList } from "@/features/payroll";
import { SubcontractorReport } from "@/features/subcontractor-report";
import { text } from "@/components/view";
import { Dashboard } from "@/features/dashboard";
import { Companies, CompanyDetail, NewCompany, NewProject, ProjectAssignments, ProjectDetail, Projects } from "@/features/directories";
import { ExpenseDetail, ExpenseEditor, ExpenseList } from "@/features/expenses";
import { MasterData } from "@/features/master-data";
import type { Actor } from "@/lib/access";
import { id as uuid } from "@/lib/rules";
import { requireActor } from "@/lib/session";

export default async function WorkspacePage({ params, searchParams }: {
  params: Promise<{ path?: string[] }>; searchParams: Promise<Query>;
}) {
  const [{ path = [] }, query, actor] = await Promise.all([params, searchParams, requireActor()]);
  if (!path.length) redirect("/dashboard");

  return renderPage(actor, path, query);
}

function renderPage(actor: Actor, path: string[], query: Query): ReactNode {
  const [section, id, detail] = path;
  if (path.length === 1) {
    switch (section) {
      case "settings": return <Settings actor={actor}/>;
      case "notifications": return <Notifications actor={actor} query={query}/>;
      case "project-finance": return <ProjectFinance actor={actor} query={query}/>;
      case "payroll": return <PayrollList actor={actor} query={query}/>;
      case "billing": return <BillingList actor={actor} query={query}/>;
      case "subcontractor-report": return <SubcontractorReport actor={actor} query={query}/>;
      case "dashboard": return <Dashboard actor={actor}/>;
      case "projects": return <Projects actor={actor} query={query}/>;
      case "subcontractors": return <Companies actor={actor} query={query}/>;
      case "expenses": case "approvals": case "reports": return <ExpenseList actor={actor} query={query} kind={section}/>;
      case "master-data": return <MasterData actor={actor} query={query}/>;
      case "users": return <Users actor={actor} query={query}/>;
      case "audit-logs": return <AuditLogs actor={actor} query={query}/>;
    }
  }
  if (path.length === 2 && id === "new") {
    const assignment = uuid.safeParse(text(query, "assignment"));
    const parent = assignment.success && ["payroll", "expenses"].includes(section) ? ["assignments", assignment.data] : [section];
    const modal = (title: string, form: ReactNode) => <>
      {renderPage(actor, parent, query)}
      <EditDialog creation title={title} closeHref={"/" + parent.join("/")}>{form}</EditDialog>
    </>;
    switch (section) {
      case "payroll": return modal("New payroll", <PayrollEditor actor={actor} assignment={text(query, "assignment")}/>);
      case "billing": return modal("New billing", <NewBilling actor={actor}/>);
      case "projects": return modal("New project", <NewProject actor={actor}/>);
      case "subcontractors": return modal("New subcontractor", <NewCompany actor={actor}/>);
      case "expenses": return modal("New expense", <ExpenseEditor actor={actor} query={query}/>);
    }
  }
  if (!uuid.safeParse(id).success) notFound();
  if (path.length === 2) {
    switch (section) {
      case "payroll": return <PayrollDetail actor={actor} id={id}/>;
      case "billing": return <BillingDetail actor={actor} id={id}/>;
      case "projects": return <ProjectDetail actor={actor} id={id} query={query}/>;
      case "subcontractors": return <CompanyDetail actor={actor} id={id} query={query}/>;
      case "assignments": return <AssignmentDetail actor={actor} id={id} query={query}/>;
      case "expenses": return <ExpenseDetail actor={actor} id={id}/>;
    }
  }
  if (path.length === 3 && section === "projects" && detail === "assignments") return <ProjectAssignments actor={actor} id={id} query={query}/>;
  if (path.length === 3 && section === "expenses" && detail === "edit") return <ExpenseDetail actor={actor} id={id} editing/>;
  notFound();
}
