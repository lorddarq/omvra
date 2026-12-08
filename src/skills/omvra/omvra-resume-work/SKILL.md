---
name: omvra-resume-work
description: Brief a person or agent picking up a paused, interrupted or handed-off Omvra task, checking earlier reports against current evidence.
---

# Resume work

## Trigger
Use when someone picks up an existing task. Works without a Goal or repository.

## Procedure
1. Read the current task with `tasks.get`. Use its bounded context index or `tasks.context.list` to find the latest relevant `context-checkpoint` or `handoff`; retrieve it with `tasks.context.get`. History lists omit source bodies. Follow relevant source references, dependencies and artifact links only as needed.
2. Compare the saved objective, acceptance criteria and reported stopping point with current task/dependency state and accessible artifacts. Recheck consequential claims; a checkpoint summary or revision number is not a historical snapshot or proof that a check still passes.
3. Separate previously reported results from evidence verified now. Identify stale assumptions, missing artifacts and unresolved blockers. If notes and evidence disagree, cite both and flag the mismatch; do not silently rewrite history or choose a new scope.
4. Propose the next useful action within existing scope and authority. If execution follows, use the task's existing execution preflight; this brief alone grants no permission to start.

## Output
Return short Markdown sections: **Stopped at**, **Verified now**, **Previously reported / unverified**, **Blocked or mismatched**, **Next action**. Cite task/context IDs, artifact paths or links, and dates of checks where material. Say when no checkpoint or handoff exists.

## Stop
Read-only: do not change status, ownership or session state merely because someone resumed reading. If the task cannot be resolved, access is denied, or critical evidence is unavailable, state the gap and the lookup or decision needed. Do not invent missing history.
