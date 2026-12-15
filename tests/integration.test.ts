import assert from "node:assert/strict";
import { File } from "node:buffer";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { expenseScope, projectScope } from "../src/lib/access";
import { db } from "../src/lib/db";
import { balances } from "../src/lib/finance";
import { mutate } from "../src/lib/mutations";
import { projectFinance } from "../src/lib/project-finance";
import { reportWhere } from "../src/lib/report";
import { receiptLink, uploadReceipt } from "../src/lib/storage";

const enabled = process.env.CCBM_INTEGRATION === "1";
const withStorage = Boolean(process.env.S3_BUCKET);
after(() => db.$disconnect());

test("PostgreSQL workflow enforces scoped access and serializes budget decisions", { skip: !enabled }, async t => {
  const run = randomUUID();
  const admin = await db.user.create({ data: {
    name: "Integration Admin", role: "ADMIN", email: `admin-${run}@example.test`, passwordHash: "integration-only",
  } });
  const last = (path: string) => path.split(/[=/]/).at(-1)!;
  const create = async (operation: string, data: Record<string, unknown>) => last(await mutate(admin, operation, data));
  const projectData = { name: "Test Build", description: "", location: "Manila", startDate: "2026-01-01", targetDate: "2026-12-01", budget: "1000000", status: "ACTIVE" };
  const projectId = await create("project", { ...projectData, code: "P-" + run });
  const hiddenProject = await create("project", { ...projectData, code: "H-" + run });
  const company = (companyName: string) => create("company", { companyName, contactName: "Contact", email: "contact@example.test", phone: "12345", isActive: true });
  const [companyId, otherCompany] = await Promise.all([company("Electrical"), company("Plumbing")]);
  const account = async (role: string, projectIds: string[], companyIds: string[]) => {
    const userId = await create("user", { name: role, email: `${role}-${randomUUID()}@example.test`, role, projectIds, companyIds,
      isActive: true, password: "integration-account-password" });
    return db.user.findUniqueOrThrow({ where: { id: userId } });
  };
  const [manager, submitter, outsider] = await Promise.all([
    account("MANAGER", [projectId], []), account("SUBCONTRACTOR", [], [companyId]), account("SUBCONTRACTOR", [], [otherCompany]),
  ]);
  const allocation = { projectId, subcontractorId: companyId, scopeOfWork: "Electrical installation", initialBudget: "600000", status: "ACTIVE" };
  const assignmentId = await create("assignment", allocation);
  const hiddenAssignment = await create("assignment", { ...allocation, projectId: hiddenProject, subcontractorId: otherCompany });
  await assert.rejects(create("assignment", { ...allocation, subcontractorId: otherCompany, initialBudget: "400000.01" }), /Allocation exceeds/);
  await assert.rejects(mutate(admin, "project", { ...projectData, id: projectId, code: "P-" + run, budget: "599999.99" }), /below the active/);
  await assert.rejects(mutate(manager, "adjust", { id: assignmentId, delta: "1", reason: "Outside role" }), /Administrator/);
  const category = await db.expenseCategory.upsert({ where: { name: "Materials" }, update: {}, create: { name: "Materials" } });
  const rows = [
    { materialName: "Screws", quantity: "10", unit: "kg", unitPrice: "250" },
    { materialName: "Cement", quantity: "5", unit: "bag", unitPrice: "300" },
  ];
  const draft = { assignmentId, categoryId: category.id, transactionDate: "2026-11-20", description: "", supplier: "Hardware " + run, items: rows };
  await t.test("master data is admin-managed and saved draft units survive deactivation", async () => {
    const unit = { kind: "UNIT", name: "Fixture unit " + run, isActive: true };
    await assert.rejects(mutate(manager, "master-data", unit), /Administrator/);
    const customDraft = { ...draft, items: [{ ...rows[0], unit: unit.name }] };
    await assert.rejects(mutate(submitter, "expense", customDraft), /active unit/);
    await mutate(admin, "master-data", unit);
    const saved = await db.masterData.findUniqueOrThrow({
      where: { kind_nameKey: { kind: "UNIT", nameKey: unit.name.toLowerCase() } },
    });
    const expenseId = last(await mutate(submitter, "expense", customDraft));
    await mutate(admin, "master-data", { ...unit, id: saved.id, isActive: false });
    await assert.rejects(mutate(submitter, "expense", customDraft), /active unit/);
    await assert.rejects(mutate(submitter, "expense", {
      ...customDraft, id: expenseId, items: [...customDraft.items, ...customDraft.items],
    }), /active unit/);
    await mutate(submitter, "expense", { ...customDraft, id: expenseId, description: "Existing unit retained" });
    assert.equal((await db.expenseItem.findFirstOrThrow({ where: { expenseId } })).unit, unit.name);
    assert.equal(await db.auditLog.count({ where: { entityType: "MasterData", entityId: saved.id } }), 2);
  });
  const change = (actor: typeof admin, id: string, status: string, remarks = "") => mutate(actor, "transition", { id, status, remarks });
  const add = async (price: string) => {
    const id = last(await mutate(submitter, "expense", { ...draft, items: [{ ...rows[0], quantity: "1", unitPrice: price }] }));
    await change(submitter, id, "PENDING");
    return id;
  };
  const summary = async () => balances(db, await db.projectSubcontractor.findUniqueOrThrow({ where: { id: assignmentId }, include: { adjustments: true } }));
  const expenseId = last(await mutate(submitter, "expense", draft));
  assert.equal((await db.expense.findUniqueOrThrow({ where: { id: expenseId } })).total.toFixed(2), "4000.00");
  assert.equal(await db.expense.count({ where: { AND: [expenseScope(manager), { id: expenseId }] } }), 0);
  await assert.rejects(mutate(outsider, "expense", draft), /unavailable/);
  const hiddenExpense = last(await mutate(outsider, "expense", { ...draft, assignmentId: hiddenAssignment, supplier: "Private supplier " + run }));
  await change(outsider, hiddenExpense, "PENDING");
  assert.equal(await db.expense.count({ where: reportWhere(manager, { project: hiddenProject }) }), 0);
  assert.equal(await db.project.count({ where: { AND: [projectScope(manager), { id: hiddenProject }] } }), 0);
  await assert.rejects(change(manager, hiddenExpense, "APPROVED"), /status/);

  await t.test("private storage serves authorized users only", { skip: !withStorage }, async () => {
    const bytes = "%PDF-1.4\n%%EOF\n";
    const receipt = new File([bytes], "test.pdf", { type: "application/pdf" }) as unknown as globalThis.File;
    await assert.rejects(uploadReceipt(outsider, expenseId, receipt), /own drafts/);
    await uploadReceipt(submitter, expenseId, receipt);
    const file = await db.expenseAttachment.findFirstOrThrow({ where: { expenseId } });
    assert.equal(await receiptLink(outsider, file.id), null);
    assert.equal(await receiptLink(manager, file.id), null);
    const url = await receiptLink(submitter, file.id);
    assert.ok(url);
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), bytes);
    const unsigned = new URL(url);
    unsigned.search = "";
    assert.equal((await fetch(unsigned)).status, 403);
  });

  await change(submitter, expenseId, "PENDING");
  assert.equal((await summary()).remaining.toFixed(2), "600000.00");
  assert.equal((await summary()).pending.toFixed(2), "4000.00");
  await assert.rejects(change(submitter, expenseId, "APPROVED"), /Reviewer/);
  await change(manager, expenseId, "APPROVED", "Verified");
  assert.equal((await summary()).remaining.toFixed(2), "596000.00");
  await assert.rejects(change(manager, expenseId, "APPROVED"), /status/);

  await t.test("historical purchasing preserves commitments, expenses and supplier payments", async () => {
    for (const operation of ["supplier", "stock-item", "purchase-order", "purchase-line", "approve-purchase", "cancel-purchase",
      "vendor-payment", "receive-purchase", "stock-issue", "milestone", "progress-entry", "variation", "review-variation"]) {
      await assert.rejects(mutate(admin, operation, {}), /Unknown operation/);
    }
    const supplier = await db.supplier.create({ data: { name: "Vendor " + run, nameKey: "vendor " + run, contact: "Contact" } });
    const stock = await db.stockItem.create({ data: { sku: run, name: "Cable " + run, unit: "kg" } });
    const otherAssignment = await create("assignment", { ...allocation, scopeOfWork: "Stock fixture", initialBudget: "5000" });
    const order = await db.purchaseOrder.create({ data: {
      assignmentId: otherAssignment, supplierId: supplier.id, reference: "PO", status: "APPROVED", orderedOn: new Date("2026-11-19"),
      lines: { create: { stockItemId: stock.id, quantity: 10, unitPrice: 100 } },
    }, include: { lines: true } });
    await assert.rejects(mutate(admin, "adjust", { id: otherAssignment, delta: "-4000.01", reason: "Committed stock" }), /commitments/);
    const receivedOn = new Date("2026-11-20");
    const cost = await db.expense.create({ data: {
      assignmentId: otherAssignment, categoryId: category.id, supplier: supplier.name, transactionDate: receivedOn,
      description: "Historical material receipt", status: "APPROVED", submittedById: admin.id, submittedAt: receivedOn,
      reviewedById: admin.id, reviewedAt: receivedOn, total: 600,
    } });
    const receipt = await db.purchaseReceipt.create({ data: {
      lineId: order.lines[0].id, expenseId: cost.id, reference: "GR", quantity: 6, receivedOn, dueOn: new Date("2026-12-20"),
    } });
    await db.vendorPayment.create({ data: {
      receiptId: receipt.id, reference: "Historical payment", paidOn: new Date("2026-11-25"), amount: 400,
    } });
    const fixture = await db.projectSubcontractor.findUniqueOrThrow({ where: { id: otherAssignment }, include: { adjustments: true } });
    assert.equal((await balances(db, fixture)).approved.toFixed(2), "600.00");
    const report = await projectFinance(manager, { project: projectId, from: "2026-11-20", to: "2026-11-30" });
    assert.equal(report.totals.cost.toFixed(2), "4600.00");
    assert.equal(report.totals.payable.toFixed(2), "200.00");
    assert.equal(report.totals.netCash.toFixed(2), "-400.00");
    assert.equal((await projectFinance(manager, { project: hiddenProject, from: "", to: "" })).rows.length, 0);

  });


  await t.test("retired cash advance workflows preserve historical cash without duplicating costs", async () => {
    await assert.rejects(mutate(admin, "cash-advance", {}), /Unknown operation/);
    await assert.rejects(mutate(admin, "advance-settlement", {}), /Unknown operation/);
    const advance = await db.cashAdvance.create({ data: {
      assignmentId, reference: "Legacy", purpose: "Historical fixture", amount: 10000, releasedOn: new Date("2026-11-19"),
      settlements: { create: [
        { expenseId, reference: "Legacy liquidation", amount: 4000, settledOn: new Date("2026-11-21") },
        { reference: "Legacy return", amount: 6000, settledOn: new Date("2026-11-21") },
      ] },
    } });
    const report = await projectFinance(manager, { project: projectId, from: "2026-11-19", to: "2026-11-21" });
    assert.equal(report.totals.historicalCashAdjustment.toFixed(2), "-4000.00");
    assert.equal(report.totals.cost.toFixed(2), "4600.00");
    assert.equal((await summary()).approved.toFixed(2), "4000.00");
    await assert.rejects(db.cashAdvance.update({ where: { id: advance.id }, data: { purpose: "Changed" } }), /immutable/);
  });

  await assert.rejects(mutate(submitter, "expense", { ...draft, id: expenseId }), /own drafts/);
  const rejected = await add("100.00");
  await assert.rejects(change(manager, rejected, "REJECTED", " "), /reason/);
  await change(manager, rejected, "REJECTED", "Duplicate receipt");
  assert.equal((await summary()).approved.toFixed(2), "4000.00");
  await assert.rejects(mutate(admin, "adjust", { id: assignmentId, delta: "-596000.01", reason: "Invalid cut" }), /approved spending/);
  await mutate(admin, "adjust", { id: assignmentId, delta: "10", reason: "Approved increase" });
  const a = await add("400000");
  const b = await add("400000");
  const outcomes = await Promise.allSettled([change(manager, a, "APPROVED"), change(manager, b, "APPROVED")]);
  assert.equal(outcomes.filter(outcome => outcome.status === "fulfilled").length, 1);
  assert.match(String(outcomes.find(outcome => outcome.status === "rejected")?.reason), /remaining budget/);
  const result = await summary();
  assert.equal(result.remaining.toFixed(2), "196010.00");
  const report = await db.expense.aggregate({
    where: reportWhere(manager, { project: projectId, status: "APPROVED", from: "2026-11-20", to: "2026-11-20" }), _sum: { total: true },
  });
  assert.ok(report._sum.total?.eq(result.approved.add(600)));
  assert.equal(await db.auditLog.count({ where: { entityId: expenseId, action: "APPROVED", actorId: manager.id } }), 1);
  assert.equal(await db.auditLog.count({ where: { entityId: assignmentId, action: "ADJUST_BUDGET" } }), 1);

  await t.test("approval thresholds are enforced and notifications belong to their recipients", async () => {
    const input = { budgetWarningPercent: "75", managerApprovalLimit: "50" };
    await assert.rejects(mutate(manager, "workflow-settings", input), /Administrator/);
    await mutate(admin, "workflow-settings", input);
    try {
      const restricted = await add("55");
      await assert.rejects(change(manager, restricted, "APPROVED"), /administrator review/);
      await assert.rejects(change(manager, restricted, "REJECTED", "Test"), /administrator review/);
      assert.equal(await db.notification.count({ where: { userId: manager.id, href: "/expenses/" + restricted } }), 0);
      await change(admin, restricted, "APPROVED");
      const notification = await db.notification.findFirstOrThrow({
        where: { userId: submitter.id, href: "/expenses/" + restricted, title: "Your expense was approved" },
      });
      await mutate(outsider, "notification-read", { id: notification.id });
      assert.equal((await db.notification.findUniqueOrThrow({ where: { id: notification.id } })).readAt, null);
      await mutate(submitter, "notification-read", { id: notification.id });
      assert.ok((await db.notification.findUniqueOrThrow({ where: { id: notification.id } })).readAt);
      await mutate(manager, "expense-payment", { id: restricted, amount: "25", paidOn: "2026-11-21", reference: "Direct" });
      await assert.rejects(mutate(manager, "expense-payment", { id: restricted, amount: "30.01", paidOn: "2026-11-21", reference: "Over" }), /outstanding/);
      await assert.rejects(mutate(manager, "expense-payment", { id: expenseId, amount: "1", paidOn: "2026-11-21", reference: "Already settled" }), /alternate settlement/);
      const report = await projectFinance(manager, { project: projectId, from: "2026-11-21", to: "2026-11-21" });
      assert.equal(report.totals.expensePayments.toFixed(2), "25.00");
      assert.equal(report.totals.historicalCashAdjustment.toFixed(2), "6000.00");
      assert.equal(report.totals.netCash.toFixed(2), "5975.00");
    } finally {
      await mutate(admin, "workflow-settings", { budgetWarningPercent: "80", managerApprovalLimit: "" });
    }
  });


  const contenders = await Promise.allSettled([
    create("assignment", { ...allocation, scopeOfWork: "First concurrent allocation", initialBudget: "300000" }),
    create("assignment", { ...allocation, scopeOfWork: "Second concurrent allocation", initialBudget: "300000" }),
  ]);
  assert.equal(contenders.filter(outcome => outcome.status === "fulfilled").length, 1);
  assert.match(String(contenders.find(outcome => outcome.status === "rejected")?.reason), /exceeds project budget/);
});

