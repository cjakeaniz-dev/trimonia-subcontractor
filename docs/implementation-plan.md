# CCBM V2 implementation plan

| Phase | Implementation | Acceptance |
|---|---|---|
| Baseline | Inspect the working tree and prior financial revision, retain existing records and entry points | Existing roles, project budgets, expense and receipt flows, payroll, collections, and exports pass regression checks |
| Historical purchasing and contracts | Preserve prior purchasing, stock, milestone and variation data. Preserve historical supplier balances and support contract editing. | Existing supplier payments and commitments reconcile, and contract edits preserve issued billings and audit history. |
| Analytics | Consolidated costs, commitments, receivables/payables, billed margin and recorded cash movements | Scoped dashboard and dated reports reconcile with source records and export equivalent PDF, Excel and CSV rows |
| Administration | Approval permissions, notifications and system settings | Every action checks permissions and project scope; users see only their notifications; settings changes are audited |
| Release | Upgrade a legacy fixture, verify new and regression scenarios, rehearse rollout and rollback | Migration/seed, lint, typecheck, unit, PostgreSQL integration, Chromium and production build pass; staging evidence recorded separately |

Each phase includes database integrity, transactional validation, persisted workspace views, and regression tests.
