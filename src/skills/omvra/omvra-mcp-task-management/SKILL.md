---
name: omvra-mcp-task-management
description: Create, update, assign, and verify Omvra tasks through MCP, including milestone links, dependencies, and schedules.
---

# Omvra task management

Use this for live Omvra task work. For a draft-only request, do not write.

## Find the right record

- Connect to the intended workspace in the running Omvra app. A repository is optional; never require the Omvra source checkout. Confirm any requested project, status and named assignee from live records. For repository work, verify the task's resolved working folder against the intended checkout. A missing project or folder blocks only work that requires it. Prefer exact IDs and targeted reads, and reuse verified IDs.
- If an ID is missing, verify which running listener owns it before writing. Do not substitute a same-title task or inspect local app storage. Tool discovery can omit writes; if the user just enabled them, retry the requested write once and read back. For HTTP, use the configured authenticated `POST /mcp` endpoint with `Accept: application/json, text/event-stream`.
- Use the named person's live record. For “assign it to yourself,” verify a matching agent record or an authorized proxy and report which one you used. If no assignee was requested for planning, leave it unassigned.

## Write and verify

- **Markdown:** Write human-facing task descriptions, comments, handoffs and resolution notes in readable Markdown. Use headings for distinct sections, bullets for related points, numbered lists for ordered steps, checkboxes for actionable work, fenced code blocks for code or commands, and links for references. Keep short updates concise without unnecessary sections. Preserve existing Markdown when editing. JSON is the MCP transport; human-facing text inside it must remain Markdown.
- **Create:** Save the requested title, project, status, assignee and dates. Put requirements, todos and acceptance criteria in notes. If a create is interrupted, look for the saved task before retrying.
- **Update:** Read the existing task; pass its `expectedRevision`. Description writes replace the whole field: preserve relevant notes and add only what is missing. On a conflict, re-read and reconcile before retrying.
- **Milestones and dependencies:** Derive order from the plan, not membership. Use `milestones_link_tasks` with the current milestone revision and explicit dependencies. Re-read affected tasks before further edits. If requested, set each child's dates, size and priority on the task itself using live field values.
- **Collaboration:** Keep one accountable orchestrator as assignee. Use `role: "subagent"` for named participants in `tasks_update_collaboration`. Eligibility does not start work; contributor submission is not completion. The orchestrator reviews and integrates before closing the task.
- Read back all affected records. Verify saved fields and dependency IDs; use a project-filtered list if the single-task read only exposes execution context. Report task ID, title, assignee, revision, and any changed links or dates, including a defaulted end date.

## When executing a task

- Read the task first. Follow its exact `assigneeId` to `omvra://agents/{personId}/assigned`. Use `agent.resolve_task_context` when preflight or diagnostics are needed. For repository work, resolve the folder from the current Timeline project linked by `swimlaneId`, preferring a task-level `repositoryFolder` override.
- For an existing agent, apply canonical persona, operational instructions and resolved skills before task/node instructions. Task text supplements the profile; it does not replace it. For an ephemeral agent, use only its requested capability/name and task/node instructions.
- Stop on `canStart=false` or `isError=true` and report the code. Check the provider's native catalogue for `runtime-unverified` skills; this status alone does not mean missing. Follow the resolved contract for strict Goal requirements and allowed fallbacks. Never install skills or widen permissions without a separate request.

For troubleshooting or complex batches, read [MCP reference](./REFERENCE.md). Without filesystem access, fetch it with `skills.get` using `skillId: "omvra-mcp-task-management-reference"`. Load it only when needed; the core rules stand on their own.
