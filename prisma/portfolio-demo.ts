import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";

const projectFixtures = [
  ["Pasig Clinic Renovation", "Pasig City"], ["Cebu Distribution Center", "Mandaue City"],
  ["Makati Office Modernization", "Makati City"], ["Taguig Retail Fit-Out", "Taguig City"],
  ["Iloilo Dialysis Center", "Iloilo City"], ["Antipolo Community Hall", "Antipolo City"],
  ["Parañaque Cold Storage Upgrade", "Parañaque City"], ["Clark Logistics Annex", "Mabalacat City"],
  ["Bacolod Student Services Center", "Bacolod City"], ["Marikina Flood Control Depot", "Marikina City"],
  ["Muntinlupa Laboratory Expansion", "Muntinlupa City"], ["Cagayan de Oro Service Hub", "Cagayan de Oro City"],
  ["San Juan Dental Center", "San Juan City"], ["Biñan Production Workshop", "Biñan City"],
  ["Las Piñas Medical Arts Building", "Las Piñas City"], ["Calamba Fleet Maintenance Bay", "Calamba City"],
  ["General Trias Training Center", "General Trias City"], ["Davao Retail Plaza", "Davao City"],
  ["Mandaluyong Records Center", "Mandaluyong City"],
];

const trades = [
  { company: "Amihan Interiors", scope: "Interior partitions and finishes", item: "Fiber cement board", unit: "pcs", price: 830, role: "Finishing carpenter" },
  { company: "Habagat Electrical", scope: "Electrical distribution and lighting", item: "THHN copper wire", unit: "m", price: 142, role: "Electrician" },
  { company: "Luntian Mechanical", scope: "Ventilation and equipment installation", item: "Galvanized duct section", unit: "pcs", price: 1850, role: "Mechanical installer" },
  { company: "Agos Plumbing", scope: "Water distribution and drainage", item: "PVC pressure pipe", unit: "pcs", price: 745, role: "Plumber" },
  { company: "Salinlahi Civil Works", scope: "Concrete and site works", item: "Reinforcing steel bar", unit: "pcs", price: 410, role: "Steel fixer" },
  { company: "Hiraya Architectural", scope: "Ceilings and architectural details", item: "Acoustic ceiling tile", unit: "pcs", price: 680, role: "Ceiling installer" },
];

const day = (month: number, date: number) => new Date(Date.UTC(2026, month, date));

