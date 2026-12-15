-- CreateTable
CREATE TABLE "CashAdvance" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignmentId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "releasedOn" DATE NOT NULL,
    "purpose" TEXT NOT NULL,

    CONSTRAINT "CashAdvance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvanceSettlement" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "advanceId" UUID NOT NULL,
    "expenseId" UUID,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "settledOn" DATE NOT NULL,

    CONSTRAINT "AdvanceSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CashAdvance_releasedOn_idx" ON "CashAdvance"("releasedOn");

-- CreateIndex
CREATE UNIQUE INDEX "CashAdvance_assignmentId_reference_key" ON "CashAdvance"("assignmentId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceSettlement_expenseId_key" ON "AdvanceSettlement"("expenseId");

-- CreateIndex
CREATE INDEX "AdvanceSettlement_settledOn_idx" ON "AdvanceSettlement"("settledOn");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceSettlement_advanceId_reference_key" ON "AdvanceSettlement"("advanceId", "reference");

-- AddForeignKey
ALTER TABLE "CashAdvance" ADD CONSTRAINT "CashAdvance_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProjectSubcontractor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceSettlement" ADD CONSTRAINT "AdvanceSettlement_advanceId_fkey" FOREIGN KEY ("advanceId") REFERENCES "CashAdvance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceSettlement" ADD CONSTRAINT "AdvanceSettlement_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "CashAdvance" ADD CONSTRAINT "CashAdvance_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "AdvanceSettlement" ADD CONSTRAINT "AdvanceSettlement_amount_positive" CHECK ("amount" > 0);

CREATE FUNCTION ccbm_reject_cash_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Cash advance history is immutable';
END;
$$;

CREATE TRIGGER "CashAdvance_immutable" BEFORE UPDATE OR DELETE ON "CashAdvance"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_cash_history_change();
CREATE TRIGGER "AdvanceSettlement_immutable" BEFORE UPDATE OR DELETE ON "AdvanceSettlement"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_cash_history_change();
