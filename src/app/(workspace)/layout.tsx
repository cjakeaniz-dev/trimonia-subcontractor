import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { requireActor } from "@/lib/session";

export default async function WorkspaceLayout({ children, breadcrumbs }: { children: ReactNode; breadcrumbs: ReactNode }) {
  const actor = await requireActor();
  return <Shell name={actor.name} role={actor.role} breadcrumbs={breadcrumbs}>{children}</Shell>;
}