async function seedPortfolio() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (url.hostname !== "127.0.0.1" || url.pathname !== "/ccbm_demo" ||
      url.searchParams.get("schema") !== "demo_portfolio" || process.env.CCBM_DEMO_SEED !== "1") {
    throw new Error("Use the local ccbm_demo database with the demo_portfolio schema.");
  }

  await db.$transaction(async tx => {
    const existing = await tx.project.count();
    if (existing === 20 && await tx.project.count({ where: { code: { startsWith: "DEMO-" } } }) === 20) return;
    if (existing !== 1 || !await tx.project.findUnique({ where: { code: "DEMO-001" } })) {
      throw new Error("Initialize the portfolio with the standard demo seed first.");
    }
    const [admin, manager, subcontractor] = await Promise.all(["admin", "manager", "subcontractor"].map(role =>
      tx.user.findUniqueOrThrow({ where: { email: role + "@siteledger.test" } })));
    const category = await tx.expenseCategory.findUniqueOrThrow({ where: { name: "Materials" } });
    const companies = await Promise.all(trades.map((trade, index) => tx.subcontractor.create({ data: {
      companyName: trade.company, contactName: "Site Coordination", email: `trade-${index + 1}@siteledger.test`,
      phone: "00000000000", members: { create: { userId: subcontractor.id } },
    } })));
    const clients = await Promise.all(["Sampaguita Health Properties", "Banahaw Commercial Estates",
      "Mayon Logistics Holdings", "Sierra Education Properties", "Haraya Facilities Group"].map(name =>
      tx.client.create({ data: { name } })));
    const workers = ["Alex Reyes", "Bea Santos", "Carlo Mendoza", "Dina Flores", "Eli Navarro", "Faith Ramos"];

    for (const [index, [name, location]] of projectFixtures.entries()) {
      const code = "DEMO-" + String(index + 2).padStart(3, "0");
      const archived = index >= 16;
      const month = 8 + (index % 4);
      const originalBudget = 1_100_000 + 175_000 * index;
      const revision = index % 3 === 0 ? 75_000 : 0;
      const client = clients[index % clients.length];
      const project = await tx.project.create({ data: {
        code, name, location, description: `Construction and fit-out works in ${location}.`,
        startDate: day(month, 1), targetDate: archived ? day(11, 14) : new Date("2027-03-31"),
        status: archived ? "ARCHIVED" : "ACTIVE", originalBudget, budget: originalBudget + revision,
        clientId: client.id, contractAmount: originalBudget + 580_000, managers: { create: { userId: manager.id } },
        budgetRevisions: revision ? { create: {
          previousBudget: originalBudget, delta: revision, newBudget: originalBudget + revision,
          reason: "Approved increase for site preparation and material handling", createdById: admin.id,
        } } : undefined,
      } });
      for (const offset of [0, 1]) {
        const tradeIndex = (index + offset) % trades.length;
        const trade = trades[tradeIndex];
        const assignment = await tx.projectSubcontractor.create({ data: {
          projectId: project.id, subcontractorId: companies[tradeIndex].id, scopeOfWork: trade.scope,
          initialBudget: Math.floor(originalBudget * (offset ? .24 : .38)), status: project.status,
        } });
        for (const slot of [0, 1, 2]) {
          const status = slot === 0 || archived ? "APPROVED" : slot === 1 ? "PENDING" : index % 2 ? "DRAFT" : "REJECTED";
          const reviewed = status === "APPROVED" || status === "REJECTED";
          const quantity = 45 + index * 4 + slot * 15;
          const total = quantity * trade.price;
          const transactionDate = day(month, 4 + 2 * slot);
          await tx.expense.create({ data: {
            assignmentId: assignment.id, categoryId: category.id, supplier: `${trade.company} Supply`,
            description: `${trade.item} – delivery batch ${slot + 1}`, status, total, transactionDate,
            submittedById: subcontractor.id, submittedAt: status === "DRAFT" ? null : transactionDate,
            reviewedById: reviewed ? manager.id : null, reviewedAt: reviewed ? day(month, 5 + 2 * slot) : null,
            reviewRemarks: status === "REJECTED" ? "Delivery quantities require reconciliation." : reviewed ? "Verified against delivery record." : null,
            items: { create: { position: 0, materialName: trade.item, quantity, unit: trade.unit, unitPrice: trade.price, lineTotal: total } },
            disbursements: slot === 0 && index % 2 === 0 ? { create: { amount: total, paidOn: day(month, 10), reference: `${code}-EXP-${offset + 1}` } } : undefined,
          } });
        }
        for (const slot of [0, 1]) {
          const paid = slot === 0 || archived;
          const worker = workers[(index + offset * 2 + slot) % workers.length];
          const rate = 850 + tradeIndex * 75;
          const gross = rate * 6 + 450;
          await tx.payroll.create({ data: {
            assignmentId: assignment.id, worker, workerKey: worker.toLowerCase(), designation: trade.role,
            periodStart: day(month, 1 + slot * 7), periodEnd: day(month, 6 + slot * 7), basis: "DAILY", rate,
            days: 6, overtime: 250, allowances: 200, deductions: 100, gross, net: gross - 100,
            status: paid ? "PAID" : "PENDING", paidOn: paid ? day(month, 7 + slot * 7) : null,
            reference: paid ? `${code}-PAY-${offset + 1}-${slot + 1}` : null,
          } });
        }
      }
      for (const slot of [0, 1]) {
        const amount = 220_000 + 38_000 * index + slot * 55_000;
        const paid = archived || slot === 0 && index % 3 === 0 ? amount : slot === 0 ? Math.floor(amount * .6) : 0;
        const reference = `${code}-COL-${slot + 1}`;
        await tx.billing.create({ data: {
          projectId: project.id, clientId: client.id, reference: `${code}-INV-${slot + 1}`, requestId: randomUUID(),
          description: slot === 0 ? "Mobilization and initial works" : "Progress billing for installed works",
          billedOn: day(month, 9 + slot * 3), dueOn: day(month + 1, 9 + slot * 3), amount,
          payments: paid ? { create: { requestId: randomUUID(), paidOn: day(month, 12 + slot * 2), amount: paid,
            method: "Bank transfer", reference, referenceKey: reference.toLowerCase(), remarks: "Progress payment" } } : undefined,
        } });
      }
      await tx.auditLog.create({ data: { actorId: admin.id, action: "DEMO_SEED", entityType: "Project", entityId: project.id, afterJson: { code } } });
    }
  }, { timeout: 60_000, isolationLevel: "Serializable" });

  const [projects, assignments, expenses, payroll, invoices, collections] = await Promise.all([
    db.project.count(), db.projectSubcontractor.count(), db.expense.count(), db.payroll.count(), db.billing.count(), db.collection.count(),
  ]);
  console.log({ projects, assignments, expenses, payroll, invoices, collections });
}

seedPortfolio().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
