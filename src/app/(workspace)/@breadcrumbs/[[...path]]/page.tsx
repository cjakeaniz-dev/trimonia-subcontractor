import { Breadcrumbs } from "@/components/breadcrumbs";
import type { Query } from "@/components/view";
import { workspaceTrail } from "@/lib/breadcrumbs";
import { requireActor } from "@/lib/session";

export default async function WorkspaceBreadcrumbs({ params, searchParams }: {
  params: Promise<{ path?: string[] }>; searchParams: Promise<Query>;
}) {
  const [{ path = [] }, query, actor] = await Promise.all([params, searchParams, requireActor()]);
  if (!path.length) return null;

  const trail = await workspaceTrail(actor, path, query);
  return <Breadcrumbs trail={path[0] === "dashboard" ? trail : [
    { label: actor.role === "ADMIN" ? "Admin workspace" : "Workspace", href: "/dashboard" }, ...trail,
  ]}/>;
}
