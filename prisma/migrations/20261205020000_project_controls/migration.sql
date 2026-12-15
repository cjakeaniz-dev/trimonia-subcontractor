-- CreateEnum
CREATE TYPE "VariationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "Milestone" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Milestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressEntry" (
    "id" UUID NOT NULL,
    "milestoneId" UUID NOT NULL,
    "recordedOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "percent" INTEGER NOT NULL,
    "remarks" TEXT NOT NULL,

    CONSTRAINT "ProgressEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VariationOrder" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "delta" DECIMAL(18,2) NOT NULL,
    "status" "VariationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedAt" TIMESTAMP(3),
    "reviewRemarks" TEXT,
    "previousContract" DECIMAL(18,2),
    "revisedContract" DECIMAL(18,2),

    CONSTRAINT "VariationOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Milestone_projectId_dueOn_idx" ON "Milestone"("projectId", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "Milestone_projectId_title_key" ON "Milestone"("projectId", "title");

-- CreateIndex
CREATE INDEX "ProgressEntry_milestoneId_recordedOn_createdAt_idx" ON "ProgressEntry"("milestoneId", "recordedOn", "createdAt");

-- CreateIndex
CREATE INDEX "VariationOrder_projectId_status_idx" ON "VariationOrder"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "VariationOrder_projectId_reference_key" ON "VariationOrder"("projectId", "reference");

-- AddForeignKey
ALTER TABLE "Milestone" ADD CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressEntry" ADD CONSTRAINT "ProgressEntry_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VariationOrder" ADD CONSTRAINT "VariationOrder_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "ProgressEntry" ADD CHECK ("percent" BETWEEN 0 AND 100);
ALTER TABLE "VariationOrder" ADD CHECK ("delta" <> 0);
ALTER TABLE "VariationOrder" ADD CHECK (
  ("status" = 'PENDING' AND "reviewedAt" IS NULL AND "reviewRemarks" IS NULL AND "previousContract" IS NULL AND "revisedContract" IS NULL)
  OR ("status" = 'REJECTED' AND "reviewedAt" IS NOT NULL AND length(btrim(coalesce("reviewRemarks", ''))) > 0 AND "previousContract" IS NULL AND "revisedContract" IS NULL)
  OR ("status" = 'APPROVED' AND "reviewedAt" IS NOT NULL AND "reviewRemarks" IS NOT NULL AND "previousContract" IS NOT NULL
    AND "revisedContract" IS NOT NULL AND "revisedContract" >= 0 AND "revisedContract" = "previousContract" + "delta")
);

CREATE FUNCTION ccbm_protect_project_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'VariationOrder' AND TG_OP = 'UPDATE' THEN
    IF OLD."status" = 'PENDING' AND NEW."status" IN ('APPROVED', 'REJECTED') THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Project history is immutable';
END;
$$;
CREATE TRIGGER "ProgressEntry_immutable" BEFORE UPDATE OR DELETE ON "ProgressEntry"
  FOR EACH ROW EXECUTE FUNCTION ccbm_protect_project_history();
CREATE TRIGGER "VariationOrder_immutable" BEFORE UPDATE OR DELETE ON "VariationOrder"
  FOR EACH ROW EXECUTE FUNCTION ccbm_protect_project_history();
