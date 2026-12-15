# Financial Business Rules

## Definitions
- Project budget: upper limit on total active subcontractor allocations.
- Assignment budget: initial allocation plus signed authorized adjustments.
- Approved expense spend is the sum of approved expense totals for the assignment.
- Actual spending adds paid net payroll to approved expense spend.
- Remaining equals revised assignment budget less actual spending.
- Pending exposure is the sum of pending expense submissions, shown separately from the remaining balance.
- Utilization equals actual spending divided by the revised assignment budget times 100. A zero budget displays `N/A`.

## Expense lines
Line total = quantity × unit price, using decimal arithmetic and PHP currency rounding rules (2 decimal places at line total). Expense total = sum of rounded line totals. Units are stored as explicit text or controlled codes (`kg`, `bag`, `pcs`, `roll`, etc.). Quantity and unit price must be positive, with supported decimal precision.

## Invariants
1. Each expense belongs to one project-subcontractor assignment.
2. A subcontractor can only see or submit for authorized assignments.
3. Pending/rejected/draft do not count as spent.
4. Approvals must re-evaluate remaining budget in one atomic transaction, with appropriate locking/isolation to avoid concurrent overspend.
5. Duplicate approvals and status transitions are idempotently rejected or safely handled.
6. Approved expense records are immutable through the workspace. Payroll cancellations and completed variation decisions have their own recorded workflow history.
7. Assignment budget decreases must keep the ceiling at or above approved expense spend plus paid payroll.
8. Total active assignment budgets cannot exceed project budget; project budget cannot be lowered below active allocated budgets.
9. Approval/rejection captures actor, timestamp, and remarks; rejection requires reason.
10. No subcontractor self-approval.
11. Pending exposure is advisory, not reserved; approvals can be denied for insufficient remaining balance.
12. Attachments must have validated file types, size limits and authorization-protected access.

## Example
Budget PHP 600,000. Screws 10 kg × PHP 250 = PHP 2,500; cement 5 bags × PHP 300 = PHP 1,500. Approved total PHP 4,000; remaining PHP 596,000; utilization 0.67% rounded for display.

## Financial revision rules

For detailed payroll, receivable, and reporting rules, see [calculation and status rules](financial-revisions.md#calculation-and-status-rules). Existing pending exposure and expense approval rules continue to apply to operational and material expense submissions.

## Historical purchasing and project records

Approved purchase commitments continue to reduce uncommitted assignment budget. Prior receipts keep their linked approved expense and supplier obligation. Existing supplier payments remain part of cash-flow reporting. Historical stock issues, milestones, progress and variation decisions remain in the database. Administrators can change the current contract in Client billing. A contract with an approved historical variation retains its client and cannot be changed below issued billings.

## Receivables, payables, and cash flow

Receivables equal invoices less recorded collections. Supplier payables equal procurement receipt amounts less vendor payments. A direct expense payment can be split into partial disbursements. An expense linked to a historical liquidation is ineligible for direct payment. Receipt-linked procurement expenses remain ineligible for direct payment.

Billed margin equals invoices issued during the selected period less expenses by transaction date and paid net payroll by payment date. Net recorded cash equals collections less paid payroll, supplier payments, and direct expense payments, plus historical cash adjustments. Historical adjustments subtract releases and add cash returned. Open balances are measured through the end date and include activity before the period start. For historical expenses without payment records, the system reports cost and waits for an explicit payment record to show a cash movement.

## Review and notifications

Admins manage the budget warning percentage and an optional cap for assigned manager decisions on expenses. If configured, the cap applies to approval and rejection. An expense above the cap requires administrator review. In-app notices cover expense submissions and decisions. Historical variation notices remain readable. Users may mark only their own notices read.
