---
name: omvra-plan-drift-review
description: Check a requested Omvra project or milestone for drift between its saved plan, task state and evidence; read-only by default.
---

# Plan drift review

## Trigger
Use when a person requests a project or milestone health check. No Goal is required; inspect Goals only when relevant to the requested plan.

## Procedure
1. Resolve the project or milestone and saved plan/acceptance criteria. Use `milestones.get` for milestone scope and `tasks.list` with the real `projectId` for project scope. Include relevant archived work with `archiveVisibility: "all"`; read exact affected tasks and dependencies. State missing inputs or incomplete coverage.
2. Compare the plan with current records, recent blocker/handoff/evidence entries (`tasks.context.list` / `tasks.context.get`) and referenced artifacts. Resolve live statuses; session termination or a column name does not prove completion.
3. Look for blockers contradicted by newer evidence, closed work lacking evidence explicitly required by its acceptance criteria, missing or inconsistent dependencies, and dates outside agreed milestone constraints. Permitted date differences are not drift. Distinguish stale evidence, inaccessible evidence and evidence that was never provided; do not invent a universal evidence requirement.
4. Cite record IDs/revisions and evidence, explain the consequence, and propose the smallest correction. Separate contradictions from questions needing an owner or decision. Exclude unrelated improvements.

## Output and stop
Markdown output: **Scope / checked at**, **Findings** (record, discrepancy, why it matters, proposed correction), **Unknowns / decisions**, **Next action**. If none are found, say "No drift found within the checked scope," not that the whole project is healthy.

Read-only by default: no edits, status changes, rescheduling or new tasks. Report missing access or an ambiguous plan; neither permits repairs. Request separate authorization for corrections.
