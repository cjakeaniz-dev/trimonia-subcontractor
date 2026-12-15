import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { reportColumns } from "./subcontractor-report";

type Layout = { title: string; sheet: string; columns: string[]; numeric: (index: number) => boolean };
const subcontractorLayout: Layout = {
  title: "Subcontractor financial summary (PHP)", sheet: "Subcontractor summary",
  columns: reportColumns, numeric: index => index >= 2 && index <= 11,
};

export async function excelReport(rows: string[][], description: string, layout = subcontractorLayout) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(layout.sheet, { views: [{ state: "frozen", ySplit: 3 }] });
  sheet.addRow([layout.title]).font = { bold: true, size: 16 };
  sheet.addRow([description]);
  sheet.mergeCells(1, 1, 1, layout.columns.length);
  sheet.mergeCells(2, 1, 2, layout.columns.length);
  sheet.addRow(layout.columns).font = { bold: true };
  sheet.columns.forEach((column, index) => {
    column.width = layout.numeric(index) ? 22 : 32;
    if (layout.numeric(index)) column.numFmt = '#,##0.00;[Red]-#,##0.00';
  });
  for (const values of rows) {
    // Excel stores at most 15 significant digits. Preserve larger values as exact text.
    const row = sheet.addRow(values.map((value, index) =>
      layout.numeric(index) && /^-?\d{1,13}\.\d{2}$/.test(value) ? Number(value) : value));
    if (values === rows.at(-1)) row.font = { bold: true };
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export async function pdfReport(rows: string[][], description: string, layout = subcontractorLayout) {
  const doc = new PDFDocument({ size: "A3", layout: "landscape", margin: 32, info: { Title: layout.title } });
  const chunks: Buffer[] = [];
  const contents = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
  doc.fontSize(18).text(layout.title);
  doc.moveDown(0.4).fontSize(10).text(description).moveDown();
  const pagination = { headerRows: 1 };
  doc.fontSize(9).table({
    ...pagination,
    defaultStyle: { border: { bottom: 0.5, top: 0, left: 0, right: 0 }, borderColor: "#d0d5dd", padding: 5 },
    columnStyles: layout === subcontractorLayout ? [114, 114, ...Array(10).fill(79), 100] : [160, ...Array(layout.columns.length - 1).fill(Math.floor(960 / (layout.columns.length - 1)))],
    rowStyles: position => position === 0 || position === rows.length ? { backgroundColor: "#e8eef5" } : undefined,
    data: [layout.columns, ...rows],
  });
  doc.end();
  return new Uint8Array(await contents);
}
