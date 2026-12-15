# Database Design

Use UUID primary keys, createdAt/updatedAt timestamps, foreign keys, indexes, and soft archival where appropriate.

| Model | Key fields |
|---|---|
| User | id, name, email(unique), passwordHash, role, isActive |
| Project | id, code(unique), name, description, location, startDate, targetDate, budget numeric(18,2), status |
| ProjectManagerMembership | id, projectId, userId (unique pair) |
| Subcontractor | id, companyName, contactName, email, phone, isActive |
| SubcontractorUserMembership | id, subcontractorId, userId (unique pair) |
| ProjectSubcontractor | id, projectId, subcontractorId, scopeOfWork, initialBudget numeric(18,2), status |
| BudgetAdjustment | id, assignmentId, delta numeric(18,2), reason, createdById, createdAt |
| ExpenseCategory | id, name, isActive |
| Expense | id, assignmentId, categoryId, supplier, transactionDate, description, status, submittedById, submittedAt, reviewedById, reviewedAt, reviewRemarks, total numeric(18,2) |
| ExpenseItem | id, expenseId, materialName, quantity numeric(18,3), unit, unitPrice numeric(18,2), lineTotal numeric(18,2) |
| ExpenseAttachment | id, expenseId, storageKey, originalFilename, mimeType, fileSize, uploadedById |
| AuditLog | id, actorId, action, entityType, entityId, beforeJson, afterJson, createdAt |

Recommended indexes: expenses(assignmentId,status,transactionDate), project assignments(projectId,subcontractorId), membership lookup keys, audit logs(entityType,entityId,createdAt). Define referential deletion policy to preserve financial history. Never cascade-delete approved expenses.

Totals are recomputed/validated server-side from expense items, not accepted from client. Explicitly define allowed statuses and transitions in schema/service layer.

`MasterData` stores admin-managed units, shared supplier suggestions, and project location suggestions. Names are unique within a kind using a normalized key. The migration installs common units, imports prior project locations, and records other historical units as inactive. The existing `ExpenseCategory` table remains the category lookup.

## Client financial revisions

The additive financial migration introduces Payroll, Client, Billing, Collection, and ProjectBudgetAdjustment. Projects retain an original ceiling and carry optional client and contract fields. Assignment adjustments record previous and revised balances. Expense categories carry a stable material classification. See [schema changes and migration behavior](financial-revisions.md#migration-and-deployment).

## Historical cash advance data

Migration `20261205000000_cash_advances` creates `CashAdvance` and `AdvanceSettlement`. A settlement with an expense ID records liquidation, while a settlement with no expense ID records a return. The unique expense link prevents repeat liquidation and restrictive foreign keys preserve history. PostgreSQL checks require positive amounts and triggers reject updates and deletes. The application reads existing rows for historical cash-flow reports and blocks direct payments of already liquidated expenses.

## Purchasing and project controls

Migration `20261205010000_procurement` adds `Supplier`, `StockItem`, `PurchaseOrder`, `PurchaseLine`, `PurchaseReceipt`, `VendorPayment`, and `StockIssue`. Each receipt references one unique approved expense and stores its due date. Received quantities and payments remain after cancellation of the unreceived balance.

Migration `20261205020000_project_controls` adds `Milestone`, immutable dated `ProgressEntry`, and `VariationOrder`. A decided variation stores the decision and the previous and revised contract values when approved. Existing contract values and billing records are preserved.

## Disbursements and workflow settings

Migration `20261205030000_expense_disbursements` adds an immutable `ExpenseDisbursement` ledger for dated direct payments against eligible approved expenses. A direct payment has a unique reference within its expense.

Migration `20261205040000_workflow_settings` adds `SystemSettings` and per-user `Notification` records. The settings singleton defaults to an 80% warning threshold and no amount-based manager review limit. Migration `20261205050000_supplier_status` adds a default-active flag to suppliers and preserves existing supplier records.
