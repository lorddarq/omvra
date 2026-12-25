# Agent Session Supervision, Launch Routing, and Concurrency

Date: 2026-08-05
Status: authoritative product and roadmap handoff
Scope: Omvra desktop ACP/runtime sessions launched from Task Details, Kanban, Roadmap, Timeline, and Goal surfaces

Related source contracts:

- [ACP runtime/session lifecycle contract](./acp-runtime-session-lifecycle-contract.md) — provider-neutral runtime, binding, recovery, MCP-grant, and privacy rules.
- [Task orchestration and multi-agent collaboration](./task-orchestration-and-multi-agent-collaboration.md) — contribution attempts, evidence, revisions, dependencies, and human acceptance.
- [Omvra product polish task list](../plans/OMVRA-POLISH-TASK-LIST.md) — umbrella visual and interaction rollout; this work contributes to P0.2, P0.3, and P0.4.

## Executive decision

For the first-release supervision experience, Omvra has one app-level session supervisor and one active local agent session at a time.

The supervisor must remain mounted independently of task dialogs, milestone sheets, Kanban cards, and Roadmap panels. Those surfaces should request supervision for a task or Goal node; they must not own the ACP session panel or its lifecycle.

Closing the supervisor must mean **hide/minimize**. It must not cancel the runtime or close the provider connection. Cancellation and provider-session termination must be separate, explicit actions.

The one-session limit is an intentional first-release operating constraint. It protects local CPU/memory, avoids ambiguous MCP writes, keeps repository execution predictable, and creates a simpler user model. The limit must be enforced in the main process, not only by disabling buttons in the renderer.

This is a supervision-product policy, not a rewrite of the provider-neutral runtime contract. The runtime remains capable of representing one binding per execution attempt and provider-specific capabilities; enabling concurrent sessions later requires a separately accepted capacity and UX decision. It is not implied by this handoff.

## Scope, non-goals, and ownership

### In scope

- One app-level renderer supervisor with stable visibility, reopen, hide, cancel, and end-session semantics.
- Main-process enforcement of one active task or Goal-node session across all launch surfaces.
- A normalized session registry and bounded event projection that remain available when the originating dialog, sheet, card, or panel unmounts.
- Provider liveness, interruption, recovery, and resumability signals for the supported local provider profiles.
- Rollout and QA evidence for the existing provider-neutral runtime, task contribution lifecycle, Goal lifecycle, and polish surfaces.

### Non-goals

- No cloud synchronization, remote/shared agent pool, HTTP/WebSocket runtime gateway, or provider credential service.
- No automatic task completion, contribution acceptance, Goal completion, dependency advancement, or human acceptance from ACP events, provider completion, session close, or session cancellation.
- No watcher-triggered launch, automatic retry/relaunch, silent provider failover, transcript persistence, or second runtime/persistence abstraction.
- No removal of the broader provider-neutral capability model; unsupported provider capabilities remain unavailable rather than simulated.

### State ownership and acceptance ownership

These states remain separate and must be reported separately:

| State | Authority | What may change it | What it cannot imply |
| --- | --- | --- | --- |
| Task contribution/attempt | Existing task collaboration lifecycle | Governed task commands with current revision, evidence, and dependency rules | ACP session health or human acceptance |
| ACP session/binding | Main-process runtime/session service | Explicit start, resume, cancel, provider events, liveness, and end-session commands | Contribution submission, task status, Goal completion, or acceptance |
| Human acceptance/review | Existing trusted human/task or Goal acceptance path | Human review/approval commands and required evidence | Provider completion or agent-authored notes alone |

Goal acknowledgement, dispatch, retry, pause, evidence, handoff, approval, and completion remain owned by the Goal lifecycle. The session supervisor is a visibility and runtime-control surface; it is not a Goal state machine or task database.

### Dependencies and acceptance ownership

