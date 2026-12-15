# CCBM Task Tracker

Mark each task `[x]` only after implementation and verification. Record blockers and evidence in `progress.md`.

## Phase 1 — Foundation
- [x] Initialize Next.js TypeScript strict project and dependencies
- [x] Configure Tailwind/shadcn, layout, sidebar, light/dark mode
- [x] Configure PostgreSQL, Prisma schema, migrations and seed
- [x] Implement Auth.js login/logout, password hashing, secure sessions
- [x] Implement server-side RBAC and project/company scoping
- [x] Set up lint, typecheck, tests, environment template

## Phase 2 — Projects/Subcontractors
- [x] Project create/list/detail/edit with validation
- [x] Subcontractor create/list/detail/edit
- [x] Admin user and membership assignments
- [x] Assignment create/list/detail with budget allocation
- [x] Project allocation ceiling validation

## Phase 3 — Expenses
- [x] Expense categories and seed values
- [x] Multi-line item expense draft/create/edit and decimal totals
- [x] Submit expense, enforce status transitions
- [x] Receipt upload, private storage and secure access
- [x] Expense list, search, filters, pagination and details

## Phase 4 — Approvals/Budgets
- [x] Review queue with approve/reject and remarks
- [x] Atomic approval, concurrency handling, overspend prevention
- [x] Budget adjustment flow with audit and invariants
- [x] Remaining budget, pending exposure, utilization and warnings
- [x] Role-scoped dashboard charts and KPIs

## Phase 5 — Reports/Admin
- [x] Project/subcontractor/category/date/status reporting
- [x] CSV export respecting access permissions
- [x] User management UI and membership editing
- [x] Paginated audit log and financial audit events

## Phase 6 — Quality
- [x] Unit tests for monetary calculations and status transitions
- [x] Integration tests for RBAC, budget rules and concurrency
- [x] End-to-end flow: create project → assign → submit → approve → report
- [x] Validate upload restrictions and access isolation
- [x] Lint, typecheck, tests, production build all passing
- [x] Update README and deployment instructions

All checklist items were verified locally. See [progress.md](progress.md) for the test evidence and deployment status.

## Local demo

- [x] Add opt-in demo seed for administrator, assigned manager, and subcontractor accounts with a populated project and pending expense.
- [x] Apply both migrations, run the standard and demo seeds, rerun the demo seed, and verify all three accounts in Chromium against the persisted demo database.

## Workspace design refresh

- [x] Refresh the shared navigation, budget dashboard, assignment details, tables, and forms. Verify desktop, mobile, and dark mode in Chromium.

## Master data

- [x] Add admin-only, audited management of expense units, categories, supplier suggestions, and project location suggestions.
- [x] Migrate existing data, enforce active unit options, preserve saved drafts, and verify on the local preview and isolated workflow test database.

## Edit dialogs

- [x] Move project, subcontractor, assignment, expense draft, user, and master-data edit forms to accessible dialogs and verify the complete workflow in Chromium.

## Breadcrumbs

- [x] Link parent pages and recognized entry points in workspace breadcrumbs. Verify nested navigation and expense entry points in Chromium.

## Product name

- [x] Rename the user-facing product to Trimonia and verify the local login and dashboard.

## Vercel demo seed

- [x] Wire the Prisma CLI to the standard seed and verify migrations, standard seed, demo seed, and a production build on a disposable database.
- [ ] Verify a Vercel deployment from the updated checkout.

## Client financial revisions

- [x] Inspect existing architecture and establish the implementation checklist.
- [x] Apply and verify additive financial schema changes on legacy fixtures.
- [x] Verify payroll workflows and single-source actual expense accounting in PostgreSQL.
- [x] Verify scoped client billing and concurrent partial collections in PostgreSQL.
- [x] Verify project and assignment ceiling revisions and history in PostgreSQL.
- [x] Verify the consolidated report, drill-down, PDF, and Excel.
- [x] Verify dashboard reconciliation and run the full regression suite and production build.

## CCBM V2

- [x] Audit the working tree and establish V2 scope, sequencing and acceptance criteria.
- [x] Retire the cash advance workflow while preserving historical records and cash-flow totals.
- [x] Implement and verify suppliers, procurement, stock and payables.
- [x] Implement and verify project milestones, progress and variations.
- [x] Implement and verify advanced analytics and cross-format financial exports.
- [x] Implement and verify workflow permissions, notifications and settings.
- [x] Run local release gates on fresh and upgraded test data.
- [ ] Verify staging smoke tests and rollback readiness with the deployment operator. No target was supplied.

- [x] Keep the workspace sidebar and header visible during navigation and verify delayed content loading in Chromium.
- [x] Retire Project Controls, Procurement and Inventory while preserving historical records and existing supplier payment workflows.

- [x] Group numeric form values with thousands separators and enforce each field’s decimal precision during entry.

- [x] Retire Accounts payable navigation, pages and payment entry while preserving past payments in reports.

- [x] Group sidebar links by task and provide a mobile menu toggle.

- [x] Reorder workspace form fields and group report filters for desktop and mobile entry.

- [x] Refine workspace typography and slightly reduce the text scale.

- [x] Repair report overflow and improve mobile report rows and financial summary comparisons.

- [x] Format report tables with grouped headings, aligned figures, and a distinct financial summary total.

- [x] Present new-record forms in dialogs and retain assignment context and existing create workflows.

- [x] Refine shared create/edit dialogs and isolate long-form scrolling below the header.

- [x] Refine shared field styling for data entry, filtering and authentication.

- [x] Group modal close and submit actions in a persistent responsive footer.

- [x] Standardize external New/Edit actions and populate the local demo with a clinic renovation scenario.

- [x] Seed and verify the 20-project local demo portfolio.
