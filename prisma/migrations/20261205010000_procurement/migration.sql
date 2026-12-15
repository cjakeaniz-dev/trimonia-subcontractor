-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('DRAFT', 'APPROVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Supplier" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "contact" TEXT NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "orderedOn" DATE NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'DRAFT',
    "assignmentId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseLine" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "stockItemId" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "unitPrice" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "PurchaseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseReceipt" (
    "id" UUID NOT NULL,
    "lineId" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "receivedOn" DATE NOT NULL,
    "dueOn" DATE NOT NULL,

    CONSTRAINT "PurchaseReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorPayment" (
    "id" UUID NOT NULL,
    "receiptId" UUID NOT NULL,
    "paidOn" DATE NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "VendorPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockIssue" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "stockItemId" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "issuedOn" DATE NOT NULL,
    "reference" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,

    CONSTRAINT "StockIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_nameKey_key" ON "Supplier"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_sku_key" ON "StockItem"("sku");

-- CreateIndex
CREATE INDEX "PurchaseOrder_assignmentId_status_idx" ON "PurchaseOrder"("assignmentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_assignmentId_reference_key" ON "PurchaseOrder"("assignmentId", "reference");

-- CreateIndex
CREATE INDEX "PurchaseLine_stockItemId_idx" ON "PurchaseLine"("stockItemId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseLine_orderId_stockItemId_key" ON "PurchaseLine"("orderId", "stockItemId");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReceipt_expenseId_key" ON "PurchaseReceipt"("expenseId");

-- CreateIndex
CREATE INDEX "PurchaseReceipt_receivedOn_idx" ON "PurchaseReceipt"("receivedOn");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReceipt_lineId_reference_key" ON "PurchaseReceipt"("lineId", "reference");

-- CreateIndex
CREATE INDEX "VendorPayment_paidOn_idx" ON "VendorPayment"("paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "VendorPayment_receiptId_reference_key" ON "VendorPayment"("receiptId", "reference");

-- CreateIndex
CREATE INDEX "StockIssue_assignmentId_stockItemId_issuedOn_idx" ON "StockIssue"("assignmentId", "stockItemId", "issuedOn");

-- CreateIndex
CREATE UNIQUE INDEX "StockIssue_assignmentId_reference_key" ON "StockIssue"("assignmentId", "reference");

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProjectSubcontractor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseLine" ADD CONSTRAINT "PurchaseLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "PurchaseLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReceipt" ADD CONSTRAINT "PurchaseReceipt_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPayment" ADD CONSTRAINT "VendorPayment_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "PurchaseReceipt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockIssue" ADD CONSTRAINT "StockIssue_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProjectSubcontractor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockIssue" ADD CONSTRAINT "StockIssue_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PurchaseLine" ADD CHECK ("quantity" > 0 AND "unitPrice" > 0);
ALTER TABLE "PurchaseReceipt" ADD CHECK ("quantity" > 0 AND "dueOn" >= "receivedOn");
ALTER TABLE "VendorPayment" ADD CHECK ("amount" > 0);
ALTER TABLE "StockIssue" ADD CHECK ("quantity" > 0);

CREATE FUNCTION ccbm_reject_procurement_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Procurement transaction history is immutable';
END;
$$;
CREATE TRIGGER "PurchaseReceipt_immutable" BEFORE UPDATE OR DELETE ON "PurchaseReceipt"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_procurement_history_change();
CREATE TRIGGER "VendorPayment_immutable" BEFORE UPDATE OR DELETE ON "VendorPayment"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_procurement_history_change();
CREATE TRIGGER "StockIssue_immutable" BEFORE UPDATE OR DELETE ON "StockIssue"
  FOR EACH ROW EXECUTE FUNCTION ccbm_reject_procurement_history_change();
