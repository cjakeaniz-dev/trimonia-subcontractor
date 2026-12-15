# CCBM V2 requirements

## Roles and access

| Capability | Administrator | Assigned project manager | Subcontractor |
|---|---|---|---|
| Projects, subcontractors, memberships and budget revisions | Manage across the organization | Read assigned work | Read authorized company assignments |
| Expenses and private receipts | Create, submit and review | Create, submit and review within assignment scope and review limit | Create, upload and submit own drafts within company scope |
| Payroll | Record, pay and cancel | Record, pay and cancel for assigned projects | Read company payroll |
| Direct expense payments | Record and reconcile | Record and reconcile for assigned projects | No access |
| Client contracts, receivables and collections | Configure client contracts, issue invoices, record collections | Issue and collect for assigned projects | No access |
| Consolidated subcontractor reporting | Organization-wide | Assigned projects | Authorized company assignments |
| Project profitability and cash flow | Organization-wide | Assigned projects | No access |
| Settings, user access and audit | Manage or inspect | No administration access | No administration access |
| Notifications | Own inbox | Own inbox | Own inbox |

## Functional acceptance

1. Sign in with active credentials, enforce session and membership changes on subsequent requests, and protect every mutation, read, receipt and export on the server.
2. Create and edit projects and subcontractors, allocate work to a company within project ceilings, and persist original and revised budgets with reasons and actor history.
3. Save a multi-line expense draft, calculate rounded decimal line totals, attach private validated receipts, and submit for an atomic approval or a reasoned rejection.
4. Track labor separately through daily or fixed payroll with overtime, allowances and deductions. A paid record counts once, and cancellation requires a recorded reason.
5. Record partial direct expense payments and prevent double payment of expenses already settled through another source.
6. Retain historical supplier payments, outstanding balances, and historical commitments, stock and recognized expenses.
7. Configure project clients and contracts, issue invoices, accept partial collections, and display receivable balances and due statuses without accepting duplicate or excess collections.
8. Preserve historical milestones, progress and signed variations. Adjust current contracts through Client billing with administrator authorization and an audit entry.
9. Compare actual and committed spending, capture direct expense payments where appropriate, and present billed margin, recorded cash, and outstanding balances using the source ledger dates.
10. Filter subcontractor and project financial reports within role scope. Include the same rows and exact financial values in PDF, Excel and CSV exports. Preserve receipt links and underlying transaction history within the workspace.
11. Configure budget warnings and manager review limits and record administrator changes in the audit log. Notify eligible reviewers and submitters through user-owned inboxes.

See [business rules](business-rules.md) and [financial workflows](financial-revisions.md) for formulas, thresholds and historical handling.

## Nonfunctional acceptance

- Use the existing responsive light and dark workspace with keyboard-accessible forms and loading, empty, success and validation states.
- Use decimal-safe PHP money arithmetic and Asia/Manila calendar dates, with UTC timestamps for audit events.
- Use indexed filters, paginated register views, and server-side validation. Ensure concurrent approvals and settlements preserve financial limits.
- Preserve prior data on migration and use PostgreSQL and private object storage for live records. Demo fixtures are opt-in and disposable.