- **Runtime/session owner:** Electron main-process session service and native protocol clients, governed by the [ACP runtime/session lifecycle contract](./acp-runtime-session-lifecycle-contract.md).
- **Task contribution owner:** existing task collaboration lifecycle and revision-protected task commands, governed by the [task orchestration contract](./task-orchestration-and-multi-agent-collaboration.md).
- **Goal owner:** existing Goal lifecycle service and approval/evidence gates; ACP only binds to the immutable Goal execution attempt.
- **Renderer owner:** the app-level `AgentSessionSupervisor`; launch surfaces issue requests and do not own session lifecycle.
- **Product/human acceptance owner:** the human reviewer and existing task/Goal acceptance path. Engineering QA may report evidence and blockers but cannot accept the work on behalf of the product owner.
- **Release/architecture dependency:** integration QA `task-f6e301e0-9137-4d53-8469-f52536404d18`; ACP release QA `task-0e98041c-40d4-4c00-86b7-d9c2022e615e`; post-ACP consolidation entry `task-b5f23e60-4174-431b-b5a5-d939ed8fb4f6` remains downstream of release QA.

The one-session rule applies to explicit task/contribution and Goal-node starts in this first-release supervision surface. It does not authorize cloud coordination or automatic dispatch, and it does not alter the durable identities, revisions, evidence, dependency gates, or acceptance rules of those existing lifecycles.

## Evidence and diagnosis

### Confirmed code paths

`TaskExecutionAction` owns its own `open`, `startRequested`, `binding`, event, request, and operation state.

Kanban path:

1. A Kanban card opens `TaskDetailsDialog`.
2. The details action menu calls `onStartWork`.
3. `TaskDetailsDialog` calls `onClose()` and then increments `startWorkRequest`.
4. `TaskExecutionAction` is mounted inside `TaskDetailsDialog`.
5. Closing the dialog unmounts `TaskExecutionAction` before the `openRequest` can be consumed.

Roadmap path:

1. `MilestoneExecutionAction` renders a task row containing `TaskExecutionAction`.
2. The nested action receives `onOpen={() => setOpen(false)}`.
3. The nested trigger calls `onOpen?.()` before setting its own `open` state.
4. The parent milestone sheet closes and unmounts the nested `TaskExecutionAction`.

Timeline is different: `DraggableTimelineTask` keeps the `TaskExecutionAction` mounted and increments an `openRequest`, so it does not depend on a parent dialog surviving the launch.

### Runtime consequence

There is no evidence that Kanban/Roadmap intentionally launch a hidden background chat. The stronger explanation is that the renderer-side session owner is destroyed during the launch handoff.

If a runtime has already been created, the main-process session can continue while the renderer has no mounted supervisor to display it. That produces the reported blackboxed state.

`refreshSession` also runs only while the local `TaskExecutionAction` is open. There is no app-level session observer that keeps a persistent status dock synchronized while the panel is hidden or its original parent is gone.

### Status-area consequence

The former `AppStatusBar` (removed; sessions now show in Notifications) rolled up configured people, task assignment, watcher runtime, MCP audit activity, and agent statuses. It did not represent the canonical ACP session registry. Therefore a pill such as `Agents · Unavailable 10` was not a reliable indicator of whether a local ACP session is active, hidden, or resumable.

The product needs separate concepts for:

- configured agent availability;
- MCP availability;
- current ACP session state;
- human input required;
- completed or failed session history.

### Long-lived app and provider disconnects

The missing dialog and a lost provider connection are separate failure modes.
The first is a renderer ownership bug: a parent surface unmounts the local
`TaskExecutionAction` during launch. The second is a runtime-liveness gap that
can appear after the app has been open or idle for a long time.

The current local ACP transport owns a child process and can observe process
exit, transport failure, or request timeout, but the session runner must turn
those signals into a durable binding state. Otherwise a binding can remain
apparently `ready` while its provider process or transport is no longer usable.
The next attempt then fails late, and the user sees no supervision panel that
explains whether the session can be resumed.

The implementation must therefore:

- propagate provider-process exit and transport failure to the main-process
  session binding even when no request is in flight;
- remove or invalidate the dead client and append a bounded, redacted failure
  event with the provider/profile and last-seen timestamp;
- expose a clear `interrupted`/`connection lost` state that the app-level
  supervisor can reopen from any surface;
- run a bounded liveness/reconciliation check when the app starts, when the
  supervisor is reopened, and while an active session is expected to be live;
- offer `Resume` only when the provider/session contract supports it, otherwise
  require an explicit new start without silently replacing the old history;
