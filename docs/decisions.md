# Decisions and Open Questions

## Defaults
- The first release tracked expense budgets. V2 adds separate cash and settlement records.
- Single contractor organization, PHP, Asia/Manila display timezone.
- Subcontractors can submit but cannot approve expenses.
- Pending expenses are not reserved against budget.
- The expense report exports CSV. The consolidated subcontractor and project financial reports export CSV, XLSX and PDF.
- Receipt storage uses private S3-compatible bucket.

## Deployment decisions to confirm

Confirm the production host, private receipt storage provider, data retention, and backup ownership with the deployment operator.

## Implementation decisions

- Projects and assignments use Active/Archived states. Companies and users have an active flag. Financial records and their relationships are retained. An archived assignment releases its allocation from the project ceiling, and reactivation rechecks the ceiling. Reports can include historical assignments. Dashboard financial cards summarize active assignments, and pending queues also show historical assignments that still need a rejection decision.
- Assignments have stable UUIDs and a scope label. Multiple assignments per project and company are supported. Existing assignments retain their original project, company, and starting budget. Administrators change allocations using signed adjustments with a required reason.
- Approved expenses are immutable. For an operational correction, an administrator can record a compensating budget adjustment referencing the expense and the reason. The historical approved spend remains visible. The adjustment changes available budget and must satisfy the project ceiling and spent floor.
- Subcontractor company members can see their company's submitted records and shared assignment balances. Drafts are visible to their author and administrators. Managers can submit and review expenses within projects they are assigned.
- Receipts are attached after draft creation and before submission. Uploads use file size and content signature checks and an allowlist of declared MIME types. Downloads and browser previews use short-lived signed URLs. The application permits drafts without receipts.
- Auth.js uses credential-based sign-in, bcrypt, and eight-hour JWT sessions. The application checks the current user and session version on protected requests. Updating an account invalidates its existing sessions. The PostgreSQL login throttle allows up to ten attempts per normalized email within its current 15-minute window. Use ingress rate limiting for broader traffic controls.
- Dates supplied as calendar dates are stored as PostgreSQL dates. Event timestamps use Asia/Manila for display. CSV includes scoped expense records and preserves two decimal places for PHP totals.

- The optional local demo seed creates a single sample workspace and three role-scoped accounts in one transaction. It uses operator-supplied passwords and runs separately from the standard category and bootstrap seed. Local workflow tests use a different database and receipt bucket to keep the demo workspace ready for review.
- The Prisma CLI seed hook delegates to the standard npm seed. Demo builds run the standard seed before the opt-in demo seed.

- Use the shared workspace layout and theme across roles so navigation, forms, tables, and status indicators stay consistent. Use a prominent header and metric icons on the dashboard and assignment detail, where users monitor budget balances.

- Administrators maintain expense units, expense categories, shared supplier suggestions, and project location suggestions in Master data. New expense lines require active units. Saved drafts can retain their existing inactive unit quantities by item count and their previously selected category. Unit, supplier, and location text stays on existing records when an option changes. Supplier and location suggestions also accept manual entries for one-off values. Supplier suggestions are published explicitly by administrators because expense supplier names can be scoped to individual projects or subcontractors. Roles and workflow statuses are application rules.

- Existing-record edits use a shared native modal dialog. Detail pages open it from their header and directory rows open it over the current list. Successful saves refresh the underlying record or list. The existing create, review, and budget-adjustment entry points remain available.

- Breadcrumbs use the resource hierarchy and known entry points such as the approvals queue, reports, and subcontractor assignment lists. Record labels are resolved using the user's access scope.

## Client financial revisions

- Migrate each existing project ceiling as its original baseline. Earlier audit events remain available. Project and assignment revisions record immutable financial snapshots from the point of migration, and legacy assignment snapshots are reconstructed from their original allocations and ordered deltas.
- Treat payroll as net paid spending. A paid record becomes read-only. Authorized project staff can explicitly cancel it with a logged reason. The exact period and normalized worker name are unique within an assignment, including cancelled records. The same person can have records for different assignments and periods.
- Subcontractor members can read payroll for their company. Administrators and assigned managers handle payroll and receivables. Billing and collections are private to project staff. Bills retain their project client, and projects with issued bills cannot change client.
- The consolidated summary groups all assignment scopes for each subcontractor/project pair. Lifetime figures include archived assignment spending and budgets. The staff dashboard uses active project ceilings and includes historical spending on those projects. Subcontractor dashboard ceilings use active allocations and scoped spending.
- Billing due dates use the Manila calendar. Past-due outstanding bills take the Overdue status even after partial payment. Excel stores values beyond its 15 significant digit limit as exact text.

## V2 purchasing and historical cash

The cash advance workflow is retired. Keep prior releases, settlements and linked expenses for historical cash-flow reconciliation. Their combined net movement is shown as historical cash adjustments.

Use receipt-linked approved expenses as the canonical recognized procurement cost so existing budget views and reports include purchases automatically. Retired purchasing retains existing committed amounts and recorded supplier obligations. Accounts payable is retired. Reports retain prior receipts and payments.

Preserve historical milestones and variation decisions. Administrators update the current contract through Client billing, with the issued billing floor enforced on contracts that have approved variations.

## V2 financial reporting and rollout

Report billed margin and recorded cash flow rather than estimating revenue earned, assuming cash payment from approval, or backfilling a payment from an expense date. Record payroll and client collections using their established payment rules. Historical approved expenses can receive an explicit direct payment when they have no procurement or advance settlement. Supplier obligations originate from procurement receipts.

Preserve organization-wide PHP and Asia/Manila defaults. Make the warning percentage and manager review limit configurable. Keep notifications in-app and project staff within existing project memberships. Historical suppliers and their settlement records remain in the database.

Numeric fields format decimal strings directly to preserve large amounts and trailing cents. Forms submit the underlying digits without grouping separators.

Use always-visible section labels on desktop and a single Menu toggle on mobile. Omit groups with no accessible links.

Arrange multi-section forms in DOM entry order so keyboard and mobile users follow the same sequence. Pair related dates and keep free-text descriptions full width.

Bundle DM Sans locally. Use 13px-equivalent body text with a 20px line height and 16px-equivalent inputs on narrow screens.

Keep financial report columns in a single table for desktop comparison and printing. Use per-cell labels on small screens to retain all values and drill-down links.

Use grouped column headings in the wide financial reports. Format numeric cells on display and present the filtered financial summary total in a table footer.

Open new-record forms as native modal dialogs. Preserve direct creation URLs, assignment preselection and normal create destinations. Closing assignment-specific payroll or expense entry returns to its assignment.

Keep dialog titles and dismissal controls outside the scroll container. Reserve a scrollbar gutter and use internal padding to separate fields from the scrollbar.

Use distinct field borders in each theme, a shared focus ring, tabular numerals for amounts and dates, and 44px minimum height for standard entry controls.

Group record creation and editing actions in the page heading. Use short Edit links with record-specific accessible names inside tables.

Use the local PostgreSQL schema `demo_portfolio` for the presentation dataset. Preserve the previous schema and its connection settings in the git-ignored `.env.pre-portfolio` file.