test("financial revisions reconcile payroll, budget history, reports and concurrent collections", { skip: !enabled }, async () => {
  const stamp = randomUUID();
  const admin = await db.user.create({ data: {
    name: "Finance test administrator", email: "finance-" + stamp + "@example.test", role: "ADMIN", passwordHash: "fixture",
  } });
  const manager = await db.user.create({ data: {
    name: "Unassigned manager", email: "finance-manager-" + stamp + "@example.test", role: "MANAGER", passwordHash: "fixture",
  } });
  const subcontractor = await db.user.create({ data: {
    name: "Company user", email: "finance-company-" + stamp + "@example.test", role: "SUBCONTRACTOR", passwordHash: "fixture",
  } });
  const create = async (operation: string, data: Record<string, unknown>) => (await mutate(admin, operation, data)).split("/").at(-1)!;
  const projectId = await create("project", { code: stamp, name: "Finance verification", description: "", location: "Manila",
    startDate: "2026-01-01", targetDate: "2027-01-01", budget: "500", status: "ACTIVE" });
  const companyId = await create("company", { companyName: "Finance contractor", contactName: "Tester", email: "contractor@example.test", phone: "123", isActive: true });
  const allocation = { projectId, subcontractorId: companyId, scopeOfWork: "Fixture", initialBudget: "100", status: "ACTIVE" };
  const assignmentId = await create("assignment", allocation);
  const smallAssignment = await create("assignment", { ...allocation, scopeOfWork: "Zero budget scope", initialBudget: "0" });
  await db.subcontractorUserMembership.create({ data: { userId: subcontractor.id, subcontractorId: companyId } });
  const payroll = { assignmentId, worker: "Worker One", designation: "Installer", periodStart: "2026-10-01", periodEnd: "2026-10-15",
    basis: "DAILY", rate: "10.01", days: "5.5", overtime: "20.03", allowances: "2.50", deductions: "1.05", paidOn: "", reference: "", status: "PENDING" };
  await assert.rejects(mutate(subcontractor, "payroll", payroll), /staff access/);
  await assert.rejects(mutate(manager, "payroll", payroll), /unavailable/);
  const payrollAttempts = await Promise.allSettled([create("payroll", payroll), create("payroll", { ...payroll, worker: "WORKER  ONE" })]);
  const successfulPayroll = payrollAttempts.filter(result => result.status === "fulfilled");
  assert.equal(successfulPayroll.length, 1);
  const payrollId = successfulPayroll[0].value;
  const pending = await db.payroll.findUniqueOrThrow({ where: { id: payrollId } });
  assert.equal(pending.gross.toFixed(2), "77.59");
  assert.equal(pending.net.toFixed(2), "76.54");
  const readBalance = async (id: string) => balances(db, await db.projectSubcontractor.findUniqueOrThrow({ where: { id }, include: { adjustments: true } }));
  assert.equal((await readBalance(assignmentId)).approved.toFixed(2), "0.00");
  const paid = { ...payroll, id: payrollId, status: "PAID", paidOn: "2026-10-16", reference: "Payroll 001" };
  const payAttempts = await Promise.allSettled([mutate(admin, "payroll", paid), mutate(admin, "payroll", paid)]);
  assert.equal(payAttempts.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await readBalance(assignmentId)).approved.toFixed(2), "76.54");
  assert.equal(await db.expense.count({ where: { assignmentId } }), 0);
  const zeroBudgetPay = await create("payroll", { ...payroll, assignmentId: smallAssignment, worker: "Worker Two", status: "PAID",
    basis: "FIXED", rate: "40", overtime: "0", allowances: "0", deductions: "0", paidOn: "2026-11-01", reference: "Payroll 002" });
  assert.equal((await readBalance(smallAssignment)).remaining.toFixed(2), "-40.00");
  assert.equal((await readBalance(smallAssignment)).utilization, null);
  await assert.rejects(mutate(admin, "adjust", { id: assignmentId, delta: "-24", reason: "Too low" }), /approved spending/);
  await mutate(admin, "adjust", { id: assignmentId, delta: "20", reason: "Add contingency" });
  await mutate(admin, "adjust", { id: assignmentId, delta: "-10", reason: "Release contingency" });
  await assert.rejects(mutate(manager, "adjust-project", { id: projectId, delta: "25", reason: "No access" }), /Administrator/);
  await mutate(admin, "adjust-project", { id: projectId, delta: "50", reason: "Scope change" });
  await mutate(admin, "adjust-project", { id: projectId, delta: "-25", reason: "Release reserve" });
  await assert.rejects(mutate(admin, "adjust-project", { id: projectId, delta: "-416", reason: "Too low" }), /below the active/);
  const revisions = await db.projectBudgetAdjustment.findMany({ where: { projectId }, orderBy: { previousBudget: "asc" } });
  assert.deepEqual(revisions.map(row => [row.previousBudget.toFixed(2), row.delta.toFixed(2), row.newBudget.toFixed(2)]),
    [["500.00", "50.00", "550.00"], ["550.00", "-25.00", "525.00"]]);
  assert.ok(revisions.every(row => row.createdById === admin.id && row.reason));
  const assignmentHistory = await db.budgetAdjustment.findMany({ where: { assignmentId }, orderBy: { previousBudget: "asc" } });
  assert.deepEqual(assignmentHistory.map(row => row.newBudget.toFixed(2)), ["120.00", "110.00"]);
  await assert.rejects(db.budgetAdjustment.update({ where: { id: assignmentHistory[0].id }, data: { reason: "Overwrite" } }), /immutable/);

  const { subcontractorReport, reportRow } = await import("../src/lib/subcontractor-report");
  const { excelReport, pdfReport } = await import("../src/lib/report-export");
  const { billingBalance } = await import("../src/lib/financial-rules");
  const { default: ExcelJS } = await import("exceljs");
  const filters = { project: projectId, from: "2026-10-01", to: "2026-10-31" };
  const report = await subcontractorReport(subcontractor, filters);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].status, "Over budget");
  assert.equal(report.totals.payroll.toFixed(2), "76.54");
  assert.equal(report.totals.lifetime.toFixed(2), "116.54");
  assert.equal(report.totals.remaining.toFixed(2), "-6.54");
  assert.equal((await subcontractorReport(manager, filters)).rows.length, 0);
  const values = [...report.rows.map(reportRow), reportRow(report.totals)];
  const pdf = Buffer.from(await pdfReport(values, "Verification fixture"));
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.match(pdf.toString("latin1"), /%%EOF/);
  const workbook = new ExcelJS.Workbook();
  const spreadsheet = await excelReport(values, "Verification fixture");
  const bytes = new ArrayBuffer(spreadsheet.byteLength);
  new Uint8Array(bytes).set(spreadsheet);
  await workbook.xlsx.load(bytes);
  const sheet = workbook.getWorksheet(1)!;
  assert.equal(sheet.getCell("F5").value, 0);
  assert.equal(sheet.getCell("G5").value, 76.54);
  assert.equal(sheet.getCell("K5").value, -6.54);
  await mutate(admin, "cancel-payroll", { id: zeroBudgetPay, reason: "Payment reversed" });
  assert.equal((await readBalance(smallAssignment)).approved.toFixed(2), "0.00");

  const clientName = "Finance client " + stamp;
  await mutate(admin, "client", { name: clientName });
  const client = await db.client.findUniqueOrThrow({ where: { name: clientName } });
  await mutate(admin, "project-contract", { projectId, clientId: client.id, contractAmount: "200" });
  const billData = { requestId: randomUUID(), projectId, description: "Contract draw", billedOn: "2026-10-15", dueOn: "2026-11-15", amount: "100" };
  await assert.rejects(mutate(manager, "billing", billData), /active project/);
  const bills = await Promise.allSettled([create("billing", billData), create("billing", billData)]);
  const issued = bills.filter(result => result.status === "fulfilled");
  assert.equal(issued.length, 1);
  const billingId = issued[0].value;
  const bill = await db.billing.findUniqueOrThrow({ where: { id: billingId } });
  const payment = { id: billingId, requestId: randomUUID(), amount: "30.25", paidOn: "2026-10-16", method: "Bank transfer", reference: "TX 001", remarks: "" };
  await assert.rejects(mutate(subcontractor, "collection", payment), /staff access/);
  await assert.rejects(mutate(manager, "collection", payment), /unavailable/);
  assert.equal(billingBalance(bill.amount, [], bill.dueOn, new Date("2026-10-18")).status, "UNPAID");
  const duplicates = await Promise.allSettled([mutate(admin, "collection", payment), mutate(admin, "collection", payment)]);
  assert.equal(duplicates.filter(result => result.status === "fulfilled").length, 1);
  await assert.rejects(mutate(admin, "collection", { ...payment, requestId: randomUUID(), reference: "tx   001" }), /already been recorded/);
  const partial = await db.collection.findMany({ where: { billingId } });
  assert.equal(billingBalance(bill.amount, partial, bill.dueOn, new Date("2026-10-18")).status, "PARTIALLY_PAID");
  assert.equal(billingBalance(bill.amount, partial, bill.dueOn, new Date("2026-11-16")).status, "OVERDUE");
  assert.equal(billingBalance(bill.amount, partial, bill.dueOn).outstanding.toFixed(2), "69.75");
  const remainder = { ...payment, amount: "69.75" };
  const collections = await Promise.allSettled([
    mutate(admin, "collection", { ...remainder, requestId: randomUUID(), reference: "TX 002" }),
    mutate(admin, "collection", { ...remainder, requestId: randomUUID(), reference: "TX 003" }),
  ]);
  assert.equal(collections.filter(result => result.status === "fulfilled").length, 1);
  const paidInFull = billingBalance(bill.amount, await db.collection.findMany({ where: { billingId } }), bill.dueOn);
  assert.equal(paidInFull.outstanding.toFixed(2), "0.00");
  assert.equal(paidInFull.status, "PAID");
  assert.equal(await db.auditLog.count({ where: { entityId: billingId, action: "COLLECT" } }), 2);
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId } });
  assert.equal(project.originalBudget.toFixed(2), "500.00");
  assert.equal(project.budget.toFixed(2), "525.00");
  assert.equal(project.contractAmount.sub(bill.amount).toFixed(2), "100.00");

  await db.variationOrder.create({ data: {
    projectId, reference: "VO-1", description: "Historical contract adjustment", delta: 25,
    status: "APPROVED", reviewedAt: new Date(), reviewRemarks: "Client accepted",
    previousContract: 175, revisedContract: 200,
  } });
  await assert.rejects(mutate(admin, "project-contract", { projectId, clientId: client.id, contractAmount: "99" }), /below issued billings/);
  await mutate(admin, "project-contract", { projectId, clientId: client.id, contractAmount: "210" });
  assert.equal((await db.project.findUniqueOrThrow({ where: { id: projectId } })).contractAmount.toFixed(2), "210.00");

});