- validate the behavior against every supported local provider profile,
  including Codex and Claude, rather than attributing the problem to one
  provider before runtime evidence exists.

## Product rules

### Session ownership

- The Electron/main-process runtime remains the authority for provider process, ACP transport, binding, session reference, events, cancellation, and termination.
- The app-level supervisor owns the selected visible session and its renderer subscription.
- The Agents view can show that session in place of the agent's profile. It only provides the element: the supervisor draws the same `TaskExecutionAction` into it, so a session has one set of controls. Going back, choosing another agent or leaving the view stops showing the session and nothing else.
- A peek is read-only and borrows the one subscription, unless the open session is still running. Questions are answered in the session itself.
- Task, milestone, Roadmap, Kanban, Timeline, and Goal surfaces are launch/request surfaces only.
- A task dialog or milestone sheet may close after requesting supervision; the session must not depend on that component remaining mounted.

### Visibility semantics

- `Open supervision`: show the supervisor for the current session.
- `Hide`: remove the supervisor from the foreground while preserving the runtime and session.
- `Reopen`: restore the same session, event history, pending input, and task context.
- `Cancel work`: explicitly request runtime cancellation; this is not a hide action.
- `End session`: explicitly close the provider session when supported; this is an advanced lifecycle action.

### Concurrency

For the initial implementation, only one active session is allowed across task sessions and Goal agent-node sessions.

Active states include:

- `starting`
- `ready` when the session is reserved for immediate work
- `active`
- `needs-input`
- `cancelling`

Terminal or non-active states include:

- `interrupted`
- `failed`
- `complete`/finished provider state
- `closed`

The main process must reject a second start while any active session exists. The rejection must identify the active binding and provide an action to open supervision for it.

This is a concurrency limit, not a deletion or replacement policy. Starting a second task must never silently close or replace the first session.

## Proposed architecture

```mermaid
flowchart TD
  Sources["Kanban, Roadmap, Timeline, Task Details, Goals"] --> Request["openAgentSession request"]
  Request --> Supervisor["App-level AgentSessionSupervisor"]
  Supervisor --> Registry["Renderer session registry / selected binding"]
  Supervisor --> Bridge["Typed preload agentRuntime bridge"]
  Bridge --> Main["Main-process session service and runner"]
  Main --> Provider["One ACP/provider runtime"]
  Main --> Store["Durable binding and bounded events"]
  Store --> Registry
  Registry --> Dock["Persistent status dock"]
  Dock --> Supervisor
```

### App-level supervisor responsibilities

- subscribe to session registry changes or poll through one centralized hook;
- select the active binding by task or Goal-node scope;
- preserve selected session identity when the originating surface closes;
- render the supervision panel in a stable portal/sheet location;
- keep event/activity/request state alive when minimized;
- reopen a session from task, status dock, notification, or active-session action;
- expose `Hide`, `Open supervision`, `Cancel`, and advanced `End session` semantics;
- display clear loading, unavailable, failed, needs-input, and terminal states;
- show an explicit second-session blocker with an `Open active session` action.

### Launch-request contract

The launch surfaces should send an intent rather than mount a nested execution panel:

```ts
type AgentSessionOpenRequest = {
  scope: { kind: 'task'; taskId: string } | {
    kind: 'goal-node';
    goalId: string;
    goalElementId: string;
    goalExecutionId?: string;
  };
  mode: 'start' | 'open-existing';
  source: 'kanban' | 'roadmap' | 'timeline' | 'task-details' | 'goal';
};
```

The exact transport may reuse existing React state/context and preload methods. Do not introduce a second runtime or persistence abstraction without evidence that existing session listing/binding services cannot support the supervisor.

### Session registry

The renderer needs one normalized read model containing at least:

- binding ID;
- scope and task/Goal identity;
- state and terminal reason;
- selected/visible state;
- runtime/provider label;
- task title or Goal-node title;
- latest activity timestamp;
- pending input request state;
- resumability and supported capabilities;
- error or blocker summary;
- bounded event/activity projection.

Opaque provider session references must remain outside renderer-authored durable task context. The registry may retain them through the existing main-process binding contract.

## Required state behavior

