-- CreateTable
CREATE TABLE "ExpenseDisbursement" (
    "id" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reference" TEXT NOT NULL,
    "paidOn" DATE NOT NULL,

    CONSTRAINT "ExpenseDisbursement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseDisbursement_paidOn_idx" ON "ExpenseDisbursement"("paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseDisbursement_expenseId_reference_key" ON "ExpenseDisbursement"("expenseId", "reference");

-- AddForeignKey
ALTER TABLE "ExpenseDisbursement" ADD CONSTRAINT "ExpenseDisbursement_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "ExpenseDisbursement" ADD CHECK ("amount" > 0);
CREATE TRIGGER "ExpenseDisbursement_immutable" BEFORE UPDATE OR DELETE ON "ExpenseDisbursement"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_procurement_history_change();
