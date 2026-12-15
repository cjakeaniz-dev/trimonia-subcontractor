"use client";

import { createContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { RecordActionIcon } from "./record-action";
import { Button } from "./button";

export const DialogFooter = createContext<HTMLDivElement | null>(null);
export const EditDialogClose = createContext<(() => void) | null>(null);

export function EditDialog({ title, children, closeHref, trigger, creation = false, newRecord = creation, secondary = !newRecord }: {
  title: string; children: ReactNode; closeHref?: string; trigger?: string; creation?: boolean; newRecord?: boolean; secondary?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const titleId = useId();
  const [open, setOpen] = useState(Boolean(closeHref));

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
  }, [open]);

  function close() {
    dialog.current?.close();
  }

  return <>
    {!closeHref && <Button className={secondary ? "record-action secondary" : "record-action"} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <RecordActionIcon kind={newRecord ? "new" : "edit"}/>{trigger ?? title}
    </Button>}
    {open && <dialog ref={dialog} aria-labelledby={titleId} className="edit-dialog" onClose={() => {
      setOpen(false);
      if (closeHref) window.location.replace(closeHref);
    }}>
      <div className="edit-dialog-header">
        <h2 id={titleId}>{title}</h2>
      </div>
      <div className="edit-dialog-content">
        <DialogFooter.Provider value={footer}><EditDialogClose.Provider value={creation ? null : () => {
          if (closeHref) window.location.replace(closeHref);
          else window.location.reload();
        }}>{children}</EditDialogClose.Provider></DialogFooter.Provider>
      </div>
      <div className="edit-dialog-footer" ref={setFooter}>
        <Button className="secondary edit-dialog-close" type="button" onClick={close}>Close</Button>
      </div>
    </dialog>}
  </>;
}
