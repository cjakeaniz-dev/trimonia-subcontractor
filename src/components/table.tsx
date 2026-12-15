"use client";

import { groupDigits } from "@/lib/numeric-input";
import { RecordActionIcon } from "./record-action";
import Link from "next/link";
import { getCoreRowModel, flexRender, useReactTable, type ColumnDef } from "@tanstack/react-table";

export type Cell = string | { text: string; href?: string; fullNavigation?: boolean; editAction?: boolean; badge?: boolean; status?: string };

type TableProps = {
  columns: string[];
  rows: Cell[][];
  report?: boolean;
  empty?: string;
  numericColumns?: string[];
  groups?: { label: string; span: number }[];
  totalRow?: string[];
  caption?: string;
};

export function DataTable({ columns, rows, report = false, empty = "No records found.", numericColumns = [],
  groups, totalRow, caption }: TableProps) {
  const numeric = (index: number) => report && numericColumns.includes(columns[index]);
  const display = (text: string, index: number) => numeric(index) && /^-?\d+\.\d+$/.test(text) ? groupDigits(text) : text;
  const definitions: ColumnDef<Cell[]>[] = columns.map((title, index) => ({
    id: String(index), header: title, accessorFn: row => row[index],
    cell: context => {
      const value = context.getValue<Cell>();
      if (typeof value === "string") return display(value, index);
      if (value.href && value.editAction) return <a href={value.href} className="button secondary record-action row-edit" aria-label={value.text} aria-haspopup="dialog">
        <RecordActionIcon kind="edit"/>Edit
      </a>;
      if (value.href) return value.fullNavigation ? <a href={value.href}>{value.text}</a> : <Link href={value.href}>{value.text}</Link>;
      return value.badge ? <span className="chip" data-status={value.status}>{value.text}</span> : value.text;
    },
  }));
  const table = useReactTable({ data: rows, columns: definitions, getCoreRowModel: getCoreRowModel() });
  if (!rows.length && !totalRow) return <p className="empty-state">{empty}</p>;
  return <div className={report ? "table-frame report-table" : "table-frame"} tabIndex={0} role="region" aria-label={caption ?? "Results table"}>
    <table>
      {caption && <caption>{caption}</caption>}
      {groups?.map(group => <colgroup key={group.label} span={group.span}/>)}
      <thead>{groups && <tr className="report-groups">{groups.map(group =>
        <th key={group.label} scope="colgroup" colSpan={group.span}>{group.label}</th>)}</tr>}{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header =>
      <th key={header.id} scope="col" data-numeric={numeric(header.index) || undefined}>{flexRender(header.column.columnDef.header, header.getContext())}</th>)}</tr>)}</thead>
      <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell =>
        <td key={cell.id} data-numeric={numeric(cell.column.getIndex()) || undefined}>
          {report && <span className="report-cell-label" aria-hidden="true">{columns[cell.column.getIndex()]}</span>}
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>)}</tr>)}</tbody>
      {totalRow && <tfoot><tr>{totalRow.map((value, index) => <td key={columns[index]} data-numeric={numeric(index) || undefined}>
        {value && <span className="report-cell-label" aria-hidden="true">{columns[index]}</span>}
        {display(value, index)}
      </td>)}</tr></tfoot>}
    </table>
  </div>;
}