| Situation | Status dock | Supervisor | Primary action |
| --- | --- | --- | --- |
| No session | No active work | Hidden | Start work from a task/Goal |
| Starting | Starting | Open automatically | Wait / cancel if supported |
| Active | Working · task title | Open or minimized | Hide, steer, cancel |
| Needs input | Input needed · task title | Open automatically or visibly highlighted | Respond |
| Hidden active | Working · task title | Hidden | Open supervision |
| Interrupted | Paused/interrupted | Reopenable | Resume or cancel |
| Failed | Failed · task title | Reopenable with evidence | Retry or inspect |
| Completed | Completed briefly, then history | Reopenable until dismissed | Review handoff |
| Second start requested | Existing session active | Existing supervisor highlighted | Open active session |

## Acceptance criteria

### Launch routing

- Starting work from Kanban opens the app-level supervisor and does not lose the request when Task Details closes.
- Starting work from Roadmap opens the app-level supervisor and does not lose the request when the milestone sheet closes.
- Timeline continues to work through the same supervisor path rather than a separate nested implementation.
- Starting from Goal surfaces uses the same visibility and concurrency policy.
- No launch surface mounts a session panel that owns the ACP lifecycle.

### Minimize and restore

- Hiding the supervisor does not call ACP cancel or close.
- The runtime continues to produce bounded activity/events while hidden.
- Reopening shows the current binding, latest activity, pending request, and current state.
- Closing the originating task or milestone surface does not hide or terminate an active session.
- Cancel is explicit, visible, and distinguishable from Hide.

### Provider liveness and recovery

- A provider child-process exit, transport error, or unrecoverable timeout
  changes the binding state without requiring the supervision panel to be open.
- Reopening after a long idle period shows the last provider event, connection
  state, and a concrete Resume/Reconnect or Start-new-session action.
- A stale `ready` binding cannot block all future work without an actionable
  recovery path.
- Codex and Claude profiles each have an automated or reproducible manual test
  covering idle, provider exit, reopen, resume/reconnect, and explicit cancel.

### Single-session policy

- The main process rejects a second active task or Goal-node session.
- The rejection is deterministic and includes the active binding ID/scope in a safe projection.
- The renderer disables or explains competing Start work actions while another session is active.
- No second provider process is spawned after the rejection.
- A user can open the active session from the rejection or status dock.
- Terminal sessions release the concurrency slot according to the existing lifecycle contract.

### Status area

- The status area distinguishes configured-agent availability from ACP session state.
- An active session is clickable and reopens supervision.
- A hidden session remains discoverable.
- `Unavailable` is not shown as the only explanation when a session is active or when the issue is MCP/runtime configuration.
- Status is keyboard accessible and communicates state without relying only on color.

### Verification

- Focused renderer tests cover launch requests, unmounting parents, minimize/restore, and second-session blocking.
- Main-process tests cover task plus Goal-node global concurrency and slot release after terminal states.
- Manual QA covers Kanban, Roadmap, Timeline, Task Details, Goals, hidden active work, pending input, failure, resume, cancel, and restart/reopen behavior.
- Build and relevant MCP/runtime contract tests pass.

## Rollout sequence and QA handoff

1. **Contract gate:** preserve the provider-neutral runtime/session contract, task contribution revisions/evidence, Goal lifecycle gates, provider-owned MCP configuration, and local-only boundaries. No implementation work starts if the change requires a second source of truth.
2. **Main-process gate:** implement and test the global one-session reservation, provider liveness/recovery, terminal slot release, and deterministic second-start rejection for task and Goal-node scopes.
3. **Supervisor gate:** route Task Details, Kanban, Roadmap, Timeline, and Goals through the app-level supervisor; verify parent unmount, hide/reopen, pending input, cancel, end-session, and status-dock discovery.
4. **Lifecycle gate:** verify that session events and provider completion do not mutate contribution acceptance, task completion, Goal completion, dependencies, or human review state without their existing governed commands.
5. **Polish gate:** include the guided execution, attention hierarchy, terminology, keyboard/focus, reduced-motion, contrast, narrow-width, and error-state checks in [P0.2–P0.4 of the Omvra polish umbrella](../plans/OMVRA-POLISH-TASK-LIST.md). Findings must retain surface, reproduction, severity, evidence, and owner.
6. **Release handoff:** attach runtime contract results, focused renderer/main-process results, provider-specific Codex and Claude recovery evidence, and the manual QA report to ACP release QA `task-0e98041c-40d4-4c00-86b7-d9c2022e615e` and integration QA `task-f6e301e0-9137-4d53-8469-f52536404d18`. Only after those gates may post-ACP consolidation `task-b5f23e60-4174-431b-b5a5-d939ed8fb4f6` audit the implemented boundaries.

