# Payroll, collections, and revised ceilings

## Workspace workflows

| Area | Entry point | Access |
|---|---|---|
| Payroll | `/payroll`, `/payroll/new`, `/payroll/[id]` | Administrators and assigned managers record, pay, or cancel payroll. Company members can read payroll for their authorized assignments. |
| Billing | `/billing`, `/billing/new`, `/billing/[id]` | Administrators create clients and set project clients and contract values. Administrators and assigned managers issue bills and record collections. |
| Budget changes | Project and assignment detail pages | Administrators apply signed changes with a reason. Users with financial access see project or assignment history according to their role. |
| Financial summary | `/subcontractor-report` | Each role sees its scoped projects and assignments. Select a subcontractor row to view the underlying assignments, approved expenses, and paid payroll. |
| Exports | `GET /api/subcontractor-report?format=pdf`, `format=xlsx`, or `format=csv` | Requires a session. All formats use the same scoped data and project, company, status, and date filters as the summary. The report also has a print layout. |

Payroll supports daily rates and fixed salary, fractional working days, overtime, allowances and deductions. Mark a pending record Paid with its payment date and reference. Paid and cancelled details are retained. A cancellation requires a reason and removes the amount from actuals. The worker name, assignment and exact period identify a payroll record. Use the same recorded worker name for repeat pay periods.

Set a project client and its contract amount on Client billing before issuing the first bill. Issuing a bill generates its own reference. A bill accepts multiple collections with distinct references. The billing date filters select bills, and collection totals for those bills include their full payment history. Project contract balances always show lifetime totals. A negative remaining unbilled balance flags billing above the contract value.

## Calculation and status rules

- Revised budget equals original allocation plus the signed adjustments. Each adjustment records previous and revised amounts, reason, actor and timestamp.
- Daily base pay equals daily rate multiplied by working days, rounded to cents half-up. Fixed base pay equals the fixed amount. Gross equals base plus overtime and allowances. Net equals gross less deductions. Deductions cannot exceed gross.
- Actual expenses equal approved materials plus approved other expenses plus paid net payroll. Existing approved expense categories that represent labor remain in Other. The payroll workflow counts each payroll record directly from the payroll table.
- Remaining budget equals revised budget less lifetime actuals. Utilization equals lifetime actuals divided by the revised budget times 100. Zero budgets show N/A and any positive spend against them shows an over-budget warning.
- Outstanding receivables equal billed less collected. Remaining unbilled equals project contract less billed. Paid takes precedence when fully settled. An outstanding bill past the due date in Asia/Manila is Overdue, including after partial payment. An open current bill with payments is Partially Paid. A current bill with zero collections is Unpaid.
- Reports show period actuals by expense transaction date and payroll payment date alongside lifetime actuals, remaining, utilization, and status. Grand totals use the full filtered set, with utilization calculated from aggregate lifetime spending and ceilings.
- Paid payroll records represent observed spending and can put an assignment over budget. The existing expense approval guard accounts for paid payroll. Assignment ceiling decreases cannot go below actuals. Projects must cover the sum of all active assignment ceilings. Payroll and client collections use separate ledgers, and collections affect receivables only.

Amounts use Prisma Decimal and PostgreSQL numeric. Duplicate requests, normalized collection references within a bill, and normalized worker identities within an assignment and period are checked by unique indexes or transactional rules. Server actions use serializable transactions with bounded retries. Payroll lifecycle actions, billing issuance, collections, contract edits, and budget adjustments write to the audit log in the same transaction.

## Migration and deployment

`20261204000000_financial_revisions` adds Payroll, Client, Billing, Collection, and ProjectBudgetAdjustment, plus project contract and original budget fields, the material category classification, and assignment adjustment balance snapshots. Existing project ceilings become the starting project budgets at the time of migration. Existing assignment starting budgets remain intact, and historical adjustment snapshots are backfilled in timestamp and ID order. The material flag is initialized from existing Material or Materials categories and is preserved on category rename. Budget adjustment history is protected against updates and deletes by PostgreSQL triggers.

Install dependencies with `npm ci`, apply `npx prisma migrate deploy` on the intended database, and run `npm run db:seed`. Build with `npm run build` and launch with `npm run start`. Existing projects can be assigned a client and contract value by an administrator after migration. Apply the [release and backup procedure](deployment.md) when rolling this out to production.

## Verification

See [testing](testing.md) for commands and [progress](progress.md) for verified results.
