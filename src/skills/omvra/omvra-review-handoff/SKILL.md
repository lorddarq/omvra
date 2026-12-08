---
name: omvra-review-handoff
description: Prepare and save an evidence-based handoff when an agent is ready to submit an Omvra task for review, without accepting its own work.
---

# Review handoff

## Trigger
Use when work on a task is ready for review. A Goal is not required.

## Procedure
1. Read the current task, acceptance criteria and relevant contribution state. Inspect changes and artifacts. Separate implemented results, exercised checks, and human acceptance; a finished session proves none of them.
2. Write Markdown: **Changed**, **Inspect here**, **Checked**, **Not checked / limitations**, **Reviewer decision**. Link files, diffs or artifacts and give actual check commands/results. Name blockers and skipped checks; never imply they passed.
3. When authorized to record the handoff, preserve existing notes and save the full handoff through `tasks.update_description` with `expectedRevision`. Read it back. Append a compact `handoff` pointer through `tasks.context.append`, using the current revision, an idempotency key and valid source references (or the contract's task-revision default). Keep its summary within 2,000 characters; read back the entry with `tasks.context.get`.
4. When submission is authorized, re-read the task and call `tasks.complete_and_request_review` with the current `expectedRevision` and a completion pointer of at most 240 characters. Supply `actorPersonId` only for the verified acting person when required. Let Omvra enforce contribution and review gates; verify the returned status and persisted handoff.

## Output and stop
Report the task ID, saved handoff/context entry, revision, review status, and pending reviewer decision. If writing or submitting is not authorized, return the draft without mutation. On conflicts, uncertain writes or denied gates, read back before retrying and report what saved versus what remains pending. Never bypass a gate, accept your own work or mark it done as a substitute for review. Session completion, review request and human acceptance are distinct.
