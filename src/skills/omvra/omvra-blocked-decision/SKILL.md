---
name: omvra-blocked-decision
description: Turn a decision, dependency or permission blocking an Omvra task into one answerable question with options and a recommendation.
---

# Blocked decision

## Trigger
Use when a missing decision, dependency or permission prevents meaningful task progress. No Goal is required.

## Procedure
1. Read the current task, relevant dependencies and recent blocker/decision entries via `tasks.context.list` and `tasks.context.get`. Inspect the evidence before escalating; distinguish an unanswered decision from a tool failure or stale blocker. Reuse an existing open question rather than creating another.
2. State the blocker and the work it prevents. Identify the decision owner only from explicit assignment or authority; the assignee is not automatically the approver. If unknown, say so and ask the user to route the question.
3. Ask one answerable question. Give viable options and their consequences, recommend one with a reason, and name work that can still proceed within current scope (or say none).
4. When authorized to save, use `tasks.context.append` with `kind: "blocker"`, current `expectedRevision`, an idempotency key and valid source references, or its task-revision default. Keep the Markdown summary within 2,000 characters and verify it through `tasks.context.get`. This records context, not a workflow transition or an approved decision. If unavailable or denied, provide the draft and report that it was not saved; do not use a Goal-only action.

## Output
**Task / blocker**; **Consequence**; **Decision owner** (or unknown); **Question**; **Options**; **Recommendation**; **Parallel work**; **Saved record / pending action**. Link supporting task, dependency and artifact records.

## Stop
Wait on the blocked portion until an authorized answer arrives; continue only independent, authorized work. Do not invent an owner or approval, bypass permissions, change scope, clear a blocker or alter task state just to proceed. A proposed answer is not an agreed decision.
