# Agent Operating Instructions

Build the Construction Contractor & Subcontractor Budget Management V2 described in `docs/`. Read `docs/README.md` and all linked documentation before implementation.

## Autonomous execution
- Continue through tasks in `docs/tasks.md` without requesting approval between phases.
- Inspect existing code before editing; preserve working functionality.
- Implement one coherent task, add tests, run checks, fix failures, update docs/tasks.md, then proceed.
- Do not stop at planning, scaffolding, or mock UI. All pages must connect to actual persistence.
- Keep scope within the V2 boundaries in `docs/scope.md`. Record decisions and assumptions in `docs/decisions.md`.
- Never claim tests, deployments, or integrations succeeded unless verified.
- If blocked by missing secrets or external services, document the blocker and work on independent tasks.
- At context or execution limits, leave a detailed checkpoint in `docs/tasks.md` and `docs/progress.md` so another Codex run can resume.
- Do not use destructive operations on existing user data.

## Definition of done
Fresh and upgrade migrations preserve data, seed completes, and authentication and scoped permissions work. All V2 workflows and financial acceptance criteria in `docs/implementation-plan.md` are verified. Automated checks and the production build pass. Documentation records verified results and any outstanding environment-specific release gates.
