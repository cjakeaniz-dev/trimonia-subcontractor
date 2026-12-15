"use client";

import { useState, type ComponentProps } from "react";
import { groupDigits, numericDraft } from "@/lib/numeric-input";

export function NumericInput({ scale = 2, signed = false, onValueChange, defaultValue, min, max, ...props }:
  ComponentProps<"input"> & { scale?: number; signed?: boolean; onValueChange?: (raw: string) => void }) {
  const [raw, setRaw] = useState(String(defaultValue ?? ""));
  const fraction = scale ? `(\\.\\d{1,${scale}})?` : "";
  return <input {...props} data-grouped-number="" type="text" inputMode={scale ? "decimal" : "numeric"}
    pattern={`${signed ? "-?" : ""}[0-9,]+${fraction}`} value={groupDigits(raw)}
    onChange={event => {
      const input = event.currentTarget;
      const next = numericDraft(input.value, scale, signed);
      if (next === null) return;
      const digitsBeforeCaret = input.value.slice(0, input.selectionStart ?? input.value.length).replaceAll(",", "").length;
      const display = groupDigits(next);
      input.value = display;
      let caret = 0;
      let remaining = digitsBeforeCaret;
      while (remaining && caret < display.length) {
        if (display[caret++] !== ",") remaining--;
      }
      input.setSelectionRange(caret, caret);
      input.setCustomValidity(next && ((min !== undefined && Number(next) < Number(min)) ||
        (max !== undefined && Number(next) > Number(max))) ? `Enter a number between ${min} and ${max}.` : "");
      setRaw(next);
      onValueChange?.(next);
    }}/>;
}
