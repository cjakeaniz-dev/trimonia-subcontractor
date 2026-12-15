# UI Pages

1. `/login` — sign-in, validation, errors.
2. `/dashboard` — role-scoped KPIs, charts, warning alerts, pending approvals.
3. `/projects` — list, search, status filters, create/edit (admin).
4. `/projects/[id]` — project details, assignments, financial summary.
5. `/subcontractors` — directory, create/edit (admin).
6. `/subcontractors/[id]` — profile, authorized assignment history.
7. `/projects/[id]/assignments` — assign subcontractor, set budget, scope of work.
8. `/assignments/[id]` — budget cards, utilization, adjustments, expenses.
9. `/expenses` — list and filters.
10. `/expenses/new` — assignment, category, supplier, date, multiple line items, upload.
11. `/expenses/[id]` — receipt preview, status, history, review actions.
12. `/approvals` — pending queue, approve/reject modal with remarks.
13. `/reports` — project/subcontractor/category/date filters and CSV export.
14. `/users` — admin-only user and membership management.
15. `/audit-logs` — admin-only paginated history.

## UX
Modern construction-oriented enterprise dashboard, sidebar, cards, accessible tables, light/dark mode, mobile responsiveness. Display currency as PHP with 2 decimals. Show pending exposure separately from approved spending. Confirmation dialogs for financial actions. Every screen needs loading, empty, validation and error states.

16. `/master-data` — administrator-only management of units, expense categories, shared supplier suggestions, and project location suggestions.

Project, subcontractor, assignment, and expense-draft details open their edit forms from the page header. User and master-data lists open record-specific edit dialogs from their action columns.

17. `/payroll` — search, status and pay-period filters, project and subcontractor totals, and worker payroll details.
18. `/billing` — client and contract setup, billing search and filters, receivable balances, and payment history.
19. `/subcontractor-report` — lifetime ceiling and spending comparisons, period expense breakdown, drill-down, and print/PDF/Excel.


20. `/project-finance` provides scoped project/date filters, billed margin and recorded cash metrics, a billed revenue and cost chart, and PDF, Excel and CSV exports.
21. `/settings` controls budget warnings and manager review limits. `/notifications` shows the signed-in user’s in-app notices and read status.

Reports, expenses and approvals group filters by project scope, expense details and date range. Project, expense, payroll, billing and user forms group related fields under labeled sections.

The three reporting pages show label/value records on phones. On larger screens, wide tables scroll within the panel while the first column stays visible. Financial summary comparisons show each project or company name and the exact amounts for both series.

New payroll, expense, billing, project, subcontractor and user forms open in dialogs. Add client, assign subcontractor and new master-data entries also use dialogs. Close or Escape dismisses an unsaved form.

Create and edit dialogs keep the title and Close control visible while long forms scroll. The footer places Close before the primary form action and remains visible during scrolling. On phones both buttons share the available width.
