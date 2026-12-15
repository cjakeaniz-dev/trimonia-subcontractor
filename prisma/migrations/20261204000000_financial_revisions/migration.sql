BEGIN;
-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayBasis" AS ENUM ('DAILY', 'FIXED');

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "clientId" UUID,
ADD COLUMN     "contractAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "originalBudget" DECIMAL(18,2);
UPDATE "Project" SET "originalBudget" = "budget";
ALTER TABLE "Project" ALTER COLUMN "originalBudget" SET NOT NULL;

-- AlterTable
ALTER TABLE "BudgetAdjustment" ADD COLUMN     "newBudget" DECIMAL(18,2),
ADD COLUMN     "previousBudget" DECIMAL(18,2);

ALTER TABLE "ExpenseCategory" ADD COLUMN "isMaterial" BOOLEAN NOT NULL DEFAULT false;
UPDATE "ExpenseCategory" SET "isMaterial" = true WHERE lower(trim(name)) IN ('materials', 'material');

-- CreateTable
CREATE TABLE "Payroll" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignmentId" UUID NOT NULL,
    "worker" TEXT NOT NULL,
    "workerKey" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "basis" "PayBasis" NOT NULL,
    "rate" DECIMAL(18,2) NOT NULL,
    "days" DECIMAL(6,2) NOT NULL,
    "overtime" DECIMAL(18,2) NOT NULL,
    "allowances" DECIMAL(18,2) NOT NULL,
    "deductions" DECIMAL(18,2) NOT NULL,
    "gross" DECIMAL(18,2) NOT NULL,
    "net" DECIMAL(18,2) NOT NULL,
    "paidOn" DATE,
    "reference" TEXT,
    "status" "PayrollStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Payroll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Billing" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "billedOn" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "Billing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "billingId" UUID NOT NULL,
    "paidOn" DATE NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "referenceKey" TEXT NOT NULL,
    "remarks" TEXT NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectBudgetAdjustment" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "previousBudget" DECIMAL(18,2) NOT NULL,
    "delta" DECIMAL(18,2) NOT NULL,
    "newBudget" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID NOT NULL,

    CONSTRAINT "ProjectBudgetAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Payroll_assignmentId_status_paidOn_idx" ON "Payroll"("assignmentId", "status", "paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "Payroll_assignmentId_workerKey_periodStart_periodEnd_key" ON "Payroll"("assignmentId", "workerKey", "periodStart", "periodEnd");

-- CreateIndex
CREATE UNIQUE INDEX "Client_name_key" ON "Client"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Billing_reference_key" ON "Billing"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Billing_requestId_key" ON "Billing"("requestId");

-- CreateIndex
CREATE INDEX "Billing_projectId_billedOn_idx" ON "Billing"("projectId", "billedOn");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_requestId_key" ON "Collection"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_billingId_referenceKey_key" ON "Collection"("billingId", "referenceKey");

-- CreateIndex
CREATE INDEX "ProjectBudgetAdjustment_projectId_createdAt_idx" ON "ProjectBudgetAdjustment"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payroll" ADD CONSTRAINT "Payroll_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProjectSubcontractor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Billing" ADD CONSTRAINT "Billing_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Billing" ADD CONSTRAINT "Billing_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_billingId_fkey" FOREIGN KEY ("billingId") REFERENCES "Billing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectBudgetAdjustment" ADD CONSTRAINT "ProjectBudgetAdjustment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectBudgetAdjustment" ADD CONSTRAINT "ProjectBudgetAdjustment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Legacy assignment revisions used the original allocation and signed deltas.
WITH history AS (
  SELECT a.id, p."initialBudget" + SUM(a.delta) OVER (
    PARTITION BY a."assignmentId" ORDER BY a."createdAt", a.id ROWS UNBOUNDED PRECEDING
  ) AS ceiling
  FROM "BudgetAdjustment" a JOIN "ProjectSubcontractor" p ON p.id = a."assignmentId"
)
UPDATE "BudgetAdjustment" a SET "newBudget" = history.ceiling, "previousBudget" = history.ceiling - a.delta
FROM history WHERE a.id = history.id;
ALTER TABLE "BudgetAdjustment" ALTER COLUMN "newBudget" SET NOT NULL,
  ALTER COLUMN "previousBudget" SET NOT NULL;

CREATE FUNCTION ccbm_immutable_budget_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Budget revision history is immutable';
END;
$$;
CREATE TRIGGER assignment_history_immutable BEFORE UPDATE OR DELETE ON "BudgetAdjustment"
FOR EACH ROW EXECUTE FUNCTION ccbm_immutable_budget_history();
CREATE TRIGGER project_history_immutable BEFORE UPDATE OR DELETE ON "ProjectBudgetAdjustment"
FOR EACH ROW EXECUTE FUNCTION ccbm_immutable_budget_history();
ALTER TABLE "Payroll" ADD CONSTRAINT payroll_valid CHECK (
  "periodEnd" >= "periodStart" AND rate > 0 AND days >= 0 AND net >= 0
  AND overtime >= 0 AND allowances >= 0 AND deductions >= 0 AND gross - deductions = net
  AND (status <> 'PAID' OR ("paidOn" IS NOT NULL AND reference IS NOT NULL))
);
ALTER TABLE "Billing" ADD CONSTRAINT billing_valid CHECK (amount > 0 AND "dueOn" >= "billedOn");
ALTER TABLE "Collection" ADD CONSTRAINT collection_positive CHECK (amount > 0);

COMMIT;
