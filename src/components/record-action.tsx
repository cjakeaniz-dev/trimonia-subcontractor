import Link from "next/link";

export function RecordActionIcon({ kind }: { kind: "new" | "edit" }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={kind === "new" ? "M12 5v14M5 12h14" : "m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z"}/>
  </svg>;
}

export function NewRecordLink({ href, children, secondary = false }: {
  href: string; children: string; secondary?: boolean;
}) {
  return <Link href={href} aria-haspopup="dialog" className={secondary ? "button record-action secondary" : "button record-action"}>
    <RecordActionIcon kind="new"/>{children}
  </Link>;
}
