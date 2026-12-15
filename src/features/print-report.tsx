"use client";

export function PrintReport() {
  return <button className="button secondary" type="button" onClick={() => window.print()}>Print</button>;
}