QA handoff is evidence for review, not acceptance. The task contribution, ACP session, and human acceptance states must be re-read independently in the persisted model before release sign-off. A passing provider/session test is insufficient to mark a task or Goal complete.

## Non-goals

- Do not enable multi-session concurrency in this pass.
- Do not merge ACP and MCP into one protocol or persistence owner.
- Do not replace the existing provider-neutral runtime adapter.
- Do not add cloud synchronization.
- Do not make task completion automatic when the provider session ends.
- Do not silently replace an active session when a second task is started.
- Do not expose raw prompts, responses, hidden reasoning, credentials, or opaque runtime references in the UI.

## Implementation sequence

1. Add regression coverage for the Kanban/Roadmap unmount bug and document the expected launch handoff.
2. Introduce the app-level supervisor and launch-request seam while preserving existing runtime contracts.
3. Move session refresh/event/request presentation into the supervisor and keep TaskExecutionAction as a focused view or extract its reusable content.
4. Change close behavior to Hide and add explicit Cancel/End session actions.
5. Add main-process global concurrency enforcement for task and Goal-node starts.
6. Replace the current generic agent status presentation with a session-aware status dock.
7. Add provider transport lifecycle reconciliation and long-idle recovery before final QA.
8. Run the full cross-surface QA matrix and close remaining lifecycle/accessibility gaps.

## Risks and mitigations

- **Session state duplication:** keep the main-process binding/event projection canonical and centralize renderer reads.
- **Stale task snapshots:** refresh the selected task/binding through existing revision-protected reads before actions.
- **Hidden work with no discoverability:** keep a persistent dock/notification and surface pending input prominently.
- **Confusing terminal states:** separate provider session state, task contribution state, and human acceptance state.
- **Future concurrency pressure:** model the limit as a policy/capability (`maxActiveSessions: 1`) so a later increase is explicit and testable.
- **Cross-surface regressions:** route all launch requests through the same supervisor and test each source independently.

## Streamed output: priority and limits

Agents can send text far faster than history or the interface can use it. The runner (`electron/services/agent-runtime-session-runner.cjs`) sorts each provider message on arrival:

| Kind | Messages | Handling |
|---|---|---|
| Urgent | Any message with a request ID, `turn/started`, `turn/completed`, `error`, and lifecycle changes | Queued at once. 64 places and 256 KB are reserved, so ordinary messages cannot crowd them out. |
| Streamed text | `item/agentMessage/delta` | Grouped per session, at most one history row every 50 ms. |
| Ordinary | Tools, plans, usage | Queued one by one. Usage is not grouped, because every row counts towards the reported totals. |

- **Order:** any other message for a session first closes its open text group. Text always comes before the request, tool step or completion that followed it.
- **History:** one row records that text was seen. The text itself is never stored.
- **Limits:** the queue holds 1,024 messages or 1 MB. A text group holds 256 KB. Past that, its oldest text is dropped down to 128 KB. Supervision shows the newest 20,000 characters, so the dropped text could not have been shown.
- **Overflow:** a full queue reports one `storage-failure` and blocks new work until history is reconciled.
- **Stop:** the agent gets the stop signal first. Omvra then waits at most 500 ms for text already received. Later text is ignored.
- **Close and shutdown:** text already received is processed first. A hard crash loses unsaved live text, as before.
- **Interface:** `agent-runtime-delivery.cjs` sends at most one text update per 100 ms. Events of `kind: 'event'` never replace session bindings.

Checks: `electron/services/agent-output-burst.test.cjs` enforces the limits. `npm run test:agent-output-burst-ui -- steady 100 60` measures the built app with a made-up agent.

