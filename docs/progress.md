# CCBM Progress and Handoff

The V2 implementation passed local release checks on fresh and upgraded PostgreSQL databases with private RustFS storage. Staging smoke tests and production rollout require a deployment target. See [V2 verification](#v2-verification-checkpoint) for the evidence and [deployment](deployment.md) for rollout. Earlier sections preserve baseline history.

## 2026-11-23

The SiteLedger MVP is implemented and verified locally. All 31 tasks in [tasks.md](tasks.md) are complete. The application uses PostgreSQL for persisted workspace and financial data, and private S3-compatible storage for receipts.

### Verification evidence

| Command | Verified result |
|---|---|
| `npm install --no-audit --no-fund` | Dependencies installed and Prisma Client generated. |
| `npx prisma migrate deploy` | Both migrations applied successfully to a new PostgreSQL 16 test database. |
| `npm run db:seed` | Seed completed and a rerun preserved the existing bootstrap account. |
| `npm run lint` | Passed on standalone Node.js 22.23.5. |
| `npm run typecheck` | Passed on standalone Node.js 22.23.5. |
| `npm test` | 5 passed. Verified decimal rounding, pending exposure, transition rules, CSV encoding, and receipt restrictions. |
| `npm run test:integration` | 2 passed, no skips, against real PostgreSQL and a private RustFS bucket. Verified unauthorized reads and writes, invalid approvals/rejections, immutability, budget adjustments, concurrent approvals and allocations, report totals, signed receipt retrieval, and unsigned HTTP 403. |
| `npm run build` | Production build passed on standalone Node.js 22.23.5. |
| `npm run test:e2e` | 1 passed on Chromium against the production build, PostgreSQL, and RustFS. The browser created and edited a project and subcontractor, created an assignment, managed users and memberships, signed in and out, created and edited a multi-line draft, uploaded and downloaded a private receipt, submitted the expense, approved it as the assigned manager, and exported the scoped report. The browser verified PHP 4,000.00 pending exposure and PHP 596,000.00 remaining after approval. |

Earlier browser runs identified ambiguous select and receipt locators and field errors included in the accessible name. The final run used role-based select lookups, an exact receipt download name, and separate labels and error descriptions for expense inputs. The bundled desktop Node binary could not load the native Prisma library on this macOS host. The passing verification used standalone Node.js 22.

### Reproduce or deploy

Follow the [README](../README.md) to reproduce verification against disposable services. The local disposable `ccbm-mvp-pg-isolated` container used port 32768 and the `ccbm-mvp-s3-isolated` container used port 32769. The local run used the private `ccbm-verify` bucket.

The GitHub Actions workflow is configured. This workspace has no Git metadata and the workflow has not run on a hosted runner. No staging or production target, production credentials, or retention policy was supplied. No external deployment has been performed. Once a target is available, follow the [deployment guide](deployment.md) and run the release smoke tests.

### Local sample workspace verification

- Created isolated loopback-only PostgreSQL and RustFS services. The demo uses database `ccbm_demo` on port 32778 and private bucket `ccbm-demo` on port 32779. The workflow tests used `ccbm_test` and `ccbm-test`. Local runtime configuration and generated passwords are stored in the ignored `.env`.
- Applied both Prisma migrations to both databases. The standard seed succeeded in both databases. The demo seed succeeded twice in the demo database, and all three original credentials still signed in after the second run.
- On Node 22.23.5, `npm run lint`, `npm run typecheck`, and `npm run build` passed. `npm test` passed 5 tests. `npm run test:integration` passed 2 tests, including the private RustFS receipt subtest.
- Chromium passed the seeded login test for all three roles and passed the full project, receipt, approval, and CSV workflow in separate runs. The first workflow attempt lost the PostgreSQL connection when Colima stopped. Both browser runs passed after starting Colima and running the tests in the same session.
- Started the production build locally on port 3000. If the local processes stop, start Colima and run `npm run start -- --hostname 127.0.0.1 --port 3000` with Node.js 22 from the workspace.

### Workspace design refresh

Rebuilt the local preview on port 3000. Lint, TypeScript, all 5 unit tests, and the production build passed. Chromium verified demo admin sign-in, dashboard and chart at desktop and mobile widths, the existing assignment and its edit form, the active Projects navigation, and dark mode after reload. The first browser run after the final server restart hit an offline local PostgreSQL instance. The browser check passed after restarting Colima.

### Demo login recovery

Colima had stopped while the local app was still serving the login screen. Started Colima in the foreground through the current macOS user session's `local.siteledger.colima` launchd job so it can stay active independently of the Codex command that started it. Chromium verified that the existing administrator, subcontractor, and project manager accounts each reached the dashboard on port 3000. This job was submitted for the current user session.

### Master data (2026-11-24)

Added the third Prisma migration and applied it to both `ccbm_demo` and `ccbm_test`. Standard seed, lint, TypeScript, 5 unit tests, 3 integration tests, and the production build passed. The isolated Chromium workflow passed after creating a shared supplier through Master data, checking it in the expense form, selecting item units, and completing the existing receipt, approval, and CSV workflow. The refreshed local preview showed Master data, supported bag, meter, liter, and piece options, and still displayed the existing demo expense.

### Edit dialogs

Lint, TypeScript, 5 unit tests, 3 integration tests, and the production build passed. The isolated Chromium workflow passed across all six edit dialogs and the receipt, approval, and CSV steps. It verified Escape, focus restoration, saved values, and user list filtering. A local 390×600 Chromium check confirmed the subcontractor dialog fits and returns focus. Earlier browser runs exposed stale rendering after client navigation, so modal saves reload the record or return to the list with its filters.

### Workspace breadcrumbs

Added clickable parent links and record names to the workspace header. Breadcrumb record queries apply the same access scope as the page. Lint, TypeScript, 5 unit tests, production build, and the full Chromium workflow passed. Chromium clicked back from project assignments to the project and checked source links for assignment-created expenses and the approvals queue. The updated production build is running in the local preview.

### Product name

Renamed the product to Trimonia in the browser title, login screen, workspace sidebar, and README. The production build passed and Chromium verified the new name on the local site and signed in with the existing demo administrator.

### Vercel demo seed (2026-11-27)

Reproduced `npx prisma db seed` exiting successfully without running a seed. Registered the existing npm seed command as the Prisma hook and routed CI through that hook so the existing database-backed checks exercise it. On a fresh disposable local PostgreSQL database, all three migrations applied, the Prisma hook ran the standard seed, the cloud-enabled demo seed created the sample records, and a second demo run skipped the existing project. Lint, typecheck, five unit tests, and the production build passed. Vercel redeployment remains unverified.

## Client financial revisions (2026-12-04)

Added payroll, client billing and collections, immutable project and assignment budget history, the subcontractor financial summary, PDF and XLSX exports, and dashboard reconciliation. See [financial revisions](financial-revisions.md) for scope, permissions, and calculation dates.

### Verified on disposable local services

- Applied the three original migrations, inserted legacy fixtures, then applied `20261204000000_financial_revisions`. Verified the original project ceiling remained PHP 1,000 and legacy assignment revisions were backfilled as PHP 500 → 525 → 515. Confirmed the Materials flag on the pre-migration category row.
- Standard seed and opt-in demo seed passed. Used the disposable PostgreSQL database `ccbm_finance_verify` and private RustFS bucket `ccbm-finance-verify`.
- Node 22.23.5 lint, TypeScript, six unit tests, and the production build passed. The PostgreSQL and RustFS integration suite passed four tests including nested tests, with zero skips. It checked reconciliations, scope isolation, concurrent payroll and collection submissions, immutability, and workbook values.
- Rendered a 65-row PDF over three landscape pages using Poppler. Inspected repeated column headers, wrapped project/company names, and the highlighted total row.
- The first expanded Chromium run passed demo sign-ins and reached the new payroll flow. The workspace test then attempted an administrator-only budget edit from the browser it had previously signed out. The test now signs back in before entering that workflow. A later run found that client creation committed successfully but left the billing screen stale after a same-route redirect. Successful client, contract, and collection submissions now reload their destination after commit. The report drill-down uses a direct link so filtered transaction data loads reliably.
- Final Chromium run passed both tests against the production build. The main workflow covered existing expense approval, receipt access, and CSV, then verified payroll payment, project revision history, contract setup, partial collection, report drill-down, authenticated PDF/XLSX downloads, and dashboard balances. The demo test verified role navigation and login for all three seeded accounts.
- Verification used local disposable services. Production deployment and production data were outside this run.

### Changed files

- Workspace and design system — `src/app/(workspace)/[[...path]]/page.tsx`, `src/app/globals.css`, `src/app/actions.ts`, `src/components/forms.tsx`, `src/components/shell.tsx`, `src/components/spending-chart.tsx`, `src/features/assignments.tsx`, `src/features/dashboard.tsx`, `src/features/directories.tsx`, and `src/lib/breadcrumbs.ts`.
- New modules — `src/features/payroll.tsx`, `src/features/billing.tsx`, `src/features/subcontractor-report.tsx`, and `src/features/print-report.tsx`.
- Financial and export services — `src/lib/finance.ts`, `src/lib/mutations.ts`, the new `src/lib/financial-rules.ts`, `src/lib/subcontractor-report.ts`, `src/lib/report-export.ts`, and `src/app/api/subcontractor-report/route.ts`.
- Persistence and build — `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/demo.ts`, the new financial migration, `next.config.ts`, `package.json`, and `package-lock.json`.
- Verification — `tests/rules.test.ts`, `tests/integration.test.ts`, and `tests/e2e/workflow.spec.ts`.
- Documentation — `README.md`, `docs/README.md`, `docs/business-rules.md`, `docs/database.md`, `docs/decisions.md`, `docs/deployment.md`, `docs/progress.md`, `docs/requirements.md`, `docs/scope.md`, `docs/tasks.md`, `docs/testing.md`, `docs/ui-pages.md`, and the new `docs/financial-revisions.md`.

## CCBM V2 baseline

The starting checkout contains uncommitted financial-revision changes and historical local verification above. Preserve those changes. Source and schema include budget revisions, expense approvals/receipts, payroll, contract fields, receivables and consolidated PDF/XLSX. No persisted cash advances, procurement, inventory, payables, milestone/variation workflows, notifications or configurable approval policy were present. Existing dashboard is budget oriented. V2 phases and release gates are tracked in the implementation plan and task tracker.

Cash advance persistence, workspace, and regression coverage added. Five migrations applied to new disposable PostgreSQL database `ccbm_v2_checks_20261205`; standard seed and database integration passed with 5 tests including private storage and the new advance scenario. The 6 unit tests passed using standalone Node 20.15. The app-bundled Node binary failed to load Prisma's native engine due to macOS team signature validation, so use standalone Node. Continue with the remaining release checks and V2 phases in the tracker.

Cash advance phase also passed lint, TypeScript and the production build. Its workspace routes are available through the existing catch-all route. Browser verification of new controls remains part of the V2 release gate.

### V2 verification checkpoint

- PostgreSQL and private RustFS integration passed all 7 tests with Node 24.22.3, including concurrent purchase receipts, stock issues and supplier payments, advance settlement, project report reconciliation, approval limits, exclusive settlement sources, and recipient-only notice updates.
- A disposable database with the three legacy migrations accepted a seeded project, assignment, revision and approved expense. The upgrade preserved the PHP 1,000 ceiling, the PHP 500 → 525 revision, the PHP 100 approved expense and the materials classification. No cash records were inferred from the legacy expense.
- Lint, TypeScript, 6 unit tests, and optimized production build passed. A 65-project PDF sample rendered to three pages with repeated headings, wrapped project names, and a visible total.
- All ten migrations applied to a fresh disposable database, standard seed succeeded, and a second demo seed preserved the existing sample workspace. The upgraded fixture assertions passed again after the final supplier migration, and Prisma reported no schema drift.
- Both Chromium tests passed against the optimized V2 build (59.2 seconds). The main workflow exercised the original expense, receipt, payroll, budget, billing, and report flow, then completed cash release, liquidation and return, procurement and partial payment, stock issuance, progress, a variation, all three project finance exports plus subcontractor access denial, notifications, and settings access. The demo test verified sign-in and navigation for all three roles.
- Staging smoke tests, a target-specific rollback rehearsal, and production rollout remain open because no deployment target was supplied.

### Persistent workspace navigation

Moved workspace chrome into a shared layout and kept the loading indicator inside the page area. Breadcrumbs still resolve from the active route and access scope. Lint, TypeScript, the production build, and all three Chromium workflows passed, including navigation with an intentionally delayed response.

### Cash advance workflow retired

Removed the menu entry, routes, and server write operations. Kept the existing tables and migration history. Project finance shows net historical movements as a historical cash adjustment, and previously liquidated expenses remain protected from direct payment. Lint, TypeScript, six unit tests, and seven PostgreSQL integration tests passed.

The production build and all three Chromium tests passed from an isolated build. The financial workflow verified that the cash advance menu entry is absent and the former route is unavailable.

### Project Controls, Procurement and Inventory retired

Removed these modules' navigation, routes and write actions. Existing database records, recognized costs and purchase commitments remain. Existing supplier obligations can be paid through Accounts payable. Administrators can adjust current contracts through Client billing with an audit record. Lint, TypeScript, six unit tests, seven PostgreSQL integration tests, three Chromium tests and the production build passed.

Numeric entry formatting covers shared forms and expense line items. Type checking, ESLint, all seven unit tests and the production build passed. Browser workflows were not run for this change.

### Accounts payable retired

Verified the admin dashboard omits the menu item and both former routes show Page unavailable in Chromium. Seven unit tests, seven integration tests, lint, type checking and an isolated production build passed. Integration coverage includes rejected vendor-payment writes and reconciliation of historical balances and cash.

Grouped workspace navigation by task. Chromium confirmed role-specific groups and mobile navigation for all three demo roles. ESLint, TypeScript and all seven unit tests passed.

### Workspace form layout

Verified report filtering and field widths at a 390-pixel viewport on Reports, New project, New expense, New payroll and New user. The isolated production build and Chromium financial workflow passed, including project field order and persisted expense, payroll and billing submissions. Lint, TypeScript and seven unit tests passed.

Verified DM Sans loaded on Reports in Chromium at 1280px and 390px. Body text measured 13px, headings measured 32px and 28px respectively, and mobile selects measured 16px. Lint, type checking, seven unit tests and an isolated production build passed.

### Report display

Fixed Financial summary overflowing to 1,617px on a 390px viewport. Chromium verified all three report routes at 390px and 1280px. Additional checks covered the summary at 320px, 768px, 1024px and 1440px and confirmed its 13 print columns. Lint, TypeScript, seven unit tests, the isolated production build and both report-layout and financial workflow browser tests passed.

### Report table presentation

Verified grouped financial headers, formatted amounts, the summary footer and all 13 detail columns in print media. Desktop and mobile report layout and the full financial browser workflow passed on a fresh test schema. An earlier run against the reused test database timed out during test user setup. Lint, type checking, seven unit tests and the production build passed.

### New record dialogs

Verified all six primary creation dialogs open and close at 390px. The production financial workflow passed on a fresh test schema, including persisted payroll entry, assignment preselection, Escape to return to the assignment and creation of client, supplier, project, subcontractor, expense, billing and user records. The production build, lint, type checking and seven unit tests passed.

### Dialog scrolling and presentation

Verified New payroll at 390px and 1280px widths with a 650px viewport height. Only its content scrolled, the header stayed in place, the Save button was reachable and the form fit horizontally. Checked the live dialog and passed the production build, financial browser workflow, lint, type checking and seven unit tests.

### Form field styling

Verified payroll text entry, date selection, decimal inputs and dropdowns in Chromium on a 1280px light viewport and a 390px dark viewport. The focused field measured 44px tall with a 3px ring, and mobile input text measured 16px. Lint, type checking, seven unit tests, the isolated production build and the financial workflow browser test passed.

### Modal action footer

Verified Close and Save payroll remain aligned and visible at 390px and 1280px while the form scrolls. Checked required-field validation and dismissal on the live application. The production financial workflow, seven unit tests, lint, type checking, and isolated production build passed.

Added DEMO-CLINIC-02 in the local demo database. Verified three expense states, two payroll states and a partial client collection. New and Edit controls passed the isolated production financial workflow and build.

### Local presentation portfolio

Fresh migrations and the main and demo seeds succeeded in `demo_portfolio`. Verified 20 projects, 39 assignments, 115 expenses, 76 payroll records, 38 invoices and 22 collections. A second portfolio seed returned the same counts. Chromium verified sign-in and portfolio views for all three demo roles. Lint, TypeScript, seven unit tests and the isolated production build passed.