## Bringing in a second agent

Status: proposed on 24 December 2026, waiting for Sorin's acceptance. Nothing here is built.
Design: Figma 1953:44022 (Edgar asks for Sage) and 1953:43560 (Sage reports back).

### Decision

An agent may **ask** for a second agent. Only the person can start one. The first agent ends its turn and waits, the second works, and the person chooses what goes back. The request is an ordinary contribution on the same task, so no new kind of work is added.

The one-session rule holds without an exception: `activeTurn()` in the runner already limits the workspace to one running **turn**. A paused agent has an idle session (`ready`) and no turn.

### Facts and assumptions

Checked in the code on 24 December 2026:

| Agent | While Omvra stays open | After Omvra or the agent restarts |
|---|---|---|
| Claude | The process stays alive between turns. A new prompt continues with full context. | Omvra starts a new Claude session on purpose, because an old one can bring back outdated tools. It gets the task's current context, not the conversation. |
| Codex | Same | `thread/resume` continues the old conversation |
| Other ACP agents | Same | `session/resume` or `session/load`, only if the agent offers it. Otherwise a new session with the task's context. |

- `availableForSubagentDelegation` already decides who can be a helper. The contribution service refuses anyone else.
- A person can hold one contribution per task, and the lead cannot be a helper on their own task.
- A session's MCP grant allows changes to its own task only, but it does not record which contribution or agent it belongs to. `actorPersonId` is whatever the agent sends.
- An accepted contribution cannot be handed off again.

Assumptions to test first:

- An idle Claude, Codex or ACP process survives at least an hour, including sleep.
- Agents end their turn when the tool result tells them to.
- "Report, don't edit" can be enforced by Codex (read-only sandbox) and Claude (plan mode). Other ACP agents can only be asked.

### Records

| What | Where |
|---|---|
| The request: who asked, who is wanted, the question (at most 500 characters), state, times | A `request` object on the helper's contribution, which stays `pending` until the person approves |
| Each run by the helper | A normal contribution attempt with its own session |
| Findings: number, severity, file and line, text | One entry in the task context ledger per submission, at most 20 findings, 2,000 characters in all. The attempt's evidence points to it. |
| What the person sent back | A second ledger entry, listing the chosen findings or the person's own reply |

Conversations are not saved. A task with no collaboration record gets one when the request is made, with the assignee as lead.

### Asking over MCP

`tasks_request_agent { taskId, expectedRevision, question, personId?, idempotencyKey }` returns at once:

- `requested`, with the instruction to finish the turn and wait; or
- a refusal: `AGENT_NOT_AVAILABLE`, `REQUEST_ALREADY_OPEN`, `REQUEST_LIMIT_REACHED`, `REQUEST_NOT_ALLOWED`.

Rules:

- Omvra takes the asking agent from the session's grant, never from the arguments. The grant must therefore also hold the contribution and the attempt.
- Only the lead's session may ask. A helper cannot bring in a helper. Goal sessions cannot ask in the first version.
- One open request per task, and at most three per lead session.
- The question is shown as written by an agent. It is never treated as the person's instruction or approval.
- No MCP command can approve, start, or send findings back. Only the interface can. An agent also cannot use `tasks_transition_contribution` to accept a contribution that has a `request`.

The helper gets the task, the question and a read-only grant plus one write: `tasks_submit_findings`. The person can allow edits when starting it.

### Steps

| # | State | Owner | What happens | If it fails |
|---|---|---|---|---|
| 1 | `requested` | Lead agent | Contribution saved as pending. The lead ends its turn. | Refused: the lead gets the reason and carries on alone. Turn not ended after 60 s: the person sees "Edgar is still working" and can stop it. |
| 2 | `awaiting-approval` | Person | Start, choose another agent, or not now | Not now: `declined`, and the lead is told on its next turn. No answer: it waits. It never starts or expires by itself. |
| 3 | `starting` | Omvra | Normal start checks, with the person's confirmation. The slot is checked again. | Slot taken, or agent, folder or sign-in missing: back to step 2 with the reason. Nothing was started. |
| 4 | `working` | Helper | Works in its own session. The lead's automatic batches and prompts are blocked and its grant is suspended. | Crash or stop: `failed` or `stopped`. The person can try again, choose another agent or continue without. |
| 5 | `awaiting-choice` | Person | Reads the findings. Send all, choose some, write a reply, or decide later. | Turn ended without findings: "Sage finished without findings", with ask again or continue without. |
| 6 | `returning` | Omvra | Saves the reply, then prompts the lead with it as a new turn | Lead's process gone: resume as in the table above. Resume not possible: offer a new session. The saved reply is part of its context either way. |
| 7 | `closed` | Omvra | Contribution accepted, helper's session closed, lead working | Closing fails: the lead still continues, and the helper's session is shown as needing attention. |

"Continue without" is available from step 2 onwards. It closes the request and starts the lead's next turn. Stop always acts on the agent that is working.

**Time limits.** Waiting for the person has none. The helper gets a notice after 15 minutes without activity, never an automatic stop.

**Restart.** The state is on the contribution, so it survives. `starting` goes back to `awaiting-approval`. `working` becomes `failed` with its session interrupted. `awaiting-approval` and `awaiting-choice` stay. `returning` is repeated with the same idempotency key. Nothing starts by itself.

**The task changes meanwhile.** If it is finished, archived or gets another assignee, the request closes and the helper's findings stay on the task.

**Asking the same helper again.** Needs one new command, `reopen` (`accepted` to `revision-requested`), which only the person's approval can trigger.

### What the interface shows

| State | Heading | Actions | Also visible |
|---|---|---|---|
| `awaiting-approval` | Edgar wants to bring in Sage. Paused on step 4 of 4. | Start Sage, Choose another agent, Not now | Sage's role and app, the question, "One agent runs at a time" |
| `starting` | Starting Sage | Stop | The reason if it goes back |
| `working` | Sage is working. Edgar is paused. | Stop | A tab for each agent, "Requested by Edgar, started by you 12:52" |
| `awaiting-choice` | Sage left 2 findings | Send both, Choose findings, Write my own reply, Esc to decide later | Severity, file and line for each |
| `returning` | Sending to Edgar | – | – |
| `failed` or `stopped` | Sage stopped before finishing | Try again, Choose another agent, Continue without | A plain reason |
| New session for the lead | Edgar starts fresh with the task's notes | – | Shown whenever the conversation was lost |

Steps 2 and 5 count as "Needs you" in the status area, the sidebar and notifications.

### Alternatives

| Option | For | Against |
|---|---|---|
| **The lead ends its turn (chosen)** | Context stays in the live process. The one-turn rule needs no change. | The agent must follow the instruction |
| Keep the MCP call open until the helper is done | The answer arrives in place | The lead's turn stays active, so the helper could not start. Agents time out long calls. |
| Stop the lead and resume it later | Frees memory | Claude would lose its conversation every time |
| A separate linked task for the helper | Uses only existing parts | Splits the history, and the findings end up away from the work |

Cost of the choice: two agent processes are in memory while one is idle.

### Risks

| Risk | Answer |
|---|---|
| The lead keeps working after asking | Show it, offer Stop, and refuse to start the helper until the turn ends |
| The helper edits files anyway | Read-only mode where the agent supports it. Compare the folder before and after, and show any change. |
| Findings contain instructions aimed at the lead | The person chooses what is sent. It is passed on as quoted findings from Sage. |
| The lead's process dies while waiting | The request, findings and reply are saved on the task |
| Agents ask too often | Three requests per session, and "Not now" also blocks the same request until the person's next message |

### Building it

Proposed follow-up: **Let an agent ask for a second agent**. Size L, complexity hard, Edgar, with Ted for the interface. Not in this milestone.

1. Test the three assumptions with real Claude and Codex sessions. Stop and revise this section if one fails.
2. Bind session grants to a contribution and attempt. This is useful on its own.
3. Request, findings and `reopen` in the collaboration service, with the MCP commands.
4. Pause, start, return and restart in the runner.
5. Both designed panels and the states without a design (`failed`, `stopped`, fresh session).

Checks: every row of the steps table with its failure, using made-up agents; a kill at each state followed by a restart; no path from MCP to a started session; a second start refused while either agent has a turn; a manual run with Claude leading and Codex helping, then the reverse.
